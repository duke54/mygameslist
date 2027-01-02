import { useSyncExternalStore } from "react";
import type { Game } from "../../shared/types";
import { addedGames, begin, toRequest, type Guide } from "./guide";
import { isTouchDevice } from "./links";
import { recordPurchase, reportAdded } from "./purchases";
import { STEAM_PAGES, type SteamPage } from "./steamPages";

/**
 * Steam does not allow its pages inside another site, so the guide works with two windows:
 * one Steam tab that moves from game to game, and a small panel that floats above it.
 * Browsers without floating panels show the panel on this site, with Steam in a window beside it.
 */

const SAVED = "guide";
/** The name lets a reloaded site find the Steam tab that is already open. */
const STEAM_TAB = "steam-guide";
const PANEL = { width: 380, height: 640 };
/** Width of the panel when it is shown on this site. Matches the class in BuyingGuide.tsx. */
const DOCKED = 384;

interface State {
  guide: Guide | null;
  /** The floating panel, or null while the panel is shown on this site. */
  panel: Window | null;
  /** Steam pages of one game that are being read. The panel shows this first, and returns to the purchase afterwards. */
  tour: Tour | null;
  /** The panel was closed before the purchase was complete. The site offers to go on. */
  away: boolean;
}

export interface Tour {
  appid: number;
  name: string;
  art: string | null;
  page: SteamPage;
  /** False until Steam has been opened from the panel. */
  started: boolean;
}

let state: State = { guide: read(), panel: null, tour: null, away: false };
let steam: Window | null = null;
/** The entry in the purchase history, while the server is still making it. */
let record: Promise<string | null> = Promise.resolve(null);
const listeners = new Set<() => void>();

/** The guide survives a reload and ends with the browser tab. */
function read(): Guide | null {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as Guide | null;
  } catch {
    return null;
  }
}

function change(part: Partial<State>) {
  state = { ...state, ...part };
  for (const tell of listeners) tell();
}

export function useGuide(): State {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => state,
  );
}

export function saveGuide(guide: Guide) {
  sessionStorage.setItem(SAVED, JSON.stringify(guide));
  change({ guide });
  if (guide.current === null) report(guide);
}

/** Tells the purchase history which games went into the cart. */
function report(guide: Guide) {
  const appids = addedGames(guide).map((g) => g.appid);
  void (guide.purchase ? Promise.resolve(guide.purchase) : record).then((id) => (id ? reportAdded(id, appids) : undefined));
}

export function endGuide() {
  if (state.guide) report(state.guide);
  sessionStorage.removeItem(SAVED);
  state.panel?.close();
  change({ guide: null, panel: null, tour: null, away: false });
}

/** Closes the panel and shows the site. The Steam tab stays open, because its cart may be needed. */
export function returnToSite() {
  // Browsers allow this only as the result of a click, so it comes first.
  window.focus();
  leave();
  state.panel?.close();
}

/**
 * Browsers bring this site to the front only shortly after a click inside the panel, and its X does not count
 * as one. Closing the Steam tab has the same effect, because browsers then show the tab that opened it.
 * What is in the cart stays there, and going on opens the tab again. After the last game the tab is left
 * alone, since the person may be paying.
 */
function uncover() {
  if (document.visibilityState === "hidden" && !state.panel) steam?.close();
}

/** An unfinished purchase waits on the site. One without open games is complete. */
function leave() {
  if (state.guide && state.guide.current === null) endGuide();
  else change({ away: state.guide !== null });
}

/** Opens the panel of a waiting purchase again. */
export async function resumeGuide() {
  change({ away: false });
  if (!state.panel) await floatPanel();
}

/** Floating panels exist in desktop browsers only, and only on a secure address or localhost. */
export const canFloat = () => "documentPictureInPicture" in window && !isTouchDevice();

