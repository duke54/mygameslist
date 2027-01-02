import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../../src/worker/env";
import { app } from "../../src/worker/index";
import { lowestSince, pastLows, recordPrices, refreshTracked } from "../../src/worker/prices";
import { toGame } from "../../src/worker/steam";

const ORIGIN = "https://games.test";
const STEAM_ID = "76561198000000001";
const OTHER_ID = "76561198000000002";
const THIRD_ID = "76561198000000003";
const TABLES = ["alerts", "notices", "devices", "recommendations", "friendships", "group_games", "groups", "dynamic_groups", "purchase_games", "purchases", "labels", "users", "price_points", "tracked_games"];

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
  env = { DB: await server.getD1Database("DB"), SESSION_SECRET: "test-secret", ITAD_API_KEY: "off", PUSH_KEYS: "off", STEAM_API_KEY: "off" };
  for (const file of readdirSync("migrations").sort()) await migrate(file);
});

async function migrate(file: string) {
  const sql = readFileSync(`migrations/${file}`, "utf8").replace(/--.*$/gm, "");
  for (const statement of sql.split(";")) {
    if (statement.trim()) await env.DB.prepare(statement).run();
  }
}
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
async function signIn(steamId = STEAM_ID, change: (q: URLSearchParams) => void = () => {}, valid = true, to = "") {
  const start = await request(`/auth/steam${to && `?to=${encodeURIComponent(to)}`}`);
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

const as = (cookie: string) => async (method: string, path: string, json?: unknown) => {
  const res = await request(path, { method, json, headers: { Cookie: cookie } });
  return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as any) };
};

