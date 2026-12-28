export interface WishlistItem {
  appid: number;
  /** Rank chosen on Steam. 0 means the game was never ranked. */
  priority: number;
  /** Unix seconds. */
  added: number;
}

export interface Price {
  /** Smallest currency unit, as supplied by Steam. */
  final: number;
  regular: number;
  discount: number;
  text: string;
  regularText: string;
  /** Unix seconds, when Steam states an end date. */
  discountEnds: number | null;
}

export interface Game {
  appid: number;
  name: string;
  isDlc: boolean;
  isFree: boolean;
  comingSoon: boolean;
  /** Unix seconds. */
  released: number | null;
  /** Steam's own wording for an unreleased game, such as "To be announced". */
  releaseNote: string | null;
  header: string | null;
  hero: string | null;
  tags: number[];
  reviews: { percent: number; count: number; label: string } | null;
  price: Price | null;
}

export interface Group {
  id: string;
  name: string;
  shareSlug: string | null;
  appids: number[];
}

export interface Me {
  steamId: string;
  country: string;
  /** True when an IsThereAnyDeal key is set, so past prices can be imported. */
  canImportPrices: boolean;
}

export interface PriceSince {
  low: number;
  /** Unix seconds when the low began, or the chosen date if it was already in effect. */
  at: number;
  /** Unix seconds of the earliest known price for the game. */
  knownFrom: number;
}

/** Label to the games that carry it. */
export type Labels = Record<string, number[]>;

export const LIMITS = {
  gamesPerRequest: 100,
  pricesPerRequest: 500,
  importsPerRequest: 20,
  groups: 200,
  gamesPerGroup: 500,
  nameLength: 60,
  labelLength: 30,
} as const;
