import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../../src/worker/env";
import { app } from "../../src/worker/index";
import { lowestSince, recordPrices, refreshTracked } from "../../src/worker/prices";
import { toGame } from "../../src/worker/steam";

const ORIGIN = "https://games.test";
const STEAM_ID = "76561198000000001";
const OTHER_ID = "76561198000000002";
const TABLES = ["group_games", "groups", "labels", "users", "price_points", "tracked_games"];

let env: Env;
const server = new Miniflare({
  workers: [
    {
      config: {
        name: "test",
        compatibilityDate: "2026-12-01",
        env: { DB: { type: "d1", id: "test" } },
        manifest: { mainModule: "index.mjs", modules: { "index.mjs": { type: "esm", contents: "export default {}" } } },
      },
    },
  ],
});

beforeAll(async () => {
  env = { DB: await server.getD1Database("DB"), SESSION_SECRET: "test-secret", ITAD_API_KEY: "off" };
  const sql = readFileSync("migrations/0001_initial.sql", "utf8").replace(/--.*$/gm, "");
  for (const statement of sql.split(";")) {
    if (statement.trim()) await env.DB.prepare(statement).run();
  }
});
afterAll(() => server.dispose());
beforeEach(async () => {
  for (const table of TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run();
});
afterEach(() => vi.unstubAllGlobals());

/** Replaces outside services. Each handler sees the address and may return a body to answer with. */
function stubFetch(handler: (url: URL, init?: RequestInit) => unknown) {
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const body = await handler(url, init);
    if (body instanceof Response) return body;
    return typeof body === "string" ? new Response(body) : Response.json(body);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

function request(path: string, init: RequestInit & { json?: unknown } = {}) {
  const headers = new Headers(init.headers);
  headers.set("Origin", headers.get("Origin") ?? ORIGIN);
  const body = init.json === undefined ? init.body : JSON.stringify(init.json);
  return app.request(`${ORIGIN}${path}`, { ...init, headers, body }, env);
}

const cookiesOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0]!)
    .join("; ");

/** Runs the sign-in as Steam would complete it. `change` alters Steam's answer before it arrives. */
async function signIn(steamId = STEAM_ID, change: (q: URLSearchParams) => void = () => {}, valid = true) {
  const start = await request("/auth/steam");
  const steam = new URL(start.headers.get("Location")!);
  const back = new URL(steam.searchParams.get("openid.return_to")!);
  const id = `https://steamcommunity.com/openid/id/${steamId}`;
  const answer = {
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "id_res",
    "openid.op_endpoint": "https://steamcommunity.com/openid/login",
    "openid.claimed_id": id,
    "openid.identity": id,
    "openid.return_to": back.href,
    "openid.response_nonce": "2026-12-28T00:00:00Zabc",
    "openid.signed": "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    "openid.sig": "c2ln",
  };
  for (const [key, value] of Object.entries(answer)) back.searchParams.set(key, value);
  change(back.searchParams);
  stubFetch(() => `ns:http://specs.openid.net/auth/2.0\nis_valid:${valid}\n`);
  const done = await request(back.pathname + back.search, { headers: { Cookie: cookiesOf(start) } });
  vi.unstubAllGlobals();
  return { steam, back, done, cookie: cookiesOf(done) };
}

const storeItem = (appid: number, cents: number, regular = cents) => ({
  id: appid,
  appid,
  name: `Game ${appid}`,
  type: 0,
  tagids: [19],
  best_purchase_option: {
    final_price_in_cents: String(cents),
    formatted_final_price: `$${(cents / 100).toFixed(2)}`,
    ...(regular > cents && {
      original_price_in_cents: String(regular),
      formatted_original_price: `$${(regular / 100).toFixed(2)}`,
      discount_pct: Math.round((1 - cents / regular) * 100),
    }),
  },
});

