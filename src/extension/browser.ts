import type { Guide } from "./guide";

const KEY = "guide";

/** The guide is kept only until the browser closes. */
export async function load(): Promise<Guide | null> {
  return ((await chrome.storage.session.get(KEY))[KEY] as Guide | undefined) ?? null;
}

export async function save(guide: Guide | null) {
  if (guide) await chrome.storage.session.set({ [KEY]: guide });
  else await chrome.storage.session.remove(KEY);
}

export function onSaved(tell: (guide: Guide | null) => void): () => void {
  const listen = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (changes[KEY]) tell((changes[KEY].newValue as Guide | undefined) ?? null);
  };
  chrome.storage.session.onChanged.addListener(listen);
  return () => chrome.storage.session.onChanged.removeListener(listen);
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
