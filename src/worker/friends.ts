import {
  LIMITS,
  type Friend,
  type MyProfile,
  type Profile,
  type ProfileColor,
  type ProfilePicture,
  type Received,
  type Reply,
  type Sent,
} from "../shared/types";
import type { SteamPerson } from "./steam";

/** An address nobody can guess. */
const newCode = () => crypto.randomUUID().replaceAll("-", "");

interface ProfileRow {
  public_id: string;
  name: string;
  about: string;
  picture: ProfilePicture;
  steam_image: string | null;
  color: ProfileColor;
  favorites: string;
}

const PROFILE = "u.public_id, u.name, u.about, u.picture, u.steam_image, u.color, u.favorites";

/** What other people may see. The Steam picture's address is included only while it is in use. */
function toProfile(row: ProfileRow): Profile {
  return {
    id: row.public_id,
    name: row.name,
    about: row.about,
    picture: row.picture,
    image: row.picture === "steam" ? row.steam_image : null,
    color: row.color,
    favorites: JSON.parse(row.favorites) as number[],
  };
}

// Profiles --------------------------------------------------------------------------------------

/** Returns null until the profile is set up, which happens on the first visit after sign-in. */
export async function myProfile(db: D1Database, steamId: string): Promise<MyProfile | null> {
  const row = await db
    .prepare(`SELECT ${PROFILE} FROM users u WHERE u.steam_id = ?1 AND u.public_id IS NOT NULL`)
    .bind(steamId)
    .first<ProfileRow>();
  return row && { ...toProfile(row), steamImage: row.steam_image };
}

/** Starts a profile with the name and picture used on Steam. */
export async function createProfile(db: D1Database, steamId: string, person: SteamPerson | null) {
  await db
    .prepare(
      `UPDATE users SET public_id = ?2, invite_code = ?3, name = ?4, steam_image = ?5
       WHERE steam_id = ?1 AND public_id IS NULL`,
    )
    .bind(steamId, newCode(), newCode(), person?.name.slice(0, LIMITS.playerName) || "New player", person?.image ?? null)
    .run();
}

export async function updateSteamImage(db: D1Database, steamId: string, image: string | null) {
  await db.prepare("UPDATE users SET steam_image = ?2 WHERE steam_id = ?1").bind(steamId, image).run();
}

export type ProfileChange = Pick<Profile, "name" | "about" | "picture" | "color" | "favorites">;

export async function updateProfile(db: D1Database, steamId: string, p: ProfileChange) {
  await db
    .prepare("UPDATE users SET name = ?2, about = ?3, picture = ?4, color = ?5, favorites = ?6 WHERE steam_id = ?1")
    .bind(steamId, p.name, p.about, p.picture, p.color, JSON.stringify(p.favorites))
    .run();
}

// Invitations -----------------------------------------------------------------------------------

export async function inviteCode(db: D1Database, steamId: string): Promise<string> {
  const row = await db
    .prepare("SELECT invite_code FROM users WHERE steam_id = ?1")
    .bind(steamId)
    .first<{ invite_code: string }>();
  return row!.invite_code;
}

const renewInvite = (db: D1Database, steamId: string) =>
  db.prepare("UPDATE users SET invite_code = ?2 WHERE steam_id = ?1").bind(steamId, newCode());

/** Replaces the invitation link, so the earlier one stops working. */
export async function newInvite(db: D1Database, steamId: string): Promise<string> {
  await renewInvite(db, steamId).run();
  return inviteCode(db, steamId);
}

export async function findInvite(db: D1Database, code: string) {
  const row = await db
    .prepare(`SELECT ${PROFILE}, u.steam_id FROM users u WHERE u.invite_code = ?1`)
    .bind(code)
    .first<ProfileRow & { steam_id: string }>();
  return row && { steamId: row.steam_id, profile: toProfile(row) };
}

// Friends ---------------------------------------------------------------------------------------

export async function listFriends(db: D1Database, steamId: string): Promise<Friend[]> {
  const { results } = await db
    .prepare(
      `SELECT ${PROFILE}, f.created_at FROM friendships f JOIN users u ON u.steam_id = f.friend_id
       WHERE f.steam_id = ?1 ORDER BY u.name COLLATE NOCASE, u.public_id`,
    )
    .bind(steamId)
    .all<ProfileRow & { created_at: number }>();
  return results.map((row) => ({ ...toProfile(row), since: row.created_at }));
}

/** Connects two people. Returns false when either already has the highest number of friends. */
export async function addFriend(db: D1Database, a: string, b: string, now: number): Promise<boolean> {
  const { results } = await db
    .prepare("SELECT steam_id, friend_id FROM friendships WHERE steam_id IN (?1, ?2)")
    .bind(a, b)
    .all<{ steam_id: string; friend_id: string }>();
  if (results.some((r) => r.steam_id === a && r.friend_id === b)) return true;
  const count = (id: string) => results.filter((r) => r.steam_id === id).length;
  if (Math.max(count(a), count(b)) >= LIMITS.friends) return false;
  await db
    .prepare("INSERT OR IGNORE INTO friendships (steam_id, friend_id, created_at) VALUES (?1, ?2, ?3), (?2, ?1, ?3)")
    .bind(a, b, now)
    .run();
  return true;
}

