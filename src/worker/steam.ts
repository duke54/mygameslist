import { languageOf } from "../shared/languages";
import {
  LIMITS,
  REVIEW_KINDS,
  REVIEW_ORDERS,
  REVIEW_PERIODS,
  REVIEW_SOURCES,
  type FoundGame,
  type Game,
  type GameKind,
  type Price,
  type ReviewCounts,
  type ReviewFilter,
  type ReviewOrder,
  type ReviewPage,
  type WishlistItem,
} from "../shared/types";

const API = "https://api.steampowered.com";
export const ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets";

export class SteamError extends Error {}

/** `keep` is how many seconds Cloudflare may reuse the answer, for data that is the same for everybody. */
export async function call<T>(path: string, params: Record<string, string>, keep = 0): Promise<T> {
  const url = `${API}/${path}/v1/?${new URLSearchParams(params)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), ...reuse(keep) }).catch((cause) => {
    throw new SteamError(`${path} could not be reached`, { cause });
  });
  if (!res.ok) throw new SteamError(`${path} answered ${res.status}`);
  const body = (await res.json()) as { response?: T };
  return body.response ?? ({} as T);
}

export const reuse = (keep: number) => (keep > 0 ? { cf: { cacheTtl: keep, cacheEverything: true } } : {});

/** Steam answers a private wishlist and an empty wishlist in the same way: with nothing. */
export async function fetchWishlist(steamId: string): Promise<WishlistItem[]> {
  const data = await call<{ items?: { appid: number; priority?: number; date_added?: number }[] }>(
    "IWishlistService/GetWishlist",
    { steamid: steamId },
  );
  return (data.items ?? []).map((i) => ({
    appid: i.appid,
    priority: i.priority ?? 0,
    added: i.date_added ?? 0,
  }));
}

/**
 * The games in a person's library. Null when their "Game details" are private, and when Steam does not answer,
 * because this only adds to what the wishlist shows. Steam's documentation does not mention add-ons.
 */
export async function fetchOwned(key: string, steamId: string): Promise<Set<number> | null> {
  try {
    const { games } = await call<{ games?: { appid: number }[] }>("IPlayerService/GetOwnedGames", {
      key,
      steamid: steamId,
      include_played_free_games: "true",
    });
    return games ? new Set(games.map((g) => g.appid)) : null;
  } catch {
    console.warn("Steam did not say which games are owned");
    return null;
  }
}

export async function fetchTags(): Promise<Record<number, string>> {
  const data = await call<{ tags?: { tagid: number; name: string }[] }>("IStoreService/GetTagList", {
    input_json: JSON.stringify({ language: "english" }),
  });
  return Object.fromEntries((data.tags ?? []).map((t) => [t.tagid, t.name]));
}

interface SteamReview {
  recommendationid: string;
  author?: { playtime_at_review?: number; playtime_forever?: number };
  language?: string;
  review?: string;
  timestamp_created?: number;
  voted_up?: boolean;
  votes_up?: number;
  votes_funny?: number;
  received_for_free?: boolean;
  written_during_early_access?: boolean;
}

/** The part of a question to Steam that says which reviews are wanted. */
function reviewQuery(appid: number, filter: ReviewFilter, now: number) {
  const days = REVIEW_PERIODS[filter.period];
  // Whole hours, so that the answer can be shared for a while.
  const end = now - (now % 3600) + 3600;
  return {
    appid,
    review_type: REVIEW_KINDS[filter.kind],
    purchase_type: REVIEW_SOURCES[filter.source],
    languages: filter.languages.length ? filter.languages : ["all"],
    // Steam's own limit in days works for one order only, and 0 turns it off. The dates work for all of them.
    day_range: 0,
    ...(days !== null && { date_range_start: end - days * 86_400, date_range_end: end }),
    ...(filter.minHours !== null && { playtime_min_hours: filter.minHours }),
    ...(filter.maxHours !== null && { playtime_max_hours: filter.maxHours }),
    ...(filter.deck && { primarily_steam_deck: true }),
    use_review_quality: filter.quality,
  };
}

interface ReviewAnswer {
  reviews?: SteamReview[];
  cursor?: string;
  total_matching?: number;
  query_summary?: { review_score?: number; review_score_desc?: string; total_positive?: number; total_negative?: number; total_reviews?: number };
}

const askReviews = (input: object) => call<ReviewAnswer>("IUserReviewsService/GetAppReviews", { input_json: JSON.stringify(input) }, 600);

/** One page of written reviews. The reviewers' Steam IDs are left out. */
export async function fetchReviews(appid: number, order: ReviewOrder, filter: ReviewFilter, cursor: string, now: number): Promise<ReviewPage> {
  const data = await askReviews({ ...reviewQuery(appid, filter, now), filter: REVIEW_ORDERS[order], cursor, num_per_page: LIMITS.reviewsPerPage });
  const reviews = (data.reviews ?? []).map((r) => ({
    id: r.recommendationid,
    positive: r.voted_up === true,
    language: r.language ?? "",
    text: r.review ?? "",
    created: r.timestamp_created ?? 0,
    minutes: r.author?.playtime_at_review ?? r.author?.playtime_forever ?? 0,
    helpful: votes(r.votes_up),
    funny: votes(r.votes_funny),
    receivedFree: r.received_for_free === true,
    earlyAccess: r.written_during_early_access === true,
  }));
  const more = reviews.length > 0 && data.cursor && data.cursor !== cursor;
  const { review_score: score, review_score_desc: label } = data.query_summary ?? {};
  // Below ten reviews Steam gives a score of 0 and words such as "3 user reviews".
  return { reviews, next: more ? data.cursor! : null, total: data.total_matching ?? reviews.length, label: score && label ? label : null };
}

export async function countReviews(appid: number, filter: ReviewFilter, now: number): Promise<ReviewCounts> {
  const ask = async (change: Partial<ReviewFilter>) => {
    const data = await askReviews({ ...reviewQuery(appid, { ...filter, ...change }, now), filter: REVIEW_ORDERS.newest, cursor: "*", num_per_page: 1 });
    return { total: data.total_matching ?? 0, positive: data.query_summary?.total_positive ?? 0, negative: data.query_summary?.total_negative ?? 0 };
  };
  const [kinds, steam, other, english, all] = await Promise.all([
    ask({ kind: "all" }),
    ask({ source: "steam" }),
    ask({ source: "other" }),
    ask({ languages: ["english"] }),
    ask({ languages: [] }),
  ]);
  return {
    kind: { all: kinds.total, positive: kinds.positive, negative: kinds.negative },
    source: { all: steam.total + other.total, steam: steam.total, other: other.total },
    languages: { english: english.total, all: all.total },
  };
}

/** Steam sometimes reports a negative count as a number near 4.29 billion. */
const votes = (count = 0) => (count > 0 && count < 1e9 ? count : 0);

interface StoreItem {
  appid?: number;
  id: number;
  success?: number;
  name?: string;
  type?: number;
  is_free?: boolean;
  tagids?: number[];
  categories?: { supported_player_categoryids?: number[]; feature_categoryids?: number[]; controller_categoryids?: number[] };
  platforms?: { windows?: boolean; mac?: boolean; steamos_linux?: boolean; steam_deck_compat_category?: number };
  supported_languages?: { elanguage?: number; eadditionallanguage?: number }[];
  reviews?: {
    summary_filtered?: { review_count: number; percent_positive: number; review_score_label: string };
  };
  assets?: { asset_url_format?: string; header?: string; library_hero?: string; library_capsule?: string };
  release?: {
    steam_release_date?: number;
    is_coming_soon?: boolean;
    custom_release_date_message?: string;
    /** How exact the date of an unreleased game is, such as "date_quarter". */
    coming_soon_display?: string;
  };
  best_purchase_option?: {
    final_price_in_cents?: string;
    original_price_in_cents?: string;
    formatted_final_price?: string;
    formatted_original_price?: string;
    discount_pct?: number;
    active_discounts?: { discount_end_date?: number }[];
  };
}

const PRECISION: Record<string, NonNullable<Game["expected"]>["by"]> = { date_full: "day", date_month: "month", date_quarter: "quarter", date_year: "year" };

/** Steam dates an unreleased game with the end of the month, quarter or year that is announced. */
function expectedRelease({ is_coming_soon, steam_release_date: at, coming_soon_display = "" }: NonNullable<StoreItem["release"]>): Game["expected"] {
  const by = PRECISION[coming_soon_display];
  return is_coming_soon && at && by ? { at, by } : null;
}

/** Finds games by name, for recommending a game that is not on the wishlist. */
export async function searchGames(text: string, country: string): Promise<FoundGame[]> {
  const data = await call<{ store_items?: StoreItem[] }>("IStoreQueryService/SearchSuggestions", {
    input_json: JSON.stringify({
      query_name: "site",
      search_term: text,
      max_results: 8,
      use_spellcheck: true,
      context: { language: "english", country_code: country },
      filters: { type_filters: { include_games: true } },
      data_request: { include_assets: true },
    }),
  });
  return (data.store_items ?? [])
    .filter((i) => i.name)
    .map((i) => ({ appid: i.appid ?? i.id, name: i.name!, header: assetUrl(i, i.assets?.header) }));
}

export interface SteamPerson {
  name: string;
  image: string | null;
}

/** The first Steam ID given to a person. Subtracting it leaves the short account number. */
const FIRST_ID = 76561197960265728n;
const AVATAR = /^https:\/\/avatars\.[\w.-]+\.steamstatic\.com\/[\w/.-]+$/;

/** The public name and picture. Only a starting point for a profile, so a failure gives null. */
export async function fetchPerson(steamId: string): Promise<SteamPerson | null> {
  try {
    const res = await fetch(`https://steamcommunity.com/miniprofile/${BigInt(steamId) - FIRST_ID}/json/`, {
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await res.json()) as { persona_name?: string; avatar_url?: string };
    const image = body.avatar_url && AVATAR.test(body.avatar_url) ? body.avatar_url : null;
    return res.ok && body.persona_name ? { name: body.persona_name, image } : null;
  } catch {
    return null;
  }
}

