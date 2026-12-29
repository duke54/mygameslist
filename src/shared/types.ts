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
  /** Portrait artwork, as in the Steam library. */
  capsule: string | null;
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

export interface Review {
  id: string;
  positive: boolean;
  /** As written on Steam, with Steam's formatting marks such as [b]. */
  text: string;
  /** Unix seconds. */
  created: number;
  /** Play time when the review was written, in minutes. */
  minutes: number;
  helpful: number;
  funny: number;
  receivedFree: boolean;
  earlyAccess: boolean;
}

export interface ReviewPage {
  reviews: Review[];
  /** Asks for the next page. Null when there are no more reviews. */
  next: string | null;
}

/** The numbers are Steam's own. */
export const REVIEW_ORDERS = { helpful: 0, newest: 1, funny: 3 } as const;
export const REVIEW_KINDS = { all: 0, positive: 1, negative: 2 } as const;
export type ReviewOrder = keyof typeof REVIEW_ORDERS;
export type ReviewKind = keyof typeof REVIEW_KINDS;

/** Label to the games that carry it. */
export type Labels = Record<string, number[]>;

export const LIMITS = {
  gamesPerRequest: 100,
  pricesPerRequest: 500,
  reviewsPerPage: 10,
  importsPerRequest: 20,
  groups: 200,
  gamesPerGroup: 500,
  nameLength: 60,
  labelLength: 30,
} as const;