/**
 * Ends a friendship and removes the recommendations and questions between the two people. The remover's invitation
 * link is replaced as well, because the removed person could otherwise use it to return.
 */
export async function removeFriend(db: D1Database, steamId: string, publicId: string): Promise<boolean> {
  const friend = await db
    .prepare(
      `SELECT u.steam_id FROM friendships f JOIN users u ON u.steam_id = f.friend_id
       WHERE f.steam_id = ?1 AND u.public_id = ?2`,
    )
    .bind(steamId, publicId)
    .first<{ steam_id: string }>();
  if (!friend) return false;
  const between = (table: string, from: string, to: string) =>
    db
      .prepare(`DELETE FROM ${table} WHERE (${from} = ?1 AND ${to} = ?2) OR (${from} = ?2 AND ${to} = ?1)`)
      .bind(steamId, friend.steam_id);
  await db.batch([
    between("recommendations", "from_id", "to_id"),
    between("asks", "from_id", "to_id"),
    between("friendships", "steam_id", "friend_id"),
    renewInvite(db, steamId),
  ]);
  return true;
}

// Recommendations -------------------------------------------------------------------------------

export async function listReceived(db: D1Database, steamId: string): Promise<Received[]> {
  const { results } = await db
    .prepare(
      `SELECT r.appid, u.public_id AS "from", r.note, r.created_at AS at, r.seen, r.reply
       FROM recommendations r JOIN users u ON u.steam_id = r.from_id
       WHERE r.to_id = ?1 ORDER BY r.created_at DESC, r.appid`,
    )
    .bind(steamId)
    .all<Omit<Received, "isNew"> & { seen: number }>();
  return results.map(({ seen, ...r }) => ({ ...r, isNew: seen === 0 }));
}

export async function listSent(db: D1Database, steamId: string): Promise<Sent[]> {
  const { results } = await db
    .prepare(
      `SELECT r.appid, u.public_id AS "to", r.note, r.created_at AS at, r.reply
       FROM recommendations r JOIN users u ON u.steam_id = r.to_id
       WHERE r.from_id = ?1 ORDER BY r.created_at DESC, r.appid`,
    )
    .bind(steamId)
    .all<Sent>();
  return results;
}

/** Games with at least one recommendation that has not been looked at. */
export async function countNew(db: D1Database, steamId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(DISTINCT appid) AS n FROM recommendations WHERE to_id = ?1 AND seen = 0")
    .bind(steamId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * Recommends every game to every friend named. People who are not friends are skipped. A game that
 * was recommended before keeps its date, and takes the new note if there is one. A friend who has
 * already answered about a game, because someone else recommended it, is not asked again.
 */
export async function recommend(db: D1Database, steamId: string, friends: string[], appids: number[], note: string, now: number) {
  await db
    .prepare(
      `INSERT INTO recommendations (to_id, from_id, appid, note, created_at, reply)
       SELECT f.friend_id, ?1, g.value, ?4, ?5,
         (SELECT r.reply FROM recommendations r WHERE r.to_id = f.friend_id AND r.appid = g.value LIMIT 1)
       FROM friendships f JOIN users u ON u.steam_id = f.friend_id JOIN json_each(?3) g
       WHERE f.steam_id = ?1 AND u.public_id IN (SELECT value FROM json_each(?2))
         AND (SELECT COUNT(*) FROM recommendations r WHERE r.to_id = f.friend_id AND r.from_id = ?1) + ?6 <= ?7
       ON CONFLICT DO UPDATE SET note = excluded.note WHERE excluded.note <> ''`,
    )
    .bind(steamId, JSON.stringify(friends), JSON.stringify(appids), note, now, appids.length, LIMITS.recommendationsPerFriend)
    .run();
}

export async function withdraw(db: D1Database, steamId: string, friend: string, appid: number) {
  await db
    .prepare(
      `DELETE FROM recommendations WHERE from_id = ?1 AND appid = ?3
       AND to_id = (SELECT steam_id FROM users WHERE public_id = ?2)`,
    )
    .bind(steamId, friend, appid)
    .run();
}

/** One answer covers a game, however many friends recommended it. */
export async function setReply(db: D1Database, steamId: string, appid: number, reply: Reply | null) {
  await db
    .prepare("UPDATE recommendations SET reply = ?3, seen = 1 WHERE to_id = ?1 AND appid = ?2")
    .bind(steamId, appid, reply)
    .run();
}

export async function markSeen(db: D1Database, steamId: string) {
  await db.prepare("UPDATE recommendations SET seen = 1 WHERE to_id = ?1 AND seen = 0").bind(steamId).run();
}
