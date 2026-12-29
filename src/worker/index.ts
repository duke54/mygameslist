import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
import { LIMITS, REVIEW_KINDS, REVIEW_ORDERS, type Me, type ReviewKind, type ReviewOrder } from "../shared/types";
import { itadKey, type Env } from "./env";
import { signInUrl, verifySignIn } from "./openid";
import { importHistory, lowestSince, notImported, recordPrices, refreshTracked } from "./prices";
import { fetchGames, fetchReviews, fetchTags, fetchWishlist, SteamError } from "./steam";
import * as store from "./store";

type App = { Bindings: Env; Variables: { steamId: string; country: string } };

const SESSION = "session";
const STATE = "sign_in_state";
const SESSION_SECONDS = 30 * 86_400;
const SLUG = /^[a-f0-9]{32}$/;

const app = new Hono<App>();
const now = () => Math.floor(Date.now() / 1000);

app.onError((error, c) => {
  console.error(error);
  return error instanceof SteamError
    ? c.json({ error: "steam_unavailable" }, 502)
    : c.json({ error: "server_error" }, 500);
});

app.use(async (c, next) => {
  if (c.req.method !== "GET" && c.req.header("Origin") !== new URL(c.req.url).origin) {
    return c.json({ error: "wrong_origin" }, 403);
  }
  await next();
  c.header("Cache-Control", c.res.headers.get("Cache-Control") ?? "no-store");
  c.header("X-Content-Type-Options", "nosniff");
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
  setCookie(c, STATE, state, { ...cookieOptions(c), maxAge: 600 });
  return c.redirect(signInUrl(new URL(c.req.url).origin, state));
});

app.get("/auth/steam/callback", async (c) => {
  const state = getCookie(c, STATE);
  deleteCookie(c, STATE, cookieOptions(c));
  const steamId = state ? await verifySignIn(new URL(c.req.url), state) : null;
  if (!steamId) return c.redirect("/?sign-in=failed");

  await store.saveUser(c.env.DB, steamId, visitorCountry(c), now());
  await setSignedCookie(c, SESSION, `${steamId}.${now() + SESSION_SECONDS}`, c.env.SESSION_SECRET, {
    ...cookieOptions(c),
    maxAge: SESSION_SECONDS,
  });
  return c.redirect("/");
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

app.get("/api/me", (c) => {
  const me: Me = {
    steamId: c.var.steamId,
    country: c.var.country,
    canImportPrices: itadKey(c.env) !== null,
  };
  return c.json(me);
});

app.get("/api/wishlist", async (c) => c.json(await fetchWishlist(c.var.steamId)));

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
  const { order = "helpful", kind = "all", cursor = "*" } = c.req.query();
  if (!ids || !Object.hasOwn(REVIEW_ORDERS, order) || !Object.hasOwn(REVIEW_KINDS, kind) || cursor.length > 200) {
    return c.json({ error: "bad_request" }, 400);
  }
  const page = await fetchReviews(ids[0]!, order as ReviewOrder, kind as ReviewKind, cursor);
  c.header("Cache-Control", "private, max-age=600");
  return c.json(page);
});

app.post("/api/prices/since", async (c) => {
  const body = await readJson(c);
  const appids = parseIds(body.appids, LIMITS.pricesPerRequest);
  const since = Number(body.since);
  if (!appids || !Number.isInteger(since) || since < 0) return c.json({ error: "bad_request" }, 400);
  const [prices, missing] = await Promise.all([
    lowestSince(c.env.DB, appids, c.var.country, since),
    itadKey(c.env) ? notImported(c.env.DB, appids, c.var.country) : [],
  ]);
  return c.json({ prices, missing });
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
  const id = await store.createGroup(c.env.DB, c.var.steamId, name, now());
  if (!id) return c.json({ error: "too_many_groups" }, 409);
  await store.addToGroup(c.env.DB, id, appids, now());
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, id), 201);
});

app.patch("/api/groups/:id", async (c) => {
  const group = await store.getGroup(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  const body = await readJson(c);
  if (body.name !== undefined) {
    const name = parseText(body.name, LIMITS.nameLength);
    if (!name) return c.json({ error: "bad_request" }, 400);
    await store.renameGroup(c.env.DB, group.id, name);
  }
  if (typeof body.shared === "boolean" && body.shared !== Boolean(group.shareSlug)) {
    const slug = body.shared ? crypto.randomUUID().replaceAll("-", "") : null;
    await store.setShareSlug(c.env.DB, group.id, slug);
  }
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, group.id));
});

app.delete("/api/groups/:id", async (c) => {
  const group = await store.getGroup(c.env.DB, c.var.steamId, c.req.param("id"));
  if (!group) return c.json({ error: "not_found" }, 404);
  await store.deleteGroup(c.env.DB, group.id);
  return c.body(null, 204);
});

app.on(["POST", "DELETE"], "/api/groups/:id/games", async (c) => {
  const group = await store.getGroup(c.env.DB, c.var.steamId, c.req.param("id") ?? "");
  if (!group) return c.json({ error: "not_found" }, 404);
  const appids = parseIds((await readJson(c)).appids, LIMITS.gamesPerGroup);
  if (!appids) return c.json({ error: "bad_ids" }, 400);
  if (c.req.method === "DELETE") {
    await store.removeFromGroup(c.env.DB, group.id, appids);
  } else {
    if (new Set([...group.appids, ...appids]).size > LIMITS.gamesPerGroup) {
      return c.json({ error: "group_full" }, 409);
    }
    await store.addToGroup(c.env.DB, group.id, appids, now());
  }
  return c.json(await store.getGroup(c.env.DB, c.var.steamId, group.id));
});

app.get("/api/labels", async (c) => c.json(await store.listLabels(c.env.DB, c.var.steamId)));

app.on(["POST", "DELETE"], "/api/labels", async (c) => {
  const body = await readJson(c);
  const label = parseText(body.label, LIMITS.labelLength);
  const appids = parseIds(body.appids, LIMITS.pricesPerRequest);
  if (!label || !appids) return c.json({ error: "bad_request" }, 400);
  const change = c.req.method === "DELETE" ? store.removeLabel : store.addLabel;
  await change(c.env.DB, c.var.steamId, label, appids);
  return c.json(await store.listLabels(c.env.DB, c.var.steamId));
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

function parseText(value: unknown, max: number): string | null {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text && text.length <= max ? text : null;
}

export { app };

export default {
  fetch: app.fetch,
  scheduled: (_event, env, ctx) => {
    ctx.waitUntil(refreshTracked(env.DB, now()));
  },
} satisfies ExportedHandler<Env>;