/** Shows the panel in a small window that stays above all others. Must follow a click. */
export async function floatPanel(title = "Getting games"): Promise<boolean> {
  if (!canFloat()) return false;
  try {
    const panel = await window.documentPictureInPicture.requestWindow(PANEL);
    // The panel starts as an empty page, so it needs the site's address and style sheets.
    const base = panel.document.createElement("base");
    base.href = location.origin;
    panel.document.head.append(base);
    const loading = [...document.head.querySelectorAll("link[rel=stylesheet], style")].map((node) => {
      const copy = panel.document.importNode(node, true);
      const done = new Promise((resolve) => copy.addEventListener("load", resolve));
      panel.document.head.append(copy);
      return done;
    });
    panel.document.documentElement.lang = "en";
    Object.assign(panel.document.documentElement.dataset, document.documentElement.dataset, { panel: "" });
    panel.document.title = title;
    panel.addEventListener("pagehide", () => {
      if (state.panel !== panel) return;
      const buying = !state.tour && state.guide !== null && state.guide.current !== null;
      window.focus();
      change({ panel: null, tour: null });
      leave();
      if (buying) setTimeout(uncover, 200);
    });
    await Promise.race([Promise.all(loading), new Promise((resolve) => setTimeout(resolve, 1000))]);
    if (!panel.closed) change({ panel });
    return true;
  } catch {
    return false;
  }
}

/** Shows an address in the guide's Steam tab. Returns false if the browser blocked it. */
export function showSteam(url: string): boolean {
  // Phones cannot bring an existing tab to the front, so each page opens in a new one.
  if (isTouchDevice()) {
    const tab = window.open(url, "_blank");
    if (tab) tab.opener = null;
    return tab !== null;
  }
  if (steam && !steam.closed) {
    steam.location.href = url;
    steam.focus();
    return true;
  }
  // The link between the two windows has to stay, because it is what lets the guide change the page.
  steam = window.open(url, STEAM_TAB, state.panel ? "" : besidePanel());
  return steam !== null;
}

/** Places a window to the right of the panel. */
function besidePanel(): string {
  const { availWidth, availHeight } = screen;
  return `popup,left=${window.screenX + DOCKED},top=0,width=${Math.max(600, Math.min(1200, availWidth - DOCKED))},height=${availHeight}`;
}

/**
 * Starts a purchase. Browsers allow one new window for each click, and here that is the floating panel,
 * so Steam opens from the panel's own button.
 */
export async function startGuide(name: string, games: Game[]) {
  steam = null;
  const mine = recordPurchase(name, games);
  record = mine;
  void mine.then((purchase) => record === mine && state.guide && saveGuide({ ...state.guide, purchase }));
  // A panel that is open for reading becomes the purchase.
  change({ tour: null, away: false });
  saveGuide(begin(toRequest(name, games)));
  if (!state.panel) await floatPanel();
}

/**
 * Shows a Steam page about a game. The panel lists the other pages and leads back to the site.
 * Where panels cannot float, the page opens in the Steam window, or on phones in a new tab.
 * Returns false if the browser blocked it.
 */
export async function visitSteam(game: Omit<Tour, "page" | "started">, page: SteamPage): Promise<boolean> {
  const url = STEAM_PAGES[page].url(game.appid);
  if (!canFloat()) return showSteam(url);
  // A click opens one window only. A new panel therefore opens Steam with its own button.
  const started = state.panel !== null && steam !== null && !steam.closed;
  change({ tour: { ...game, page, started } });
  if (started) return showSteam(url);
  if (state.panel || (await floatPanel("Steam pages"))) return true;
  change({ tour: null });
  return showSteam(url);
}

export function turnTo(page: SteamPage): boolean {
  if (!state.tour) return false;
  change({ tour: { ...state.tour, page, started: true } });
  return showSteam(STEAM_PAGES[page].url(state.tour.appid));
}

/** Leads back to the site. The Steam tab stays open for the next visit. */
export function endTour() {
  window.focus();
  const { panel, guide } = state;
  change({ tour: null });
  if (!guide) panel?.close();
}
