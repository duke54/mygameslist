import { formatLike } from "../shared/money";
import { LIMITS, type AlertConditions, type AlertInfo, type Game, type Notice, type PriceSince, type QuietHours } from "../shared/types";
import { pushKeys, type Env } from "./env";
import { lowestSince, recordPrices } from "./prices";
import { publicKey, sendPush, type Device, type PushMessage } from "./push";
import { fetchGames } from "./steam";

const HOUR = 3600;
const DAY = 24 * HOUR;
/** Shorter than the hour between two runs, so that a slightly early run still counts. */
const CHECK_EVERY = 45 * 60;
/** One message for each group per day. Slightly less than a day, so that the hour does not drift. */
const REPORT_EVERY = 23 * HOUR;
const KEEP_NOTICES = 90 * DAY;

/**
 * Work done in one run. Cloudflare's free plan allows 50 outside requests for each run.
 * With a paid plan these can be raised. Whatever does not fit waits for the next run.
 */
const RUN = { alerts: 50, steamRequests: 12, pushes: 30 };

// Deciding what to report -------------------------------------------------------------------------

/** Something true about a group now. The key tells whether it was already reported. */
interface Fact {
  key: string;
  text: string;
  /** Name of the game, when the text is about one game. */
  game?: string;
}

export function findFacts(alert: AlertConditions, games: Game[], lows: Record<number, PriceSince>, now: number): Fact[] {
  const priced = games.flatMap((g) => (g.price && !g.isFree ? { ...g, price: g.price } : []));
  const sales = priced.filter((g) => g.price.discount > 0);
  const facts: Fact[] = [];
  if (priced.length === 0) return facts;

  const money = (amount: number) => formatLike(priced[0]!.price.text, amount);
  const sum = priced.reduce((all, g) => all + g.price.final, 0);
  if (alert.maxTotal !== null && sum <= alert.maxTotal) {
    facts.push({ key: "total", text: `The total is ${money(alert.maxTotal)} or less.` });
  }
  if (alert.onSale !== null && sales.length >= (alert.onSale || priced.length)) {
    const all = sales.length === priced.length;
    facts.push({ key: "sale", text: all ? "Every game is on sale." : `${sales.length} of ${priced.length} games are on sale.` });
  }
  if (alert.lowSince !== null) {
    // The price is part of the key, so an even lower price is reported again.
    const low = sales.filter((g) => lows[g.appid] && g.price.final <= lows[g.appid]!.low);
    facts.push(...low.map((g) => ({ key: `low:${g.appid}:${g.price.final}`, text: "Lowest recorded price", game: g.name })));
  }
  if (alert.ending) {
    const ending = sales.filter((g) => g.price.discountEnds && g.price.discountEnds > now && g.price.discountEnds <= now + DAY);
    facts.push(...ending.map((g) => ({ key: `ending:${g.appid}:${g.price.discountEnds}`, text: "Sale ends within a day", game: g.name })));
  }
  return facts;
}

const NAMES_SHOWN = 3;

/** Facts as sentences. Games with the same news share one sentence. */
export function describe(facts: Fact[]): string {
  return [...new Set(facts.map((f) => f.text))]
    .map((text) => {
      const names = facts.flatMap((f) => (f.text === text && f.game ? f.game : []));
      if (names.length === 0) return text;
      const more = names.length - NAMES_SHOWN;
      return `${text}: ${names.slice(0, NAMES_SHOWN).join(", ")}${more > 0 ? ` and ${more} more` : ""}.`;
    })
    .join(" ");
}

/** The sentence with the total, for the title of a report. */
function headline(name: string, games: Game[]): string {
  const priced = games.filter((g) => g.price && !g.isFree);
  const sum = priced.reduce((all, g) => all + g.price!.final, 0);
  const count = `${priced.length} ${priced.length === 1 ? "game" : "games"}`;
  return `${name}: ${count} for ${formatLike(priced[0]!.price!.text, sum)}`;
}

export function isQuiet(quiet: QuietHours, now: number): boolean {
  if (!quiet.timeZone || quiet.from === quiet.to) return false;
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: quiet.timeZone }).format(now * 1000),
  );
  return quiet.from < quiet.to ? hour >= quiet.from && hour < quiet.to : hour >= quiet.from || hour < quiet.to;
}

// Checking ----------------------------------------------------------------------------------------

interface AlertRow {
  group_id: string;
  steam_id: string;
  name: string;
  country: string;
  max_total: number | null;
  on_sale: number | null;
  low_since: number | null;
  ending: number;
  reported: string;
  sent_at: number;
  quiet_from: number;
  quiet_to: number;
  time_zone: string | null;
  appids: string;
}

const ALERTS = `SELECT a.*, g.steam_id, g.name, u.quiet_from, u.quiet_to, u.time_zone,
    (SELECT json_group_array(appid) FROM group_games WHERE group_id = g.id) AS appids
  FROM alerts a JOIN groups g ON g.id = a.group_id JOIN users u ON u.steam_id = g.steam_id`;

