import type { Area, Friend, Game, GameKind, Labels, PastLows, Period, Received, Reply, System, WishlistItem } from "../../shared/types";
import { hasTrait, isJoined, VR_ONLY, VR_SUPPORTED, type Deck } from "./facets";

/** A friend's recommendation of one game. */
export interface Recommendation extends Omit<Received, "appid" | "from"> {
  friend: Friend;
}

/** A game together with everything the list can sort, filter or group by. */
export interface Entry extends Game {
  /** Null when the game is in a group but no longer on the wishlist. */
  wishlist: WishlistItem | null;
  labels: string[];
  /** Null when no earlier price is known to compare the present one with. */
  lows: PastLows | null;
  /** In the order of the friends' names. */
  recs: Recommendation[];
  /** What the person intends to do with the game, or null while nothing is decided. */
  area: Area | null;
  /** True for games in the Collection. */
  collected: boolean;
}

const NO_RECS: Recommendation[] = [];

/** Sorts recommendations by game. `friends` is in the order of their names. */
export function byGame(received: Received[], friends: Friend[]): Map<number, Recommendation[]> {
  const from = new Map(friends.map((f) => [f.id, received.filter((r) => r.from === f.id)]));
  const games = new Map<number, Recommendation[]>();
  for (const friend of friends) {
    for (const { appid, note, at, isNew, reply } of from.get(friend.id)!) {
      games.set(appid, [...(games.get(appid) ?? []), { friend, note, at, isNew, reply }]);
    }
  }
  return games;
}

/** The user's own answer about a recommended game. It is the same for every friend who recommended it. */
export const replyOf = (e: Entry): Reply | null => e.recs.find((r) => r.reply)?.reply ?? null;

export function toEntries(
  games: Map<number, Game>,
  wishlist: WishlistItem[],
  labels: Labels,
  lows: Record<number, PastLows>,
  recs: Map<number, Recommendation[]> = new Map(),
  areas: ReadonlyMap<number, Area> = new Map(),
  collection: ReadonlySet<number> = new Set(),
): Map<number, Entry> {
  const items = new Map(wishlist.map((i) => [i.appid, i]));
  const labelsOf = new Map<number, string[]>();
  for (const [label, appids] of Object.entries(labels)) {
    for (const id of appids) labelsOf.set(id, [...(labelsOf.get(id) ?? []), label]);
  }
  return new Map(
    [...games].map(([id, game]) => [
      id,
      {
        ...game,
        wishlist: items.get(id) ?? null,
        labels: labelsOf.get(id) ?? [],
        lows: lows[id] ?? null,
        recs: recs.get(id) ?? NO_RECS,
        area: areas.get(id) ?? null,
        collected: collection.has(id),
      },
    ]),
  );
}

// Sorting ---------------------------------------------------------------------------------------

type Direction = "asc" | "desc";

interface SortOption {
  label: string;
  /** The direction people normally want first. */
  first: Direction;
  /** Null values always go last, in either direction. */
  value: (e: Entry, period: Period) => number | string | null;
  /** Offered only when friends have recommended something. */
  needsFriends?: true;
}

/**
 * How well a game is reviewed, from 0 to 1. A score from few reviews is pulled towards one half,
 * so that ten perfect reviews do not outrank a hundred thousand very good ones.
 */
export function rating(e: Entry): number | null {
  if (!e.reviews) return null;
  const share = e.reviews.percent / 100;
  return share - (share - 0.5) * 2 ** -Math.log10(e.reviews.count + 1);
}

const price = (e: Entry) => (e.isFree ? 0 : (e.price?.final ?? null));

