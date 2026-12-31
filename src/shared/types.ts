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
  /** When an unreleased game is planned for. `at` is the end of the period in Unix seconds. */
  expected: { at: number; by: "day" | "month" | "quarter" | "year" } | null;
  header: string | null;
  hero: string | null;
  /** Portrait artwork, as in the Steam library. */
  capsule: string | null;
  /** Steam's tags, the most fitting first. */
  tags: number[];
  kind: GameKind;
  /** Steam's numbers for what a game offers, such as 38 for online co-op. See client/lib/facets.ts. */
  traits: number[];
  systems: System[];
  /** Steam's test result for the Steam Deck. Null when there is none, or when the game does not work on it. */
  deck: "verified" | "playable" | null;
  /** Numbers of the languages that the game has text or speech in, see languages.ts. */
  languages: number[];
  reviews: { percent: number; count: number; label: string } | null;
  price: Price | null;
}

export const GAME_KINDS = ["game", "software", "dlc", "demo", "soundtrack", "playtest", "video", "mod", "hardware"] as const;
export type GameKind = (typeof GAME_KINDS)[number];
export const SYSTEMS = ["windows", "mac", "linux"] as const;
export type System = (typeof SYSTEMS)[number];

export interface Group {
  id: string;
  /** The group that this one lies in, or null at the top level. */
  parent: string | null;
  name: string;
  shareSlug: string | null;
  appids: number[];
  alert: GroupAlert | null;
  /** The name of an icon, see client/components/IconSet.tsx, with its colour after a dot. Null shows a folder. */
  icon: string | null;
}

/** Any one of the conditions in use is enough for a report. At least one is always in use. */
export interface AlertConditions {
  /** The whole group costs this much or less, in the smallest currency unit. */
  maxTotal: number | null;
  /** This many games are on sale. 0 means every game that has a price. */
  onSale: number | null;
  /** A sale brings a game to its lowest recorded price since this moment, in Unix seconds. */
  lowSince: number | null;
  /** A sale on one of the games ends within a day. */
  ending: boolean;
}

export interface GroupAlert extends AlertConditions {
  /** Prices are checked for this country, so the amount is in its currency. */
  country: string;
}

/** One report, about a group, an intention or a friend's question. */
export interface Notice {
  id: string;
  /** Empty when the report is not about a group. */
  groupId: string;
  /** The page that the report leads to, when it is not about a group. */
  link: string | null;
  title: string;
  body: string;
  /** Unix seconds. */
  at: number;
  isNew: boolean;
}

export interface QuietHours {
  /** Hours from 0 to 23. Equal hours mean no quiet time. */
  from: number;
  to: number;
  /** Such as "Europe/Paris". Quiet hours are not applied until it is known. */
  timeZone: string | null;
}

export interface AlertInfo {
  notices: Notice[];
  /** How many phones and computers receive notifications. */
  devices: number;
  quiet: QuietHours;
  /** Browsers need this to accept notifications from the site. Null when they are not set up. */
  publicKey: string | null;
}

export interface Me {
  steamId: string;
  country: string;
  /** True when an IsThereAnyDeal key is set, so past prices can be imported. */
  canImportPrices: boolean;
  /** True when a Steam Web API key is set, so that Steam can be asked which games are owned. */
  canSeeLibrary: boolean;
  /** Hours after which a game that is still on the wishlist counts as not bought. */
  purchaseWait: number;
  profile: MyProfile;
  /** Recommended games that have not been looked at yet. */
  newRecommendations: number;
  /** Reports from alerts that have not been looked at yet. */
  newNotices: number;
}

/** "steam" is the picture used on Steam. The others are drawn by this site. */
export const PROFILE_PICTURES = ["steam", "gamepad", "sword", "rocket", "ghost", "castle", "cat", "crown", "skull"] as const;
export const PROFILE_COLORS = ["violet", "blue", "teal", "green", "amber", "rose"] as const;
export type ProfilePicture = (typeof PROFILE_PICTURES)[number];
export type ProfileColor = (typeof PROFILE_COLORS)[number];

