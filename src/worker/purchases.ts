import { LIMITS, PURCHASE_SECOND_LOOK, type Game, type Purchase, type PurchaseGame } from "../shared/types";

const HOUR = 3600;
const DAY = 24 * HOUR;
/** Games that Steam gives no sign about are asked about for this long. */
const ASK = 30 * DAY;

/** What Steam shows about a person's games at the moment. */
export interface Evidence {
  /** Empty for a private wishlist too, so an empty one proves nothing. */
  wishlist: ReadonlySet<number>;
  /** The games in the person's library, or null when Steam does not show it. */
  owned: ReadonlySet<number> | null;
}

/** Remembers the prices of games that are about to be bought. Returns null when none of them has a price. */
export async function startPurchase(db: D1Database, steamId: string, country: string, name: string, games: Game[], { wishlist, owned }: Evidence, now: number): Promise<string | null> {
  const before = await db
    .prepare("SELECT DISTINCT appid FROM purchase_games WHERE state = 'bought' AND purchase_id IN (SELECT id FROM purchases WHERE steam_id = ?1)")
    .bind(steamId)
    .all<{ appid: number }>();
  const had = new Set(before.results.map((g) => g.appid));
  // A game that was bought already cannot be bought again, so it must not be counted twice.
  const list = games.filter((g) => g.price && !g.isFree && !owned?.has(g.appid) && (!had.has(g.appid) || wishlist.has(g.appid)));
  if (list.length === 0) return null;
  const id = crypto.randomUUID();
  const rows = list.map((g) => ({ a: g.appid, n: g.name, p: g.price!.final, r: Math.max(g.price!.regular, g.price!.final), t: g.price!.text, d: Number(g.isDlc), w: Number(wishlist.has(g.appid)) }));
  await db.batch([
    // A game waits in one purchase only, or it would be counted twice.
    db
      .prepare(
        `DELETE FROM purchase_games WHERE state IN ('waiting', 'skipped') AND appid IN (SELECT value ->> 'a' FROM json_each(?2))
         AND purchase_id IN (SELECT id FROM purchases WHERE steam_id = ?1)`,
      )
      .bind(steamId, JSON.stringify(rows)),
    db.prepare("INSERT INTO purchases (id, steam_id, name, country, started_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, steamId, name, country, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO purchase_games (purchase_id, appid, name, price, regular, price_text, is_dlc, wished)
         SELECT ?1, value ->> 'a', value ->> 'n', value ->> 'p', value ->> 'r', value ->> 't', value ->> 'd', value ->> 'w' FROM json_each(?2)`,
      )
      .bind(id, JSON.stringify(rows)),
    removeEmpty(db, steamId),
    // Beyond the limit the oldest purchases go.
    db
      .prepare("DELETE FROM purchases WHERE steam_id = ?1 AND id NOT IN (SELECT id FROM purchases WHERE steam_id = ?1 ORDER BY started_at DESC, id LIMIT ?2)")
      .bind(steamId, LIMITS.purchases),
  ]);
  return id;
}

const removeEmpty = (db: D1Database, steamId: string) =>
  db.prepare("DELETE FROM purchases WHERE steam_id = ?1 AND NOT EXISTS (SELECT 1 FROM purchase_games WHERE purchase_id = purchases.id)").bind(steamId);

/** Notes which games were put in the cart. The others no longer wait, but return if they are added later. */
export async function setAdded(db: D1Database, steamId: string, id: string, appids: number[]): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `UPDATE purchase_games SET state = iif(appid IN (SELECT value FROM json_each(?3)), 'waiting', 'skipped')
       WHERE purchase_id = (SELECT id FROM purchases WHERE id = ?2 AND steam_id = ?1) AND state IN ('waiting', 'skipped')`,
    )
    .bind(steamId, id, JSON.stringify(appids))
    .run();
  return meta.changes > 0;
}

/** Hours after which a game that is still on the wishlist counts as not bought. */
export async function waitOf(db: D1Database, steamId: string): Promise<number> {
  const row = await db.prepare("SELECT purchase_wait AS hours FROM users WHERE steam_id = ?1").bind(steamId).first<{ hours: number }>();
  return row?.hours ?? 1;
}

export async function setWait(db: D1Database, steamId: string, hours: number) {
  await db.prepare("UPDATE users SET purchase_wait = ?2 WHERE steam_id = ?1").bind(steamId, hours).run();
}

/**
 * Games without a final answer. Someone may leave a filled cart for a day, so a game that counted as not bought
 * because it was still wished for gets a second look. Needs the purchase as p, its game as g, and the time as ?2.
 */
const UNDECIDED = `(g.state = 'waiting' OR (g.state = 'missed' AND g.decided_by = 'wishlist' AND p.started_at > ?2 - ${PURCHASE_SECOND_LOOK}))`;

export async function isWaiting(db: D1Database, steamId: string, now: number): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS yes FROM purchases p JOIN purchase_games g ON g.purchase_id = p.id WHERE p.steam_id = ?1 AND ${UNDECIDED} LIMIT 1`)
    .bind(steamId, now)
    .first();
  return row !== null;
}

/**
 * Decides which games were bought. A game in the library was. Without a view of the library, and for
 * add-ons, which the library may leave out, a game counts as bought as soon as it has left the wishlist.
 * One that stays there proves nothing at first, because the cart may be paid later. It counts as not bought
 * after the time that the person has chosen.
 */
export async function settlePurchases(db: D1Database, steamId: string, { wishlist, owned }: Evidence, now: number) {
  const wait = (await waitOf(db, steamId)) * HOUR;
  const waiting = "state = 'waiting' AND purchase_id IN (SELECT id FROM purchases WHERE steam_id = ?1)";
  const undecided = `(purchase_id, appid) IN (SELECT g.purchase_id, g.appid FROM purchases p JOIN purchase_games g ON g.purchase_id = p.id WHERE p.steam_id = ?1 AND ${UNDECIDED})`;
  const olderThan = "purchase_id IN (SELECT id FROM purchases WHERE steam_id = ?1 AND started_at < ?3)";
  const wished = JSON.stringify([...wishlist]);
  const steps = [];
  if (owned) {
    steps.push(
      db
        .prepare(`UPDATE purchase_games SET state = 'bought', decided_by = 'library', decided_at = ?2 WHERE ${undecided} AND appid IN (SELECT value FROM json_each(?3))`)
        .bind(steamId, now, JSON.stringify([...owned])),
    );
  }
  if (wishlist.size > 0) {
    steps.push(
      db
        .prepare(
          `UPDATE purchase_games SET state = 'bought', decided_by = 'wishlist', decided_at = ?2
           WHERE ${undecided} AND wished = 1 AND (is_dlc = 1 OR ?4) AND appid NOT IN (SELECT value FROM json_each(?3))`,
        )
        .bind(steamId, now, wished, owned ? 0 : 1),
      db
        .prepare(`UPDATE purchase_games SET state = 'missed', decided_by = 'wishlist', decided_at = ?4 WHERE ${waiting} AND ${olderThan} AND appid IN (SELECT value FROM json_each(?2))`)
        .bind(steamId, wished, now - wait, now),
    );
  }
  steps.push(
    db
      .prepare(`UPDATE purchase_games SET state = 'missed', decided_at = ?2 WHERE ${waiting} AND ${olderThan}`)
      .bind(steamId, now, now - ASK),
  );
  await db.batch(steps);
}

/** The person's own word stands above every sign from Steam. */
export async function decide(db: D1Database, steamId: string, id: string, appid: number, bought: boolean, now: number): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `UPDATE purchase_games SET state = ?4, decided_by = 'person', decided_at = ?5
       WHERE appid = ?3 AND purchase_id = (SELECT id FROM purchases WHERE id = ?2 AND steam_id = ?1)`,
    )
    .bind(steamId, id, appid, bought ? "bought" : "missed", now)
    .run();
  return meta.changes > 0;
}