export const SORTS = {
  rank: { label: "Steam rank", first: "asc", value: (e) => e.wishlist?.priority || null },
  added: { label: "Date added", first: "desc", value: (e) => e.wishlist?.added || null },
  discount: { label: "Discount", first: "desc", value: (e) => e.price?.discount ?? null },
  price: { label: "Current price", first: "asc", value: price },
  low: {
    label: "Lowest price",
    first: "asc",
    value: (e, period) => e.lows?.[period]?.low ?? null,
  },
  aboveLow: {
    label: "Closest to lowest price",
    first: "asc",
    value: (e, period) => {
      const low = e.lows?.[period]?.low;
      return low !== undefined && e.price ? (e.price.final - low) / (low || 1) : null;
    },
  },
  ending: { label: "Sale ending soonest", first: "asc", value: (e) => e.price?.discountEnds ?? null },
  reviews: { label: "User reviews", first: "desc", value: rating },
  reviewCount: { label: "Number of reviews", first: "desc", value: (e) => e.reviews?.count ?? null },
  released: { label: "Release date", first: "desc", value: (e) => e.released },
  friend: {
    label: "Recommended by",
    first: "asc",
    value: (e) => e.recs[0]?.friend.name.toLocaleLowerCase() ?? null,
    needsFriends: true,
  },
  friendCount: { label: "Most recommended", first: "desc", value: (e) => e.recs.length || null, needsFriends: true },
  friendDate: {
    label: "Date recommended",
    first: "desc",
    value: (e) => (e.recs.length ? Math.max(...e.recs.map((r) => r.at)) : null),
    needsFriends: true,
  },
  name: { label: "Name", first: "asc", value: (e) => e.name.toLocaleLowerCase() },
} satisfies Record<string, SortOption>;

export type SortKey = keyof typeof SORTS;

export function sortEntries(entries: Entry[], key: SortKey, reversed: boolean, period: Period = "year"): Entry[] {
  const option: SortOption = SORTS[key];
  const sign = (option.first === "asc") === reversed ? -1 : 1;
  return entries
    .map((entry) => ({ entry, value: option.value(entry, period) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        return Number(a.value === null) - Number(b.value === null) || byName(a.entry, b.entry);
      }
      const order =
        typeof a.value === "string"
          ? a.value.localeCompare(String(b.value))
          : a.value - Number(b.value);
      return order * sign || byName(a.entry, b.entry);
    })
    .map((x) => x.entry);
}

const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);

// Filtering -------------------------------------------------------------------------------------

/**
 * What a list is narrowed to. Of kinds, systems, Deck results and languages one match is enough. Tags and
 * features must all be there. Steam's own search combines them in the same way.
 */
export interface Filters {
  text: string;
  onSale: boolean;
  hideFree: boolean;
  /** On sale for the lowest price of the chosen period, or for less. */
  atLow: boolean;
  /** Highest price, in whole currency units. */
  maxPrice: number | null;
  minDiscount: number | null;
  minReviews: number | null;
  tags: readonly number[];
  notTags: readonly number[];
  labels: readonly string[];
  notLabels: readonly string[];
  kinds: readonly GameKind[];
  /** Players, features, controllers, accessibility and VR, by Steam's numbers. */
  traits: readonly number[];
  notTraits: readonly number[];
  deck: readonly Deck[];
  systems: readonly System[];
  languages: readonly number[];
  status: "all" | "released" | "upcoming";
  /** The ID of a group, which includes the groups inside it, or "wishlist" for games that are in none. */
  folder: string | null;
  /** The ID of an intention, or "none" for games without one. */
  area: string | null;
  /** On the page of a group: lists the games of the groups inside it as well. */
  deep: boolean;
  /** Recommended by any friend. */
  recommended: boolean;
  /** Profile IDs of the friends whose recommendations are wanted. Empty means no such condition. */
  from: readonly string[];
  /** True when every friend in `from` must have recommended the game, not just one of them. */
  fromAll: boolean;
  /** Used for recommended games only. "open" leaves out games that were set aside. */
  reply: "open" | "all" | Reply;
}

export const NO_FILTERS: Filters = {
  text: "",
  onSale: false,
  hideFree: false,
  atLow: false,
  maxPrice: null,
  minDiscount: null,
  minReviews: null,
  tags: [],
  notTags: [],
  labels: [],
  notLabels: [],
  kinds: [],
  traits: [],
  notTraits: [],
  deck: [],
  systems: [],
  languages: [],
  status: "all",
  folder: null,
  area: null,
  deep: false,
  recommended: false,
  from: [],
  fromAll: false,
  reply: "open",
};