/** What friends see about a person. Never includes the Steam ID. */
export interface Profile {
  id: string;
  name: string;
  about: string;
  picture: ProfilePicture;
  /** Address of the Steam picture, when that is the one in use. */
  image: string | null;
  color: ProfileColor;
  /** Game IDs, in the order they are shown. */
  favorites: number[];
}

export interface MyProfile extends Profile {
  steamImage: string | null;
}

export interface Friend extends Profile {
  /** Unix seconds when the friendship began. */
  since: number;
}

export const REPLIES = ["interested", "owned", "declined"] as const;
export type Reply = (typeof REPLIES)[number];

export interface Received {
  appid: number;
  /** Profile ID of the friend who recommended it. */
  from: string;
  note: string;
  /** Unix seconds. */
  at: number;
  isNew: boolean;
  reply: Reply | null;
}

export interface Sent {
  appid: number;
  /** Profile ID of the friend it was recommended to. */
  to: string;
  note: string;
  at: number;
  reply: Reply | null;
}

/**
 * How an intention is carried out: at once, after a friend has confirmed, after the price has fallen,
 * or not at all yet.
 */
export const AREA_KINDS = ["now", "friends", "price", "open"] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

export interface AreaGame {
  appid: number;
  /** Unix seconds when it was placed here. */
  at: number;
  /** The price on that day, in the smallest currency unit, or null when it was not known. */
  price: number | null;
  /** The price that is waited for, when it was chosen for this game alone. */
  target: number | null;
}

/** A place for games that share an intention. It stands outside all groups, and a game is in one area at most. */
export interface Area {
  id: string;
  title: string;
  kind: AreaKind;
  /** For "price": the discount that is waited for. Null waits for any price below the one on the day of placing. */
  percent: number | null;
  games: AreaGame[];
}

export const ASK_ANSWERS = ["yes", "later", "no", "owned"] as const;
export type AskAnswer = (typeof ASK_ANSWERS)[number];

/** A question to a friend, whether they would get a game too. */
export interface Ask {
  appid: number;
  /** Profile ID of the other person: who asked, or who was asked. */
  friend: string;
  note: string;
  /** Unix seconds. */
  at: number;
  answer: AskAnswer | null;
}

export interface Asks {
  received: Ask[];
  sent: Ask[];
}

export interface FoundGame {
  appid: number;
  name: string;
  header: string | null;
}

export interface PurchaseGame {
  appid: number;
  name: string;
  /** Prices when the purchase began, in the smallest currency unit. */
  price: number;
  regular: number;
  /** The price as Steam writes it, such as "34,99€". */
  text: string;
  /** "waiting" until it is known whether the game was bought. "missed" means that it was not. */
  state: "waiting" | "bought" | "missed";
  /** What decided the state. */
  by: "wishlist" | "library" | "person" | null;
  /** When that was, in Unix seconds. */
  decided: number | null;
  /** True when the game was on the Steam wishlist, where its absence later is a sign of a purchase. */
  wished: boolean;
}

/** A price that was in effect from a moment until the next one. */
export interface PricePoint {
  /** Unix seconds. */
  at: number;
  /** In the smallest currency unit, or null while the game was not sold there. */
  price: number | null;
  regular: number | null;
}

export interface PriceHistory {
  /** Steam's prices, oldest first. */
  points: PricePoint[];
  /** Other shops with prices in the same currency. Empty without an IsThereAnyDeal key. */
  shops: { name: string; points: PricePoint[] }[];
}

/** What one shop asks for a game today. */
export interface ShopOffer {
  shop: string;
  price: number;
  regular: number;
  /** ISO code, such as "USD". */
  currency: string;
  url: string;
}

export interface ShopPrices {
  source: "IsThereAnyDeal" | "CheapShark";
  offers: ShopOffer[];
  /** Every shop that was asked, including those without a price for the game. Null when that is not known. */
  shops: string[] | null;
  /** The lowest price that the source has seen in any shop. */
  low: { price: number; currency: string; at: number | null } | null;
}

