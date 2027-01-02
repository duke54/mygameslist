import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
import {
  AREA_KINDS,
  ASK_ANSWERS,
  LIMITS,
  PROFILE_COLORS,
  PROFILE_PICTURES,
  PURCHASE_WAITS,
  REPLIES,
  REVIEW_KINDS,
  REVIEW_LANGUAGES,
  REVIEW_ORDERS,
  REVIEW_PERIODS,
  REVIEW_SOURCES,
  type AlertConditions,
  type Group,
  type Me,
  type ReviewFilter,
  type ReviewOrder,
  type WishlistItem,
} from "../shared/types";
import { branch, canLieIn, hasRoom, pathTo } from "../shared/tree";
import { sameName } from "../shared/names";
import * as alerts from "./alerts";
import { itadKey, steamKey, type Env } from "./env";
import * as intentions from "./intentions";
import * as friends from "./friends";
import { signInUrl, verifySignIn } from "./openid";
import { fetchAchievements, fetchDetails, fetchNews } from "./gamePage";
import { importHistory, notImported, pastLows, recordPrices, refreshTracked, steamHistory } from "./prices";
import { areBrowserKeys, isPushAddress } from "./push";
import { countReviews, fetchGames, fetchOwned, fetchPerson, fetchReviews, fetchTags, fetchWishlist, searchGames, SteamError } from "./steam";
import * as purchases from "./purchases";
import { shopHistories, shopPrices } from "./shops";
import * as store from "./store";

type App = { Bindings: Env; Variables: { steamId: string; country: string } };

const SESSION = "session";
const STATE = "sign_in_state";
const SESSION_SECONDS = 30 * 86_400;
const SLUG = /^[a-f0-9]{32}$/;
/** Pages that a visitor may be returned to after signing in. */
const RETURN_TO = /^\/invite\/[a-f0-9]{32}$/;

const UUID_LENGTH = 36;

const app = new Hono<App>();
const now = () => Math.floor(Date.now() / 1000);

app.onError((error, c) => {
  console.error(error);
  return error instanceof SteamError
    ? c.json({ error: "steam_unavailable" }, 502)
    : c.json({ error: "server_error" }, 500);
});

/** A public address, unlike localhost, a computer's name or an address in the home network. */
const PUBLIC_HOST = /\.(?!local(host)?$|lan$|home$|internal$)[a-z][a-z0-9-]+$/;