describe("encryption", () => {
  it("moves public addresses to https before anything else happens", async () => {
    const res = await app.request("http://games.example.dev/auth/steam?to=%2F", {}, env);
    expect(res.status).toBe(308);
    expect(res.headers.get("Location")).toBe("https://games.example.dev/auth/steam?to=%2F");
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("leaves computers and home networks alone", async () => {
    for (const host of ["localhost:5173", "192.168.1.20:5173", "[::1]:5173", "my-desktop:5173", "my-desktop.local:5173"]) {
      const res = await app.request(`http://${host}/api/me`, {}, env);
      expect([host, res.status, res.headers.get("Strict-Transport-Security")]).toEqual([host, 401, null]);
    }
  });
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
    expect(await me.json()).toMatchObject({ steamId: STEAM_ID, country: "US", canImportPrices: false, newRecommendations: 0 });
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
        total_matching: 12,
        query_summary: { review_score: 8, review_score_desc: "Very Positive" },
        reviews: [
          { recommendationid: "9", language: "german", author: { steamid: OTHER_ID, playtime_at_review: 90 }, review: "Good", timestamp_created: 5, voted_up: true, votes_up: 3, votes_funny: 4294967295 },
        ],
      },
    }));
    const get = (path: string) => request(path, { headers: { Cookie: cookie } });
    const res = await get("/api/reviews/620?order=newest&kind=negative&cursor=a%2Bb%3D");
    const text = await res.text();
    expect(text).not.toContain(OTHER_ID);
    expect(JSON.parse(text)).toEqual({
      next: "page2==",
      total: 12,
      label: "Very Positive",
      reviews: [{ id: "9", positive: true, language: "german", text: "Good", created: 5, minutes: 90, helpful: 3, funny: 0, receivedFree: false, earlyAccess: false }],
    });
    const asked = JSON.parse(new URL(String(mock.mock.calls[0]![0])).searchParams.get("input_json")!);
    expect(asked).toMatchObject({ appid: 620, filter: 1, review_type: 2, purchase_type: 1, languages: ["english"], day_range: 0, use_review_quality: true, cursor: "a+b=" });
    for (const part of ["date_range_start", "playtime_min_hours", "playtime_max_hours", "primarily_steam_deck"]) expect(asked).not.toHaveProperty(part);

    for (const path of ["abc", "0", "620?order=toString", "620?kind=bad", "620?source=x", "620?period=toString", "620?languages=english,klingon", "620?languages=", "620?min=-1", "620?max=0", "620?max=99999", "620/counts?kind=bad", "x/counts", `620?cursor=${"x".repeat(201)}`]) {
      expect((await get(`/api/reviews/${path}`)).status, path).toBe(400);
    }
    for (const path of ["620", "620/counts"]) expect((await request(`/api/reviews/${path}`)).status).toBe(401);
  });

  it("passes every review filter on to Steam, and counts what each choice would show", async () => {
    const { cookie } = await signIn();
    const asked: any[] = [];
    stubFetch((url) => {
      const input = JSON.parse(url.searchParams.get("input_json")!);
      asked.push(input);
      const total = input.purchase_type === 0 ? 7 : input.purchase_type === 2 ? 3 : input.languages[0] === "all" ? 90 : input.review_type === 0 ? 20 : 10;
      return { response: { total_matching: total, query_summary: input.review_type === 0 ? { total_positive: 15, total_negative: 5, review_score: 0, review_score_desc: "3 user reviews" } : {} } };
    });
    const filters = "kind=positive&source=all&period=quarter&languages=german,french,german&min=1&max=20&deck=1&quality=0";
    const get = async (path: string) => (await request(`/api/reviews/${path}`, { headers: { Cookie: cookie } })).json() as any;
    expect(await get(`620?${filters}`)).toEqual({ reviews: [], next: null, total: 10, label: null });
    expect(asked[0]).toMatchObject({ review_type: 1, languages: ["german", "french"], playtime_min_hours: 1, playtime_max_hours: 20, primarily_steam_deck: true, use_review_quality: false });
    expect(asked[0].date_range_end - asked[0].date_range_start).toBe(91 * 86_400);
    expect(asked[0].date_range_end * 1000).toBeGreaterThan(Date.now());
    expect(await get("620?languages=all")).toMatchObject({ label: null });
    expect(asked[1].languages).toEqual(["all"]);
    asked.length = 0;
    expect(await get(`620/counts?${filters}`)).toEqual({ kind: { all: 20, positive: 15, negative: 5 }, source: { all: 10, steam: 7, other: 3 }, languages: { english: 10, all: 90 } });
    expect(asked.every((a) => a.playtime_min_hours === 1 && a.num_per_page === 1)).toBe(true);
  });

  it("puts a game's page together from Steam's answers", async () => {
    const { cookie } = await signIn();
    const asked: string[] = [];
    stubFetch((url) => {
      asked.push(url.pathname);
      if (url.pathname.includes("GetStoreCategories")) return { response: { categories: [{ categoryid: 9, display_name: "Co-op" }] } };
      if (url.pathname.includes("GetNumberOfCurrentPlayers")) return { response: { player_count: 1234 } };
      if (url.hostname === "store.steampowered.com") {
        return { 620: { success: true, data: { dlc: [7], pc_requirements: { minimum: "<strong>Minimum:</strong><br><ul><li><strong>OS:</strong> Windows 10<br></li></ul>" }, mac_requirements: [], reviews: "&quot;Great&quot;<br>9/10", metacritic: { score: 95, url: "javascript:alert(1)" }, website: "https://game.test/", legal_notice: "&copy; Maker" } } };
      }
      return {
        response: {
          store_items: [
            {
              appid: 620,
              name: "Portal 2",
              basic_info: { short_description: "Fun", developers: [{ name: "Valve" }] },
              full_description_bbcode: "[b]Hi[/b]",
              screenshots: { all_ages_screenshots: [{ filename: "steam/apps/620/b.jpg?t=1", ordinal: 1 }, { filename: "steam/apps/620/a.jpg?t=1", ordinal: 0 }], mature_content_screenshots: [{ filename: "steam/apps/620/c.jpg" }] },
              trailers: { highlights: [{ trailer_name: "One", trailer_url_format: "steam/apps/${FILENAME}?t=2", screenshot_full: "9/movie.jpg", adaptive_trailers: [{ cdn_path: "620/x/dash.mpd", encoding: "dash_h264" }, { cdn_path: "620/x/hls.m3u8", encoding: "hls_h264" }], microtrailer: [{ filename: "620/x/micro.mp4", type: "video/mp4" }], all_ages: true }] },
              supported_languages: [{ elanguage: 0, eadditionallanguage: -1, supported: true, full_audio: true }, { elanguage: 99 }],
              platforms: { windows: true, steamos_linux: true, steam_deck_compat_category: 3 },
              categories: { supported_player_categoryids: [9, 1000] },
              game_rating: { rating: "t", descriptors: ["Mild Violence"], image_url: "public/shared/images/game_ratings/ESRB/t.png" },
              purchase_options: [{ purchase_option_name: "Portal 2", formatted_final_price: "$1.99", formatted_original_price: "$9.99", discount_pct: 80 }],
              links: [{ link_type: 1, url: "https://www.youtube.com/valve" }, { link_type: 3, url: "ftp://bad.test" }],
            },
          ],
        },
      };
    });
    const res = await request("/api/games/620/details", { headers: { Cookie: cookie } });
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=600");
    const assets = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";
    expect(await res.json()).toMatchObject({
      summary: "Fun", description: "[b]Hi[/b]", developers: ["Valve"], publishers: [], adultsOnly: false, players: 1234, baseGame: null,
      images: [
        { small: `${assets}/620/a.600x338.jpg?t=1`, large: `${assets}/620/a.1920x1080.jpg?t=1`, mature: false },
        { small: `${assets}/620/b.600x338.jpg?t=1`, mature: false },
        { small: `${assets}/620/c.600x338.jpg`, mature: true },
      ],
      videos: [{ name: "One", poster: `${assets}/9/movie.jpg?t=2`, stream: "https://video.akamai.steamstatic.com/store_trailers/620/x/hls.m3u8", preview: "https://video.akamai.steamstatic.com/store_trailers/620/x/micro.mp4", mature: false }],
      languages: [{ name: "English", interface: true, audio: true, subtitles: false }],
      systems: ["Windows", "Linux"], deck: "verified", features: ["Co-op"],
      editions: [{ name: "Portal 2", text: "$1.99", regularText: "$9.99", discount: 80 }],
      rating: { agency: "ESRB", name: "Teen", reasons: ["Mild Violence"] },
      links: [{ name: "YouTube", url: "https://www.youtube.com/valve" }],
      store: { dlc: [7], requirements: [{ system: "Windows", minimum: "OS: Windows 10", recommended: "" }], press: '"Great"\n9/10', metacritic: null, legal: "© Maker", website: "https://game.test/" },
    });
    expect(asked).toHaveLength(4);
  });

  it("shows a game's page without the parts that Steam does not answer", async () => {
    const { cookie } = await signIn();
    const get = (path = "620/details") => request(`/api/games/${path}`, { headers: { Cookie: cookie } });
    stubFetch((url) => (url.pathname.includes("GetItems") ? { response: { store_items: [{ appid: 620, name: "Portal 2" }] } } : new Response("", { status: 429 })));
    expect(await (await get()).json()).toMatchObject({ images: [], videos: [], editions: [], features: [], players: null, store: null, rating: null });
    stubFetch(() => ({ response: { store_items: [{ appid: 620, success: 15 }] } }));
    expect((await get()).status).toBe(404);
    stubFetch(() => new Response("", { status: 500 }));
    expect((await get()).status).toBe(502);
    for (const path of ["x/details", "0/news", "-1/achievements", "620/news?before=x"]) expect((await get(path)).status, path).toBe(400);
    for (const part of ["details", "news", "achievements"]) expect((await request(`/api/games/620/${part}`)).status).toBe(401);
  });

  it("lists the developer's news and the achievements of a game", async () => {
    const { cookie } = await signIn();
    const get = async (path: string) => (await request(`/api/games/620/${path}`, { headers: { Cookie: cookie } })).json();
    const news = (gid: number) => ({ gid: String(gid), title: "A &amp; B", url: `https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/${gid}`, contents: "[p]Hi[/p]", date: 1000 - gid, feedname: "steam_community_announcements", tags: gid === 1 ? ["patchnotes"] : undefined });
    const mock = stubFetch(() => ({ appnews: { newsitems: Array.from({ length: 10 }, (_, i) => news(i + 1)) } }));
    const page = (await get("news?before=999")) as { items: unknown[]; next: number };
    expect(page.items[0]).toEqual({ id: "1", title: "A & B", at: 999, url: "https://store.steampowered.com/news/externalpost/steam_community_announcements/1", text: "[p]Hi[/p]", update: true });
    expect(page.next).toBe(989);
    expect(String(mock.mock.calls[0]![0])).toContain("enddate=999");
    stubFetch(() => new Response("", { status: 403 }));
    expect(await get("news")).toEqual({ items: [], next: null });
    stubFetch(() => ({ response: { achievements: [
      { localized_name: "Rare", localized_desc: "", icon: "../x.jpg", hidden: true, player_percent_unlocked: "1.5" },
      { localized_name: "Common", localized_desc: "Start", icon: "ab12.jpg", player_percent_unlocked: "80.1" },
      { localized_name: "Old", archived: true },
    ] } }));
    expect(await get("achievements")).toEqual([
      { name: "Common", text: "Start", icon: "https://shared.akamai.steamstatic.com/community_assets/images/apps/620/ab12.jpg", percent: 80.1, hidden: false },
      { name: "Rare", text: "", icon: null, percent: 1.5, hidden: true },
    ]);
  });

  it("ends the reviews when Steam has no more, and reports when Steam refuses", async () => {
    const { cookie } = await signIn();
    const get = () => request("/api/reviews/620?cursor=same", { headers: { Cookie: cookie } });
    stubFetch(() => ({ response: { reviews: [], cursor: "same" } }));
    expect(await (await get()).json()).toEqual({ reviews: [], next: null, total: 0, label: null });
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
      categories: { supported_player_categoryids: [2], feature_categoryids: [22, 23], controller_categoryids: [28] },
      platforms: { windows: true, steamos_linux: true, steam_deck_compat_category: 3 },
      supported_languages: [{ elanguage: 0 }, { elanguage: -1, eadditionallanguage: 8 }, { eadditionallanguage: 99 }],
    });
    const planned = (coming_soon_display: string, is_coming_soon = true) => toGame({ id: 9, name: "Nine", release: { is_coming_soon, steam_release_date: 1_800_000_000, coming_soon_display } }).expected;
    expect(planned("date_quarter")).toEqual({ at: 1_800_000_000, by: "quarter" });
    expect([planned("text_comingsoon"), planned("date_full", false), game.expected]).toEqual([null, null, null]);
    expect(game).toMatchObject({ kind: "dlc", traits: [2, 22, 23, 28], systems: ["windows", "linux"], deck: "verified", languages: [0, 108] });
    expect(toGame({ id: 8, name: "Eight", platforms: { steam_deck_compat_category: 1 } })).toMatchObject({ kind: "game", traits: [], systems: [], deck: null, languages: [] });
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

  it("gives every group a name of its own", async () => {
    const call = as((await signIn()).cookie);
    const { body: a } = await call("POST", "/api/groups", { name: "Co-op", appids: [1] });
    const { body: b } = await call("POST", "/api/groups", { name: "Inside", parent: a.id });
    expect(await call("POST", "/api/groups", { name: " CO-OP ", appids: [2] })).toMatchObject({ status: 409, body: { error: "name_taken" } });
    expect((await call("PATCH", `/api/groups/${b.id}`, { name: "co-op" })).status).toBe(409);
    expect((await call("PATCH", `/api/groups/${a.id}`, { name: "CO-OP" })).body.name).toBe("CO-OP");
    expect((await call("GET", "/api/groups")).body.map((g: any) => [g.name, g.appids])).toEqual([["CO-OP", [1]], ["Inside", []]]);
    // Someone else can use the same name.
    expect((await as((await signIn(OTHER_ID)).cookie)("POST", "/api/groups", { name: "Co-op" })).status).toBe(201);
  });

  it("gathers games in the Collection, which leaves them in their group", async () => {
    const call = as((await signIn()).cookie);
    const other = as((await signIn(OTHER_ID)).cookie);
    const { body: group } = await call("POST", "/api/groups", { name: "Collection", appids: [1, 2] });
    const { body: empty } = await call("GET", "/api/collection");
    expect(empty).toMatchObject({ name: "Collection", appids: [], alert: null, shareSlug: null });
    expect((await call("POST", "/api/collection/games", { appids: [2, 9] })).body).toMatchObject({ id: empty.id, appids: [2, 9] });
    expect((await call("GET", "/api/groups")).body).toMatchObject([{ id: group.id, appids: [1, 2] }]);
    // Moving a game to another group does not touch the Collection either.
    await call("POST", "/api/groups", { name: "B", appids: [2] });
    expect((await call("GET", "/api/collection")).body.appids).toEqual([2, 9]);
    expect((await call("DELETE", "/api/collection/games", { appids: [2] })).body.appids).toEqual([9]);
    expect((await call("POST", "/api/collection/games", { appids: [] })).status).toBe(200);
    expect((await call("POST", "/api/collection/games", { appids: ["x"] })).status).toBe(400);
    expect((await call("POST", "/api/collection/games", { appids: Array.from({ length: 500 }, (_, i) => i + 10) })).status).toBe(409);
    // It belongs to one person, and is no group that could be renamed, deleted or used as one.
    expect((await other("GET", "/api/collection")).body).toMatchObject({ appids: [] });
    expect((await other("PATCH", `/api/groups/${empty.id}`, { shared: true })).status).toBe(404);
    for (const change of [{ name: "Mine" }, { icon: "swords" }]) expect((await call("PATCH", `/api/groups/${empty.id}`, change)).status).toBe(400);
    expect((await call("DELETE", `/api/groups/${empty.id}`)).status).toBe(404);
    expect((await call("POST", `/api/groups/${empty.id}/games`, { appids: [1] })).status).toBe(404);
    expect((await call("POST", "/api/groups", { name: "Inside", parent: empty.id })).status).toBe(400);
  });

  it("shares the Collection as it is at the moment", async () => {
    const call = as((await signIn()).cookie);
    const { body: made } = await call("POST", "/api/collection/games", { appids: [5] });
    const { body: shared } = await call("PATCH", `/api/groups/${made.id}`, { shared: true });
    expect(shared).toMatchObject({ id: made.id, appids: [5], shareSlug: expect.any(String) });
    await call("POST", "/api/collection/games", { appids: [6] });
    stubFetch(() => ({ response: { store_items: [storeItem(5, 100), storeItem(6, 200)] } }));
    const res = await request(`/api/shared/${shared.shareSlug}`);
    expect(((await res.json()) as any)).toMatchObject({ name: "Collection", games: [{ appid: 5 }, { appid: 6 }] });
    expect((await call("PATCH", `/api/groups/${made.id}`, { shared: false })).body.shareSlug).toBeNull();
  });

  it("gives a group an icon", async () => {
    const call = as((await signIn()).cookie);
    const { body: group } = await call("POST", "/api/groups", { name: "Fights" });
    const path = `/api/groups/${group.id}`;
    expect(group.icon).toBeNull();
    expect((await call("PATCH", path, { icon: "swords.red" })).body).toMatchObject({ name: "Fights", icon: "swords.red" });
    for (const icon of ["", "<svg>", "a b", "x".repeat(41), 5]) expect((await call("PATCH", path, { icon })).status, String(icon)).toBe(400);
    expect((await call("GET", "/api/groups")).body[0].icon).toBe("swords.red");
    expect((await call("PATCH", path, { icon: null })).body.icon).toBeNull();
  });

  it("creates empty tags, and renames, merges and deletes tags", async () => {
    const call = as((await signIn()).cookie);
    expect((await call("POST", "/api/labels", { label: "Short", appids: [] })).body).toEqual({ Short: [] });
    expect((await call("POST", "/api/labels", { label: "short", appids: [4] })).body).toEqual({ Short: [4] });
    await call("DELETE", "/api/labels", { label: "Short", appids: [4] });
    expect((await call("POST", "/api/labels", { label: "Long", appids: [1, 2] })).body).toEqual({ Long: [1, 2], Short: [] });
    expect((await call("PATCH", "/api/labels", { label: "Long", name: "LONG" })).body).toEqual({ LONG: [1, 2], Short: [] });
    await call("POST", "/api/labels", { label: "Short", appids: [2, 3] });
    expect((await call("PATCH", "/api/labels", { label: "LONG", name: "short" })).body).toEqual({ Short: [1, 2, 3] });
    expect((await call("PATCH", "/api/labels", { label: "Short", name: " " })).status).toBe(400);
    expect((await as((await signIn(OTHER_ID)).cookie)("DELETE", "/api/labels", { label: "Short" })).body).toEqual({});
    expect((await call("GET", "/api/labels")).body).toEqual({ Short: [1, 2, 3] });
    expect((await call("DELETE", "/api/labels", { label: "SHORT" })).body).toEqual({});
  });

  it("keeps a game in one group at a time", async () => {
    const call = as((await signIn()).cookie);
    const other = as((await signIn(OTHER_ID)).cookie);
    const { body: theirs } = await other("POST", "/api/groups", { name: "Theirs", appids: [1, 2] });
    const { body: a } = await call("POST", "/api/groups", { name: "A", appids: [1, 2, 3] });
    const { body: b } = await call("POST", "/api/groups", { name: "B", appids: [2] });
    const contents = async () => Object.fromEntries((await call("GET", "/api/groups")).body.map((g: any) => [g.name, g.appids.sort()]));
    expect(await contents()).toEqual({ A: [1, 3], B: [2] });
    expect((await call("POST", `/api/groups/${b.id}/games`, { appids: [2, 3] })).body.appids.sort()).toEqual([2, 3]);
    expect(await contents()).toEqual({ A: [1], B: [2, 3] });
    await call("DELETE", `/api/groups/${a.id}/games`, { appids: [1, 2] });
    expect(await contents()).toEqual({ A: [], B: [2, 3] });
    expect((await other("GET", "/api/groups")).body).toMatchObject([{ id: theirs.id, appids: [1, 2] }]);
  });

  it("keeps the order that the person gives the groups", async () => {
    const call = as((await signIn()).cookie);
    const other = as((await signIn(OTHER_ID)).cookie);
    const ids: string[] = [];
    for (const name of ["A", "B", "C"]) ids.push((await call("POST", "/api/groups", { name })).body.id);
    const theirs = (await other("POST", "/api/groups", { name: "Theirs" })).body.id;
    const names = async () => (await call("GET", "/api/groups")).body.map((g: any) => g.name).join("");
    expect(await names()).toBe("ABC");
    expect((await call("PUT", "/api/groups/order", { ids: [ids[2], ids[0], ids[1]] })).status).toBe(204);
    expect(await names()).toBe("CAB");
    for (const bad of [undefined, "x", [ids[0]], [ids[0], ids[0], ids[1]], [ids[0], ids[1], theirs]]) {
      expect((await call("PUT", "/api/groups/order", { ids: bad })).status).toBe(409);
    }
    await call("POST", "/api/groups", { name: "D" });
    expect(await names()).toBe("CABD");
  });

  it("puts groups inside groups", async () => {
    const call = as((await signIn()).cookie);
    const other = as((await signIn(OTHER_ID)).cookie);
    const make = async (name: string, parent: unknown = null, appids: number[] = []) => call("POST", "/api/groups", { name, parent, appids });
    const theirs = (await other("POST", "/api/groups", { name: "Theirs" })).body.id;
    const a = (await make("A", null, [1])).body.id;
    const b = (await make("B", a, [2])).body;
    expect(b.parent).toBe(a);
    const c = (await make("C", b.id, [3])).body.id;
    for (const bad of [theirs, "gone", 5]) expect((await make("Bad", bad)).status).toBe(400);
    const drawn = async () => (await call("GET", "/api/groups")).body.map((g: any) => `${g.name}<${g.parent ?? ""}`).join(" ");
    const place = (id: string, parent: unknown) => call("PUT", "/api/groups/order", { ids: [c, a, b.id], move: { id, parent } });
    // Never inside itself, nor in someone else's group.
    expect((await place(a, c)).status).toBe(409);
    expect((await place(a, theirs)).status).toBe(409);
    expect((await place(theirs, null)).status).toBe(400);
    expect(await drawn()).toBe(`A< B<${a} C<${b.id}`);
    expect((await place(c, a)).status).toBe(204);
    expect(await drawn()).toBe(`C<${a} A< B<${a}`);
    await place(c, b.id);

    // What a deleted group held moves up one level.
    expect((await call("DELETE", `/api/groups/${b.id}`)).status).toBe(204);
    expect(await drawn()).toBe(`C<${a} A<`);
    expect((await call("GET", "/api/groups")).body.find((g: any) => g.name === "A").appids.sort()).toEqual([1, 2]);
    expect((await call("DELETE", `/api/groups/${a}`)).status).toBe(204);
    expect(await drawn()).toBe("C<");

    let last = c;
    for (const name of ["2", "3", "4", "5"]) last = (await make(name, last)).body.id;
    expect(await make("6", last)).toMatchObject({ status: 409, body: { error: "too_deep" } });
  });

  it("does not delete a group when its games find no room one level up", async () => {
    const call = as((await signIn()).cookie);
    const full = (await call("POST", "/api/groups", { name: "Full", appids: Array.from({ length: 500 }, (_, i) => i + 1) })).body.id;
    const inner = (await call("POST", "/api/groups", { name: "Inner", appids: [501], parent: full })).body.id;
    expect(await call("DELETE", `/api/groups/${inner}`)).toMatchObject({ status: 409, body: { error: "group_full" } });
    expect((await call("GET", "/api/groups")).body).toHaveLength(2);
  });

  it("saves filters as dynamic lists", async () => {
    const call = as((await signIn()).cookie);
    const other = as((await signIn(OTHER_ID)).cookie);
    const make = async (name: string, query: unknown = "sale=1&off=50") => call("POST", "/api/dynamic", { name, query });
    const a = await make("Half price");
    expect(a).toMatchObject({ status: 201, body: { name: "Half price", query: "sale=1&off=50" } });
    const b = (await make("Short", "max=5")).body;
    for (const bad of [undefined, 5, "", "x".repeat(4001)]) expect((await make("Bad", bad ?? null)).status).toBe(400);
    expect((await make(" ")).status).toBe(400);

    const path = `/api/dynamic/${a.body.id}`;
    expect((await call("PATCH", path, { query: "sale=1" })).body).toEqual({ id: a.body.id, name: "Half price", query: "sale=1" });
    expect((await call("PATCH", path, { name: "Sales" })).body).toEqual({ id: a.body.id, name: "Sales", query: "sale=1" });
    expect((await call("PATCH", path, { query: "" })).status).toBe(400);
    expect((await call("PUT", "/api/dynamic/order", { ids: [b.id, a.body.id] })).status).toBe(204);
    expect((await call("PUT", "/api/dynamic/order", { ids: [b.id] })).status).toBe(409);
    expect((await call("GET", "/api/dynamic")).body.map((g: any) => g.name)).toEqual(["Short", "Sales"]);

    // They belong to one person.
    expect((await other("GET", "/api/dynamic")).body).toEqual([]);
    expect((await other("PATCH", path, { name: "Mine" })).status).toBe(404);
    expect((await other("DELETE", path)).status).toBe(404);
    expect((await call("DELETE", path)).status).toBe(204);
    for (let i = 1; i < 50; i++) await make(`Group ${i}`);
    expect(await make("One more")).toMatchObject({ status: 409, body: { error: "too_many_dynamic" } });
  });

  it("does not move games when the group has no room", async () => {
    const call = as((await signIn()).cookie);
    const { body: full } = await call("POST", "/api/groups", { name: "Full", appids: Array.from({ length: 500 }, (_, i) => i + 1) });
    await call("POST", "/api/groups", { name: "Other", appids: [501] });
    expect((await call("POST", `/api/groups/${full.id}/games`, { appids: [501] })).status).toBe(409);
    expect((await call("GET", "/api/groups")).body.find((g: any) => g.name === "Other").appids).toEqual([501]);
  });

  it("turns older groups that share games into folders", async () => {
    const cookies = [(await signIn()).cookie, (await signIn(OTHER_ID)).cookie];
    const call = as(cookies[0]!);
    const ids: Record<string, string> = {};
    for (const name of ["Old", "Middle", "New"]) ids[name] = (await call("POST", "/api/groups", { name })).body.id;
    const theirs = (await as(cookies[1]!)("POST", "/api/groups", { name: "Theirs", appids: [1] })).body;
    const put = (name: string, appid: number, at: number) =>
      env.DB.prepare("INSERT INTO group_games (group_id, appid, added_at) VALUES (?1, ?2, ?3)").bind(ids[name]!, appid, at).run();
    await put("Old", 1, 10);
    await put("Middle", 1, 20);
    await put("New", 1, 30);
    await put("Old", 2, 50);
    await put("New", 2, 40);
    await put("Middle", 3, 10);
    await migrate("0004_folders.sql");

    const groups = (await call("GET", "/api/groups")).body;
    expect(Object.fromEntries(groups.map((g: any) => [g.name, g.appids]))).toEqual({ Old: [2], Middle: [3], New: [1] });
    expect((await as(cookies[1]!)("GET", "/api/groups")).body).toMatchObject([{ id: theirs.id, appids: [1] }]);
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

  it("shares the groups inside a shared one as part of it", async () => {
    const call = as((await signIn()).cookie);
    const outer = (await call("POST", "/api/groups", { name: "Outer", appids: [10] })).body.id;
    const inner = (await call("POST", "/api/groups", { name: "Inner", appids: [20], parent: outer })).body.id;
    const { shareSlug } = (await call("PATCH", `/api/groups/${outer}`, { shared: true })).body;
    const own = (await call("PATCH", `/api/groups/${inner}`, { shared: true })).body.shareSlug;
    stubFetch((url) => ({ response: { store_items: JSON.parse(url.searchParams.get("input_json")!).ids.map(({ appid }: any) => storeItem(appid, 500)) } }));
    const games = async (slug: string) => ((await (await request(`/api/shared/${slug}`)).json()) as any).games.map((g: any) => g.appid).sort();
    expect(await games(shareSlug)).toEqual([10, 20]);
    expect(await games(own)).toEqual([20]);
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
    await call("POST", "/api/dynamic", { name: "Gone", query: "sale=1" });
    await env.DB.prepare("INSERT INTO purchases VALUES ('p', ?1, 'Gone', 'US', 1)").bind(STEAM_ID).run();
    await env.DB.prepare("INSERT INTO purchase_games VALUES ('p', 1, 'Gone', 1, 2, '$0.01', 0, 1, 'bought', 'person', 1)").run();
    expect((await call("DELETE", "/api/account")).status).toBe(204);
    for (const table of ["users", "groups", "group_games", "dynamic_groups", "purchases", "purchase_games", "labels"]) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
    expect((await call("GET", "/api/me")).status).toBe(401);
  });
});