describe("sign-in", () => {
  it("sends the visitor to Steam with the required values", async () => {
    const { steam } = await signIn();
    expect(steam.origin + steam.pathname).toBe("https://steamcommunity.com/openid/login");
    expect(steam.searchParams.get("openid.ns")).toBe("http://specs.openid.net/auth/2.0");
    expect(steam.searchParams.get("openid.realm")).toBe(ORIGIN);
    expect(steam.searchParams.get("openid.claimed_id")).toBe(
      "http://specs.openid.net/auth/2.0/identifier_select",
    );
  });

  it("starts a session once Steam confirms", async () => {
    const { done, cookie } = await signIn();
    expect(done.headers.get("Location")).toBe("/");
    expect(done.headers.getSetCookie().join()).toMatch(/session=.*HttpOnly; Secure; SameSite=Lax/);
    const me = await request("/api/me", { headers: { Cookie: cookie } });
    expect(await me.json()).toEqual({ steamId: STEAM_ID, country: "US", canImportPrices: false });
  });

  it.each<[string, (q: URLSearchParams) => void, boolean]>([
    ["Steam rejects the signature", () => {}, false],
    ["the state differs", (q) => q.set("state", "forged"), true],
    ["the return address differs", (q) => q.set("openid.return_to", "https://evil.test/"), true],
    ["another provider answers", (q) => q.set("openid.op_endpoint", "https://evil.test/"), true],
    ["the identity is not signed", (q) => q.set("openid.signed", "op_endpoint,return_to"), true],
    [
      "the identity is from another site",
      (q) => q.set("openid.claimed_id", `https://evil.test/openid/id/${STEAM_ID}`),
      true,
    ],
    ["the sign-in was cancelled", (q) => q.set("openid.mode", "cancel"), true],
  ])("refuses when %s", async (_reason, change, valid) => {
    const { done, cookie } = await signIn(STEAM_ID, change, valid);
    expect(done.headers.get("Location")).toBe("/?sign-in=failed");
    expect((await request("/api/me", { headers: { Cookie: cookie } })).status).toBe(401);
  });

  it("cannot be replayed in another browser", async () => {
    const { back } = await signIn();
    stubFetch(() => "is_valid:true\n");
    const replay = await request(back.pathname + back.search);
    expect(replay.headers.get("Location")).toBe("/?sign-in=failed");
  });

  it("refuses an altered session cookie", async () => {
    const { cookie } = await signIn();
    const altered = cookie.replace(STEAM_ID, OTHER_ID);
    expect(altered).not.toBe(cookie);
    expect((await request("/api/me", { headers: { Cookie: altered } })).status).toBe(401);
  });

  it("refuses changes requested by another site", async () => {
    const { cookie } = await signIn();
    const res = await request("/api/groups", {
      method: "POST",
      json: { name: "X" },
      headers: { Cookie: cookie, Origin: "https://evil.test" },
    });
    expect(res.status).toBe(403);
  });
});

describe("Steam data", () => {
  it("returns an empty list for a private or empty wishlist", async () => {
    const { cookie } = await signIn();
    stubFetch(() => ({ response: {} }));
    const res = await request("/api/wishlist", { headers: { Cookie: cookie } });
    expect(await res.json()).toEqual([]);
  });

  it("reports when Steam is unavailable", async () => {
    const { cookie } = await signIn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(() => new Response("busy", { status: 503 }));
    const res = await request("/api/wishlist", { headers: { Cookie: cookie } });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "steam_unavailable" });
  });

  it("asks for prices in the user's country and refuses invalid IDs", async () => {
    const { cookie } = await signIn();
    const mock = stubFetch(() => ({ response: { store_items: [storeItem(10, 500, 1000)] } }));
    const res = await request("/api/games?ids=10", { headers: { Cookie: cookie } });
    const input = JSON.parse(new URL(String(mock.mock.calls[0]![0])).searchParams.get("input_json")!);
    expect(input.context.country_code).toBe("US");
    expect(await res.json()).toMatchObject([
      { appid: 10, price: { final: 500, regular: 1000, discount: 50, text: "$5.00" } },
    ]);
    for (const ids of ["", "abc", "-1", "1.5", Array(101).fill(1).join()]) {
      const bad = await request(`/api/games?ids=${ids}`, { headers: { Cookie: cookie } });
      expect(bad.status).toBe(400);
    }
  });

  it("returns written reviews without the reviewers' Steam IDs", async () => {
    const { cookie } = await signIn();
    const mock = stubFetch(() => ({
      response: {
        cursor: "page2==",
        reviews: [
          { recommendationid: "9", author: { steamid: OTHER_ID, playtime_at_review: 90 }, review: "Good", timestamp_created: 5, voted_up: true, votes_up: 3, votes_funny: 4294967295 },
        ],
      },
    }));
    const get = (path: string) => request(path, { headers: { Cookie: cookie } });
    const res = await get("/api/reviews/620?order=newest&kind=negative&cursor=a%2Bb%3D");
    const text = await res.text();
    expect(text).not.toContain(OTHER_ID);
    expect(JSON.parse(text)).toEqual({
      next: "page2==",
      reviews: [{ id: "9", positive: true, text: "Good", created: 5, minutes: 90, helpful: 3, funny: 0, receivedFree: false, earlyAccess: false }],
    });
    const asked = JSON.parse(new URL(String(mock.mock.calls[0]![0])).searchParams.get("input_json")!);
    expect(asked).toMatchObject({ appid: 620, filter: 1, review_type: 2, cursor: "a+b=" });

    for (const path of ["abc", "0", "620?order=toString", "620?kind=bad", `620?cursor=${"x".repeat(201)}`]) {
      expect((await get(`/api/reviews/${path}`)).status, path).toBe(400);
    }
    expect((await request("/api/reviews/620")).status).toBe(401);
  });

  it("ends the reviews when Steam has no more, and reports when Steam refuses", async () => {
    const { cookie } = await signIn();
    const get = () => request("/api/reviews/620?cursor=same", { headers: { Cookie: cookie } });
    stubFetch(() => ({ response: { reviews: [], cursor: "same" } }));
    expect(await (await get()).json()).toEqual({ reviews: [], next: null });
    stubFetch(() => new Response("", { status: 429 }));
    const refused = await get();
    expect(refused.status).toBe(502);
    expect(refused.headers.get("Cache-Control")).toBe("no-store");
  });

  it("reads artwork, reviews and unreleased games", () => {
    const game = toGame({
      id: 7,
      name: "Seven",
      type: 4,
      assets: { asset_url_format: "steam/apps/7/${FILENAME}?t=1", header: "abc/header.jpg", library_capsule: "abc/library.jpg" },
      reviews: { summary_filtered: { review_count: 10, percent_positive: 90, review_score_label: "Positive" } },
      release: { is_coming_soon: true, custom_release_date_message: "To be announced" },
    });
    expect(game).toMatchObject({
      header: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/7/abc/header.jpg?t=1",
      hero: null,
      capsule: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/7/abc/library.jpg?t=1",
      isDlc: true,
      comingSoon: true,
      released: null,
      releaseNote: "To be announced",
      reviews: { percent: 90, count: 10 },
      price: null,
    });
  });
});