app.use(async (c, next) => {
  const url = new URL(c.req.url);
  if (url.protocol === "http:" && PUBLIC_HOST.test(url.hostname)) {
    url.protocol = "https:";
    return c.redirect(url.href, 308);
  }
  if (c.req.method !== "GET" && c.req.header("Origin") !== url.origin) {
    return c.json({ error: "wrong_origin" }, 403);
  }
  await next();
  c.header("Cache-Control", c.res.headers.get("Cache-Control") ?? "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (url.protocol === "https:") c.header("Strict-Transport-Security", "max-age=31536000");
});

// Sign-in ---------------------------------------------------------------------------------------

const cookieOptions = (c: Context<App>) => ({
  path: "/",
  httpOnly: true,
  sameSite: "Lax" as const,
  secure: new URL(c.req.url).protocol === "https:",
});

app.get("/auth/steam", (c) => {
  const state = crypto.randomUUID();
  // The page to return to travels in the cookie, so nobody else can choose it.
  const to = c.req.query("to") ?? "";
  setCookie(c, STATE, state + (RETURN_TO.test(to) ? to : ""), { ...cookieOptions(c), maxAge: 600 });
  return c.redirect(signInUrl(new URL(c.req.url).origin, state));
});

app.get("/auth/steam/callback", async (c) => {
  const saved = getCookie(c, STATE) ?? "";
  const [state, to] = [saved.slice(0, UUID_LENGTH), saved.slice(UUID_LENGTH)];
  deleteCookie(c, STATE, cookieOptions(c));
  const steamId = state ? await verifySignIn(new URL(c.req.url), state) : null;
  if (!steamId) return c.redirect("/?sign-in=failed");

  await store.saveUser(c.env.DB, steamId, visitorCountry(c), now());
  const person = await fetchPerson(steamId);
  if (person) await friends.updateSteamImage(c.env.DB, steamId, person.image);
  await setSignedCookie(c, SESSION, `${steamId}.${now() + SESSION_SECONDS}`, c.env.SESSION_SECRET, {
    ...cookieOptions(c),
    maxAge: SESSION_SECONDS,
  });
  return c.redirect(RETURN_TO.test(to) ? to : "/");
});

app.post("/auth/sign-out", (c) => {
  deleteCookie(c, SESSION, cookieOptions(c));
  return c.body(null, 204);
});

function visitorCountry(c: Context<App>): string {
  const country = (c.req.raw as Request & { cf?: { country?: string } }).cf?.country ?? "";
  return /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : "US";
}

// Shared groups: readable by anyone with the link --------------------------------------------------

app.get("/api/shared/:slug", async (c) => {
  const slug = c.req.param("slug");
  const group = SLUG.test(slug) ? await store.getSharedGroup(c.env.DB, slug) : null;
  if (!group) return c.json({ error: "not_found" }, 404);
  const games = [];
  for (let i = 0; i < group.appids.length; i += LIMITS.gamesPerRequest) {
    games.push(...(await fetchGames(group.appids.slice(i, i + LIMITS.gamesPerRequest), group.country)));
  }
  return c.json({ name: group.name, country: group.country, games });
});

/** Lets the invited person see who sent the link before signing in. */
app.get("/api/invites/:code", async (c) => {
  const code = c.req.param("code");
  const invite = SLUG.test(code) ? await friends.findInvite(c.env.DB, code) : null;
  if (!invite) return c.json({ error: "not_found" }, 404);
  const { name, picture, image, color } = invite.profile;
  return c.json({ name, picture, image, color });
});

// Everything below needs a signed-in user -----------------------------------------------------------

app.use("/api/*", async (c, next) => {
  const cookie = await getSignedCookie(c, c.env.SESSION_SECRET, SESSION);
  const [steamId, expires] = (cookie || "").split(".");
  if (!steamId || Number(expires) < now()) return c.json({ error: "signed_out" }, 401);
  const country = await store.userCountry(c.env.DB, steamId);
  if (!country) return c.json({ error: "signed_out" }, 401);
  c.set("steamId", steamId);
  c.set("country", country);
  await next();
});

app.get("/api/me", async (c) => {
  const { DB } = c.env;
  const { steamId } = c.var;
  let profile = await friends.myProfile(DB, steamId);
  if (!profile) {
    await friends.createProfile(DB, steamId, await fetchPerson(steamId));
    profile = (await friends.myProfile(DB, steamId))!;
  }
  const me: Me = {
    steamId,
    profile,
    newRecommendations: await friends.countNew(DB, steamId),
    newNotices: await alerts.countNew(DB, steamId),
    country: c.var.country,
    canImportPrices: itadKey(c.env) !== null,
    canSeeLibrary: steamKey(c.env) !== null,
    purchaseWait: await purchases.waitOf(DB, steamId),
  };
  return c.json(me);
});

app.get("/api/wishlist", async (c) => {
  const { DB } = c.env;
  const { steamId } = c.var;
  const [items, waiting] = await Promise.all([fetchWishlist(steamId), purchases.isWaiting(DB, steamId, now())]);
  if (waiting) await purchases.settlePurchases(DB, steamId, await evidence(c.env, steamId, items), now());
  return c.json(items);
});

async function evidence(env: Env, steamId: string, items: WishlistItem[]): Promise<purchases.Evidence> {
  const key = steamKey(env);
  return { wishlist: new Set(items.map((i) => i.appid)), owned: key ? await fetchOwned(key, steamId) : null };
}

app.get("/api/tags", async (c) => {
  c.header("Cache-Control", "private, max-age=86400");
  return c.json(await fetchTags());
});

app.get("/api/games", async (c) => {
  const appids = parseIds(c.req.query("ids")?.split(",").map(Number), LIMITS.gamesPerRequest);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  const games = await fetchGames(appids, c.var.country);
  await recordPrices(c.env.DB, games, c.var.country, now());
  return c.json(games);
});

app.get("/api/reviews/:appid", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  const { order = "helpful", cursor = "*" } = c.req.query();
  const filter = parseReviewFilter(c.req.query());
  if (!ids || !filter || !Object.hasOwn(REVIEW_ORDERS, order) || cursor.length > 200) return c.json({ error: "bad_request" }, 400);
  const page = await fetchReviews(ids[0]!, order as ReviewOrder, filter, cursor, now());
  c.header("Cache-Control", "private, max-age=600");
  return c.json(page);
});

app.get("/api/reviews/:appid/counts", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  const filter = parseReviewFilter(c.req.query());
  if (!ids || !filter) return c.json({ error: "bad_request" }, 400);
  const counts = await countReviews(ids[0]!, filter, now());
  c.header("Cache-Control", "private, max-age=600");
  return c.json(counts);
});

app.get("/api/games/:appid/details", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  if (!ids) return c.json({ error: "bad_ids" }, 400);
  const details = await fetchDetails(ids[0]!, c.var.country);
  if (!details) return c.json({ error: "not_found" }, 404);
  c.header("Cache-Control", "private, max-age=600");
  return c.json(details);
});

app.get("/api/games/:appid/news", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  const before = c.req.query("before");
  if (!ids || (before !== undefined && !/^\d{1,10}$/.test(before))) return c.json({ error: "bad_request" }, 400);
  const page = await fetchNews(ids[0]!, before === undefined ? null : Number(before));
  c.header("Cache-Control", "private, max-age=600");
  return c.json(page);
});

app.get("/api/games/:appid/achievements", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  if (!ids) return c.json({ error: "bad_ids" }, 400);
  const list = await fetchAchievements(ids[0]!);
  c.header("Cache-Control", "private, max-age=3600");
  return c.json(list);
});

app.post("/api/prices/lows", async (c) => {
  const appids = parseIds((await readJson(c)).appids, LIMITS.pricesPerRequest);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  const [prices, missing] = await Promise.all([
    pastLows(c.env.DB, appids, c.var.country, now()),
    itadKey(c.env) ? notImported(c.env.DB, appids, c.var.country) : [],
  ]);
  return c.json({ prices, missing });
});

