import { FIRST_AREAS, isLowEnough } from "../shared/intentions";
import { LIMITS, type Area, type AreaGame, type AreaKind, type Ask, type AskAnswer, type Asks } from "../shared/types";

// Areas -------------------------------------------------------------------------------------------

interface AreaRow {
  id: string;
  title: string;
  kind: AreaKind;
  percent: number | null;
  games: string;
}

const AREA_COLUMNS = `a.id, a.title, a.kind, a.percent,
  (SELECT json_group_array(json_object('appid', appid, 'at', added_at, 'price', price, 'target', target)) FROM
    (SELECT * FROM area_games WHERE area_id = a.id ORDER BY added_at, appid)) AS games`;

const toArea = (row: AreaRow): Area => ({ ...row, games: JSON.parse(row.games) as AreaGame[] });

/** The person's areas. The first ones are made on the first visit. */
export async function listAreas(db: D1Database, steamId: string, now: number): Promise<Area[]> {
  const { meta } = await db.prepare("UPDATE users SET areas_made = 1 WHERE steam_id = ?1 AND areas_made = 0").bind(steamId).run();
  if (meta.changes) {
    await db.batch(
      FIRST_AREAS.map(({ title, kind }, position) =>
        db
          .prepare("INSERT INTO areas (id, steam_id, title, kind, position, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
          .bind(crypto.randomUUID(), steamId, title, kind, position, now),
      ),
    );
  }
  const { results } = await db
    .prepare(`SELECT ${AREA_COLUMNS} FROM areas a WHERE a.steam_id = ?1 ORDER BY a.position, a.created_at, a.id`)
    .bind(steamId)
    .all<AreaRow>();
  return results.map(toArea);
}

export async function getArea(db: D1Database, steamId: string, id: string): Promise<Area | null> {
  const row = await db.prepare(`SELECT ${AREA_COLUMNS} FROM areas a WHERE a.steam_id = ?1 AND a.id = ?2`).bind(steamId, id).first<AreaRow>();
  return row && toArea(row);
}

/** Returns null when the limit has been reached. */
export async function createArea(db: D1Database, steamId: string, title: string, kind: AreaKind, percent: number | null, now: number): Promise<Area | null> {
  const id = crypto.randomUUID();
  const { meta } = await db
    .prepare(
      `INSERT INTO areas (id, steam_id, title, kind, percent, created_at, position)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, (SELECT COALESCE(MAX(position), -1) + 1 FROM areas WHERE steam_id = ?2)
       WHERE (SELECT COUNT(*) FROM areas WHERE steam_id = ?2) < ?7`,
    )
    .bind(id, steamId, title, kind, percent, now, LIMITS.areas)
    .run();
  return meta.changes ? { id, title, kind, percent, games: [] } : null;
}

export async function updateArea(db: D1Database, { id, title, kind, percent }: Omit<Area, "games">) {
  await db.prepare("UPDATE areas SET title = ?2, kind = ?3, percent = ?4 WHERE id = ?1").bind(id, title, kind, percent).run();
  await startFresh(db, id);
}

/** The games of the area no longer have an intention. Their groups and tags stay as they are. */
export async function deleteArea(db: D1Database, id: string) {
  await db.batch([db.prepare("DELETE FROM area_games WHERE area_id = ?1").bind(id), db.prepare("DELETE FROM areas WHERE id = ?1").bind(id)]);
}

/** Places games in an area. A game that comes from another one keeps the price that was chosen for it. Returns false when there are too many. */
export async function placeGames(db: D1Database, steamId: string, area: string, country: string, appids: number[], now: number): Promise<boolean> {
  const list = JSON.stringify(appids);
  const { meta } = await db
    .prepare(
      `INSERT INTO area_games (steam_id, appid, area_id, added_at, country, price)
       SELECT ?1, j.value, ?2, ?5, ?4, (SELECT price FROM price_points WHERE appid = j.value AND country = ?4 ORDER BY ts DESC LIMIT 1)
       FROM json_each(?3) j
       WHERE (SELECT COUNT(*) FROM area_games WHERE steam_id = ?1 AND appid NOT IN (SELECT value FROM json_each(?3))) + json_array_length(?3) <= ?6
       ON CONFLICT (steam_id, appid) DO UPDATE SET area_id = excluded.area_id, added_at = excluded.added_at, price = excluded.price,
         target = iif(country = excluded.country, target, NULL), country = excluded.country
       WHERE area_id <> excluded.area_id`,
    )
    .bind(steamId, area, list, country, now, LIMITS.areaGames)
    .run();
  if (!meta.changes) {
    const known = await db.prepare("SELECT COUNT(*) AS n FROM area_games WHERE area_id = ?1 AND appid IN (SELECT value FROM json_each(?2))").bind(area, list).first<{ n: number }>();
    if (known!.n < appids.length) return false;
  }
  await startFresh(db, area);
  return true;
}

export async function removeGames(db: D1Database, steamId: string, appids: number[]) {
  await db.prepare("DELETE FROM area_games WHERE steam_id = ?1 AND appid IN (SELECT value FROM json_each(?2))").bind(steamId, JSON.stringify(appids)).run();
}

/** Sets the price that is waited for. Null returns to the rule of the area. */
export async function setTarget(db: D1Database, steamId: string, appid: number, target: number | null): Promise<boolean> {
  const row = await db
    .prepare("UPDATE area_games SET target = ?3 WHERE steam_id = ?1 AND appid = ?2 RETURNING area_id")
    .bind(steamId, appid, target)
    .first<{ area_id: string }>();
  if (row) await startFresh(db, row.area_id);
  return row !== null;
}

/** Sets the prices that several games wait for, as pairs of a game and its price. Games without an intention are left alone. */
export async function setTargets(db: D1Database, steamId: string, targets: [appid: number, target: number][]) {
  const { results } = await db
    .prepare(
      `UPDATE area_games SET target = (SELECT value ->> 1 FROM json_each(?2) WHERE value ->> 0 = area_games.appid)
       WHERE steam_id = ?1 AND appid IN (SELECT value ->> 0 FROM json_each(?2)) RETURNING area_id`,
    )
    .bind(steamId, JSON.stringify(targets))
    .all<{ area_id: string }>();
  for (const area of new Set(results.map((r) => r.area_id))) await startFresh(db, area);
}

/**
 * Treats prices that are low enough right now as known. Called after a change by the person, who is looking
 * at the prices at that moment and needs no message about them.
 */
async function startFresh(db: D1Database, area: string) {
  const { results } = await db
    .prepare(
      `SELECT g.steam_id, g.appid, g.price, g.target, a.percent, a.kind,
              (SELECT json_object('final', p.price, 'discount', p.discount) FROM price_points p
               WHERE p.appid = g.appid AND p.country = g.country ORDER BY p.ts DESC LIMIT 1) AS now
       FROM area_games g JOIN areas a ON a.id = g.area_id WHERE a.id = ?1 AND a.kind = 'price'`,
    )
    .bind(area)
    .all<{ steam_id: string; appid: number; price: number | null; target: number | null; percent: number | null; now: string | null }>();
  if (results.length === 0) return;
  const known = results.map((row) => {
    const price = row.now ? (JSON.parse(row.now) as { final: number; discount: number }) : null;
    return { a: row.appid, r: price && isLowEnough(price, row, row.percent) ? price.final : null };
  });
  await db
    .prepare(
      `UPDATE area_games SET reported = (SELECT value ->> 'r' FROM json_each(?2) WHERE value ->> 'a' = area_games.appid)
       WHERE area_id = ?1`,
    )
    .bind(area, JSON.stringify(known))
    .run();
}

// Questions to friends ----------------------------------------------------------------------------

export async function listAsks(db: D1Database, steamId: string): Promise<Asks> {
  const list = (mine: "from_id" | "to_id", other: "from_id" | "to_id") =>
    db
      .prepare(
        `SELECT a.appid, u.public_id AS friend, a.note, a.created_at AS at, a.answer
         FROM asks a JOIN users u ON u.steam_id = a.${other} WHERE a.${mine} = ?1 ORDER BY a.created_at DESC, a.appid`,
      )
      .bind(steamId)
      .all<Ask>();
  const [received, sent] = await Promise.all([list("to_id", "from_id"), list("from_id", "to_id")]);
  return { received: received.results, sent: sent.results };
}

/**
 * Asks every friend named about every game. People who are not friends are skipped. Asking again takes the new
 * note and waits for a new answer. Returns the Steam IDs of the friends who were asked.
 */
export async function ask(db: D1Database, steamId: string, friends: string[], appids: number[], note: string, now: number): Promise<string[]> {
  const { results } = await db
    .prepare(
      `INSERT INTO asks (from_id, to_id, appid, note, created_at)
       SELECT ?1, f.friend_id, g.value, ?4, ?5
       FROM friendships f JOIN users u ON u.steam_id = f.friend_id JOIN json_each(?3) g
       WHERE f.steam_id = ?1 AND u.public_id IN (SELECT value FROM json_each(?2))
         AND (SELECT COUNT(*) FROM asks a WHERE a.to_id = f.friend_id AND a.from_id = ?1) + ?6 <= ?7
       ON CONFLICT DO UPDATE SET note = excluded.note, created_at = excluded.created_at, answer = NULL, answered_at = NULL
       RETURNING to_id`,
    )
    .bind(steamId, JSON.stringify(friends), JSON.stringify(appids), note, now, appids.length, LIMITS.asksPerFriend)
    .all<{ to_id: string }>();
  return [...new Set(results.map((r) => r.to_id))];
}

export async function withdrawAsk(db: D1Database, steamId: string, friend: string, appid: number) {
  await db
    .prepare("DELETE FROM asks WHERE from_id = ?1 AND appid = ?3 AND to_id = (SELECT steam_id FROM users WHERE public_id = ?2)")
    .bind(steamId, friend, appid)
    .run();
}

/** Returns the Steam ID of the person who asked, or null without such a question or when the answer is the same as before. */
export async function answerAsk(db: D1Database, steamId: string, friend: string, appid: number, answer: AskAnswer, now: number): Promise<string | null> {
  const row = await db
    .prepare(
      `UPDATE asks SET answer = ?4, answered_at = ?5
       WHERE to_id = ?1 AND appid = ?3 AND from_id = (SELECT steam_id FROM users WHERE public_id = ?2) AND answer IS NOT ?4
       RETURNING from_id`,
    )
    .bind(steamId, friend, appid, answer, now)
    .first<{ from_id: string }>();
  return row?.from_id ?? null;
}
