import { stored } from "./stored";

/** Where the intentions are shown on wide screens. Small screens reach them through the buttons at the bottom. */
export const PLACES = { bottom: "Bar at the bottom", left: "In the left column" } as const;
export type TrayPlace = keyof typeof PLACES;

export interface Tray {
  open: boolean;
  /** Takes most of the window, for sorting many games. */
  tall: boolean;
  place: TrayPlace;
}

export function readTray(saved: string | null): Tray {
  const words = (saved ?? "").split(" ");
  // On phones it covers the list, so a visit does not begin with it.
  const wide = globalThis.matchMedia?.("(width >= 64rem)").matches ?? true;
  return { open: wide && words.includes("open"), tall: words.includes("tall"), place: words.includes("left") ? "left" : "bottom" };
}

export const writeTray = ({ open, tall, place }: Tray) => [open && "open", tall && "tall", place].filter(Boolean).join(" ");

/** The part of the window that the tray covers, which the column of filters leaves free. A tall one covers the column. */
export const trayHeight = ({ open, tall, place }: Tray) => (open ? (tall ? "0px" : "292px") : place === "bottom" ? "52px" : "0px");

const tray = stored("tray", readTray, writeTray);
export const changeTray = (part: Partial<Tray>) => tray.set({ ...tray.get(), ...part });
/** The tray that holds the intentions and the Collection. */
export const useTray = () => [tray.use(), changeTray] as const;

/** Opens the tray, and brings one of its columns into view. */
export function showArea(id?: string) {
  changeTray({ open: true });
  if (id) requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-area="${id}"]`)?.scrollIntoView({ inline: "center", block: "nearest" })));
}