app.get("/api/prices/:appid/history", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  if (!ids) return c.json({ error: "bad_ids" }, 400);
  const key = itadKey(c.env);
  const [points, shops] = await Promise.all([
    steamHistory(c.env.DB, ids[0]!, c.var.country),
    // Steam's own history is worth showing even when the other shops cannot be read.
    key
      ? shopHistories(key, ids[0]!, c.var.country).catch((error) => {
          console.warn(error);
          return [];
        })
      : [],
  ]);
  c.header("Cache-Control", "private, max-age=600");
  return c.json({ points, shops });
});

/** Null without a key. Then the browser asks CheapShark itself, as that service prefers. */
app.get("/api/prices/:appid/shops", async (c) => {
  const ids = parseIds([Number(c.req.param("appid"))], 1);
  const key = itadKey(c.env);
  if (!ids) return c.json({ error: "bad_ids" }, 400);
  if (!key) return c.json(null);
  const prices = await shopPrices(key, ids[0]!, c.var.country);
  c.header("Cache-Control", "private, max-age=1800");
  return c.json(prices);
});

app.post("/api/prices/import", async (c) => {
  const appids = parseIds((await readJson(c)).appids, LIMITS.importsPerRequest);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  await importHistory(c.env, appids, c.var.country, now());
  return c.body(null, 204);
});

app.get("/api/groups", async (c) => c.json(await store.listGroups(c.env.DB, c.var.steamId)));

app.post("/api/groups", async (c) => {
  const body = await readJson(c);
  const name = parseText(body.name, LIMITS.nameLength);
  const appids = parseIds(body.appids ?? [], LIMITS.gamesPerGroup);
  if (!name || !appids) return c.json({ error: "bad_request" }, 400);
  const before = await store.listGroups(c.env.DB, c.var.steamId);
  const parent = body.parent ?? null;
  if (parent !== null && !before.some((g) => g.id === parent)) return c.json({ error: "bad_request" }, 400);
  if (before.some((g) => sameName(g.name, name))) return c.json({ error: "name_taken" }, 409);
  if (!hasRoom(before, parent as string | null)) return c.json({ error: "too_deep" }, 409);
  const id = await store.createGroup(c.env.DB, c.var.steamId, name, parent as string | null, now());
  if (!id) return c.json({ error: "too_many_groups" }, 409);
  await store.moveToGroup(c.env.DB, c.var.steamId, id, appids, now());
  await refreshAlerts(c.env, before, appids, parent as string | null);
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, id), 201);
});

app.put("/api/groups/order", async (c) => {
  const { ids, move } = await readJson(c);
  const groups = await store.listGroups(c.env.DB, c.var.steamId);
  if (!isOrderOf(ids, groups)) return c.json({ error: "groups_changed" }, 409);
  if (move !== undefined) {
    const { id, parent = null } = (move ?? {}) as { id?: unknown; parent?: unknown };
    const group = groups.find((g) => g.id === id);
    if (!group || (parent !== null && typeof parent !== "string")) return c.json({ error: "bad_request" }, 400);
    if (!canLieIn(groups, group.id, parent)) return c.json({ error: "too_deep" }, 409);
    await store.setParent(c.env.DB, group.id, parent);
    // The groups around the old and the new place hold other games now.
    const after = groups.map((g) => (g === group ? { ...g, parent } : g));
    const changed = new Set([...pathTo(groups, group.parent), ...pathTo(after, parent)].map((g) => g.id));
    for (const g of groups) if (g.alert && changed.has(g.id)) await alerts.startFresh(c.env, g.id, now());
  }
  await store.orderGroups(c.env.DB, "groups", c.var.steamId, ids);
  return c.body(null, 204);
});

/** True for every group once. A list made before another device added or deleted a group is refused. */
function isOrderOf(ids: unknown, groups: { id: string }[]): ids is string[] {
  const known = new Set(groups.map((g) => g.id));
  return Array.isArray(ids) && ids.length === known.size && new Set(ids).size === ids.length && ids.every((id) => known.has(id));
}

/** The name of an icon, and its colour. The browser shows a folder for names that it does not know. */
const ICON = /^[a-z0-9-]{1,40}(\.[a-z]{1,12})?$/;

app.patch("/api/groups/:id", async (c) => {
  const group = await store.getGroup(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  const body = await readJson(c);
  const others = await store.listGroups(c.env.DB, c.var.steamId);
  // The Collection can be shared, but has a fixed name.
  if ((body.name !== undefined || body.icon !== undefined) && !others.some((g) => g.id === group.id)) return c.json({ error: "bad_request" }, 400);
  if (body.name !== undefined) {
    const name = parseText(body.name, LIMITS.nameLength);
    if (!name) return c.json({ error: "bad_request" }, 400);
    if (others.some((g) => g.id !== group.id && sameName(g.name, name))) return c.json({ error: "name_taken" }, 409);
    await store.renameGroup(c.env.DB, group.id, name);
  }
  if (body.icon !== undefined) {
    if (body.icon !== null && !(typeof body.icon === "string" && ICON.test(body.icon))) return c.json({ error: "bad_request" }, 400);
    await store.setIcon(c.env.DB, group.id, body.icon);
  }
  if (typeof body.shared === "boolean" && body.shared !== Boolean(group.shareSlug)) {
    const slug = body.shared ? crypto.randomUUID().replaceAll("-", "") : null;
    await store.setShareSlug(c.env.DB, group.id, slug);
  }
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, group.id));
});

