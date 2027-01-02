import { LIMITS, type DynamicGroup, type Group, type Labels } from "../shared/types";
import { sameName } from "../shared/names";

export async function saveUser(db: D1Database, steamId: string, country: string, now: number) {
  await db
    .prepare(
      `INSERT INTO users (steam_id, country, created_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (steam_id) DO UPDATE SET country = excluded.country`,
    )
    .bind(steamId, country, now)
    .run();
}

export async function userCountry(db: D1Database, steamId: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT country FROM users WHERE steam_id = ?1")
    .bind(steamId)
    .first<{ country: string }>();
  return row?.country ?? null;
}

/** Removes the user along with everything stored for them. */
export async function deleteUser(db: D1Database, steamId: string) {
  await db.batch([
    db
      .prepare("DELETE FROM alerts WHERE group_id IN (SELECT id FROM groups WHERE steam_id = ?1)")
      .bind(steamId),
    db.prepare("DELETE FROM notices WHERE steam_id = ?1").bind(steamId),
    db.prepare("DELETE FROM devices WHERE steam_id = ?1").bind(steamId),
    db
      .prepare("DELETE FROM group_games WHERE group_id IN (SELECT id FROM groups WHERE steam_id = ?1)")
      .bind(steamId),
    db.prepare("DELETE FROM groups WHERE steam_id = ?1").bind(steamId),
    db.prepare("DELETE FROM dynamic_groups WHERE steam_id = ?1").bind(steamId),
    db
      .prepare("DELETE FROM purchase_games WHERE purchase_id IN (SELECT id FROM purchases WHERE steam_id = ?1)")
      .bind(steamId),
    db.prepare("DELETE FROM purchases WHERE steam_id = ?1").bind(steamId),
    db.prepare("DELETE FROM labels WHERE steam_id = ?1").bind(steamId),
    db.prepare("DELETE FROM area_games WHERE steam_id = ?1").bind(steamId),
    db.prepare("DELETE FROM areas WHERE steam_id = ?1").bind(steamId),
    db.prepare("DELETE FROM asks WHERE ?1 IN (from_id, to_id)").bind(steamId),
    db.prepare("DELETE FROM recommendations WHERE ?1 IN (from_id, to_id)").bind(steamId),
    db.prepare("DELETE FROM friendships WHERE ?1 IN (steam_id, friend_id)").bind(steamId),
    db.prepare("DELETE FROM users WHERE steam_id = ?1").bind(steamId),
  ]);
}

interface GroupRow {
  id: string;
  parent_id: string | null;
  name: string;
  share_slug: string | null;
  icon: string | null;
  appids: string;
  alert: string | null;
}

/** The games of group `g` and of every group inside it. UNION leaves a circle, should there ever be one. */
export const BRANCH_GAMES = `(WITH RECURSIVE branch(id) AS
    (SELECT g.id UNION SELECT c.id FROM groups c JOIN branch b ON c.parent_id = b.id)
  SELECT json_group_array(appid) FROM
    (SELECT appid FROM group_games WHERE group_id IN branch ORDER BY added_at, appid LIMIT ${LIMITS.gamesPerBranch}))`;

const GROUP_COLUMNS = `g.id, g.parent_id, g.name, g.share_slug, g.icon,
  (SELECT json_group_array(appid) FROM
    (SELECT appid FROM group_games WHERE group_id = g.id ORDER BY added_at, appid)) AS appids,
  (SELECT json_object('maxTotal', max_total, 'onSale', on_sale, 'lowSince', low_since,
                      'ending', json(iif(ending, 'true', 'false')), 'country', country)
   FROM alerts WHERE group_id = g.id) AS alert`;

function toGroup(row: GroupRow): Group {
  return {
    id: row.id,
    parent: row.parent_id,
    name: row.name,
    shareSlug: row.share_slug,
    appids: JSON.parse(row.appids),
    alert: row.alert ? JSON.parse(row.alert) : null,
    icon: row.icon,
  };
}

export async function listGroups(db: D1Database, steamId: string): Promise<Group[]> {
  const { results } = await db
    .prepare(`SELECT ${GROUP_COLUMNS} FROM groups g WHERE g.steam_id = ?1 AND g.collection = 0 ORDER BY g.position, g.created_at, g.id`)
    .bind(steamId)
    .all<GroupRow>();
  return results.map(toGroup);
}

/** Gathers games before anything is decided about them. Every person has one, which is made when it is first asked for. */
export async function getCollection(db: D1Database, steamId: string, now: number): Promise<Group> {
  const read = () => db.prepare(`SELECT ${GROUP_COLUMNS} FROM groups g WHERE g.steam_id = ?1 AND g.collection = 1`).bind(steamId).first<GroupRow>();
  let row = await read();
  if (!row) {
    await db.prepare("INSERT OR IGNORE INTO groups (id, steam_id, name, created_at, collection) VALUES (?1, ?2, 'Collection', ?3, 1)").bind(crypto.randomUUID(), steamId, now).run();
    row = await read();
  }
  return toGroup(row!);
}