/** The step of a discount, from 0 for a small one to 4 for a very large one. The filters offer the same steps. */
export const discountStep = (percent: number) => (percent >= 90 ? 4 : percent >= 75 ? 3 : percent >= 60 ? 2 : percent >= 40 ? 1 : 0);

/** Games without an intention, in the choice of intentions. */
export const NO_AREA = "none";
/** As an intention in the filters: every game, also those that have one. */
export const ALL_AREAS = "all";

/**
 * The games of a list that are on the screen. Those in the Collection, and those with an intention, are out of sight
 * until they are taken out again, except where a person asks for them: with the links that show them, with an
 * intention in the filters, or with a list split by intention. The list of an intention shows its own games.
 */
export function onScreen(entries: Entry[], { filters, arrange, collected }: { filters: Filters; arrange: Arrangement; collected: boolean }, ofIntention = false): Entry[] {
  const asked = ofIntention || (filters.area !== null && filters.area !== NO_AREA) || arrange === "area";
  return entries.filter((e) => (e.collected ? collected : asked || e.area === null));
}

/** The wishlist in the choice of folders. */
export const ON_WISHLIST = "wishlist";

/** True for a game on sale that costs no more than its lowest price in the period. */
export function isAtLow(e: Entry, period: Period): boolean {
  const low = e.lows?.[period]?.low;
  return low !== undefined && e.price !== null && e.price.discount > 0 && e.price.final <= low;
}

/** For each game in a group, the IDs of that group and of those around it. */
export type Places = ReadonlyMap<number, readonly string[]>;

export function filterEntries(entries: Entry[], f: Filters, places: Places, period: Period = "year"): Entry[] {
  // Every game for VR only supports VR, so the wider choice wins when both are ticked.
  const traits = f.traits.includes(VR_SUPPORTED) ? f.traits.filter((id) => id !== VR_ONLY) : f.traits;
  const words = f.text.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    const cost = price(e);
    const name = words.length ? e.name.toLocaleLowerCase() : "";
    return (
      words.every((w) => name.includes(w)) &&
      (!f.onSale || (e.price?.discount ?? 0) > 0) &&
      (!f.hideFree || !e.isFree) &&
      (!f.atLow || isAtLow(e, period)) &&
      (f.maxPrice === null || (cost !== null && cost <= f.maxPrice * 100)) &&
      (f.minDiscount === null || (e.price?.discount ?? 0) >= f.minDiscount) &&
      (f.minReviews === null || (e.reviews?.percent ?? 0) >= f.minReviews) &&
      f.tags.every((id) => e.tags.includes(id)) &&
      !f.notTags.some((id) => e.tags.includes(id)) &&
      f.labels.every((l) => e.labels.includes(l)) &&
      !f.notLabels.some((l) => e.labels.includes(l)) &&
      anyOf(f.kinds, (kind) => e.kind === kind) &&
      traits.every((id) => hasTrait(e.traits, id)) &&
      !f.notTraits.some((id) => hasTrait(e.traits, id)) &&
      anyOf(f.deck, (result) => e.deck === result) &&
      anyOf(f.systems, (system) => e.systems.includes(system)) &&
      anyOf(f.languages, (id) => e.languages.includes(id)) &&
      (f.status === "all" || e.comingSoon === (f.status === "upcoming")) &&
      (!f.recommended || e.recs.length > 0) &&
      (f.folder === null || (places.get(e.appid) ?? [ON_WISHLIST]).includes(f.folder)) &&
      (f.area === null || f.area === ALL_AREAS || (e.area?.id ?? NO_AREA) === f.area) &&
      (f.from.length === 0 || (f.fromAll ? f.from.every(recommends(e)) : f.from.some(recommends(e))))
    );
  });
}

const anyOf = <T>(wanted: readonly T[], has: (value: T) => boolean) => wanted.length === 0 || wanted.some(has);
const recommends = (e: Entry) => (friend: string) => e.recs.some((r) => r.friend.id === friend);

