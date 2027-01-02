import { useEffect, useState } from "react";
import { PERIODS, REPLIES, type Period } from "../../shared/types";
import { isDeck, isKind, isSystem } from "./facets";
import { ARRANGEMENTS, NO_FILTERS, ON_WISHLIST, SORTS, type Arrangement, type Filters, type SortKey } from "./games";

/** How a list of games is shown. Kept in the address, so a view can be bookmarked or reloaded. */
export interface View {
  filters: Filters;
  sort: SortKey;
  reversed: boolean;
  /** Shows the games of the list that are in the Collection. */
  collected: boolean;
  arrange: Arrangement;
  /** The time that lowest prices are looked up for. */
  period: Period;
}

export function readView(query: string, sortFirst: SortKey = "discount"): View {
  const q = new URLSearchParams(query);
  const number = (key: string) => {
    const value = Number(q.get(key));
    return q.get(key) && Number.isFinite(value) && value >= 0 ? value : null;
  };
  const list = (key: string) => [...new Set(q.get(key)?.split(",").filter(Boolean))];
  const ids = (key: string) => list(key).map(Number).filter((id) => Number.isSafeInteger(id) && id >= 0);
  const sort = q.get("sort") ?? "";
  const by = q.get("by") ?? "";
  const status = q.get("status");
  const period = q.get("low");
  const answer = q.get("answer") as Filters["reply"];
  return {
    sort: Object.hasOwn(SORTS, sort) ? (sort as SortKey) : sortFirst,
    reversed: q.has("reversed"),
    collected: q.has("collected"),
    arrange: Object.hasOwn(ARRANGEMENTS, by) ? (by as Arrangement) : "none",
    period: PERIODS.find((p) => p === period) ?? "year",
    filters: {
      text: q.get("name") ?? "",
      onSale: q.has("sale"),
      hideFree: q.has("nofree"),
      atLow: q.has("lowest"),
      maxPrice: number("max"),
      minDiscount: number("off"),
      minReviews: number("reviews"),
      tags: ids("tag"),
      notTags: ids("nottag"),
      // One entry for each, because a name can hold a comma.
      labels: [...new Set(q.getAll("label").filter(Boolean))],
      notLabels: [...new Set(q.getAll("notlabel").filter(Boolean))],
      kinds: list("kind").filter(isKind),
      traits: ids("with"),
      notTraits: ids("without"),
      deck: list("deck").filter(isDeck),
      systems: list("os").filter(isSystem),
      languages: ids("lang"),
      status: status === "released" || status === "upcoming" ? status : "all",
      // "ungrouped" is from addresses that were saved before a folder could be chosen.
      folder: q.get("folder") || (q.has("ungrouped") ? ON_WISHLIST : null),
      area: q.get("intention"),
      deep: q.has("inside"),
      recommended: q.has("recommended"),
      from: q.get("from")?.split(",").filter(Boolean) ?? [],
      fromAll: q.has("everyone"),
      reply: answer === "all" || REPLIES.some((r) => r === answer) ? answer : "open",
    },
  };
}

export function writeView({ filters: f, ...view }: View, sortFirst: SortKey = "discount"): string {
  const q = new URLSearchParams();
  if (view.sort !== sortFirst) q.set("sort", view.sort);
  if (view.reversed) q.set("reversed", "1");
  if (view.collected) q.set("collected", "1");
  if (view.arrange !== "none") q.set("by", view.arrange);
  if (view.period !== "year") q.set("low", view.period);
  writeFilters(q, f);
  return q.toString();
}

/** The filters alone, which are all that defines a dynamic list. Sorting only helps to read it. */
export function writeCriteria({ filters, period }: View): string {
  const q = new URLSearchParams();
  if (filters.atLow && period !== "year") q.set("low", period);
  writeFilters(q, filters);
  return q.toString();
}

function writeFilters(q: URLSearchParams, f: Filters) {
  const list = (key: string, values: readonly (string | number)[]) => values.length && q.set(key, values.join());
  if (f.text) q.set("name", f.text);
  if (f.onSale) q.set("sale", "1");
  if (f.hideFree) q.set("nofree", "1");
  if (f.atLow) q.set("lowest", "1");
  if (f.maxPrice !== null) q.set("max", String(f.maxPrice));
  if (f.minDiscount !== null) q.set("off", String(f.minDiscount));
  if (f.minReviews !== null) q.set("reviews", String(f.minReviews));
  list("tag", f.tags);
  list("nottag", f.notTags);
  for (const l of f.labels) q.append("label", l);
  for (const l of f.notLabels) q.append("notlabel", l);
  list("kind", f.kinds);
  list("with", f.traits);
  list("without", f.notTraits);
  list("deck", f.deck);
  list("os", f.systems);
  list("lang", f.languages);
  if (f.status !== "all") q.set("status", f.status);
  if (f.folder !== null) q.set("folder", f.folder);
  if (f.area !== null) q.set("intention", f.area);
  if (f.deep) q.set("inside", "1");
  if (f.recommended) q.set("recommended", "1");
  if (f.from.length) q.set("from", f.from.join());
  if (f.fromAll) q.set("everyone", "1");
  if (f.reply !== "open") q.set("answer", f.reply);
}

/** The last view of each page, so that returning to it restores its filters. */
const last: Record<string, string> = {};
/** Stands in the address for a view without any filters on a page that starts with some. */
const NOTHING = "all";

export const forgetView = (path: string) => void delete last[path];

/** `criteria` are the saved filters of a dynamic list, with which its page starts. */
export function useView(path: string, sortFirst: SortKey, criteria = "") {
  // Lists that were saved earlier can hold a sorting as well, which no longer counts.
  const base = criteria && writeCriteria(readView(criteria));
  const [view, setView] = useState(() => readView(location.search || (last[path] ?? base), sortFirst));
  const query = writeView(view, sortFirst);
  const changed = query !== writeView(readView(base, sortFirst), sortFirst);
  const now = writeCriteria(view);
  useEffect(() => {
    const address = changed ? query || NOTHING : "";
    if (changed) last[path] = address;
    else forgetView(path);
    // The state holds the open game window, see gameWindow.ts.
    history.replaceState(history.state, "", address ? `${path}?${address}` : path);
  }, [query, changed, path]);
  return {
    view,
    criteria: now,
    /** True when the filters differ from those that the page starts with. */
    edited: now !== base,
    change: (part: Partial<View>) => setView((v) => ({ ...v, ...part })),
    filter: (part: Partial<Filters>) => setView((v) => ({ ...v, filters: { ...v.filters, ...part } })),
    clear: () => setView((v) => ({ ...v, filters: NO_FILTERS })),
    reset: () => setView((v) => ({ ...v, filters: readView(base).filters, period: readView(base).period })),
  };
}

export type ViewState = ReturnType<typeof useView>;

/** Filters that are being chosen in a window, apart from the page and its address. */
export function useDraft(): ViewState {
  const [view, setView] = useState(() => readView(""));
  const clear = () => setView((v) => ({ ...v, filters: NO_FILTERS }));
  return {
    view,
    criteria: writeCriteria(view),
    edited: false,
    change: (part) => setView((v) => ({ ...v, ...part })),
    filter: (part) => setView((v) => ({ ...v, filters: { ...v.filters, ...part } })),
    clear,
    reset: clear,
  };
}