/** Finds a group or the Collection. */
export async function getGroup(db: D1Database, steamId: string, id: string): Promise<Group | null> {
  const row = await db
    .prepare(`SELECT ${GROUP_COLUMNS} FROM groups g WHERE g.steam_id = ?1 AND g.id = ?2`)
    .bind(steamId, id)
    .first<GroupRow>();
  return row ? toGroup(row) : null;
}

export async function getSharedGroup(db: D1Database, slug: string) {
  const row = await db
    .prepare(
      `SELECT ${GROUP_COLUMNS}, u.country, ${BRANCH_GAMES} AS branch FROM groups g
       JOIN users u ON u.steam_id = g.steam_id WHERE g.share_slug = ?1`,
    )
    .bind(slug)
    .first<GroupRow & { country: string; branch: string }>();
  // Groups inside a shared one are part of it, as with folders.
  return row ? { ...toGroup(row), appids: JSON.parse(row.branch) as number[], country: row.country } : null;
}

export async function createGroup(db: D1Database, steamId: string, name: string, parent: string | null, now: number) {
  const id = crypto.randomUUID();
  const { meta } = await db
    .prepare(
      `INSERT INTO groups (id, steam_id, name, created_at, parent_id, position)
       SELECT ?1, ?2, ?3, ?4, ?6, (SELECT COALESCE(MAX(position), -1) + 1 FROM groups WHERE steam_id = ?2)
       WHERE (SELECT COUNT(*) FROM groups WHERE steam_id = ?2 AND collection = 0) < ?5`,
    )
    .bind(id, steamId, name, now, LIMITS.groups, parent)
    .run();
  return meta.changes ? id : null;
}