app.delete("/api/groups/:id", async (c) => {
  const groups = await store.listGroups(c.env.DB, c.var.steamId);
  const group = groups.find((g) => g.id === c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  const parent = groups.find((g) => g.id === group.parent);
  if (parent && parent.appids.length + group.appids.length > LIMITS.gamesPerGroup) return c.json({ error: "group_full" }, 409);
  await store.deleteGroup(c.env.DB, group);
  return c.body(null, 204);
});

/** Alerts on groups that gain or lose games start again from the present prices. */
async function refreshAlerts(env: Env, groups: Group[], moved: number[], target: string | null = null) {
  const ids = new Set(moved);
  for (const group of groups) {
    // An alert covers the groups inside its own as well.
    if (group.alert && branch(groups, group.id).some((g) => g.id === target || g.appids.some((id) => ids.has(id)))) await alerts.startFresh(env, group.id, now());
  }
}

app.on(["POST", "DELETE"], "/api/groups/:id/games", async (c) => {
  const groups = await store.listGroups(c.env.DB, c.var.steamId);
  const group = groups.find((g) => g.id === c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  const appids = parseIds((await readJson(c)).appids, LIMITS.gamesPerGroup);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  if (c.req.method === "DELETE") {
    await store.removeFromGroup(c.env.DB, group.id, appids);
  } else {
    if (new Set([...group.appids, ...appids]).size > LIMITS.gamesPerGroup) {
      return c.json({ error: "group_full" }, 409);
    }
    await store.moveToGroup(c.env.DB, c.var.steamId, group.id, appids, now());
  }
  await refreshAlerts(c.env, groups, c.req.method === "DELETE" ? [] : appids, group.id);
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, group.id));
});

// The Collection --------------------------------------------------------------------------------------
// Its alert and its shared link are changed like those of a group, by its ID.

app.get("/api/collection", async (c) => c.json(await store.getCollection(c.env.DB, c.var.steamId, now())));

/** The games keep their groups, tags and intentions. */
app.on(["POST", "DELETE"], "/api/collection/games", async (c) => {
  const collection = await store.getCollection(c.env.DB, c.var.steamId, now());
  const appids = parseIds((await readJson(c)).appids, LIMITS.gamesPerGroup);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  if (c.req.method === "DELETE") {
    await store.removeFromGroup(c.env.DB, collection.id, appids);
  } else {
    if (new Set([...collection.appids, ...appids]).size > LIMITS.gamesPerGroup) return c.json({ error: "collection_full" }, 409);
    await store.addGames(c.env.DB, collection.id, appids, now()).run();
  }
  if (collection.alert) await alerts.startFresh(c.env, collection.id, now());
  return c.json(await store.getCollection(c.env.DB, c.var.steamId, now()));
});

// Dynamic groups ------------------------------------------------------------------------------------

/** The criteria mean nothing to the server. The browser ignores the parts that it does not know. */
const parseQuery = (value: unknown) => (typeof value === "string" && value.length > 0 && value.length <= LIMITS.queryLength ? value : null);

app.get("/api/dynamic", async (c) => c.json(await store.listDynamicGroups(c.env.DB, c.var.steamId)));

app.post("/api/dynamic", async (c) => {
  const body = await readJson(c);
  const name = parseText(body.name, LIMITS.nameLength);
  const query = parseQuery(body.query);
  if (!name || !query) return c.json({ error: "bad_request" }, 400);
  const group = await store.createDynamicGroup(c.env.DB, c.var.steamId, name, query, now());
  return group ? c.json(group, 201) : c.json({ error: "too_many_dynamic" }, 409);
});

app.put("/api/dynamic/order", async (c) => {
  const { ids } = await readJson(c);
  if (!isOrderOf(ids, await store.listDynamicGroups(c.env.DB, c.var.steamId))) return c.json({ error: "groups_changed" }, 409);
  await store.orderGroups(c.env.DB, "dynamic_groups", c.var.steamId, ids);
  return c.body(null, 204);
});

app.patch("/api/dynamic/:id", async (c) => {
  const body = await readJson(c);
  const name = parseText(body.name, LIMITS.nameLength);
  const query = parseQuery(body.query);
  if ((body.name !== undefined && !name) || (body.query !== undefined && !query)) return c.json({ error: "bad_request" }, 400);
  const group = await store.updateDynamicGroup(c.env.DB, c.var.steamId, c.req.param("id"), name, query);
  return group ? c.json(group) : c.json({ error: "not_found" }, 404);
});

app.delete("/api/dynamic/:id", async (c) => {
  const done = await store.deleteDynamicGroup(c.env.DB, c.var.steamId, c.req.param("id"));
  return done ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
});

// Intentions ----------------------------------------------------------------------------------------

app.get("/api/areas", async (c) => c.json(await intentions.listAreas(c.env.DB, c.var.steamId, now())));

