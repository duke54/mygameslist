import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isLowEnough } from "../../src/shared/intentions";
import { LIMITS, type AlertInfo, type Area, type Asks } from "../../src/shared/types";
import { checkAlerts } from "../../src/worker/alerts";
import type { Env } from "../../src/worker/env";
import { app } from "../../src/worker/index";
import { recordPrices } from "../../src/worker/prices";
import { fetchGames } from "../../src/worker/steam";
import { signedCookie } from "./session";

const ORIGIN = "https://games.test";
const [ME, FRIEND, STRANGER] = ["76561198000000001", "76561198000000002", "76561198000000003"];
const HOUR = 3600;

it("decides when a price is low enough", () => {
  const placed = { price: 2000, target: null };
  expect(isLowEnough({ final: 2000, discount: 50 }, placed, null)).toBe(false);
  expect(isLowEnough({ final: 1999, discount: 0 }, placed, null)).toBe(true);
  expect(isLowEnough({ final: 1000, discount: 50 }, placed, 60)).toBe(false);
  expect(isLowEnough({ final: 1000, discount: 60 }, placed, 60)).toBe(true);
  // A price for the game itself stands above the rule of the area.
  expect(isLowEnough({ final: 1000, discount: 60 }, { price: 2000, target: 900 }, 60)).toBe(false);
  expect(isLowEnough({ final: 900, discount: 10 }, { price: 2000, target: 900 }, 60)).toBe(true);
  expect(isLowEnough({ final: 500, discount: 10 }, { price: null, target: null }, null)).toBe(false);
});

