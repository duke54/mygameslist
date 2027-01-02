import { stored } from "./stored";

export const LAYOUTS = {
  grid: "List",
  tiles: "Covers",
  rows: "Rows",
  cards: "Cards",
  chips: "Chips",
} as const;

export type Layout = keyof typeof LAYOUTS;

/** How games are drawn. Kept in the browser, so a phone and a computer can each have their own. */
export interface Display {
  layout: Layout;
  compact: boolean;
}

const KEY = "layout";

/** A list like in a desktop program on wide screens, and compact rows on phones. */
const first = (): Display => ({ layout: globalThis.matchMedia?.("(width >= 64rem)").matches ? "grid" : "rows", compact: true });

export function readDisplay(saved: string | null): Display {
  const [layout = "", size] = (saved ?? "").split(" ");
  return Object.hasOwn(LAYOUTS, layout) ? { layout: layout as Layout, compact: size === "compact" } : first();
}

export const writeDisplay = ({ layout, compact }: Display) => `${layout} ${compact ? "compact" : "full"}`;

const display = stored(KEY, readDisplay, writeDisplay);
export const changeDisplay = (part: Partial<Display>) => display.set({ ...display.get(), ...part });
export const useDisplay = () => [display.use(), changeDisplay] as const;