/** A discount from 1 to 100 percent, or null. Only an area that waits for a lower price has one. */
const parsePercent = (value: unknown): number | null | undefined => (value === null ? null : isWhole(value, 1, 100) ? value : undefined);

app.post("/api/areas", async (c) => {
  const body = await readJson(c);
  const title = parseText(body.title, LIMITS.nameLength);
  const kind = AREA_KINDS.find((k) => k === body.kind);
  const percent = parsePercent(body.percent ?? null);
  if (!title || !kind || percent === undefined) return c.json({ error: "bad_request" }, 400);
  const before = await intentions.listAreas(c.env.DB, c.var.steamId, now());
  if (before.some((a) => sameName(a.title, title))) return c.json({ error: "title_taken" }, 409);
  const area = await intentions.createArea(c.env.DB, c.var.steamId, title, kind, kind === "price" ? percent : null, now());
  return area ? c.json(area, 201) : c.json({ error: "too_many_areas" }, 409);
});

app.put("/api/areas/order", async (c) => {
  const { ids } = await readJson(c);
  if (!isOrderOf(ids, await intentions.listAreas(c.env.DB, c.var.steamId, now()))) return c.json({ error: "areas_changed" }, 409);
  await store.orderGroups(c.env.DB, "areas", c.var.steamId, ids);
  return c.body(null, 204);
});

/** The games keep their groups and tags, and lose only their intention. */
app.delete("/api/areas/games", async (c) => {
  const appids = parseIds((await readJson(c)).appids, LIMITS.areaGames);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  await intentions.removeGames(c.env.DB, c.var.steamId, appids);
  return c.body(null, 204);
});

app.put("/api/areas/target", async (c) => {
  const { appid, target } = await readJson(c);
  const ids = parseIds([appid], 1);
  if (!ids || (target !== null && !isWhole(target, 0, LIMITS.alertTotal))) return c.json({ error: "bad_request" }, 400);
  const done = await intentions.setTarget(c.env.DB, c.var.steamId, ids[0]!, target);
  return done ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
});

/** Sets the prices that several games wait for at once. */
app.put("/api/areas/targets", async (c) => {
  const { targets } = await readJson(c);
  const pairs = Array.isArray(targets) && targets.length <= LIMITS.areaGames ? (targets as unknown[]) : [];
  const ids = parseIds(pairs.map((pair) => (Array.isArray(pair) ? pair[0] : null)), LIMITS.areaGames);
  if (!ids || pairs.length === 0 || !pairs.every((pair) => isWhole((pair as unknown[])[1], 0, LIMITS.alertTotal))) return c.json({ error: "bad_request" }, 400);
  await intentions.setTargets(c.env.DB, c.var.steamId, pairs as [number, number][]);
  return c.body(null, 204);
});

app.patch("/api/areas/:id", async (c) => {
  const area = await intentions.getArea(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!area) return c.json({ error: "not_found" }, 404);
  const body = await readJson(c);
  const title = body.title === undefined ? area.title : parseText(body.title, LIMITS.nameLength);
  const kind = body.kind === undefined ? area.kind : AREA_KINDS.find((k) => k === body.kind);
  const percent = body.percent === undefined ? area.percent : parsePercent(body.percent);
  if (!title || !kind || percent === undefined) return c.json({ error: "bad_request" }, 400);
  const others = await intentions.listAreas(c.env.DB, c.var.steamId, now());
  if (others.some((a) => a.id !== area.id && sameName(a.title, title))) return c.json({ error: "title_taken" }, 409);
  await intentions.updateArea(c.env.DB, { id: area.id, title, kind, percent: kind === "price" ? percent : null });
  return c.json(await intentions.getArea(c.env.DB, c.var.steamId, area.id));
});

app.delete("/api/areas/:id", async (c) => {
  const area = await intentions.getArea(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!area) return c.json({ error: "not_found" }, 404);
  await intentions.deleteArea(c.env.DB, area.id);
  return c.body(null, 204);
});

app.post("/api/areas/:id/games", async (c) => {
  const area = await intentions.getArea(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!area) return c.json({ error: "not_found" }, 404);
  const appids = parseIds((await readJson(c)).appids, LIMITS.areaGames);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  const done = await intentions.placeGames(c.env.DB, c.var.steamId, area.id, c.var.country, appids, now());
  return done ? c.json(await intentions.getArea(c.env.DB, c.var.steamId, area.id)) : c.json({ error: "areas_full" }, 409);
});

app.get("/api/asks", async (c) => c.json(await intentions.listAsks(c.env.DB, c.var.steamId)));

app.post("/api/asks", async (c) => {
  const { DB } = c.env;
  const { steamId, country } = c.var;
  const body = await readJson(c);
  const appids = parseIds(body.appids, LIMITS.gamesPerAsk);
  const to = Array.isArray(body.friends) && body.friends.length <= LIMITS.friends ? body.friends : [];
  const note = body.note === "" ? "" : parseText(body.note, LIMITS.noteLength);
  if (!appids?.length || !to.length || !to.every((id) => typeof id === "string") || note === null) return c.json({ error: "bad_request" }, 400);
  const asked = await intentions.ask(DB, steamId, to, appids, note, now());
  if (asked.length) {
    const title = `${await nameOf(DB, steamId)} would like to get ${await gamesText(appids, country)} together`;
    await alerts.tell(c.env, asked, { title, body: note || "An answer can be given on the Friends page.", url: "/friends" }, now());
  }
  return c.json(await intentions.listAsks(DB, steamId));
});

