import type { Game, PriceSince } from "../shared/types";
import { itadKey, type Env } from "./env";
import { fetchGames } from "./steam";

const ITAD = "https://api.isthereanydeal.com";
const ITAD_STEAM_SHOP = 61;
const DAY = 86_400;

interface Point {
  appid: number;
  ts: number;
  price: number;
  regular: number;
  discount: number;
}

/** Marks games as checked and stores a price only when it differs from the last known one. */
export async function recordPrices(db: D1Database, games: Game[], country: string, now: number) {
  const priced = games.filter((g) => g.price && !g.isFree);
  if (priced.length === 0) return;
  const rows = priced.map((g) => ({
    a: g.appid,
    p: g.price!.final,
    r: g.price!.regular,
    d: g.price!.discount,
  }));
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO price_points (appid, country, ts, price, regular, discount)
         SELECT j.value ->> 'a', ?2, ?3, j.value ->> 'p', j.value ->> 'r', j.value ->> 'd'
         FROM json_each(?1) j
         WHERE NOT EXISTS (
           SELECT 1 FROM price_points last
           WHERE last.appid = j.value ->> 'a' AND last.country = ?2
             AND last.price = j.value ->> 'p' AND last.regular = j.value ->> 'r'
             AND last.ts = (SELECT MAX(ts) FROM price_points
                            WHERE appid = j.value ->> 'a' AND country = ?2)
         )`,
      )
      .bind(JSON.stringify(rows), country, now),
    markChecked(db, priced.map((g) => g.appid), country, now),
  ]);
}

function markChecked(db: D1Database, appids: number[], country: string, now: number) {
  return db
    .prepare(
      `INSERT INTO tracked_games (appid, country, checked_at)
       SELECT value, ?2, ?3 FROM json_each(?1) WHERE true
       ON CONFLICT (appid, country) DO UPDATE SET checked_at = excluded.checked_at`,
    )
    .bind(JSON.stringify(appids), country, now);
}

/**
 * Lowest price in effect at any time since a date. The last price set before the date counts,
 * because it was still the price on that date.
 */
export async function lowestSince(
  db: D1Database,
  appids: number[],
  country: string,
  since: number,
): Promise<Record<number, PriceSince>> {
  const { results } = await db
    .prepare(
      `SELECT p.appid, MIN(p.price) AS low, p.ts,
              (SELECT MIN(ts) FROM price_points WHERE appid = p.appid AND country = ?2) AS known
       FROM json_each(?1) ids
       JOIN price_points p ON p.appid = ids.value AND p.country = ?2
       WHERE p.ts >= COALESCE(
         (SELECT MAX(ts) FROM price_points WHERE appid = ids.value AND country = ?2 AND ts <= ?3), 0)
       GROUP BY p.appid`,
    )
    .bind(JSON.stringify(appids), country, since)
    .all<{ appid: number; low: number; ts: number; known: number }>();
  return Object.fromEntries(
    results.map((r) => [r.appid, { low: r.low, at: Math.max(r.ts, since), knownFrom: r.known }]),
  );
}

/** Games in the list whose past prices have not been imported yet. */
export async function notImported(db: D1Database, appids: number[], country: string) {
  const { results } = await db
    .prepare(
      `SELECT t.appid FROM json_each(?1) ids
       JOIN tracked_games t ON t.appid = ids.value AND t.country = ?2
       WHERE t.imported_at IS NULL`,
    )
    .bind(JSON.stringify(appids), country)
    .all<{ appid: number }>();
  return results.map((r) => r.appid);
}

/** Imports up to a few years of Steam prices from IsThereAnyDeal for a small set of games. */
export async function importHistory(env: Env, appids: number[], country: string, now: number) {
  const key = itadKey(env);
  if (!key) return;
  const headers = { "ITAD-API-Key": key, "Content-Type": "application/json" };
  const lookup = await fetch(`${ITAD}/lookup/id/shop/${ITAD_STEAM_SHOP}/v1`, {
    method: "POST",
    headers,
    body: JSON.stringify(appids.map((id) => `app/${id}`)),
    signal: AbortSignal.timeout(15_000),
  });
  if (!lookup.ok) throw new Error(`IsThereAnyDeal lookup answered ${lookup.status}`);
  const ids = (await lookup.json()) as Record<string, string | null>;

  const since = new Date((now - 5 * 365 * DAY) * 1000).toISOString().slice(0, 19) + "Z";
  const done: number[] = [];
  const points: Point[] = [];
  await Promise.all(
    appids.map(async (appid) => {
      const id = ids[`app/${appid}`];
      if (id) {
        const query = new URLSearchParams({ id, country, shops: String(ITAD_STEAM_SHOP), since });
        const res = await fetch(`${ITAD}/games/history/v2?${query}`, {
          headers,
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) return; // Left unmarked, so a later request tries again.
        points.push(...toPoints(appid, (await res.json()) as ItadEntry[]));
      }
      done.push(appid);
    }),
  );
  await env.DB.batch([
    env.DB
      .prepare(
        `INSERT OR IGNORE INTO price_points (appid, country, ts, price, regular, discount)
         SELECT value ->> 'appid', ?2, value ->> 'ts', value ->> 'price', value ->> 'regular', value ->> 'discount'
         FROM json_each(?1)`,
      )
      .bind(JSON.stringify(points), country),
    env.DB
      .prepare(
        `UPDATE tracked_games SET imported_at = ?3
         WHERE country = ?2 AND appid IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(done), country, now),
  ]);
}

interface ItadEntry {
  timestamp: string;
  deal: { price: { amountInt: number }; regular: { amountInt: number }; cut: number } | null;
}

function toPoints(appid: number, entries: ItadEntry[]): Point[] {
  return entries.flatMap((e) =>
    e.deal
      ? {
          appid,
          ts: Math.floor(Date.parse(e.timestamp) / 1000),
          price: e.deal.price.amountInt,
          regular: e.deal.regular.amountInt,
          discount: e.deal.cut,
        }
      : [],
  );
}

/** Scheduled job: re-checks the games that have waited longest, one country per run. */
export async function refreshTracked(db: D1Database, now: number) {
  const next = await db
    .prepare("SELECT country FROM tracked_games WHERE checked_at < ?1 ORDER BY checked_at LIMIT 1")
    .bind(now - 20 * 3600)
    .first<{ country: string }>();
  if (!next) return;
  const { results } = await db
    .prepare(
      `SELECT appid FROM tracked_games WHERE country = ?1 AND checked_at < ?2
       ORDER BY checked_at LIMIT 100`,
    )
    .bind(next.country, now - 20 * 3600)
    .all<{ appid: number }>();
  const appids = results.map((r) => r.appid);
  const games = await fetchGames(appids, next.country, true);
  await recordPrices(db, games, next.country, now);
  // Games no longer for sale return no price; mark them so they do not block the queue.
  await markChecked(db, appids, next.country, now).run();
}
