/** The tabs of the header, in their first order. */
export const TAB_KEYS = ["overview", "groups", "unsorted", "sales", "drops", "upcoming", "alerts", "tags", "friends", "budget", "savings"] as const;
export type TabKey = (typeof TAB_KEYS)[number];

const isTab = (key: unknown): key is TabKey => TAB_KEYS.includes(key as TabKey);

const KEY = "header-tabs";

/** The tabs that this browser shows, in their order. There is always at least one. */
export function readTabs(): TabKey[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const known = Array.isArray(list) ? [...new Set(list.filter(isTab))] : [];
    return known.length ? known : [...TAB_KEYS];
  } catch {
    return [...TAB_KEYS];
  }
}
export const keepTabs = (tabs: TabKey[]) => localStorage.setItem(KEY, JSON.stringify(tabs));

/** Puts one tab in front of another, or at the end. */
export function moveTab(tabs: TabKey[], tab: TabKey, before: TabKey | null): TabKey[] {
  const rest = tabs.filter((t) => t !== tab);
  rest.splice(before === null ? rest.length : rest.indexOf(before), 0, tab);
  return rest;
}