/** Puts the groups in the order of these IDs. */
export async function orderGroups(db: D1Database, table: "groups" | "dynamic_groups" | "areas", steamId: string, ids: string[]) {
  await db
    .prepare(
      `UPDATE ${table} SET position = (SELECT key FROM json_each(?2) WHERE value = ${table}.id)
       WHERE steam_id = ?1 AND id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(steamId, JSON.stringify(ids))
    .run();
}

/** Puts a group inside another one, or at the top level. */
export async function setParent(db: D1Database, id: string, parent: string | null) {
  await db.prepare("UPDATE groups SET parent_id = ?2 WHERE id = ?1").bind(id, parent).run();
}

export async function renameGroup(db: D1Database, id: string, name: string) {
  await db.prepare("UPDATE groups SET name = ?2 WHERE id = ?1").bind(id, name).run();
}

export async function setIcon(db: D1Database, id: string, icon: string | null) {
  await db.prepare("UPDATE groups SET icon = ?2 WHERE id = ?1").bind(id, icon).run();
}

export async function setShareSlug(db: D1Database, id: string, slug: string | null) {
  await db.prepare("UPDATE groups SET share_slug = ?2 WHERE id = ?1").bind(id, slug).run();
}

/** What the group holds moves up one level: to the group around it, or to the wishlist and the top level. */
export async function deleteGroup(db: D1Database, { id, parent }: Group) {
  await db.batch([
    db.prepare("DELETE FROM alerts WHERE group_id = ?1").bind(id),
    db.prepare("UPDATE groups SET parent_id = ?2 WHERE parent_id = ?1").bind(id, parent),
    ...(parent ? [db.prepare("UPDATE group_games SET group_id = ?2 WHERE group_id = ?1").bind(id, parent)] : []),
    db.prepare("DELETE FROM group_games WHERE group_id = ?1").bind(id),
    db.prepare("DELETE FROM groups WHERE id = ?1").bind(id),
  ]);
}

/** Moves games into a group. A game is in one group at a time, so it leaves the one it was in. The Collection stands apart from that. */
export async function moveToGroup(db: D1Database, steamId: string, id: string, appids: number[], now: number) {
  const list = JSON.stringify(appids);
  await db.batch([
    db
      .prepare(
        `DELETE FROM group_games WHERE appid IN (SELECT value FROM json_each(?3))
         AND group_id IN (SELECT id FROM groups WHERE steam_id = ?1 AND id <> ?2 AND collection = 0)`,
      )
      .bind(steamId, id, list),
    addGames(db, id, appids, now),
  ]);
}

/** Adds games to a group or the Collection, and leaves them wherever else they are. */
export const addGames = (db: D1Database, id: string, appids: number[], now: number) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO group_games (group_id, appid, added_at)
       SELECT ?1, value, ?3 FROM json_each(?2)`,
    )
    .bind(id, JSON.stringify(appids), now);

export async function removeFromGroup(db: D1Database, id: string, appids: number[]) {
  await db
    .prepare("DELETE FROM group_games WHERE group_id = ?1 AND appid IN (SELECT value FROM json_each(?2))")
    .bind(id, JSON.stringify(appids))
    .run();
}

export async function listDynamicGroups(db: D1Database, steamId: string): Promise<DynamicGroup[]> {
  const { results } = await db
    .prepare("SELECT id, name, query FROM dynamic_groups WHERE steam_id = ?1 ORDER BY position, created_at, id")
    .bind(steamId)
    .all<DynamicGroup>();
  return results;
}

/** Returns null when the limit has been reached. */
export async function createDynamicGroup(db: D1Database, steamId: string, name: string, query: string, now: number): Promise<DynamicGroup | null> {
  const id = crypto.randomUUID();
  const { meta } = await db
    .prepare(
      `INSERT INTO dynamic_groups (id, steam_id, name, query, created_at, position)
       SELECT ?1, ?2, ?3, ?4, ?5, (SELECT COALESCE(MAX(position), -1) + 1 FROM dynamic_groups WHERE steam_id = ?2)
       WHERE (SELECT COUNT(*) FROM dynamic_groups WHERE steam_id = ?2) < ?6`,
    )
    .bind(id, steamId, name, query, now, LIMITS.dynamicGroups)
    .run();
  return meta.changes ? { id, name, query } : null;
}

/** Changes the parts that are not null. Returns null when the user has no such dynamic group. */
export async function updateDynamicGroup(db: D1Database, steamId: string, id: string, name: string | null, query: string | null) {
  return db
    .prepare(
      `UPDATE dynamic_groups SET name = COALESCE(?3, name), query = COALESCE(?4, query)
       WHERE steam_id = ?1 AND id = ?2 RETURNING id, name, query`,
    )
    .bind(steamId, id, name, query)
    .first<DynamicGroup>();
}

export async function deleteDynamicGroup(db: D1Database, steamId: string, id: string): Promise<boolean> {
  const { meta } = await db.prepare("DELETE FROM dynamic_groups WHERE steam_id = ?1 AND id = ?2").bind(steamId, id).run();
  return meta.changes > 0;
}

/** Stands in for a game, so that a tag which was made by itself exists before any game has it. */
const NO_GAME = 0;

export async function listLabels(db: D1Database, steamId: string): Promise<Labels> {
  const { results } = await db
    .prepare(
      `SELECT label, json_group_array(appid) FILTER (WHERE appid <> ${NO_GAME}) AS appids FROM labels WHERE steam_id = ?1 GROUP BY label ORDER BY label`,
    )
    .bind(steamId)
    .all<{ label: string; appids: string }>();
  return Object.fromEntries(results.map((r) => [r.label, JSON.parse(r.appids) as number[]]));
}

/** Without games, this makes a tag that waits for some. */
export async function addLabel(db: D1Database, steamId: string, label: string, appids: number[]) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO labels (steam_id, label, appid)
       SELECT ?1, COALESCE((SELECT label FROM labels WHERE steam_id = ?1 AND label = ?2 LIMIT 1), ?2), value
       FROM json_each(?3)`,
    )
    .bind(steamId, label, JSON.stringify(appids.length ? appids : [NO_GAME]))
    .run();
}

export async function removeLabel(db: D1Database, steamId: string, label: string, appids: number[]) {
  await db
    .prepare(
      `DELETE FROM labels WHERE steam_id = ?1 AND label = ?2
       AND appid IN (SELECT value FROM json_each(?3))`,
    )
    .bind(steamId, label, JSON.stringify(appids))
    .run();
}

/** Takes a tag away from every game. */
export async function deleteLabel(db: D1Database, steamId: string, label: string) {
  await db.prepare("DELETE FROM labels WHERE steam_id = ?1 AND label = ?2").bind(steamId, label).run();
}

/** Renames a tag. When the new name is in use, that tag takes the games in. */
export async function renameLabel(db: D1Database, steamId: string, label: string, name: string) {
  // The table takes both names for the same one here, so nothing can collide.
  if (sameName(label, name)) {
    await db.prepare("UPDATE labels SET label = ?3 WHERE steam_id = ?1 AND label = ?2").bind(steamId, label, name).run();
    return;
  }
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO labels (steam_id, label, appid)
         SELECT steam_id, COALESCE((SELECT label FROM labels WHERE steam_id = ?1 AND label = ?3 LIMIT 1), ?3), appid
         FROM labels WHERE steam_id = ?1 AND label = ?2`,
      )
      .bind(steamId, label, name),
    db.prepare("DELETE FROM labels WHERE steam_id = ?1 AND label = ?2").bind(steamId, label),
  ]);
}
