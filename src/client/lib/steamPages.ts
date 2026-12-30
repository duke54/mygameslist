import { storeUrl } from "./links";

const community = (part: string) => (appid: number) => `https://steamcommunity.com/app/${appid}/${part}`;

/** Pages that Steam offers to no other site, neither as data nor inside a frame. */
export const STEAM_PAGES = {
  discussions: { name: "Discussions", about: "Questions and answers in the game's forum", url: community("discussions/") },
  reviews: { name: "User reviews", about: "Rate, answer and write reviews", url: community("reviews/") },
  guides: { name: "Guides", about: "Help and walkthroughs by players", url: community("guides/") },
  hub: { name: "Community hub", about: "The latest from players, all in one page", url: community("") },
  screenshots: { name: "Players' screenshots", about: "Pictures taken in the game", url: community("screenshots/") },
  artwork: { name: "Artwork", about: "Drawings by players", url: community("images/") },
  videos: { name: "Players' videos", about: "Recordings by players", url: community("videos/") },
  broadcasts: { name: "Broadcasts", about: "People playing live", url: community("broadcasts/") },
  workshop: { name: "Workshop", about: "Mods and items, where the game has them", url: community("workshop/") },
  curators: { name: "Curators", about: "What Steam curators write", url: (appid: number) => `https://store.steampowered.com/curators/curatorsreviewing/?appid=${appid}` },
  similar: { name: "Similar games", about: "What Steam suggests to fans of this game", url: (appid: number) => `https://store.steampowered.com/recommended/morelike/app/${appid}/` },
  store: { name: "Store page", about: "Bundles, demos and the wishlist button", url: storeUrl },
} as const satisfies Record<string, { name: string; about: string; url: (appid: number) => string }>;

export type SteamPage = keyof typeof STEAM_PAGES;
export const PAGE_KEYS = Object.keys(STEAM_PAGES) as SteamPage[];