describe("groups and tags", () => {
  const as = (cookie: string) => async (method: string, path: string, json?: unknown) => {
    const res = await request(path, { method, json, headers: { Cookie: cookie } });
    return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as any) };
  };

  it("creates, renames, fills and deletes a group", async () => {
    const call = as((await signIn()).cookie);
    const { status, body: group } = await call("POST", "/api/groups", { name: "  Co-op   night ", appids: [3, 1] });
    expect(status).toBe(201);
    expect(group).toMatchObject({ name: "Co-op night", appids: [1, 3], shareSlug: null });
    const path = `/api/groups/${group.id}`;
    expect((await call("PATCH", path, { name: "Weekend" })).body.name).toBe("Weekend");
    expect((await call("POST", `${path}/games`, { appids: [2, 3] })).body.appids.sort()).toEqual([1, 2, 3]);
    expect((await call("DELETE", `${path}/games`, { appids: [1] })).body.appids.sort()).toEqual([2, 3]);
    expect((await call("DELETE", path)).status).toBe(204);
    expect((await call("GET", "/api/groups")).body).toEqual([]);
  });

  it("refuses unusable names and too many games", async () => {
    const call = as((await signIn()).cookie);
    for (const name of ["", "   ", "x".repeat(61), 5]) {
      expect((await call("POST", "/api/groups", { name })).status).toBe(400);
    }
    const appids = Array.from({ length: 500 }, (_, i) => i + 1);
    const { body } = await call("POST", "/api/groups", { name: "Full", appids });
    expect(body.appids).toHaveLength(500);
    expect((await call("POST", `/api/groups/${body.id}/games`, { appids: [501] })).status).toBe(409);
  });

  it("keeps each user's groups and tags private", async () => {
    const mine = as((await signIn()).cookie);
    const other = as((await signIn(OTHER_ID)).cookie);
    const { body: group } = await mine("POST", "/api/groups", { name: "Mine", appids: [1] });
    await mine("POST", "/api/labels", { label: "Cozy", appids: [1] });
    expect((await other("GET", "/api/groups")).body).toEqual([]);
    expect((await other("GET", "/api/labels")).body).toEqual({});
    expect((await other("PATCH", `/api/groups/${group.id}`, { name: "Taken" })).status).toBe(404);
    expect((await other("POST", `/api/groups/${group.id}/games`, { appids: [2] })).status).toBe(404);
    expect((await other("DELETE", `/api/groups/${group.id}`)).status).toBe(404);
  });

  it("shares a group by link until sharing is turned off", async () => {
    const call = as((await signIn()).cookie);
    const { body: group } = await call("POST", "/api/groups", { name: "Gift ideas", appids: [10] });
    const { body: shared } = await call("PATCH", `/api/groups/${group.id}`, { shared: true });
    expect(shared.shareSlug).toMatch(/^[a-f0-9]{32}$/);
    stubFetch(() => ({ response: { store_items: [storeItem(10, 500)] } }));
    const open = await request(`/api/shared/${shared.shareSlug}`);
    const body = await open.text();
    expect(JSON.parse(body)).toMatchObject({ name: "Gift ideas", games: [{ appid: 10 }] });
    expect(body).not.toContain(STEAM_ID);
    await call("PATCH", `/api/groups/${group.id}`, { shared: false });
    expect((await request(`/api/shared/${shared.shareSlug}`)).status).toBe(404);
  });

  it("treats tags that differ only in capitals as one tag", async () => {
    const call = as((await signIn()).cookie);
    await call("POST", "/api/labels", { label: "Pixel art", appids: [1] });
    expect((await call("POST", "/api/labels", { label: "PIXEL ART", appids: [1, 2] })).body).toEqual({
      "Pixel art": [1, 2],
    });
    expect((await call("DELETE", "/api/labels", { label: "pixel art", appids: [1, 2] })).body).toEqual({});
  });

  it("deletes everything stored for the user", async () => {
    const { cookie } = await signIn();
    const call = as(cookie);
    await call("POST", "/api/groups", { name: "Gone", appids: [1] });
    await call("POST", "/api/labels", { label: "Gone", appids: [1] });
    expect((await call("DELETE", "/api/account")).status).toBe(204);
    for (const table of ["users", "groups", "group_games", "labels"]) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
    expect((await call("GET", "/api/me")).status).toBe(401);
  });
});

