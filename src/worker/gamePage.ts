import type { Achievement, Edition, GameDetails, GameImage, GameVideo, NewsPage, StoreDetails } from "../shared/types";
import { ASSETS, call, reuse, SteamError } from "./steam";
import { plainText } from "./plainText";

/** Everything on a game's store page that Steam supplies to other sites. */

const VIDEOS = "https://video.akamai.steamstatic.com/store_trailers";
const ICONS = "https://shared.akamai.steamstatic.com/community_assets/images/apps";
const HOUR = 3600;
const NEWS_PER_PAGE = 10;

interface Screenshot {
  filename?: string;
  ordinal?: number;
}

interface Trailer {
  trailer_name?: string;
  trailer_url_format?: string;
  screenshot_full?: string;
  microtrailer?: { filename?: string; type?: string }[];
  adaptive_trailers?: { cdn_path?: string; encoding?: string }[];
  all_ages?: boolean;
}

interface Item {
  appid?: number;
  name?: string;
  basic_info?: {
    short_description?: string;
    developers?: { name?: string }[];
    publishers?: { name?: string }[];
    franchises?: { name?: string }[];
  };
  full_description_bbcode?: string;
  screenshots?: { all_ages_screenshots?: Screenshot[]; mature_content_screenshots?: Screenshot[] };
  trailers?: { highlights?: Trailer[]; other_trailers?: Trailer[] };
  supported_languages?: { elanguage?: number; eadditionallanguage?: number; supported?: boolean; full_audio?: boolean; subtitles?: boolean }[];
  platforms?: { windows?: boolean; mac?: boolean; steamos_linux?: boolean; linux?: boolean; steam_deck_compat_category?: number };
  categories?: { supported_player_categoryids?: number[]; feature_categoryids?: number[]; controller_categoryids?: number[] };
  content_descriptorids?: number[];
  game_rating?: { image_url?: string; rating?: string; descriptors?: string[]; interactive_elements?: string };
  purchase_options?: {
    purchase_option_name?: string;
    formatted_final_price?: string;
    formatted_original_price?: string;
    discount_pct?: number;
  }[];
  related_items?: { parent_appid?: number };
  links?: { link_type?: number; url?: string }[];
}

/** Null when Steam has no such game, or does not sell it in the country. */
export async function fetchDetails(appid: number, country: string): Promise<GameDetails | null> {
  const [data, categories, players, store] = await Promise.all([
    call<{ store_items?: Item[] }>("IStoreBrowseService/GetItems", {
      input_json: JSON.stringify({
        ids: [{ appid }],
        context: { language: "english", country_code: country },
        data_request: {
          include_basic_info: true,
          include_full_description: true,
          include_screenshots: true,
          include_trailers: true,
          include_platforms: true,
          include_supported_languages: true,
          include_all_purchase_options: true,
          include_ratings: true,
          include_links: true,
        },
      }),
    }),
    fetchCategories(),
    fetchPlayers(appid),
    fetchStore(appid, country),
  ]);
  const item = data.store_items?.find((i) => i.name);
  if (!item) return null;

  const info = item.basic_info ?? {};
  const { platforms = {}, categories: kinds = {}, game_rating: rating } = item;
  const names = (list: { name?: string }[] = []) => list.flatMap((x) => x.name || []);
  return {
    summary: plainText(info.short_description ?? ""),
    description: item.full_description_bbcode ?? "",
    developers: names(info.developers),
    publishers: names(info.publishers),
    franchises: names(info.franchises),
    images: [...toImages(item.screenshots?.all_ages_screenshots, false), ...toImages(item.screenshots?.mature_content_screenshots, true)],
    videos: [...(item.trailers?.highlights ?? []), ...(item.trailers?.other_trailers ?? [])].map(toVideo).filter((v) => v.stream || v.preview),
    adultsOnly: (item.content_descriptorids ?? []).some((id) => ADULTS_ONLY.includes(id)),
    languages: (item.supported_languages ?? []).flatMap((l) => {
      const name = LANGUAGES[l.elanguage ?? -1] ?? MORE_LANGUAGES[l.eadditionallanguage ?? -1];
      return name ? { name, interface: l.supported === true, audio: l.full_audio === true, subtitles: l.subtitles === true } : [];
    }),
    systems: [platforms.windows && "Windows", platforms.mac && "macOS", (platforms.steamos_linux || platforms.linux) && "Linux"].filter((s) => typeof s === "string"),
    deck: DECK[platforms.steam_deck_compat_category ?? 0] ?? null,
    features: [...(kinds.supported_player_categoryids ?? []), ...(kinds.controller_categoryids ?? []), ...(kinds.feature_categoryids ?? [])].flatMap((id) => categories.get(id) ?? []),
    editions: (item.purchase_options ?? []).flatMap((o): Edition | [] =>
      o.purchase_option_name && o.formatted_final_price
        ? {
            name: plainText(o.purchase_option_name),
            text: o.formatted_final_price,
            regularText: o.discount_pct ? (o.formatted_original_price ?? null) : null,
            discount: o.discount_pct ?? 0,
          }
        : [],
    ),
    rating: rating?.rating
      ? {
          agency: agencyOf(rating.image_url),
          name: RATINGS[rating.rating.toLowerCase()] ?? rating.rating.toUpperCase(),
          reasons: [...(rating.descriptors ?? []), rating.interactive_elements ?? ""].map((d) => d.trim()).filter(Boolean),
        }
      : null,
    links: (item.links ?? []).flatMap((l) => {
      const url = webAddress(l.url);
      return url ? { name: LINKS[l.link_type ?? 0] ?? new URL(url).hostname.replace(/^www\./, ""), url } : [];
    }),
    baseGame: item.related_items?.parent_appid ?? null,
    players,
    store,
  };
}