describe("intentions", () => {
  let env: Env;
  let cookies: Record<string, string>;
  let shop: Record<number, [final: number, regular?: number]>;
  let clock: number;
  const server = new Miniflare({
    workers: [{ config: { name: "test", compatibilityDate: "2026-12-01", env: { DB: { type: "d1", id: "test" } }, manifest: { mainModule: "index.mjs", modules: { "index.mjs": { type: "esm", contents: "export default {}" } } } } }],
  });

  beforeAll(async () => {
    env = { DB: await server.getD1Database("DB"), SESSION_SECRET: "test-secret", ITAD_API_KEY: "off", PUSH_KEYS: "off", STEAM_API_KEY: "off" };
    for (const file of readdirSync("migrations").sort()) {
      for (const statement of readFileSync(`migrations/${file}`, "utf8").replace(/--.*$/gm, "").split(";")) if (statement.trim()) await env.DB.prepare(statement).run();
    }
    cookies = Object.fromEntries(await Promise.all([ME, FRIEND, STRANGER].map(async (id) => [id, await signedCookie(id, "test-secret")])));
  });
  afterAll(() => server.dispose());
  beforeEach(async () => {
    for (const table of ["area_games", "areas", "asks", "notices", "friendships", "group_games", "groups", "labels", "price_points", "tracked_games", "users"]) await env.DB.prepare(`DELETE FROM ${table}`).run();
    for (const [i, id] of [ME, FRIEND, STRANGER].entries()) {
      await env.DB.prepare("INSERT INTO users (steam_id, country, created_at, public_id, invite_code, name) VALUES (?1, 'US', 0, ?2, ?3, ?4)").bind(id, `p${i}`, `c${i}`, ["Alex", "Robin", "Kim"][i]).run();
    }
    await env.DB.prepare("INSERT INTO friendships (steam_id, friend_id, created_at) VALUES (?1, ?2, 0), (?2, ?1, 0)").bind(ME, FRIEND).run();
    shop = { 1: [2000], 2: [3000], 3: [1000, 2000] };
    clock = Math.floor(Date.now() / 1000);
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const { ids } = JSON.parse(new URL(input).searchParams.get("input_json")!) as { ids: { appid: number }[] };
      const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
      const store_items = ids.filter(({ appid }) => shop[appid]).map(({ appid }) => {
        const [final, regular = final] = shop[appid]!;
        return {
          id: appid, appid, name: `Game ${appid}`,
          best_purchase_option: { final_price_in_cents: String(final), original_price_in_cents: String(regular), formatted_final_price: dollars(final), formatted_original_price: dollars(regular), discount_pct: Math.round((1 - final / regular) * 100) },
        };
      });
      return Response.json({ response: { store_items } });
    });
    await recordPrices(env.DB, await fetchGames([1, 2, 3], "US"), "US", clock - 10);
  });
  afterEach(() => vi.unstubAllGlobals());

  const send = async <T = unknown>(method: string, path: string, json?: unknown, who = ME): Promise<{ status: number; body: T }> => {
    const res = await app.request(`${ORIGIN}${path}`, { method, headers: { Origin: ORIGIN, Cookie: cookies[who]! }, body: json === undefined ? undefined : JSON.stringify(json) }, env);
    return { status: res.status, body: (res.status === 204 ? null : await res.json()) as T };
  };
  const areas = async (who = ME) => (await send<Area[]>("GET", "/api/areas", undefined, who)).body;
  const area = async (kind: string) => (await areas()).find((a) => a.kind === kind)!;
  const place = async (kind: string, appids: number[]) => send<Area>("POST", `/api/areas/${(await area(kind)).id}/games`, { appids });
  const notices = async (who = ME) => (await send<AlertInfo>("GET", "/api/alerts", undefined, who)).body.notices;
  const later = (hours = 1) => checkAlerts(env, (clock += hours * HOUR));

  it("starts with four areas, which stay away once they are removed", async () => {
    const first = await areas();
    expect(first.map((a) => [a.title, a.kind])).toEqual([["Get first", "now"], ["Get with friends", "friends"], ["Wait for a lower price", "price"], ["Not sure yet", "open"]]);
    for (const a of first) expect((await send("DELETE", `/api/areas/${a.id}`)).status).toBe(204);
    expect(await areas()).toEqual([]);
  });

  it("can be titled, added, ordered and changed freely", async () => {
    const [first] = await areas();
    expect((await send<Area>("PATCH", `/api/areas/${first!.id}`, { title: "Tonight" })).body).toMatchObject({ title: "Tonight", kind: "now" });
    const added = await send<Area>("POST", "/api/areas", { title: "Half price or nothing", kind: "price", percent: 50 });
    expect(added).toMatchObject({ status: 201, body: { kind: "price", percent: 50, games: [] } });
    expect(await send("POST", "/api/areas", { title: "TONIGHT", kind: "open" })).toMatchObject({ status: 409, body: { error: "title_taken" } });
    const ids = (await areas()).map((a) => a.id).reverse();
    expect((await send("PUT", "/api/areas/order", { ids })).status).toBe(204);
    expect((await areas()).map((a) => a.id)).toEqual(ids);
    expect((await send("PUT", "/api/areas/order", { ids: ids.slice(1) })).status).toBe(409);
    // The discount belongs to waiting for a price, so another way to carry it out drops it.
    expect((await send<Area>("PATCH", `/api/areas/${added.body.id}`, { kind: "open" })).body).toMatchObject({ kind: "open", percent: null });
  });

  it("refuses unusable input and other people's areas", async () => {
    const [first] = await areas();
    for (const bad of [{ title: "", kind: "now" }, { title: "A", kind: "soon" }, { title: "A", kind: "price", percent: 0 }, { title: "A", kind: "price", percent: 101 }]) {
      expect((await send("POST", "/api/areas", bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await send("PATCH", `/api/areas/${first!.id}`, { title: "Mine" }, STRANGER)).status).toBe(404);
    expect((await send("DELETE", `/api/areas/${first!.id}`, undefined, STRANGER)).status).toBe(404);
    expect((await send("POST", `/api/areas/${first!.id}/games`, { appids: [1] }, STRANGER)).status).toBe(404);
    for (let n = 4; n < LIMITS.areas; n++) await send("POST", "/api/areas", { title: `Area ${n}`, kind: "open" });
    expect(await send("POST", "/api/areas", { title: "One more", kind: "open" })).toMatchObject({ status: 409, body: { error: "too_many_areas" } });
  });

  it("holds a game in one area, while its group and tags stay as they are", async () => {
    const group = (await send<{ id: string }>("POST", "/api/groups", { name: "Winter", appids: [1, 2] })).body;
    await send("POST", "/api/labels", { label: "Cozy", appids: [1] });
    expect((await place("now", [1, 2])).body.games).toMatchObject([{ appid: 1, price: 2000, target: null }, { appid: 2, price: 3000 }]);
    await place("open", [1]);
    expect((await areas()).map((a) => a.games.map((g) => g.appid))).toEqual([[2], [], [], [1]]);
    expect((await send<{ id: string; appids: number[] }[]>("GET", "/api/groups")).body).toMatchObject([{ id: group.id, appids: [1, 2] }]);
    expect((await send("GET", "/api/labels")).body).toEqual({ Cozy: [1] });
    await send("DELETE", "/api/areas/games", { appids: [1, 2] });
    expect((await areas()).flatMap((a) => a.games)).toEqual([]);
    expect((await send<{ appids: number[] }[]>("GET", "/api/groups")).body[0]!.appids).toEqual([1, 2]);
  });

  it("limits the games of all areas together, but still lets them move between areas", async () => {
    const many = Array.from({ length: LIMITS.areaGames }, (_, i) => i + 1);
    expect((await place("now", many)).status).toBe(200);
    expect(await place("open", [5000])).toMatchObject({ status: 409, body: { error: "areas_full" } });
    expect((await place("open", many.slice(0, 10))).body.games).toHaveLength(10);
  });

  it("reports once when a waiting game costs less than on the day it was placed, and again for an even lower price", async () => {
    await place("price", [1, 3]);
    await place("now", [2]);
    await later();
    expect(await notices()).toEqual([]);
    shop = { 1: [1500, 2000], 2: [100, 3000], 3: [1000, 2000] };
    await later();
    expect(await notices()).toMatchObject([{ title: "Game 1 costs $15.00 now", body: '25% off the standard price of $20.00. Waiting in "Wait for a lower price".', link: "/intentions", groupId: "", isNew: true }]);
    await later(5);
    expect(await notices()).toHaveLength(1);
    shop[1] = [1000, 2000];
    shop[3] = [500, 2000];
    await later();
    expect((await notices())[0]).toMatchObject({ title: "2 games have reached the price waited for", body: "Game 1 for $10.00, Game 3 for $5.00." });
    // A price that rose and fell again is news again.
    shop[1] = [2000];
    await later();
    shop[1] = [1000, 2000];
    await later();
    expect(await notices()).toHaveLength(3);
  });

  it("waits for the discount of the area, or for the price of a single game", async () => {
    const { id } = await area("price");
    await send("PATCH", `/api/areas/${id}`, { percent: 50 });
    await place("price", [1, 2]);
    expect((await send("PUT", "/api/areas/target", { appid: 2, target: 2500 })).status).toBe(204);
    shop = { 1: [1200, 2000], 2: [2600, 3000] };
    await later();
    expect(await notices()).toEqual([]);
    shop = { 1: [1000, 2000], 2: [2500, 3000] };
    await later();
    expect((await notices())[0]!.title).toBe("2 games have reached the price waited for");
    expect((await send("PUT", "/api/areas/target", { appid: 9, target: 100 })).status).toBe(404);
    expect((await send("PUT", "/api/areas/target", { appid: 2, target: -1 })).status).toBe(400);
  });

  it("waits for the prices of several games that are set at once", async () => {
    await place("price", [1, 2, 3]);
    expect((await send("PUT", "/api/areas/targets", { targets: [[1, 500], [2, 700], [9, 100]] })).status).toBe(204);
    const { games } = await area("price");
    expect(games.map((g) => [g.appid, g.target])).toEqual([[1, 500], [2, 700], [3, null]]);
    for (const targets of [null, [[1, -1]], [["1", 5]], [1], []]) expect((await send("PUT", "/api/areas/targets", { targets })).status).toBe(400);
  });

  it("does not report what was already true when the game was placed, and stays silent in quiet hours", async () => {
    await send("PATCH", `/api/areas/${(await area("price")).id}`, { percent: 50 });
    await place("price", [3]);
    await later();
    expect(await notices()).toEqual([]);
    const hour = new Date((clock + HOUR) * 1000).getUTCHours();
    await send("PUT", "/api/alerts/quiet", { from: hour, to: (hour + 1) % 24, timeZone: "UTC" });
    shop[3] = [500, 2000];
    await later();
    expect(await notices()).toEqual([]);
    await later();
    expect(await notices()).toMatchObject([{ title: "Game 3 costs $5.00 now" }]);
  });

  it("asks friends, and tells the person who asked about the answer", async () => {
    const asks = async (who = ME) => (await send<Asks>("GET", "/api/asks", undefined, who)).body;
    const asked = await send<Asks>("POST", "/api/asks", { appids: [1], friends: ["p1", "p2"], note: "Co-op in January?" });
    // Kim is not a friend and is not asked.
    expect(asked.body.sent).toMatchObject([{ appid: 1, friend: "p1", note: "Co-op in January?", answer: null }]);
    expect(await notices(FRIEND)).toMatchObject([{ title: "Alex would like to get Game 1 together", body: "Co-op in January?", link: "/friends" }]);
    expect(await notices(STRANGER)).toEqual([]);

    expect((await send("PUT", "/api/asks/answer", { appid: 1, friend: "p0", answer: "yes" }, FRIEND)).status).toBe(204);
    expect((await asks()).sent[0]!.answer).toBe("yes");
    expect(await notices()).toMatchObject([{ title: "Robin confirmed Game 1", link: "/intentions" }]);
    // The same answer twice, or an answer without a question, is no news.
    await send("PUT", "/api/asks/answer", { appid: 1, friend: "p0", answer: "yes" }, FRIEND);
    await send("PUT", "/api/asks/answer", { appid: 1, friend: "p0", answer: "yes" }, STRANGER);
    expect(await notices()).toHaveLength(1);
    expect((await send("PUT", "/api/asks/answer", { appid: 1, friend: "p0", answer: "maybe" }, FRIEND)).status).toBe(400);

    // Asking again waits for a new answer.
    expect((await send<Asks>("POST", "/api/asks", { appids: [1], friends: ["p1"], note: "" })).body.sent[0]!.answer).toBeNull();
    await send("DELETE", "/api/asks", { appid: 1, friend: "p1" });
    expect(await asks(FRIEND)).toEqual({ received: [], sent: [] });
  });

  it("deletes questions with a friendship, and everything with the account", async () => {
    await send("POST", "/api/asks", { appids: [1], friends: ["p1"], note: "" });
    await send("DELETE", "/api/friends/p1");
    expect((await send<Asks>("GET", "/api/asks", undefined, FRIEND)).body.received).toEqual([]);
    await place("now", [1]);
    expect((await send("DELETE", "/api/account")).status).toBe(204);
    for (const table of ["areas", "area_games", "asks"]) {
      expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n, table).toBe(0);
    }
  });
});