describe("purchases", () => {
  const DAY = 86_400;
  let wishlist: number[];
  let owned: number[] | null;
  let keys: (string | null)[];
  const start = async () => {
    wishlist = [1, 2, 3];
    owned = null;
    keys = [];
    const { cookie } = await signIn();
    stubFetch((url) => {
      if (url.pathname.includes("GetWishlist")) return { response: { items: wishlist.map((appid) => ({ appid })) } };
      if (url.pathname.includes("GetOwnedGames")) {
        keys.push(url.searchParams.get("key"));
        return { response: owned ? { game_count: owned.length, games: owned.map((appid) => ({ appid })) } : {} };
      }
      const { ids } = JSON.parse(url.searchParams.get("input_json")!);
      return { response: { store_items: ids.map(({ appid }: { appid: number }) => ({ ...storeItem(appid, 400, 1000), type: appid === 3 ? 4 : 0 })) } };
    });
    return as(cookie);
  };
  const states = async (call: ReturnType<typeof as>) => {
    await call("GET", "/api/wishlist");
    return (await call("GET", "/api/purchases")).body.map((p: any) => `${p.name}: ${p.games.map((g: any) => `${g.appid} ${g.state}${g.by ? ` ${g.by}` : ""}`).join(", ")}`);
  };
  const age = (days: number) => env.DB.prepare("UPDATE purchases SET started_at = started_at - ?1").bind(days * DAY).run();

  it("counts a game as bought once it has left the wishlist", async () => {
    const call = await start();
    const { body } = await call("POST", "/api/purchases", { name: "Co-op", appids: [1, 2, 9] });
    expect((await call("GET", "/api/purchases")).body).toMatchObject([{ id: body.id, name: "Co-op", country: "US", games: [{ appid: 1, name: "Game 1", price: 400, regular: 1000, text: "$4.00", state: "waiting", by: null, wished: true }, { appid: 2 }, { appid: 9, wished: false }] }]);
    wishlist = [2, 3];
    expect(await states(call)).toEqual(["Co-op: 1 bought wishlist, 2 waiting, 9 waiting"]);
    // A private wishlist looks empty and proves nothing.
    wishlist = [];
    expect(await states(call)).toEqual(["Co-op: 1 bought wishlist, 2 waiting, 9 waiting"]);
    wishlist = [2, 3];
    await age(4);
    expect(await states(call)).toEqual(["Co-op: 1 bought wishlist, 2 missed wishlist, 9 waiting"]);
    await age(30);
    expect(await states(call)).toEqual(["Co-op: 1 bought wishlist, 2 missed wishlist, 9 missed"]);
    expect(keys).toEqual([]);
  });

  it("waits as long as the person likes, and looks again for three days", async () => {
    const call = await start();
    const hours = (n: number) => age(n / 24);
    expect((await call("GET", "/api/me")).body.purchaseWait).toBe(1);
    await call("POST", "/api/purchases", { name: "Co-op", appids: [1, 2] });
    expect(await states(call)).toEqual(["Co-op: 1 waiting, 2 waiting"]);
    expect((await call("PUT", "/api/purchases/wait", { hours: 6 })).status).toBe(204);
    expect((await call("PUT", "/api/purchases/wait", { hours: 2 })).status).toBe(400);
    expect((await call("GET", "/api/me")).body.purchaseWait).toBe(6);
    await hours(2);
    expect(await states(call)).toEqual(["Co-op: 1 waiting, 2 waiting"]);
    await hours(5);
    expect(await states(call)).toEqual(["Co-op: 1 missed wishlist, 2 missed wishlist"]);
    // The filled cart was paid later.
    wishlist = [2, 3];
    expect(await states(call)).toEqual(["Co-op: 1 bought wishlist, 2 missed wishlist"]);
    await hours(72);
    wishlist = [3];
    expect(await states(call)).toEqual(["Co-op: 1 bought wishlist, 2 missed wishlist"]);
  });

  it("asks Steam which games are owned when a key is set", async () => {
    const call = await start();
    env.STEAM_API_KEY = "0123456789ABCDEF0123456789ABCDEF";
    try {
      owned = [7];
      await call("POST", "/api/purchases", { name: "RPG", appids: [1, 2, 3, 7] });
      // 1 was bought with a key from elsewhere and stays on the wishlist. 2 was only taken off it. 3 is an add-on.
      owned = [7, 1];
      wishlist = [1];
      expect(await states(call)).toEqual(["RPG: 1 bought library, 2 waiting, 3 bought wishlist"]);
      expect(keys).toEqual(Array(2).fill(env.STEAM_API_KEY));
      // With private game details the wishlist decides.
      owned = null;
      expect(await states(call)).toEqual(["RPG: 1 bought library, 2 bought wishlist, 3 bought wishlist"]);
    } finally {
      env.STEAM_API_KEY = "off";
    }
  });

  it("follows the cart and the person's own word", async () => {
    const call = await start();
    const id = (await call("POST", "/api/purchases", { name: "Co-op", appids: [1, 2] })).body.id;
    expect((await call("PUT", `/api/purchases/${id}/added`, { appids: [2] })).status).toBe(204);
    expect(await states(call)).toEqual(["Co-op: 2 waiting"]);
    await call("PUT", `/api/purchases/${id}/added`, { appids: [1, 2] });
    expect(await states(call)).toEqual(["Co-op: 1 waiting, 2 waiting"]);
    await call("PATCH", `/api/purchases/${id}`, { appid: 1, bought: true });
    wishlist = [1, 3];
    await call("PATCH", `/api/purchases/${id}`, { appid: 2, bought: false });
    expect(await states(call)).toEqual(["Co-op: 1 bought person, 2 missed person"]);

    // Buying again moves only the games that are not decided yet.
    wishlist = [1, 2, 3];
    const next = (await call("POST", "/api/purchases", { name: "Next", appids: [2, 3] })).body.id;
    await env.DB.prepare("UPDATE purchases SET started_at = started_at + 5 WHERE id = ?1").bind(next).run();
    await call("POST", "/api/purchases", { name: "Again", appids: [2, 3] });
    expect((await states(call)).sort()).toEqual(["Again: 2 waiting, 3 waiting", "Co-op: 1 bought person, 2 missed person"]);
  });

  it("belong to one person", async () => {
    const call = await start();
    const id = (await call("POST", "/api/purchases", { name: "Mine", appids: [1] })).body.id;
    const cookie = (await signIn(OTHER_ID)).cookie;
    const other = as(cookie);
    expect((await other("GET", "/api/purchases")).body).toEqual([]);
    expect((await other("PATCH", `/api/purchases/${id}`, { appid: 1, bought: true })).status).toBe(404);
    expect((await other("DELETE", `/api/purchases/${id}`)).status).toBe(404);
    await other("PUT", `/api/purchases/${id}/added`, { appids: [] });
    expect((await call("GET", "/api/purchases")).body[0].games[0].state).toBe("waiting");
    expect((await call("DELETE", `/api/purchases/${id}`)).status).toBe(204);
    expect((await call("GET", "/api/purchases")).body).toEqual([]);
    for (const bad of [{ name: "", appids: [1] }, { name: "A", appids: [] }, { name: "A" }]) expect((await call("POST", "/api/purchases", bad)).status).toBe(400);
  });
});