describe("price history", () => {
  const game = (appid: number, cents: number, regular = 1000) => toGame(storeItem(appid, cents, regular));
  const count = async () =>
    (await env.DB.prepare("SELECT COUNT(*) AS n FROM price_points").first<{ n: number }>())!.n;

  it("stores a price only when it changes", async () => {
    await recordPrices(env.DB, [game(1, 1000)], "US", 100);
    await recordPrices(env.DB, [game(1, 1000)], "US", 200);
    expect(await count()).toBe(1);
    await recordPrices(env.DB, [game(1, 500)], "US", 300);
    await recordPrices(env.DB, [game(1, 1000)], "US", 400);
    expect(await count()).toBe(3);
  });

  it("finds the lowest price in effect since a date", async () => {
    await recordPrices(env.DB, [game(1, 1000)], "US", 100);
    await recordPrices(env.DB, [game(1, 200)], "US", 200);
    await recordPrices(env.DB, [game(1, 800)], "US", 300);
    await recordPrices(env.DB, [game(1, 600)], "US", 400);
    const low = async (since: number) => (await lowestSince(env.DB, [1, 2], "US", since))[1];
    expect(await low(0)).toEqual({ low: 200, at: 200, knownFrom: 100 });
    // The 200 price was still in effect at 250, then ended at 300.
    expect(await low(250)).toEqual({ low: 200, at: 250, knownFrom: 100 });
    expect(await low(350)).toEqual({ low: 600, at: 400, knownFrom: 100 });
    expect(await low(900)).toEqual({ low: 600, at: 900, knownFrom: 100 });
    expect(await lowestSince(env.DB, [1], "DE", 0)).toEqual({});
  });

  it("refreshes games that have not been checked recently", async () => {
    const day = 86_400;
    await recordPrices(env.DB, [game(1, 1000), game(2, 1000)], "US", 100);
    const mock = stubFetch(() => ({ response: { store_items: [storeItem(1, 300, 1000)] } }));
    await refreshTracked(env.DB, 100 + day);
    expect((await lowestSince(env.DB, [1], "US", 0))[1]?.low).toBe(300);
    await refreshTracked(env.DB, 200 + day); // Game 2 had no price, yet must not be asked for again.
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("imports past prices from IsThereAnyDeal when a key is set", async () => {
    const { cookie } = await signIn();
    const headers = { Cookie: cookie };
    env.ITAD_API_KEY = "test-key";
    try {
      await recordPrices(env.DB, [game(1, 1000), game(2, 1000)], "US", 1_798_000_000);
      const mock = stubFetch((url, init) => {
        expect(new Headers(init?.headers).get("ITAD-API-Key")).toBe("test-key");
        if (url.pathname === "/lookup/id/shop/61/v1") return { "app/1": "uuid-1", "app/2": null };
        expect(url.pathname).toBe("/games/history/v2");
        expect(url.searchParams.get("id")).toBe("uuid-1");
        const deal = { price: { amountInt: 250 }, regular: { amountInt: 1000 }, cut: 75 };
        return [{ timestamp: "2026-06-25T19:00:00+02:00", deal }, { timestamp: "2026-01-01T00:00:00Z", deal: null }];
      });
      const since = { appids: [1, 2], since: 0 };
      const before = await request("/api/prices/since", { method: "POST", json: since, headers });
      expect(await before.json()).toMatchObject({ missing: [1, 2] });
      await request("/api/prices/import", { method: "POST", json: { appids: [1, 2] }, headers });
      const after = await request("/api/prices/since", { method: "POST", json: since, headers });
      expect(await after.json()).toMatchObject({
        missing: [],
        prices: { 1: { low: 250, at: Date.parse("2026-06-25T17:00:00Z") / 1000 }, 2: { low: 1000 } },
      });
      expect(mock).toHaveBeenCalledTimes(2);
    } finally {
      env.ITAD_API_KEY = "off";
    }
  });
});