/** What the game window shows beyond the data of the lists. */
export interface GameDetails {
  summary: string;
  /** In Steam's own formatting marks, see lib/richText.ts. */
  description: string;
  developers: string[];
  publishers: string[];
  franchises: string[];
  images: GameImage[];
  videos: GameVideo[];
  /** True when the game is for adults only. Its marked images are then left to Steam. */
  adultsOnly: boolean;
  languages: { name: string; interface: boolean; audio: boolean; subtitles: boolean }[];
  /** Such as "Windows". */
  systems: string[];
  /** Steam's test result for the Steam Deck. */
  deck: "verified" | "playable" | "unsupported" | null;
  /** Such as "Online co-op", in Steam's words. */
  features: string[];
  editions: Edition[];
  rating: { agency: string | null; name: string; reasons: string[] } | null;
  links: { name: string; url: string }[];
  /** The game that an add-on belongs to. */
  baseGame: number | null;
  /** People playing at the moment. */
  players: number | null;
  /** Null when Steam's store does not answer. Its address for this has no official documentation. */
  store: StoreDetails | null;
}

export interface GameImage {
  small: string;
  large: string;
  /** Marked by the developer as not suitable for all ages. */
  mature: boolean;
}

export interface GameVideo {
  name: string;
  poster: string | null;
  /** The whole video, as an HLS stream. */
  stream: string | null;
  /** A few seconds without sound. */
  preview: string | null;
  mature: boolean;
}

export interface Edition {
  name: string;
  text: string;
  /** The standard price, while it is higher. */
  regularText: string | null;
  discount: number;
}

export interface StoreDetails {
  /** Add-ons, as game IDs. */
  dlc: number[];
  /** Plain text, one line for each part. */
  requirements: { system: string; minimum: string; recommended: string }[];
  /** Reviews in the press, as chosen by the developer. Plain text. */
  press: string;
  metacritic: { score: number; url: string } | null;
  /** The developer's own words about mature content. */
  mature: string;
  legal: string;
  website: string | null;
}

export interface NewsItem {
  id: string;
  title: string;
  /** Unix seconds. */
  at: number;
  url: string;
  /** In Steam's own formatting marks. */
  text: string;
  update: boolean;
}

export interface NewsPage {
  items: NewsItem[];
  /** The moment to continue from, or null when there is nothing older. */
  next: number | null;
}

export interface Achievement {
  name: string;
  /** Empty for a hidden one without a public description. */
  text: string;
  icon: string | null;
  /** The share of players who have it. */
  percent: number;
  hidden: boolean;
}

/** Hours after which a game that is still on the wishlist counts as not bought. */
export const PURCHASE_WAITS = [1, 6, 12, 24, 72] as const;
/** A game that leaves the wishlist within this time was bought after all, in seconds. */
export const PURCHASE_SECOND_LOOK = 3 * 86_400;

/** Games that the buying guide led through together. */
export interface Purchase {
  id: string;
  /** The name of the group at that time. */
  name: string;
  /** The prices are in the currency of this country. */
  country: string;
  /** Unix seconds. */
  at: number;
  games: PurchaseGame[];
}

/** The stretches of time that a lowest price can be looked up for. */
export const PERIODS = ["sale", "year", "ever"] as const;
export type Period = (typeof PERIODS)[number];

export interface LowPrice {
  low: number;
  /** Unix seconds when the low began, or the start of the period if it was already in effect. */
  at: number;
}

/** Lowest prices of a game for which more than one price is known. */
export interface PastLows {
  /** Unix seconds of the earliest known price for the game. */
  knownFrom: number;
  /** Since the start of the last sale that has ended. Null when no such sale is known. */
  sale: LowPrice | null;
  year: LowPrice;
  ever: LowPrice;
}

/** Filters and sorting saved under a name. Its games are those that meet the criteria at the moment. */
export interface DynamicGroup {
  id: string;
  name: string;
  /** The criteria, written as in the address of a list. */
  query: string;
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
  /** One of REVIEW_LANGUAGES, or a language that this site does not list. */
  language: string;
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
  /** How many reviews match the filters. */
  total: number;
  /** Steam's word for the matching reviews, such as "Very Positive". Null for few or one-sided reviews. */
  label: string | null;
}