describe("profiles and friends", () => {
  type Call = (method: string, path: string, json?: unknown) => Promise<{ status: number; body: any; text: string }>;

  /** Signs a person in and gives them a name. */
  async function person(steamId: string, name: string) {
    const { cookie } = await signIn(steamId);
    const call: Call = async (method, path, json) => {
      const res = await request(path, { method, json, headers: { Cookie: cookie } });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null, text };
    };
    stubFetch(() => ({ persona_name: name, avatar_url: `https://avatars.fastly.steamstatic.com/${steamId}_full.jpg` }));
    const { id } = (await call("GET", "/api/me")).body.profile;
    vi.unstubAllGlobals();
    return { call, id: id as string };
  }
  const invite = async (call: Call) => (await call("GET", "/api/invite")).body.code as string;

  /** Alex, who is friends with both Sam and Kim. Sam and Kim do not know each other. */
  async function threePeople() {
    const alex = await person(STEAM_ID, "Alex");
    const sam = await person(OTHER_ID, "Sam");
    const kim = await person(THIRD_ID, "Kim");
    const code = await invite(alex.call);
    await sam.call("POST", `/api/invites/${code}/accept`);
    await kim.call("POST", `/api/invites/${code}/accept`);
    return { alex, sam, kim };
  }
  const received = async (p: { call: Call }) => (await p.call("GET", "/api/recommendations")).body.received;

  it("starts a profile from Steam and saves changes to it", async () => {
    const { call } = await person(STEAM_ID, "Alex");
    const change = { name: " Alex  the\u202e Great ", about: "", picture: "cat", color: "teal", favorites: [620, 10] };
    expect((await call("PUT", "/api/profile", change)).body).toMatchObject({
      name: "Alex the Great",
      picture: "cat",
      image: null,
      favorites: [620, 10],
      steamImage: `https://avatars.fastly.steamstatic.com/${STEAM_ID}_full.jpg`,
    });
    const bad = [{ name: " " }, { name: "x".repeat(33) }, { about: "x".repeat(201) }, { picture: "toString" }, { color: "#fff" }, { favorites: [1, 2, 3, 4, 5, 6] }];
    for (const part of bad) expect((await call("PUT", "/api/profile", { ...change, ...part })).status, JSON.stringify(part)).toBe(400);
  });

  it("still starts a profile when Steam does not supply a name, or supplies a strange picture", async () => {
    const { cookie } = await signIn();
    stubFetch(() => ({ persona_name: "Alex", avatar_url: "https://evil.test/a.jpg" }));
    expect(await (await request("/api/me", { headers: { Cookie: cookie } })).json()).toMatchObject({ profile: { name: "Alex", image: null } });
    const other = await signIn(OTHER_ID);
    stubFetch(() => new Response("busy", { status: 503 }));
    expect(await (await request("/api/me", { headers: { Cookie: other.cookie } })).json()).toMatchObject({ profile: { name: "New player", image: null } });
  });

  it("connects two people through an invitation link, without showing a Steam ID", async () => {
    const alex = await person(STEAM_ID, "Alex");
    const sam = await person(OTHER_ID, "Sam");
    const code = await invite(alex.call);
    await alex.call("PUT", "/api/profile", { name: "Alex", about: "", picture: "cat", color: "teal", favorites: [] });

    const open = await request(`/api/invites/${code}`);
    expect(await open.json()).toEqual({ name: "Alex", picture: "cat", image: null, color: "teal" });
    expect((await request(`/api/invites/${code}/accept`, { method: "POST" })).status).toBe(401);
    expect((await alex.call("POST", `/api/invites/${code}/accept`)).body.error).toBe("own_invite");

    const accepted = await sam.call("POST", `/api/invites/${code}/accept`);
    expect(accepted.body).toMatchObject([{ name: "Alex", id: alex.id }]);
    expect(accepted.text).not.toContain(STEAM_ID);
    await sam.call("POST", `/api/invites/${code}/accept`); // A second time changes nothing.
    expect((await alex.call("GET", "/api/friends")).body).toMatchObject([{ name: "Sam", id: sam.id }]);
  });

  it("stops an earlier link once it is replaced or a friend is removed", async () => {
    const { alex, sam } = await threePeople();
    const first = await invite(alex.call);
    const second = (await alex.call("POST", "/api/invite")).body.code;
    expect((await sam.call("GET", `/api/invites/${first}`)).status).toBe(404);

    await sam.call("POST", "/api/recommendations", { appids: [1], friends: [alex.id], note: "" });
    await alex.call("POST", "/api/recommendations", { appids: [2], friends: [sam.id], note: "" });
    expect((await alex.call("DELETE", `/api/friends/${sam.id}`)).status).toBe(204);
    expect((await sam.call("GET", "/api/friends")).body).toEqual([]);
    expect((await sam.call("GET", "/api/recommendations")).body).toEqual({ received: [], sent: [] });
    expect((await sam.call("POST", `/api/invites/${second}/accept`)).status).toBe(404);
    expect((await alex.call("GET", "/api/friends")).body).toMatchObject([{ name: "Kim" }]);
    expect((await alex.call("DELETE", `/api/friends/${sam.id}`)).status).toBe(404);
  });

  it("returns to the invitation after signing in, and to nowhere else", async () => {
    const path = `/invite/${"a".repeat(32)}`;
    expect((await signIn(STEAM_ID, undefined, true, path)).done.headers.get("Location")).toBe(path);
    for (const to of ["https://evil.test/", "//evil.test", `${path}/../../x`, "/privacy"]) {
      expect((await signIn(STEAM_ID, undefined, true, to)).done.headers.get("Location"), to).toBe("/");
    }
  });

  it("recommends several games to several friends at once", async () => {
    const { alex, sam, kim } = await threePeople();
    const sent = await alex.call("POST", "/api/recommendations", { appids: [10, 20], friends: [sam.id, kim.id], note: " Great  co-op " });
    expect(sent.body).toHaveLength(4);
    for (const friend of [sam, kim]) {
      expect(await received(friend)).toMatchObject([
        { appid: 10, from: alex.id, note: "Great co-op", isNew: true, reply: null },
        { appid: 20, from: alex.id },
      ]);
    }
    // Sending again keeps the earlier note unless a new one is written.
    await alex.call("POST", "/api/recommendations", { appids: [10], friends: [sam.id], note: "" });
    expect((await received(sam))[0].note).toBe("Great co-op");
    await alex.call("POST", "/api/recommendations", { appids: [10], friends: [sam.id], note: "On sale" });
    expect((await received(sam)).map((r: any) => r.note)).toEqual(["On sale", "Great co-op"]);
    await alex.call("DELETE", "/api/recommendations", { appid: 10, friend: sam.id });
    expect((await received(sam)).map((r: any) => r.appid)).toEqual([20]);
    expect(await received(kim)).toHaveLength(2);
  });

  it("does not deliver to people who are not friends, and refuses unusable requests", async () => {
    const { alex, sam, kim } = await threePeople();
    await sam.call("POST", "/api/recommendations", { appids: [1], friends: [kim.id], note: "" });
    expect(await received(kim)).toEqual([]);
    const good = { appids: [1], friends: [sam.id], note: "" };
    const bad = [{ appids: [] }, { appids: Array.from({ length: 51 }, (_, i) => i + 1) }, { friends: [] }, { friends: [5] }, { friends: "x" }, { note: "x".repeat(281) }, { note: 5 }];
    for (const part of bad) expect((await alex.call("POST", "/api/recommendations", { ...good, ...part })).status, JSON.stringify(part)).toBe(400);
    expect(await received(sam)).toEqual([]);
  });

  it("limits how much one person can send to another", async () => {
    const { alex, sam } = await threePeople();
    for (let i = 0; i < 11; i++) {
      const appids = Array.from({ length: 50 }, (_, n) => i * 50 + n + 1);
      await alex.call("POST", "/api/recommendations", { appids, friends: [sam.id], note: "" });
    }
    expect(await received(sam)).toHaveLength(500);
  });

  it("counts new games, and shows one answer to every friend who recommended the game", async () => {
    const { alex, sam, kim } = await threePeople();
    await kim.call("POST", `/api/invites/${await invite(sam.call)}/accept`);
    for (const from of [alex, kim]) await from.call("POST", "/api/recommendations", { appids: [10], friends: [sam.id], note: "" });
    const count = async () => (await sam.call("GET", "/api/me")).body.newRecommendations;
    expect(await count()).toBe(1);
    await sam.call("POST", "/api/recommendations/seen");
    expect(await count()).toBe(0);

    expect((await sam.call("PUT", "/api/recommendations/reply", { appid: 10, reply: "interested" })).status).toBe(204);
    for (const from of [alex, kim]) {
      expect((await from.call("GET", "/api/recommendations")).body.sent).toMatchObject([{ appid: 10, to: sam.id, reply: "interested" }]);
    }
    await sam.call("PUT", "/api/recommendations/reply", { appid: 10, reply: null });
    expect((await received(sam)).every((r: any) => r.reply === null)).toBe(true);
    for (const reply of ["maybe", undefined, 1]) expect((await sam.call("PUT", "/api/recommendations/reply", { appid: 10, reply })).status).toBe(400);
  });

  it("does not ask again about a game that was already answered", async () => {
    const { alex, sam, kim } = await threePeople();
    await kim.call("POST", `/api/invites/${await invite(sam.call)}/accept`);
    await alex.call("POST", "/api/recommendations", { appids: [10], friends: [sam.id], note: "" });
    await sam.call("PUT", "/api/recommendations/reply", { appid: 10, reply: "owned" });
    await kim.call("POST", "/api/recommendations", { appids: [10], friends: [sam.id], note: "" });
    expect((await received(sam)).map((r: any) => r.reply)).toEqual(["owned", "owned"]);
  });

  it("removes a deleted person from their friends' pages", async () => {
    const { alex, sam } = await threePeople();
    await alex.call("POST", "/api/recommendations", { appids: [10], friends: [sam.id], note: "" });
    await sam.call("POST", "/api/recommendations", { appids: [10], friends: [alex.id], note: "" });
    expect((await alex.call("DELETE", "/api/account")).status).toBe(204);
    expect((await sam.call("GET", "/api/friends")).body).toEqual([]);
    expect((await sam.call("GET", "/api/recommendations")).body).toEqual({ received: [], sent: [] });
  });

  it("finds games by name", async () => {
    const { call } = await person(STEAM_ID, "Alex");
    const mock = stubFetch(() => ({ response: { store_items: [storeItem(367520, 1499), { id: 5 }] } }));
    expect((await call("GET", "/api/search?text=hollow%20kn")).body).toEqual([{ appid: 367520, name: "Game 367520", header: null }]);
    const asked = JSON.parse(new URL(String(mock.mock.calls[0]![0])).searchParams.get("input_json")!);
    expect(asked).toMatchObject({ search_term: "hollow kn", context: { country_code: "US" } });
    expect((await call("GET", "/api/search?text=%20")).status).toBe(400);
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
    // The time of the check is written once an hour at most.
    const checked = async () => (await env.DB.prepare("SELECT checked_at AS at FROM tracked_games").first<{ at: number }>())!.at;
    expect(await checked()).toBe(100);
    await recordPrices(env.DB, [game(1, 1000)], "US", 3800);
    expect(await checked()).toBe(3800);
    await env.DB.prepare("DELETE FROM tracked_games").run();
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

  it("finds the lows since the last sale, in the last year and ever", async () => {
    const now = 1_800_000_000;
    const ago = (days: number) => now - days * 86_400;
    const points: [number, number][] = [[1000, 900], [100, 800], [1000, 700], [500, 300], [400, 290], [1000, 280], [300, 200], [1000, 190], [600, 100], [550, 95], [1000, 90]];
    for (const [cents, days] of points) await recordPrices(env.DB, [game(1, cents)], "US", ago(days));
    await recordPrices(env.DB, [game(2, 1000)], "US", ago(50));
    const lows = async () => pastLows(env.DB, [1, 2], "US", now);
    // Between sales, and for a sale that changed its price on the way.
    expect(await lows()).toEqual({
      1: { knownFrom: ago(900), sale: { low: 550, at: ago(95) }, year: { low: 300, at: ago(200) }, ever: { low: 100, at: ago(800) } },
    });
    // A sale that is running now is compared with the one before it.
    await recordPrices(env.DB, [game(1, 700), game(2, 500)], "US", ago(1));
    expect((await lows())[1]!.sale).toEqual({ low: 550, at: ago(95) });
    await recordPrices(env.DB, [game(1, 450)], "US", now);
    expect((await lows())[1]!.sale).toEqual({ low: 450, at: now });
    // The first sale of a game has none before it.
    expect((await lows())[2]).toEqual({ knownFrom: ago(50), sale: null, year: { low: 500, at: ago(1) }, ever: { low: 500, at: ago(1) } });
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

  it("shows the history of one game, and other shops only with a key", async () => {
    const call = as((await signIn()).cookie);
    await recordPrices(env.DB, [game(1, 1000)], "US", 100);
    await recordPrices(env.DB, [game(1, 400)], "US", 200);
    await recordPrices(env.DB, [game(1, 300)], "DE", 300);
    stubFetch(() => expect.unreachable("no outside request without a key"));
    expect((await call("GET", "/api/prices/1/history")).body).toEqual({ points: [{ at: 100, price: 1000, regular: 1000 }, { at: 200, price: 400, regular: 1000 }], shops: [] });
    expect(await call("GET", "/api/prices/1/shops")).toEqual({ status: 200, body: null });
    expect((await call("GET", "/api/prices/x/history")).status).toBe(400);

    env.ITAD_API_KEY = "test-key";
    try {
      const usd = (amount: number) => ({ amount, currency: "USD" });
      const steam = { id: 61, name: "Steam" };
      const epic = { id: 16, name: "Epic Game Store" };
      stubFetch((url, init) => {
        if (url.pathname.startsWith("/lookup")) return { "app/1": "uuid-1" };
        if (url.pathname === "/games/history/v2") {
          expect(url.searchParams.get("shops")).toBe("61,16,35,37");
          return [
            { timestamp: "2026-03-01T00:00:00Z", shop: epic, deal: null },
            { timestamp: "2026-02-01T00:00:00Z", shop: epic, deal: { price: usd(5.99), regular: usd(9.99), cut: 40 } },
            { timestamp: "2026-01-01T00:00:00Z", shop: steam, deal: { price: usd(10), regular: usd(10), cut: 0 } },
            { timestamp: "2026-01-01T00:00:00Z", shop: { id: 35, name: "GOG" }, deal: { price: { amount: 9, currency: "EUR" }, regular: { amount: 9, currency: "EUR" }, cut: 0 } },
          ];
        }
        expect(url.pathname).toBe("/games/prices/v3");
        expect(init?.body).toBe('["uuid-1"]');
        return [{ id: "uuid-1", historyLow: { all: usd(2.5) }, deals: [{ shop: epic, price: usd(4.99), regular: usd(9.99), url: "https://example.com/a" }, { shop: steam, price: usd(1), regular: usd(1), url: "javascript:alert(1)" }] }];
      });
      const { shops } = (await call("GET", "/api/prices/1/history")).body;
      expect(shops).toEqual([{ name: "Epic Game Store", points: [{ at: Date.parse("2026-02-01") / 1000, price: 599, regular: 999 }, { at: Date.parse("2026-03-01") / 1000, price: null, regular: null }] }]);
      expect((await call("GET", "/api/prices/1/shops")).body).toEqual({ source: "IsThereAnyDeal", shops: null, low: { price: 250, currency: "USD", at: null }, offers: [{ shop: "Epic Game Store", price: 499, regular: 999, currency: "USD", url: "https://example.com/a" }] });
      vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
      expect((await call("GET", "/api/prices/1/history")).body).toMatchObject({ points: [{}, {}], shops: [] });
    } finally {
      env.ITAD_API_KEY = "off";
    }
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
        const deal = { price: { amount: 2.5, currency: "USD" }, regular: { amount: 10, currency: "USD" }, cut: 75 };
        return [{ timestamp: "2026-06-25T19:00:00+02:00", deal }, { timestamp: "2026-01-01T00:00:00Z", deal: null }];
      });
      const list = { appids: [1, 2] };
      const before = await request("/api/prices/lows", { method: "POST", json: list, headers });
      expect(await before.json()).toEqual({ prices: {}, missing: [1, 2] });
      await request("/api/prices/import", { method: "POST", json: { appids: [1, 2] }, headers });
      const after = await request("/api/prices/lows", { method: "POST", json: list, headers });
      expect(await after.json()).toMatchObject({
        missing: [],
        prices: { 1: { ever: { low: 250, at: Date.parse("2026-06-25T17:00:00Z") / 1000 } } },
      });
      expect(mock).toHaveBeenCalledTimes(2);
    } finally {
      env.ITAD_API_KEY = "off";
    }
  });
});