/** Steam's numbers for "Adult only sexual content" and "Frequent nudity or sexual content". */
const ADULTS_ONLY = [3, 4];
const DECK: Record<number, GameDetails["deck"]> = { 1: "unsupported", 2: "playable", 3: "verified" };
/** The agency is known only by its folder in the picture's address, such as "game_ratings/PEGI/16.png". */
function agencyOf(image = ""): string | null {
  const name = /game_ratings\/([A-Z]+)\//.exec(image)?.[1];
  return name && name.length < 8 ? name : null;
}
const RATINGS: Record<string, string> = { ec: "Early Childhood", e: "Everyone", e10: "Everyone 10+", t: "Teen", m: "Mature 17+", ao: "Adults Only 18+", rp: "Rating Pending" };
const LINKS: Record<number, string> = { 1: "YouTube", 2: "Facebook", 3: "X", 4: "Twitch", 5: "Discord" };
/** Steam sends numbers only. Checked against the names in its store on 29 December 2026. */
const LANGUAGES = [
  "English", "German", "French", "Italian", "Korean", "Spanish (Spain)", "Simplified Chinese", "Traditional Chinese", "Russian", "Thai", "Japanese",
  "Portuguese (Portugal)", "Polish", "Danish", "Dutch", "Finnish", "Norwegian", "Swedish", "Hungarian", "Czech", "Romanian", "Turkish",
  "Portuguese (Brazil)", "Bulgarian", "Greek", "Arabic", "Ukrainian", "Spanish (Latin America)", "Vietnamese", undefined, "Indonesian",
];
const MORE_LANGUAGES: Record<number, string> = { 8: "Belarusian", 10: "Catalan", 17: "Georgian", 28: "Kazakh" };

function toImages(list: Screenshot[] = [], mature: boolean): GameImage[] {
  return [...list]
    .sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0))
    .flatMap(({ filename }) => {
      if (!filename) return [];
      const url = `${ASSETS}/${filename}`;
      return { small: url.replace(/(\.\w+)(\?|$)/, ".600x338$1$2"), large: url.replace(/(\.\w+)(\?|$)/, ".1920x1080$1$2"), mature };
    });
}

function toVideo(t: Trailer): GameVideo {
  const stream = t.adaptive_trailers?.find((a) => a.encoding === "hls_h264")?.cdn_path;
  const preview = t.microtrailer?.find((m) => m.type === "video/mp4")?.filename;
  return {
    name: t.trailer_name ?? "Video",
    poster: t.trailer_url_format && t.screenshot_full ? `${ASSETS}/${t.trailer_url_format.replace("${FILENAME}", t.screenshot_full)}` : null,
    stream: stream ? `${VIDEOS}/${stream}` : null,
    preview: preview ? `${VIDEOS}/${preview}` : null,
    mature: t.all_ages === false,
  };
}

/** Names for Steam's feature numbers. Without them the features are left out. */
async function fetchCategories(): Promise<Map<number, string>> {
  try {
    const data = await call<{ categories?: { categoryid: number; display_name?: string }[] }>("IStoreBrowseService/GetStoreCategories", { language: "english" }, 24 * HOUR);
    return new Map((data.categories ?? []).flatMap((c) => (c.display_name ? [[c.categoryid, c.display_name] as const] : [])));
  } catch {
    return new Map();
  }
}

async function fetchPlayers(appid: number): Promise<number | null> {
  try {
    const data = await call<{ player_count?: number }>("ISteamUserStats/GetNumberOfCurrentPlayers", { appid: String(appid) }, 300);
    return data.player_count ?? null;
  } catch {
    // Unreleased games and add-ons have no count.
    return null;
  }
}