/** The numbers are Steam's own. */
export const REVIEW_ORDERS = { helpful: 0, newest: 1, funny: 3 } as const;
export const REVIEW_KINDS = { all: 0, positive: 1, negative: 2 } as const;
/** Where the reviewer got the game. */
export const REVIEW_SOURCES = { all: 1, steam: 0, other: 2 } as const;
/** In days. */
export const REVIEW_PERIODS = { ever: null, quarter: 91, year: 365 } as const;
/** Steam's names of the languages, and what they are called here. */
export const REVIEW_LANGUAGES = {
  english: "English",
  bulgarian: "Bulgarian",
  czech: "Czech",
  danish: "Danish",
  dutch: "Dutch",
  finnish: "Finnish",
  french: "French",
  german: "German",
  greek: "Greek",
  hungarian: "Hungarian",
  indonesian: "Indonesian",
  italian: "Italian",
  japanese: "Japanese",
  koreana: "Korean",
  malay: "Malay",
  norwegian: "Norwegian",
  polish: "Polish",
  brazilian: "Portuguese (Brazil)",
  portuguese: "Portuguese (Portugal)",
  romanian: "Romanian",
  russian: "Russian",
  schinese: "Chinese (simplified)",
  tchinese: "Chinese (traditional)",
  latam: "Spanish (Latin America)",
  spanish: "Spanish (Spain)",
  swedish: "Swedish",
  thai: "Thai",
  turkish: "Turkish",
  ukrainian: "Ukrainian",
  vietnamese: "Vietnamese",
} as const;
export type ReviewOrder = keyof typeof REVIEW_ORDERS;
export type ReviewKind = keyof typeof REVIEW_KINDS;
export type ReviewSource = keyof typeof REVIEW_SOURCES;
export type ReviewPeriod = keyof typeof REVIEW_PERIODS;
export type ReviewLanguage = keyof typeof REVIEW_LANGUAGES;

export interface ReviewFilter {
  kind: ReviewKind;
  source: ReviewSource;
  /** Empty for all languages. */
  languages: ReviewLanguage[];
  period: ReviewPeriod;
  /** Hours played when the review was written. Null for no limit. */
  minHours: number | null;
  maxHours: number | null;
  /** Only reviewers who mostly played on a Steam Deck. */
  deck: boolean;
  /** Steam's helpfulness system, which moves jokes and one-word reviews to the end. Used by the "helpful" order only. */
  quality: boolean;
}

/** How many reviews each choice would show, with the other filters as they are. */
export interface ReviewCounts {
  kind: Record<ReviewKind, number>;
  source: Record<ReviewSource, number>;
  languages: { english: number; all: number };
}

/** Label to the games that carry it. */
export type Labels = Record<string, number[]>;

export const LIMITS = {
  gamesPerRequest: 100,
  pricesPerRequest: 500,
  reviewsPerPage: 10,
  reviewHours: 10_000,
  importsPerRequest: 20,
  groups: 200,
  /** How deep groups can lie inside each other. */
  groupLevels: 5,
  /** Games in a group with everything inside it, for alerts and shared links. */
  gamesPerBranch: 1000,
  dynamicGroups: 50,
  areas: 20,
  /** Games with an intention, in all areas together. */
  areaGames: 1000,
  gamesPerAsk: 50,
  asksPerFriend: 200,
  purchases: 500,
  queryLength: 4000,
  gamesPerGroup: 500,
  nameLength: 60,
  labelLength: 30,
  playerName: 32,
  aboutLength: 200,
  favorites: 5,
  friends: 100,
  gamesPerRecommendation: 50,
  recommendationsPerFriend: 500,
  noteLength: 280,
  /** In the smallest currency unit. */
  alertTotal: 1_000_000_000,
  devices: 10,
  notices: 50,
} as const;