app.delete("/api/asks", async (c) => {
  const body = await readJson(c);
  const [appid] = parseIds([body.appid], 1) ?? [];
  if (!appid || typeof body.friend !== "string") return c.json({ error: "bad_request" }, 400);
  await intentions.withdrawAsk(c.env.DB, c.var.steamId, body.friend, appid);
  return c.body(null, 204);
});

/** What the person who asked is told. */
const ANSWERED = { yes: "confirmed", later: "answered \"later\" about", no: "declined", owned: "already has" } as const;

app.put("/api/asks/answer", async (c) => {
  const { DB } = c.env;
  const body = await readJson(c);
  const [appid] = parseIds([body.appid], 1) ?? [];
  const answer = ASK_ANSWERS.find((a) => a === body.answer);
  if (!appid || !answer || typeof body.friend !== "string") return c.json({ error: "bad_request" }, 400);
  const asker = await intentions.answerAsk(DB, c.var.steamId, body.friend, appid, answer, now());
  if (asker) {
    const title = `${await nameOf(DB, c.var.steamId)} ${ANSWERED[answer]} ${await gamesText([appid], c.var.country)}`;
    const ready = answer === "yes" || answer === "owned";
    await alerts.tell(c.env, [asker], { title, body: ready ? "The game is ready to get." : "The game stays among the intentions.", url: "/intentions" }, now());
  }
  return c.body(null, 204);
});

const nameOf = async (db: D1Database, steamId: string) => (await friends.myProfile(db, steamId))?.name ?? "A friend";

/** The name of a single game, or the number of several. Still works while Steam does not answer. */
async function gamesText(appids: number[], country: string): Promise<string> {
  if (appids.length > 1) return `${appids.length} games`;
  const [game] = await fetchGames(appids, country, true).catch(() => []);
  return game?.name ?? "a game";
}

// Purchases -----------------------------------------------------------------------------------------

/** Purchases are decided when the wishlist is loaded, so this only lists them. */
app.get("/api/purchases", async (c) => c.json(await purchases.listPurchases(c.env.DB, c.var.steamId)));

app.post("/api/purchases", async (c) => {
  const { steamId, country } = c.var;
  const body = await readJson(c);
  const name = parseText(body.name, LIMITS.nameLength);
  const appids = parseIds(body.appids, LIMITS.gamesPerGroup);
  if (!name || !appids?.length) return c.json({ error: "bad_request" }, 400);
  const parts = Array.from({ length: Math.ceil(appids.length / LIMITS.gamesPerRequest) }, (_, i) =>
    fetchGames(appids.slice(i * LIMITS.gamesPerRequest, (i + 1) * LIMITS.gamesPerRequest), country, true),
  );
  const [items, ...games] = await Promise.all([fetchWishlist(steamId), ...parts]);
  const id = await purchases.startPurchase(c.env.DB, steamId, country, name, games.flat(), await evidence(c.env, steamId, items), now());
  return c.json({ id }, 201);
});

app.put("/api/purchases/wait", async (c) => {
  const { hours } = await readJson(c);
  const wait = PURCHASE_WAITS.find((h) => h === hours);
  if (!wait) return c.json({ error: "bad_request" }, 400);
  await purchases.setWait(c.env.DB, c.var.steamId, wait);
  return c.body(null, 204);
});

app.put("/api/purchases/:id/added", async (c) => {
  const appids = parseIds((await readJson(c)).appids, LIMITS.gamesPerGroup);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  await purchases.setAdded(c.env.DB, c.var.steamId, c.req.param("id"), appids);
  return c.body(null, 204);
});

app.patch("/api/purchases/:id", async (c) => {
  const { appid, bought } = await readJson(c);
  const ids = parseIds([appid], 1);
  if (!ids || typeof bought !== "boolean") return c.json({ error: "bad_request" }, 400);
  const done = await purchases.decide(c.env.DB, c.var.steamId, c.req.param("id"), ids[0]!, bought, now());
  return done ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
});

app.delete("/api/purchases/:id", async (c) => {
  const done = await purchases.deletePurchase(c.env.DB, c.var.steamId, c.req.param("id"));
  return done ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
});

// Alerts --------------------------------------------------------------------------------------------

app.put("/api/groups/:id/alert", async (c) => {
  const group = await store.getGroup(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  const alert = parseAlert(await readJson(c));
  if (!alert) return c.json({ error: "bad_request" }, 400);
  await alerts.saveAlert(c.env, group.id, c.var.country, alert, now());
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, group.id));
});

