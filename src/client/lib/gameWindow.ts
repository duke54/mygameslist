import { useSyncExternalStore } from "react";
import { listen, notify } from "./router";

/**
 * The game window lies above the current page. It is an entry in the browser's history, so the Back button of a
 * phone closes it, and the list below keeps its place, filters and selection.
 */

export const GAME_TABS = { overview: "Overview", prices: "Prices", news: "News", details: "Details", community: "Community" } as const;
export type GameTab = keyof typeof GAME_TABS;

export interface Shown {
  appid: number;
  tab: GameTab;
  /** How many games were opened from one another, such as an add-on from its game. */
  depth: number;
  /** The part of the page to show first. */
  at?: "reviews" | undefined;
}

/** The games of the list that the window was opened from, in its order. Forgotten when the page reloads. */
let among: number[] = [];

function read(): Shown | null {
  const shown = (history.state as { game?: Shown } | null)?.game;
  // The reviews had a tab of their own once, which a window left open may still name.
  if ((shown?.tab as string) === "reviews") return { ...shown!, tab: "overview", at: "reviews" };
  return shown && Number.isSafeInteger(shown.appid) && Object.hasOwn(GAME_TABS, shown.tab) ? shown : null;
}

let current = read();
function snapshot(): Shown | null {
  const next = read();
  if (next?.appid !== current?.appid || next?.tab !== current?.tab || next?.depth !== current?.depth || next?.at !== current?.at) current = next;
  return current;
}

export const useGameShown = () => useSyncExternalStore(listen, snapshot);

export function openGame(appid: number, tab: GameTab = "overview", list: number[] = [], at?: Shown["at"]) {
  const depth = (snapshot()?.depth ?? 0) + 1;
  if (depth === 1) among = list;
  history.pushState({ game: { appid, tab, depth, at } satisfies Shown }, "");
  notify();
}

/** Shows another tab, or another game of the same list, without adding to the history. */
export function turnGame(change: Partial<Pick<Shown, "appid" | "tab" | "at">>) {
  const shown = snapshot();
  if (!shown) return;
  history.replaceState({ game: { ...shown, at: undefined, ...change } satisfies Shown }, "");
  notify();
}

export const goBack = () => history.back();

export function closeGame() {
  const shown = snapshot();
  if (shown) history.go(-shown.depth);
}

/** The games before and after this one. Only the first game of a visit belongs to the list. */
export function neighbours({ appid, depth }: Shown): { place: number; count: number; before: number | null; after: number | null } | null {
  const at = depth === 1 ? among.indexOf(appid) : -1;
  if (at < 0 || among.length < 2) return null;
  return { place: at + 1, count: among.length, before: among[at - 1] ?? null, after: among[at + 1] ?? null };
}
