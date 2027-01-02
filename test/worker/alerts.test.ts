import { readdirSync, readFileSync } from "node:fs";
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";
import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { newPushKeys } from "../../scripts/push-keys.mjs";
import type { AlertConditions, AlertInfo, Game, Group } from "../../src/shared/types";
import { checkAlerts, describe as sentences, findFacts, isQuiet } from "../../src/worker/alerts";
import type { Env } from "../../src/worker/env";
import { app } from "../../src/worker/index";
import { authorization, encrypt, fromBase64, isPushAddress, toBase64 } from "../../src/worker/push";
import { signedCookie } from "./session";

const NONE: AlertConditions = { maxTotal: null, onSale: null, lowSince: null, ending: false };
const NOW = 1_800_000_000;
const HOUR = 3600;

function game(appid: number, cents: number | null, off = 0, ends: number | null = null): Game {
  return {
    appid, name: `Game ${appid}`, isDlc: false, kind: "game", traits: [], systems: [], deck: null, languages: [], isFree: false, comingSoon: false, released: null, releaseNote: null, expected: null,
    header: null, hero: null, capsule: null, tags: [], reviews: null,
    price: cents === null ? null : { final: cents, regular: Math.round(cents / (1 - off / 100)), discount: off, text: `$${(cents / 100).toFixed(2)}`, regularText: "", discountEnds: ends },
  };
}

describe("what an alert reports", () => {
  const keys = (alert: Partial<AlertConditions>, games: Game[], lows = {}) => findFacts({ ...NONE, ...alert }, games, lows, NOW).map((f) => f.key);

  it("compares the total of the games that have a price", () => {
    const games = [game(1, 1500), game(2, 2500), game(3, null)];
    expect(keys({ maxTotal: 4000 }, games)).toEqual(["total"]);
    expect(keys({ maxTotal: 3999 }, games)).toEqual([]);
  });

  it("counts games on sale, where 0 means every priced game", () => {
    const games = [game(1, 500, 50), game(2, 500, 50), game(3, 500), game(4, null)];
    expect(keys({ onSale: 2 }, games)).toEqual(["sale"]);
    expect(keys({ onSale: 3 }, games)).toEqual([]);
    expect(keys({ onSale: 0 }, games)).toEqual([]);
    expect(keys({ onSale: 0 }, [games[0]!, games[1]!, games[3]!])).toEqual(["sale"]);
  });

  it("says nothing about a group without prices", () => {
    expect(keys({ maxTotal: 4000, onSale: 0, ending: true }, [game(1, null)])).toEqual([]);
    expect(keys({ maxTotal: 4000, onSale: 0, ending: true }, [])).toEqual([]);
  });

  it("reports a lowest price only during a sale", () => {
    const lows = { 1: { low: 500, at: 0, knownFrom: 0 }, 2: { low: 400, at: 0, knownFrom: 0 }, 3: { low: 900, at: 0, knownFrom: 0 } };
    expect(keys({ lowSince: 0 }, [game(1, 500, 50), game(2, 500, 50), game(3, 900)], lows)).toEqual(["low:1:500"]);
  });

  it("reports a sale that ends within a day", () => {
    const games = [game(1, 500, 50, NOW + HOUR), game(2, 500, 50, NOW + 48 * HOUR), game(3, 500, 50, NOW - 1), game(4, 500, 50)];
    expect(keys({ ending: true }, games)).toEqual([`ending:1:${NOW + HOUR}`]);
  });

  it("puts games with the same news into one sentence", () => {
    const games = [1, 2, 3, 4, 5].map((id) => game(id, 100, 50, NOW + 60));
    expect(sentences(findFacts({ ...NONE, onSale: 0, ending: true }, games, {}, NOW))).toBe(
      "Every game is on sale. Sale ends within a day: Game 1, Game 2, Game 3 and 2 more.",
    );
  });

  it("keeps quiet hours in the person's own time zone", () => {
    const at = (time: string) => Date.parse(time) / 1000;
    const paris = { from: 22, to: 8, timeZone: "Europe/Paris" }; // One hour ahead of UTC in winter.
    expect(isQuiet(paris, at("2026-12-29T20:59:00Z"))).toBe(false);
    expect(isQuiet(paris, at("2026-12-29T21:00:00Z"))).toBe(true);
    expect(isQuiet(paris, at("2026-12-29T23:30:00Z"))).toBe(true);
    expect(isQuiet(paris, at("2026-12-30T07:00:00Z"))).toBe(false);
    expect(isQuiet({ ...paris, from: 9, to: 17 }, at("2026-12-29T12:00:00Z"))).toBe(true);
    expect(isQuiet({ ...paris, from: 8, to: 8 }, at("2026-12-29T12:00:00Z"))).toBe(false);
    expect(isQuiet({ ...paris, timeZone: null }, at("2026-12-29T23:30:00Z"))).toBe(false);
  });
});