const toAlert = (row: AlertRow): AlertConditions => ({
  maxTotal: row.max_total,
  onSale: row.on_sale,
  lowSince: row.low_since,
  ending: row.ending === 1,
});

/** Loads today's prices from Steam and keeps them in the price history. */
async function loadPrices(db: D1Database, appids: number[], country: string, now: number): Promise<Map<number, Game>> {
  const batches = Array.from({ length: Math.ceil(appids.length / LIMITS.gamesPerRequest) }, (_, i) =>
    appids.slice(i * LIMITS.gamesPerRequest, (i + 1) * LIMITS.gamesPerRequest),
  );
  const games = (await Promise.all(batches.map((ids) => fetchGames(ids, country, true)))).flat();
  await recordPrices(db, games, country, now);
  return new Map(games.map((g) => [g.appid, g]));
}

async function factsOf(db: D1Database, row: AlertRow, prices: Map<number, Game>, now: number) {
  const games = (JSON.parse(row.appids) as number[]).flatMap((id) => prices.get(id) ?? []);
  const lows = row.low_since === null ? {} : await lowestSince(db, games.map((g) => g.appid), row.country, row.low_since);
  return { games, facts: findFacts(toAlert(row), games, lows, now) };
}

/** Scheduled job: checks the alerts that have waited longest and reports what has become true. */
export async function checkAlerts(env: Env, now: number) {
  const db = env.DB;
  const { results: due } = await db
    .prepare(`${ALERTS} WHERE a.checked_at <= ?1 ORDER BY a.checked_at LIMIT ?2`)
    .bind(now - CHECK_EVERY, RUN.alerts)
    .all<AlertRow>();

  // Groups often share games, so each game is requested once per country.
  const countries = new Map<string, { rows: AlertRow[]; appids: Set<number> }>();
  let requests = 0;
  for (const row of due) {
    const { rows, appids } = countries.get(row.country) ?? { rows: [], appids: new Set<number>() };
    const more = new Set([...appids, ...(JSON.parse(row.appids) as number[])]);
    const extra = Math.ceil(more.size / LIMITS.gamesPerRequest) - Math.ceil(appids.size / LIMITS.gamesPerRequest);
    if (requests + extra > RUN.steamRequests) break;
    requests += extra;
    countries.set(row.country, { rows: [...rows, row], appids: more });
  }

  const messages: { steamId: string; message: PushMessage }[] = [];
  for (const [country, { rows, appids }] of countries) {
    const prices = await loadPrices(db, [...appids], country, now).catch((error) => {
      console.error(error); // Steam is not answering. The next run tries again.
      return null;
    });
    if (!prices) continue;
    const changes: D1PreparedStatement[] = [];
    for (const row of rows) {
      const { games, facts } = await factsOf(db, row, prices, now);
      const reported = new Set(JSON.parse(row.reported) as string[]);
      const fresh = facts.filter((f) => !reported.has(f.key));
      const wait = isQuiet({ from: row.quiet_from, to: row.quiet_to, timeZone: row.time_zone }, now) || row.sent_at > now - REPORT_EVERY;
      const send = fresh.length > 0 && !wait;
      // What is no longer true may be reported again later. What has to wait stays unreported.
      const known = send ? facts : facts.filter((f) => reported.has(f.key));
      changes.push(
        db
          .prepare("UPDATE alerts SET reported = ?2, sent_at = ?3, checked_at = ?4 WHERE group_id = ?1")
          .bind(row.group_id, JSON.stringify(known.map((f) => f.key)), send ? now : row.sent_at, now),
      );
      if (!send) continue;
      const title = headline(row.name, games);
      const body = describe(fresh);
      changes.push(
        db
          .prepare("INSERT INTO notices (id, steam_id, group_id, title, body, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
          .bind(crypto.randomUUID(), row.steam_id, row.group_id, title, body, now),
      );
      messages.push({ steamId: row.steam_id, message: { title, body, url: `/groups/${row.group_id}` } });
    }
    await db.batch(changes);
  }
  await db.prepare("DELETE FROM notices WHERE created_at < ?1").bind(now - KEEP_NOTICES).run();
  await deliver(env, messages, now);
}

/** Sends messages to every device of the people they are for. Returns how many arrived. */
export async function deliver(env: Env, messages: { steamId: string; message: PushMessage }[], now: number): Promise<number> {
  const keys = pushKeys(env);
  if (!keys || messages.length === 0) return 0;
  const { results: devices } = await env.DB
    .prepare("SELECT * FROM devices WHERE steam_id IN (SELECT value FROM json_each(?1))")
    .bind(JSON.stringify([...new Set(messages.map((m) => m.steamId))]))
    .all<Device & { steam_id: string }>();
  const all = messages.flatMap(({ steamId, message }) => devices.filter((d) => d.steam_id === steamId).map((device) => ({ device, message })));
  if (all.length > RUN.pushes) console.warn(`${all.length - RUN.pushes} notifications were left out. They are listed on the Alerts page.`);
  const work = all.slice(0, RUN.pushes);
  const outcomes = await Promise.all(work.map(({ device, message }) => sendPush(keys, device, message, now)));
  const gone = work.filter((_, i) => outcomes[i] === "gone").map(({ device }) => device.endpoint);
  if (gone.length) {
    await env.DB.prepare("DELETE FROM devices WHERE endpoint IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(gone)).run();
  }
  return outcomes.filter((o) => o === "sent").length;
}

// Settings ----------------------------------------------------------------------------------------

export async function saveAlert(env: Env, groupId: string, country: string, alert: AlertConditions, now: number) {
  await env.DB
    .prepare(
      `INSERT INTO alerts (group_id, country, max_total, on_sale, low_since, ending) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (group_id) DO UPDATE SET country = ?2, max_total = ?3, on_sale = ?4, low_since = ?5, ending = ?6`,
    )
    .bind(groupId, country, alert.maxTotal, alert.onSale, alert.lowSince, Number(alert.ending))
    .run();
  await startFresh(env, groupId, now);
}

/**
 * Treats whatever is true right now as known. Called after the owner changes an alert or its group,
 * because that person is looking at the prices at that moment and needs no message about them.
 */
export async function startFresh(env: Env, groupId: string, now: number) {
  const row = await env.DB.prepare(`${ALERTS} WHERE a.group_id = ?1`).bind(groupId).first<AlertRow>();
  if (!row) return;
  try {
    const prices = await loadPrices(env.DB, JSON.parse(row.appids) as number[], row.country, now);
    const { facts } = await factsOf(env.DB, row, prices, now);
    await env.DB
      .prepare("UPDATE alerts SET reported = ?2, checked_at = ?3 WHERE group_id = ?1")
      .bind(groupId, JSON.stringify(facts.map((f) => f.key)), now)
      .run();
  } catch (error) {
    console.error(error); // The change itself is saved. The only effect may be one message too many.
  }
}

export async function removeAlert(db: D1Database, groupId: string) {
  await db.prepare("DELETE FROM alerts WHERE group_id = ?1").bind(groupId).run();
}

export async function alertInfo(env: Env, steamId: string): Promise<AlertInfo> {
  const [notices, user] = await Promise.all([
    env.DB
      .prepare(
        `SELECT id, group_id AS groupId, title, body, created_at AS at, seen FROM notices
         WHERE steam_id = ?1 ORDER BY created_at DESC, id LIMIT ?2`,
      )
      .bind(steamId, LIMITS.notices)
      .all<Omit<Notice, "isNew"> & { seen: number }>(),
    env.DB
      .prepare(
        `SELECT quiet_from, quiet_to, time_zone, (SELECT COUNT(*) FROM devices WHERE steam_id = ?1) AS devices
         FROM users WHERE steam_id = ?1`,
      )
      .bind(steamId)
      .first<{ quiet_from: number; quiet_to: number; time_zone: string | null; devices: number }>(),
  ]);
  const keys = pushKeys(env);
  return {
    notices: notices.results.map(({ seen, ...notice }) => ({ ...notice, isNew: seen === 0 })),
    devices: user!.devices,
    quiet: { from: user!.quiet_from, to: user!.quiet_to, timeZone: user!.time_zone },
    publicKey: keys && publicKey(keys),
  };
}

export async function countNew(db: D1Database, steamId: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM notices WHERE steam_id = ?1 AND seen = 0").bind(steamId).first<{ count: number }>();
  return row?.count ?? 0;
}

export async function markSeen(db: D1Database, steamId: string) {
  await db.prepare("UPDATE notices SET seen = 1 WHERE steam_id = ?1").bind(steamId).run();
}

export async function setQuietHours(db: D1Database, steamId: string, quiet: QuietHours) {
  await db
    .prepare("UPDATE users SET quiet_from = ?2, quiet_to = ?3, time_zone = ?4 WHERE steam_id = ?1")
    .bind(steamId, quiet.from, quiet.to, quiet.timeZone)
    .run();
}

/** Adds a device, or refreshes one that is known. The oldest device makes room when there are too many. */
export async function addDevice(db: D1Database, steamId: string, device: Device, timeZone: string, now: number) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO devices (endpoint, steam_id, p256dh, auth, site, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (endpoint) DO UPDATE SET steam_id = ?2, p256dh = ?3, auth = ?4, site = ?5`,
      )
      .bind(device.endpoint, steamId, device.p256dh, device.auth, device.site, now),
    db
      .prepare(
        `DELETE FROM devices WHERE steam_id = ?1 AND endpoint NOT IN
           (SELECT endpoint FROM devices WHERE steam_id = ?1 ORDER BY created_at DESC, rowid DESC LIMIT ?2)`,
      )
      .bind(steamId, LIMITS.devices),
    db.prepare("UPDATE users SET time_zone = COALESCE(time_zone, ?2) WHERE steam_id = ?1").bind(steamId, timeZone),
  ]);
}

export async function removeDevice(db: D1Database, steamId: string, endpoint: string) {
  await db.prepare("DELETE FROM devices WHERE steam_id = ?1 AND endpoint = ?2").bind(steamId, endpoint).run();
}