export async function listPurchases(db: D1Database, steamId: string): Promise<Purchase[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.name, p.country, p.started_at AS at,
              json_group_array(json_object('appid', g.appid, 'name', g.name, 'price', g.price, 'regular', g.regular, 'text', g.price_text,
                                           'state', g.state, 'by', g.decided_by, 'decided', g.decided_at, 'wished', json(iif(g.wished, 'true', 'false')))) AS games
       FROM purchases p JOIN purchase_games g ON g.purchase_id = p.id AND g.state <> 'skipped'
       WHERE p.steam_id = ?1 GROUP BY p.id ORDER BY p.started_at DESC, p.id`,
    )
    .bind(steamId)
    .all<Omit<Purchase, "games"> & { games: string }>();
  return results.map((p) => ({ ...p, games: JSON.parse(p.games) as PurchaseGame[] }));
}

export async function deletePurchase(db: D1Database, steamId: string, id: string): Promise<boolean> {
  const mine = "(SELECT id FROM purchases WHERE id = ?2 AND steam_id = ?1)";
  const [, done] = await db.batch([
    db.prepare(`DELETE FROM purchase_games WHERE purchase_id = ${mine}`).bind(steamId, id),
    db.prepare("DELETE FROM purchases WHERE steam_id = ?1 AND id = ?2").bind(steamId, id),
  ]);
  return done!.meta.changes > 0;
}