/** Opens an encrypted message the way a browser does. */
function decrypt(body: Buffer, browser: ReturnType<typeof createECDH>, auth: Buffer): string {
  const [salt, theirs, data] = [body.subarray(0, 16), body.subarray(21, 86), body.subarray(86)];
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), browser.getPublicKey(), theirs]);
  const secret = Buffer.from(hkdfSync("sha256", browser.computeSecret(theirs), auth, info, 32));
  const key = Buffer.from(hkdfSync("sha256", secret, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", secret, salt, "Content-Encoding: nonce\0", 12));
  const open = createDecipheriv("aes-128-gcm", key, nonce).setAuthTag(data.subarray(-16));
  const plain = Buffer.concat([open.update(data.subarray(0, -16)), open.final()]);
  expect(plain.at(-1)).toBe(2);
  return plain.subarray(0, -1).toString();
}

describe("notifications", () => {
  it("encrypts as in the example of RFC 8291", async () => {
    const raw = fromBase64("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
    const usage = { name: "ECDH", namedCurve: "P-256" };
    const jwk = { kty: "EC", crv: "P-256", x: toBase64(raw.slice(1, 33)), y: toBase64(raw.slice(33)) };
    const pair = {
      publicKey: await crypto.subtle.importKey("jwk", jwk, usage, true, []),
      privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" }, usage, false, ["deriveBits"]),
    } as CryptoKeyPair;
    const to = { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" };
    const body = await encrypt("When I grow up, I want to be a watermelon", to, pair, fromBase64("DGv6ra1nlYgDCS1FRnbzlw"));
    expect(toBase64(body)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("signs each request for one delivery service", async () => {
    const keys = newPushKeys();
    const header = await authorization(keys, "https://web.push.apple.com/abc", "https://games.test", NOW);
    const [, head, claims, signature, key] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header)!;
    expect(JSON.parse(Buffer.from(claims!, "base64url").toString())).toEqual({ aud: "https://web.push.apple.com", exp: NOW + 12 * HOUR, sub: "https://games.test" });
    const raw = Buffer.from(key!, "base64url");
    const jwk = { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") };
    const valid = verify("sha256", Buffer.from(`${head}.${claims}`), { key: createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" }, Buffer.from(signature!, "base64url"));
    expect(valid).toBe(true);
  });

  it("contacts only the delivery services of browser makers", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://wns2-par02p.notify.windows.com/w/?token=a"]) {
      expect(isPushAddress(ok), ok).toBe(true);
    }
    for (const bad of ["http://fcm.googleapis.com/a", "https://fcm.googleapis.com.evil.test/a", "https://evil.test/fcm.googleapis.com", "https://localhost/a", "https://web.push.apple.com:8443/a", "https://a@web.push.apple.com/", "nonsense"]) {
      expect(isPushAddress(bad), bad).toBe(false);
    }
  });
});

describe("alerts on groups", () => {
  const ORIGIN = "https://games.test";
  const ME = "76561198000000001";
  const OTHER = "76561198000000002";
  let env: Env;
  let cookies: Record<string, string>;
  const server = new Miniflare({
    workers: [{ config: { name: "test", compatibilityDate: "2026-12-01", env: { DB: { type: "d1", id: "alerts" } }, manifest: { mainModule: "index.mjs", modules: { "index.mjs": { type: "esm", contents: "export default {}" } } } } }],
  });
  beforeAll(async () => {
    env = { DB: await server.getD1Database("DB"), SESSION_SECRET: "test-secret", ITAD_API_KEY: "off", STEAM_API_KEY: "off", PUSH_KEYS: newPushKeys() };
    const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
    for (const statement of sql.split(";")) if (statement.trim()) await env.DB.prepare(statement).run();
    cookies = { [ME]: await signedCookie(ME, "test-secret"), [OTHER]: await signedCookie(OTHER, "test-secret") };
  });
  afterAll(() => server.dispose());

  /** Today's prices on the imaginary Steam: cents, and the regular price during a sale. */
  let shop: Record<number, [number, number?]>;
  let ends: number;
  let steam: "up" | "down";
  let pushed: { url: string; body: Buffer }[];
  let pushAnswer: number;
  let clock: number;

  beforeEach(async () => {
    for (const table of ["alerts", "notices", "devices", "group_games", "groups", "price_points", "tracked_games", "users"]) await env.DB.prepare(`DELETE FROM ${table}`).run();
    for (const id of [ME, OTHER]) await env.DB.prepare("INSERT INTO users (steam_id, country, created_at) VALUES (?1, 'US', 0)").bind(id).run();
    [shop, steam, pushed, pushAnswer] = [{ 1: [2000], 2: [3000], 3: [1000] }, "up", [], 201];
    clock = Math.floor(Date.now() / 1000);
    ends = clock + 100 * 24 * HOUR;
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = new URL(input);
      if (url.hostname !== "api.steampowered.com") {
        pushed.push({ url: url.href, body: Buffer.from(init!.body as Uint8Array) });
        return new Response(null, { status: pushAnswer });
      }
      if (steam === "down") return new Response("", { status: 503 });
      const { ids } = JSON.parse(url.searchParams.get("input_json")!) as { ids: { appid: number }[] };
      const store_items = ids.filter(({ appid }) => shop[appid]).map(({ appid }) => {
        const [final, regular = final] = shop[appid]!;
        const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
        return {
          id: appid, appid, name: `Game ${appid}`,
          best_purchase_option: {
            final_price_in_cents: String(final), original_price_in_cents: String(regular),
            formatted_final_price: dollars(final), discount_pct: Math.round((1 - final / regular) * 100),
            active_discounts: regular > final ? [{ discount_end_date: ends }] : [],
          },
        };
      });
      return Response.json({ response: { store_items } });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const send = (method: string, path: string, json?: unknown, who = ME) =>
    app.request(`${ORIGIN}${path}`, { method, headers: { Origin: ORIGIN, Cookie: cookies[who]! }, body: json === undefined ? undefined : JSON.stringify(json) }, env);
  const newGroup = async (appids = [1, 2, 3]) => (await (await send("POST", "/api/groups", { name: "Co-op", appids })).json()) as Group;
  const setAlert = async (group: Group, alert: Partial<AlertConditions>) => send("PUT", `/api/groups/${group.id}/alert`, { ...NONE, ...alert });
  const info = async (who = ME) => (await (await send("GET", "/api/alerts", undefined, who)).json()) as AlertInfo;
  /** Lets an hour or more pass, then runs the scheduled job. */
  const later = async (hours = 1) => checkAlerts(env, (clock += hours * HOUR));

  const browser = createECDH("prime256v1");
  browser.generateKeys();
  const auth = Buffer.alloc(16, 7);
  const device = (name = "a") => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: browser.getPublicKey("base64url"), auth: auth.toString("base64url"), timeZone: "UTC" });
  const noQuiet = () => send("PUT", "/api/alerts/quiet", { from: 0, to: 0, timeZone: "UTC" });

  it("saves, shows, changes and removes an alert", async () => {
    const group = await newGroup();
    expect(group.alert).toBeNull();
    const saved = (await (await setAlert(group, { maxTotal: 4000, ending: true })).json()) as Group;
    expect(saved.alert).toEqual({ maxTotal: 4000, onSale: null, lowSince: null, ending: true, country: "US" });
    await setAlert(group, { onSale: 0 });
    const [listed] = (await (await send("GET", "/api/groups")).json()) as Group[];
    expect(listed!.alert).toEqual({ ...NONE, onSale: 0, country: "US" });
    await send("DELETE", `/api/groups/${group.id}/alert`);
    expect(((await (await send("GET", "/api/groups")).json()) as Group[])[0]!.alert).toBeNull();
  });

  it("refuses unusable alerts and other people's groups", async () => {
    const group = await newGroup();
    for (const bad of [{}, { maxTotal: 0 }, { maxTotal: 1.5 }, { maxTotal: "40" }, { onSale: -1 }, { lowSince: clock + 9999 }, { ending: 1 as never }] as Partial<AlertConditions>[]) {
      expect((await setAlert(group, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await send("PUT", `/api/groups/${group.id}/alert`, { ...NONE, onSale: 0 }, OTHER)).status).toBe(404);
    await setAlert(group, { onSale: 0 });
    expect((await send("DELETE", `/api/groups/${group.id}/alert`, undefined, OTHER)).status).toBe(404);
  });

  it("reports once when the total falls far enough, and again after it rose in between", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 4000 });
    await later();
    expect((await info()).notices).toEqual([]);

    shop[2] = [900, 3000];
    await later();
    const { notices } = await info();
    expect(notices).toMatchObject([{ groupId: group.id, title: "Co-op: 3 games for $39.00", body: "The total is $40.00 or less.", isNew: true }]);
    await later(30);
    expect((await info()).notices).toHaveLength(1);

    shop[2] = [3000];
    await later();
    shop[2] = [900, 3000];
    await later();
    expect((await info()).notices).toHaveLength(2);
    expect((await info(OTHER)).notices).toEqual([]);
  });

  it("watches the Collection, whose message leads to the wishlist", async () => {
    const box = (await (await send("POST", "/api/collection/games", { appids: [1, 2] })).json()) as Group;
    await setAlert(box, { onSale: 1 });
    await send("PUT", "/api/devices", device());
    await noQuiet();
    // A game that is on sale when it is gathered is known already.
    shop[3] = [500, 1000];
    await send("POST", "/api/collection/games", { appids: [3] });
    await later();
    expect((await info()).notices).toEqual([]);
    await send("DELETE", "/api/collection/games", { appids: [3] });
    shop[1] = [1000, 2000];
    await later();
    expect((await info()).notices).toMatchObject([{ groupId: box.id, title: "Collection: 2 games for $40.00" }]);
    expect(JSON.parse(decrypt(pushed[0]!.body, browser, auth)).url).toBe("/");
  });

  it("covers the groups inside the watched one", async () => {
    const outer = await newGroup([1]);
    await setAlert(outer, { maxTotal: 4000 });
    const inner = (await (await send("POST", "/api/groups", { name: "Inner", appids: [2], parent: outer.id })).json()) as Group;
    const last = (await (await send("POST", "/api/groups", { name: "Last", appids: [3], parent: inner.id })).json()) as Group;
    await later();
    expect((await info()).notices).toEqual([]);
    shop[3] = [100, 1000];
    shop[2] = [1500, 3000];
    await later();
    expect((await info()).notices).toMatchObject([{ groupId: outer.id, title: "Co-op: 3 games for $36.00" }]);

    // The total falls because a group was taken out, which is no news.
    shop = { 1: [2000], 2: [3000], 3: [1000] };
    await later(30);
    await send("PUT", "/api/groups/order", { ids: [outer.id, inner.id, last.id], move: { id: inner.id, parent: null } });
    await later(30);
    expect((await info()).notices).toHaveLength(1);
  });

  it("does not report what was already true when the alert or the group was changed", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 7000 });
    await later();
    expect((await info()).notices).toEqual([]);

    await setAlert(group, { maxTotal: 4000 });
    await send("DELETE", `/api/groups/${group.id}/games`, { appids: [2] });
    await later();
    expect((await info()).notices).toEqual([]);
  });

  it("sends one message per group per day and keeps later news for the next day", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 5000, onSale: 0 });
    shop[2] = [1500, 3000];
    await later();
    shop = { 1: [1000, 2000], 2: [1500, 3000], 3: [500, 1000] };
    await later();
    expect((await info()).notices).toHaveLength(1);
    await later(23);
    const { notices } = await info();
    expect(notices.map((n) => n.body)).toEqual(["Every game is on sale.", "The total is $50.00 or less."]);
  });

  it("reports a lowest recorded price and a sale that is about to end", async () => {
    const group = await newGroup();
    await setAlert(group, { lowSince: 0, ending: true });
    shop[1] = [1000, 2000];
    await later();
    expect((await info()).notices[0]!.body).toBe("Lowest recorded price: Game 1.");
    ends = clock + 30 * HOUR;
    await later(24);
    expect((await info()).notices[0]!.body).toBe("Sale ends within a day: Game 1.");
  });

  it("holds messages back during quiet hours and sends them afterwards", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 4000 });
    const hour = new Date((clock + HOUR) * 1000).getUTCHours();
    await send("PUT", "/api/alerts/quiet", { from: hour, to: (hour + 2) % 24, timeZone: "UTC" });
    shop[2] = [900, 3000];
    await later();
    expect((await info()).notices).toEqual([]);
    await later(2);
    expect((await info()).notices).toHaveLength(1);
  });

  it("changes nothing while Steam does not answer", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 4000 });
    shop[2] = [900, 3000];
    steam = "down";
    vi.spyOn(console, "error").mockImplementation(() => {});
    await later();
    steam = "up";
    await later();
    expect((await info()).notices).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("delivers an encrypted message that opens the group, and forgets devices that are gone", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 4000 });
    expect((await send("PUT", "/api/devices", device())).status).toBe(204);
    expect((await send("PUT", "/api/devices", device("theirs"), OTHER)).status).toBe(204);
    await noQuiet();
    shop[2] = [900, 3000];
    await later();
    expect(pushed.map((p) => p.url)).toEqual([device().endpoint]);
    expect(JSON.parse(decrypt(pushed[0]!.body, browser, auth))).toEqual({ title: "Co-op: 3 games for $39.00", body: "The total is $40.00 or less.", url: `/folders/${group.id}` });

    pushAnswer = 410;
    expect(await (await send("POST", "/api/devices/test")).json()).toEqual({ sent: 0 });
    expect((await info()).devices).toBe(0);
    expect((await info(OTHER)).devices).toBe(1);
  });

  it("moves a device to the account that uses it, limits their number, and refuses strange ones", async () => {
    await send("PUT", "/api/devices", device());
    await send("PUT", "/api/devices", device(), OTHER);
    expect([(await info()).devices, (await info(OTHER)).devices]).toEqual([0, 1]);
    await send("DELETE", "/api/devices", { endpoint: device().endpoint });
    expect((await info(OTHER)).devices).toBe(1);
    await send("DELETE", "/api/devices", { endpoint: device().endpoint }, OTHER);
    expect((await info(OTHER)).devices).toBe(0);

    for (let i = 0; i < 12; i++) await send("PUT", "/api/devices", device(String(i)));
    expect((await info()).devices).toBe(10);
    for (const bad of [{ endpoint: "https://evil.test/a" }, { p256dh: "AAAA" }, { auth: "AAAA" }, { timeZone: "Mars/Base" }]) {
      expect((await send("PUT", "/api/devices", { ...device("x"), ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it("applies the usual quiet hours once a device tells its time zone, and keeps a later choice", async () => {
    expect((await info()).quiet).toEqual({ from: 22, to: 8, timeZone: null });
    await send("PUT", "/api/devices", device());
    expect((await info()).quiet.timeZone).toBe("UTC");
    await send("PUT", "/api/alerts/quiet", { from: 23, to: 7, timeZone: "Europe/Paris" });
    await send("PUT", "/api/devices", device());
    expect((await info()).quiet).toEqual({ from: 23, to: 7, timeZone: "Europe/Paris" });
    expect((await send("PUT", "/api/alerts/quiet", { from: 24, to: 7, timeZone: "UTC" })).status).toBe(400);
  });

  it("counts new reports until they are seen, and deletes everything with the account", async () => {
    const group = await newGroup();
    await setAlert(group, { maxTotal: 4000 });
    await send("PUT", "/api/devices", device());
    await noQuiet();
    shop[2] = [900, 3000];
    await later();
    expect((await info()).notices[0]!.isNew).toBe(true);
    await send("POST", "/api/alerts/seen");
    expect((await info()).notices[0]!.isNew).toBe(false);
    await send("DELETE", "/api/account");
    for (const table of ["alerts", "notices", "devices"]) {
      expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first(), table).toEqual({ n: 0 });
    }
  });
});
