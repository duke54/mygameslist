import { useState } from "react";

export const LAYOUTS = {
  rows: "Rows",
  cards: "Cards",
  tiles: "Tiles",
  grid: "Grid",
  chips: "Chips",
} as const;

export type Layout = keyof typeof LAYOUTS;

/** How games are drawn. Kept in the browser, so a phone and a computer can each have their own. */
export interface Display {
  layout: Layout;
  compact: boolean;
}

const KEY = "display";

export function readDisplay(saved: string | null): Display {
  const [layout = "", size] = (saved ?? "").split(" ");
  return { layout: Object.hasOwn(LAYOUTS, layout) ? (layout as Layout) : "rows", compact: size === "compact" };
}

export const writeDisplay = ({ layout, compact }: Display) => `${layout} ${compact ? "compact" : "full"}`;

export function useDisplay() {
  const [display, setDisplay] = useState(() => readDisplay(localStorage.getItem(KEY)));
  const change = (part: Partial<Display>) => {
    const next = { ...display, ...part };
    localStorage.setItem(KEY, writeDisplay(next));
    setDisplay(next);
  };
  return [display, change] as const;
}
