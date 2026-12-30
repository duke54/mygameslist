import type { Guide } from "../client/lib/guide";

/** The guide, and the browser tab used for Steam's pages. */
export interface Saved extends Guide {
  tab: number | null;
  /** The tab of the site, to which the panel leads back. */
  site?: number | null;
}

const KEY = "guide";
/** The name of the connection that lasts as long as the panel is open. */
export const PANEL_PORT = "panel";

/** The guide is kept only until the browser closes. */
export async function load(): Promise<Saved | null> {
  return ((await chrome.storage.session.get(KEY))[KEY] as Saved | undefined) ?? null;
}

export async function save(guide: Saved | null) {
  if (guide) await chrome.storage.session.set({ [KEY]: guide });
  else await chrome.storage.session.remove(KEY);
}

export function onSaved(tell: (guide: Saved | null) => void): () => void {
  const listen = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (changes[KEY]) tell((changes[KEY].newValue as Saved | undefined) ?? null);
  };
  chrome.storage.session.onChanged.addListener(listen);
  return () => chrome.storage.session.onChanged.removeListener(listen);
}

/** Brings the site's tab to the front. */
export async function showSite(tab: number | null | undefined) {
  if (tab == null) return;
  try {
    const { windowId } = await chrome.tabs.update(tab, { active: true }) ?? {};
    if (windowId !== undefined) await chrome.windows.update(windowId, { focused: true });
  } catch {
    // The tab was closed.
  }
}

/** Shows an address in the guide's own tab, or in a new one if that tab was closed. Returns the tab. */
export async function show(url: string, tab: number | null): Promise<number | null> {
  if (tab !== null) {
    try {
      await chrome.tabs.update(tab, { url, active: true });
      return tab;
    } catch {
      // The tab was closed.
    }
  }
  return (await chrome.tabs.create({ url })).id ?? null;
}