/** True when the game was answered with "Owned" or "Not for me", so it needs no more attention. */
export const isSetAside = (e: Entry) => ["owned", "declined"].includes(replyOf(e) ?? "");

export function filterReplies(entries: Entry[], reply: Filters["reply"]): Entry[] {
  if (reply === "all") return entries;
  return entries.filter((e) => (reply === "open" ? !isSetAside(e) : replyOf(e) === reply));
}

/** The games that a dynamic group chooses from: the wishlist and all groups, and what friends sent once they are asked for. */
export function dynamicPool(entries: Iterable<Entry>, f: Filters, places: Places): Entry[] {
  const fromFriends = asksFriends(f);
  const pool = [...entries].filter((e) => e.wishlist || places.has(e.appid) || (fromFriends && e.recs.length > 0));
  return fromFriends ? filterReplies(pool, f.reply) : pool;
}

export const asksFriends = (f: Filters) => f.recommended || f.from.length > 0;

/** True when the list can be shorter than without the filters. */
export const isFiltered = (f: Filters) => (Object.keys(NO_FILTERS) as (keyof Filters)[]).some((key) => key !== "fromAll" && key !== "deep" && String(f[key]).trim() !== String(NO_FILTERS[key]));

/** How many games each choice of the filter column would leave, or add where one match is enough. */
export interface FacetCounts {
  tags: Map<number, number>;
  labels: Map<string, number>;
  traits: (id: number) => number;
  kinds: Map<GameKind, number>;
  deck: Map<Deck, number>;
  systems: Map<System, number>;
  languages: Map<number, number>;
}

export function countFacets(entries: Entry[], f: Filters, places: Places, period: Period): FacetCounts {
  const tally = <T>(list: Entry[], of: (e: Entry) => readonly T[]) => {
    const counts = new Map<T, number>();
    for (const e of list) for (const value of of(e)) counts.set(value, (counts.get(value) ?? 0) + 1);
    return counts;
  };
  const shown = filterEntries(entries, f, places, period);
  /** Where one match is enough, the present choice does not limit what another one would add. */
  const without = (part: Partial<Filters>, inUse: boolean) => (inUse ? filterEntries(entries, { ...f, ...part }, places, period) : shown);
  const traits = tally(shown, (e) => [...new Set(e.traits)]);
  const several = new Map<number, number>();
  return {
    tags: tally(shown, (e) => e.tags),
    labels: tally(shown, (e) => e.labels),
    traits(id) {
      if (!isJoined(id)) return traits.get(id) ?? 0;
      if (!several.has(id)) several.set(id, shown.filter((e) => hasTrait(e.traits, id)).length);
      return several.get(id)!;
    },
    kinds: tally(without({ kinds: [] }, f.kinds.length > 0), (e) => [e.kind]),
    deck: tally(without({ deck: [] }, f.deck.length > 0), (e) => (e.deck ? [e.deck] : [])),
    systems: tally(without({ systems: [] }, f.systems.length > 0), (e) => e.systems),
    languages: tally(without({ languages: [] }, f.languages.length > 0), (e) => [...new Set(e.languages)]),
  };
}

// Grouping --------------------------------------------------------------------------------------

export const ARRANGEMENTS = {
  none: "No sections",
  genre: "Main Steam tag",
  discount: "Discount",
  price: "Price range",
  reviews: "Review score",
  year: "Release year",
  label: "Custom tag",
  area: "Intention",
  friend: "Recommended by",
} as const;

export type Arrangement = keyof typeof ARRANGEMENTS;

export interface Section {
  /** Tells apart sections with the same title, such as two friends with the same name. */
  key: string;
  title: string;
  entries: Entry[];
}