app.delete("/api/groups/:id/alert", async (c) => {
  const group = await store.getGroup(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  await alerts.removeAlert(c.env.DB, group.id);
  return c.json({ ...group, alert: null });
});

app.get("/api/alerts", async (c) => c.json(await alerts.alertInfo(c.env, c.var.steamId)));

app.post("/api/alerts/seen", async (c) => {
  await alerts.markSeen(c.env.DB, c.var.steamId);
  return c.body(null, 204);
});

app.put("/api/alerts/quiet", async (c) => {
  const { from, to, timeZone } = await readJson(c);
  if (!isWhole(from, 0, 23) || !isWhole(to, 0, 23) || !isTimeZone(timeZone)) return c.json({ error: "bad_request" }, 400);
  await alerts.setQuietHours(c.env.DB, c.var.steamId, { from, to, timeZone });
  return c.body(null, 204);
});

app.put("/api/devices", async (c) => {
  const { endpoint, p256dh, auth, timeZone } = await readJson(c);
  if (
    typeof endpoint !== "string" || !isPushAddress(endpoint) || typeof p256dh !== "string" || typeof auth !== "string" ||
    !(await areBrowserKeys(p256dh, auth)) || !isTimeZone(timeZone)
  ) {
    return c.json({ error: "bad_request" }, 400);
  }
  // Delivery services expect a secure address, which a local copy does not have.
  const site = new URL(c.req.url).origin.replace(/^http:.*/, "https://localhost");
  await alerts.addDevice(c.env.DB, c.var.steamId, { endpoint, p256dh, auth, site }, timeZone, now());
  return c.body(null, 204);
});

app.delete("/api/devices", async (c) => {
  const { endpoint } = await readJson(c);
  if (typeof endpoint !== "string") return c.json({ error: "bad_request" }, 400);
  await alerts.removeDevice(c.env.DB, c.var.steamId, endpoint);
  return c.body(null, 204);
});

app.post("/api/devices/test", async (c) => {
  const message = { title: "Alerts are working", body: "Messages about game folders will look like this one.", url: "/alerts" };
  return c.json({ sent: await alerts.deliver(c.env, [{ steamId: c.var.steamId, message }], now()) });
});

app.get("/api/labels", async (c) => c.json(await store.listLabels(c.env.DB, c.var.steamId)));

/** Adding a tag to no games makes an empty one. Removing it without naming games removes the tag itself. */
app.on(["POST", "DELETE"], "/api/labels", async (c) => {
  const body = await readJson(c);
  const label = parseText(body.label, LIMITS.labelLength);
  if (label && c.req.method === "DELETE" && body.appids === undefined) {
    await store.deleteLabel(c.env.DB, c.var.steamId, label);
    return c.json(await store.listLabels(c.env.DB, c.var.steamId));
  }
  const appids = parseIds(body.appids, LIMITS.pricesPerRequest);
  if (!label || !appids) return c.json({ error: "bad_request" }, 400);
  const change = c.req.method === "DELETE" ? store.removeLabel : store.addLabel;
  await change(c.env.DB, c.var.steamId, label, appids);
  return c.json(await store.listLabels(c.env.DB, c.var.steamId));
});

app.patch("/api/labels", async (c) => {
  const body = await readJson(c);
  const label = parseText(body.label, LIMITS.labelLength);
  const name = parseText(body.name, LIMITS.labelLength);
  if (!label || !name) return c.json({ error: "bad_request" }, 400);
  await store.renameLabel(c.env.DB, c.var.steamId, label, name);
  return c.json(await store.listLabels(c.env.DB, c.var.steamId));
});

// Profiles and friends ------------------------------------------------------------------------------

app.put("/api/profile", async (c) => {
  const body = await readJson(c);
  const name = parseText(body.name, LIMITS.playerName);
  const about = body.about === "" ? "" : parseText(body.about, LIMITS.aboutLength);
  const picture = PROFILE_PICTURES.find((p) => p === body.picture);
  const color = PROFILE_COLORS.find((p) => p === body.color);
  const favorites = parseIds(body.favorites, LIMITS.favorites);
  if (!name || about === null || !picture || !color || !favorites) return c.json({ error: "bad_request" }, 400);
  await friends.updateProfile(c.env.DB, c.var.steamId, { name, about, picture, color, favorites });
  return c.json(await friends.myProfile(c.env.DB, c.var.steamId));
});

app.get("/api/search", async (c) => {
  const text = parseText(c.req.query("text"), 100);
  return text ? c.json(await searchGames(text, c.var.country)) : c.json({ error: "bad_request" }, 400);
});

app.get("/api/invite", async (c) => c.json({ code: await friends.inviteCode(c.env.DB, c.var.steamId) }));
app.post("/api/invite", async (c) => c.json({ code: await friends.newInvite(c.env.DB, c.var.steamId) }));

app.post("/api/invites/:code/accept", async (c) => {
  const invite = await friends.findInvite(c.env.DB, c.req.param("code"));
  if (!invite) return c.json({ error: "not_found" }, 404);
  if (invite.steamId === c.var.steamId) return c.json({ error: "own_invite" }, 409);
  const added = await friends.addFriend(c.env.DB, c.var.steamId, invite.steamId, now());
  return added ? c.json(await friends.listFriends(c.env.DB, c.var.steamId)) : c.json({ error: "too_many_friends" }, 409);
});

app.get("/api/friends", async (c) => c.json(await friends.listFriends(c.env.DB, c.var.steamId)));

app.delete("/api/friends/:id", async (c) => {
  const removed = await friends.removeFriend(c.env.DB, c.var.steamId, c.req.param("id"));
  return removed ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
});

// Recommendations -----------------------------------------------------------------------------------

app.get("/api/recommendations", async (c) => {
  const [received, sent] = await Promise.all([
    friends.listReceived(c.env.DB, c.var.steamId),
    friends.listSent(c.env.DB, c.var.steamId),
  ]);
  return c.json({ received, sent });
});

app.post("/api/recommendations", async (c) => {
  const body = await readJson(c);
  const appids = parseIds(body.appids, LIMITS.gamesPerRecommendation);
  const to = Array.isArray(body.friends) && body.friends.length <= LIMITS.friends ? body.friends : [];
  const note = body.note === "" ? "" : parseText(body.note, LIMITS.noteLength);
  if (!appids?.length || !to.length || !to.every((id) => typeof id === "string") || note === null) {
    return c.json({ error: "bad_request" }, 400);
  }
  await friends.recommend(c.env.DB, c.var.steamId, to, appids, note, now());
  return c.json(await friends.listSent(c.env.DB, c.var.steamId));
});

app.delete("/api/recommendations", async (c) => {
  const body = await readJson(c);
  const [appid] = parseIds([body.appid], 1) ?? [];
  if (!appid || typeof body.friend !== "string") return c.json({ error: "bad_request" }, 400);
  await friends.withdraw(c.env.DB, c.var.steamId, body.friend, appid);
  return c.body(null, 204);
});

app.put("/api/recommendations/reply", async (c) => {
  const body = await readJson(c);
  const [appid] = parseIds([body.appid], 1) ?? [];
  const reply = body.reply === null ? null : REPLIES.find((r) => r === body.reply);
  if (!appid || reply === undefined) return c.json({ error: "bad_request" }, 400);
  await friends.setReply(c.env.DB, c.var.steamId, appid, reply);
  return c.body(null, 204);
});

app.post("/api/recommendations/seen", async (c) => {
  await friends.markSeen(c.env.DB, c.var.steamId);
  return c.body(null, 204);
});

app.delete("/api/account", async (c) => {
  await store.deleteUser(c.env.DB, c.var.steamId);
  deleteCookie(c, SESSION, cookieOptions(c));
  return c.body(null, 204);
});

app.all("*", (c) => c.json({ error: "not_found" }, 404));

// Input checks ----------------------------------------------------------------------------------------

async function readJson(c: Context<App>): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

function parseIds(value: unknown, max: number): number[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const valid = value.every((id) => Number.isInteger(id) && id > 0 && id <= 0xffffffff);
  return valid ? [...new Set(value as number[])] : null;
}

const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** What is left out keeps its usual value: every review in English. */
function parseReviewFilter(query: Record<string, string | undefined>): ReviewFilter | null {
  const { kind = "all", source = "all", period = "ever", languages = "english", deck = "0", quality = "1" } = query;
  const chosen = languages === "all" ? [] : [...new Set(languages.split(","))];
  const hours = (text: string | undefined) => (text === undefined ? null : /^\d{1,5}$/.test(text) ? Number(text) : NaN);
  const minHours = hours(query.min);
  const maxHours = hours(query.max);
  const valid =
    Object.hasOwn(REVIEW_KINDS, kind) &&
    Object.hasOwn(REVIEW_SOURCES, source) &&
    Object.hasOwn(REVIEW_PERIODS, period) &&
    chosen.every((l) => Object.hasOwn(REVIEW_LANGUAGES, l)) &&
    (minHours === null || isWhole(minHours, 0, LIMITS.reviewHours)) &&
    // Steam takes a maximum of 0 for no limit.
    (maxHours === null || isWhole(maxHours, 1, LIMITS.reviewHours));
  if (!valid) return null;
  return { kind, source, period, languages: chosen, minHours, maxHours, deck: deck === "1", quality: quality !== "0" } as ReviewFilter;
}

function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 60) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Refuses an alert without any condition, because it could never report anything. */
function parseAlert({ maxTotal, onSale, lowSince, ending }: Record<string, unknown>): AlertConditions | null {
  if (maxTotal !== null && !isWhole(maxTotal, 1, LIMITS.alertTotal)) return null;
  if (onSale !== null && !isWhole(onSale, 0, LIMITS.gamesPerGroup)) return null;
  if (lowSince !== null && !isWhole(lowSince, 0, now())) return null;
  if (typeof ending !== "boolean") return null;
  return maxTotal === null && onSale === null && lowSince === null && !ending ? null : { maxTotal, onSale, lowSince, ending };
}

/** Marks that reverse the direction of text, which could disguise a name. */
const HIDDEN = /[\u202a-\u202e\u2066-\u2069]/g;

function parseText(value: unknown, max: number): string | null {
  const text = typeof value === "string" ? value.replace(HIDDEN, "").replace(/\s+/g, " ").trim() : "";
  return text && text.length <= max ? text : null;
}

export { app };

export default {
  fetch: app.fetch,
  scheduled: (_event, env, ctx) => {
    // Alerts go first. The games they load do not need to be refreshed again afterwards.
    const alertsDone = alerts.checkAlerts(env, now()).catch((error) => console.error(error));
    ctx.waitUntil(alertsDone.then(() => refreshTracked(env.DB, now())));
  },
} satisfies ExportedHandler<Env>;