interface StoreAnswer {
  dlc?: number[];
  pc_requirements?: Requirements;
  mac_requirements?: Requirements;
  linux_requirements?: Requirements;
  reviews?: string;
  metacritic?: { score?: number; url?: string };
  content_descriptors?: { notes?: string | null };
  legal_notice?: string;
  website?: string | null;
}
/** An empty list when there are none. */
type Requirements = { minimum?: string; recommended?: string } | [];

/**
 * System requirements, add-ons and press reviews are only found at this address of Steam's store.
 * It has no official documentation and allows few requests, so the game window also works without it.
 */
async function fetchStore(appid: number, country: string): Promise<StoreDetails | null> {
  try {
    const url = `https://store.steampowered.com/api/appdetails?${new URLSearchParams({ appids: String(appid), cc: country, l: "english" })}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6_000), ...reuse(6 * HOUR) });
    if (!res.ok) throw new SteamError(`appdetails answered ${res.status}`);
    const data = ((await res.json()) as Record<string, { data?: StoreAnswer }> | null)?.[appid]?.data;
    if (!data) return null;
    const needs = (system: string, r?: Requirements) => {
      if (!r || Array.isArray(r)) return [];
      const [minimum, recommended] = [r.minimum, r.recommended].map((html) => plainText(html ?? "").replace(/^(Minimum|Recommended):?\s*/, ""));
      return minimum || recommended ? [{ system, minimum: minimum!, recommended: recommended! }] : [];
    };
    const metacritic = webAddress(data.metacritic?.url);
    return {
      dlc: (data.dlc ?? []).filter((id) => Number.isSafeInteger(id)),
      requirements: [...needs("Windows", data.pc_requirements), ...needs("macOS", data.mac_requirements), ...needs("Linux", data.linux_requirements)],
      press: plainText(data.reviews ?? ""),
      metacritic: data.metacritic?.score && metacritic ? { score: data.metacritic.score, url: metacritic } : null,
      mature: plainText(data.content_descriptors?.notes ?? ""),
      legal: plainText(data.legal_notice ?? ""),
      website: webAddress(data.website),
    };
  } catch (error) {
    console.warn(error);
    return null;
  }
}

/** Addresses come from other people, so anything but a web page is dropped. */
function webAddress(value: string | null | undefined): string | null {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** The developer's announcements and Steam's update notes. Articles by other sites are left out. */
export async function fetchNews(appid: number, before: number | null): Promise<NewsPage> {
  const params = new URLSearchParams({ appid: String(appid), count: String(NEWS_PER_PAGE), feeds: "steam_community_announcements,steam_updates" });
  if (before !== null) params.set("enddate", String(before));
  const res = await fetch(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?${params}`, { signal: AbortSignal.timeout(15_000) }).catch((cause) => {
    throw new SteamError("News could not be reached", { cause });
  });
  // Steam refuses the question for games that have no news feed.
  if (res.status === 403) return { items: [], next: null };
  if (!res.ok) throw new SteamError(`News answered ${res.status}`);
  const { appnews } = (await res.json()) as { appnews?: { newsitems?: { gid: string; title?: string; url?: string; contents?: string; date?: number; feedname?: string; tags?: string[] }[] } };
  const list = appnews?.newsitems ?? [];
  const last = list.at(-1)?.date;
  return {
    items: list.map((n) => ({
      id: n.gid,
      title: plainText(n.title ?? ""),
      at: n.date ?? 0,
      // Steam names an old address for its own announcements. This one leads to the same page.
      url: webAddress(n.url?.replace(/^https?:\/\/steamstore-a\.akamaihd\.net\//, "https://store.steampowered.com/")) ?? `https://store.steampowered.com/news/app/${appid}`,
      text: n.contents ?? "",
      update: n.feedname === "steam_updates" || (n.tags ?? []).includes("patchnotes"),
    })),
    next: list.length === NEWS_PER_PAGE && last ? last - 1 : null,
  };
}

/** Empty for a game without achievements. */
export async function fetchAchievements(appid: number): Promise<Achievement[]> {
  const data = await call<{
    achievements?: { localized_name?: string; localized_desc?: string; icon?: string; hidden?: boolean; player_percent_unlocked?: string; archived?: boolean }[];
  }>("IPlayerService/GetGameAchievements", { appid: String(appid), language: "english" }, HOUR);
  return (data.achievements ?? [])
    .filter((a) => a.localized_name && !a.archived)
    .map((a) => ({
      name: a.localized_name!,
      text: a.localized_desc ?? "",
      icon: a.icon && /^\w+\.\w+$/.test(a.icon) ? `${ICONS}/${appid}/${a.icon}` : null,
      percent: Number(a.player_percent_unlocked) || 0,
      hidden: a.hidden === true,
    }))
    .sort((a, b) => b.percent - a.percent);
}