interface Band {
  from: number;
  title: string;
}
const DISCOUNTS: Band[] = [
  { from: 75, title: "75% off or more" },
  { from: 50, title: "50% to 74% off" },
  { from: 25, title: "25% to 49% off" },
  { from: 1, title: "Up to 24% off" },
  { from: 0, title: "Not on sale" },
];
const REVIEWS: Band[] = [
  { from: 95, title: "95% positive or more" },
  { from: 85, title: "85% to 94% positive" },
  { from: 70, title: "70% to 84% positive" },
  { from: 0, title: "Below 70% positive" },
];
const PRICES = [5, 10, 20, 40];

const band = (bands: Band[], value: number) => {
  const index = bands.findIndex((b) => value >= b.from);
  return { order: index, title: bands[index]!.title };
};

/** Splits a sorted list into sections. The order inside each section is kept. */
export function arrange(
  entries: Entry[],
  by: Arrangement,
  tagNames: Record<number, string>,
  money: (amount: number) => string,
  /** Limits the sections by friend to these profile IDs, unless it is empty. */
  from: readonly string[] = [],
): Section[] {
  if (by === "none") return [{ key: "", title: "", entries }];
  const last = (title: string) => ({ order: Infinity, title });

  const keysOf = (e: Entry): { order: number; title: string; key?: string }[] => {
    switch (by) {
      case "genre": {
        const name = e.tags.map((t) => tagNames[t]).find(Boolean);
        return [name ? { order: 0, title: name } : last("No Steam tags")];
      }
      case "discount":
        return [e.price ? band(DISCOUNTS, e.price.discount) : last("No price yet")];
      case "reviews":
        return [e.reviews ? band(REVIEWS, e.reviews.percent) : last("No reviews yet")];
      case "price": {
        const cost = price(e);
        if (cost === null) return [last("No price yet")];
        const i = PRICES.findIndex((limit) => cost <= limit * 100);
        return i === -1
          ? [{ order: PRICES.length, title: `Over ${money(PRICES.at(-1)! * 100)}` }]
          : [{ order: i, title: `${money(PRICES[i]! * 100)} or less` }];
      }
      case "year": {
        if (e.comingSoon) return [{ order: -Infinity, title: "Not released yet" }];
        if (!e.released) return [last("Unknown release date")];
        const year = new Date(e.released * 1000).getFullYear();
        return [{ order: -year, title: String(year) }];
      }
      case "area":
        return e.area ? [{ order: 0, title: e.area.title }] : [last("No intention yet")];
      case "label":
        return e.labels.length ? e.labels.map((title) => ({ order: 0, title })) : [last("No custom tag")];
      case "friend": {
        const recs = e.recs.filter((r) => from.length === 0 || from.includes(r.friend.id));
        return recs.length
          ? recs.map(({ friend }) => ({ order: 0, title: `From ${friend.name}`, key: friend.id }))
          : [last("Not recommended by a friend")];
      }
    }
  };

  const sections = new Map<string, Section & { order: number }>();
  for (const entry of entries) {
    for (const { order, title, key = title } of keysOf(entry)) {
      const section = sections.get(key) ?? { order, key, title, entries: [] };
      section.entries.push(entry);
      sections.set(key, section);
    }
  }
  // Named sections (order 0) go from largest to smallest; bands and years keep their own order.
  return [...sections.values()].sort((a, b) =>
    a.order === b.order
      ? b.entries.length - a.entries.length || a.title.localeCompare(b.title)
      : a.order < b.order
        ? -1
        : 1,
  );
}

// Totals ----------------------------------------------------------------------------------------

export interface Total {
  games: number;
  final: number;
  regular: number;
  /** Games without a price, such as unreleased ones. They are not part of the total. */
  unpriced: number;
}

/** False for games that Steam does not sell or give away yet. */
export const isAvailable = (g: Game) => g.price !== null || g.isFree;

export function total(games: Iterable<Game>): Total {
  const sum: Total = { games: 0, final: 0, regular: 0, unpriced: 0 };
  for (const game of games) {
    sum.games += 1;
    if (game.price) {
      sum.final += game.price.final;
      sum.regular += game.price.regular;
    } else if (!game.isFree) {
      sum.unpriced += 1;
    }
  }
  return sum;
}