/** Steam's numbers for kinds of items. Films, series and episodes count as videos, as in its store. */
const KINDS: Record<number, GameKind> = { 0: "game", 1: "demo", 2: "mod", 3: "video", 4: "dlc", 6: "software", 7: "video", 8: "video", 9: "video", 10: "hardware", 11: "soundtrack", 12: "playtest" };
const DECK: Record<number, Game["deck"]> = { 2: "playable", 3: "verified" };

/** With `pricesOnly`, artwork, reviews and tags are left out, which makes the answer much smaller. */
export async function fetchGames(appids: number[], country: string, pricesOnly = false): Promise<Game[]> {
  if (appids.length === 0) return [];
  const data = await call<{ store_items?: StoreItem[] }>("IStoreBrowseService/GetItems", {
    input_json: JSON.stringify({
      ids: appids.map((appid) => ({ appid })),
      context: { language: "english", country_code: country },
      data_request: pricesOnly
        ? { include_release: true }
        : { include_assets: true, include_release: true, include_reviews: true, include_tag_count: 20, include_platforms: true, include_supported_languages: true },
    }),
  });
  return (data.store_items ?? []).filter((i) => i.name).map(toGame);
}

export function toGame(item: StoreItem): Game {
  const summary = item.reviews?.summary_filtered;
  const { release = {}, categories = {}, platforms = {} } = item;
  const kind = KINDS[item.type ?? 0] ?? "game";
  return {
    appid: item.appid ?? item.id,
    name: item.name ?? "",
    isDlc: kind === "dlc",
    isFree: item.is_free === true,
    comingSoon: release.is_coming_soon === true,
    released: release.is_coming_soon ? null : (release.steam_release_date ?? null),
    releaseNote: release.custom_release_date_message ?? null,
    expected: expectedRelease(release),
    header: assetUrl(item, item.assets?.header),
    hero: assetUrl(item, item.assets?.library_hero),
    capsule: assetUrl(item, item.assets?.library_capsule),
    tags: item.tagids ?? [],
    kind,
    traits: [...(categories.supported_player_categoryids ?? []), ...(categories.feature_categoryids ?? []), ...(categories.controller_categoryids ?? [])],
    systems: (["windows", "mac", "linux"] as const).filter((s) => platforms[s === "linux" ? "steamos_linux" : s]),
    deck: DECK[platforms.steam_deck_compat_category ?? 0] ?? null,
    languages: (item.supported_languages ?? []).flatMap((l) => languageOf(l) ?? []),
    reviews: summary?.review_count
      ? {
          percent: summary.percent_positive,
          count: summary.review_count,
          label: summary.review_score_label,
        }
      : null,
    price: toPrice(item),
  };
}

function toPrice(item: StoreItem): Price | null {
  const option = item.best_purchase_option;
  if (!option?.final_price_in_cents || !option.formatted_final_price) return null;
  const final = Number(option.final_price_in_cents);
  return {
    final,
    regular: Number(option.original_price_in_cents ?? final),
    discount: option.discount_pct ?? 0,
    text: option.formatted_final_price,
    regularText: option.formatted_original_price ?? option.formatted_final_price,
    discountEnds: option.active_discounts?.[0]?.discount_end_date ?? null,
  };
}

function assetUrl(item: StoreItem, file: string | undefined): string | null {
  const format = item.assets?.asset_url_format;
  return format && file ? `${ASSETS}/${format.replace("${FILENAME}", file)}` : null;
}
