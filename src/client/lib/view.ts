import { useEffect, useState } from "react";
import { PERIODS, REPLIES, type Period } from "../../shared/types";
import { ARRANGEMENTS, NO_FILTERS, ON_WISHLIST, SORTS, type Arrangement, type Filters, type SortKey } from "./games";

/** How a list of games is shown. Kept in the address, so a view can be bookmarked or reloaded. */
export interface View {
  filters: Filters;
  sort: SortKey;
  reversed: boolean;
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
  const sort = q.get("sort") ?? "";
  const by = q.get("by") ?? "";
  const status = q.get("status");
  const period = q.get("low");
  const answer = q.get("answer") as Filters["reply"];
  return {
    sort: Object.hasOwn(SORTS, sort) ? (sort as SortKey) : sortFirst,
    reversed: q.has("reversed"),
    arrange: Object.hasOwn(ARRANGEMENTS, by) ? (by as Arrangement) : "none",
    period: PERIODS.find((p) => p === period) ?? "year",
    filters: {
      text: q.get("name") ?? "",
      onSale: q.has("sale"),
      atLow: q.has("lowest"),
      maxPrice: number("max"),
      minDiscount: number("off"),
      minReviews: number("reviews"),
      tag: number("tag"),
      label: q.get("label"),
      status: status === "released" || status === "upcoming" ? status : "all",
      // "ungrouped" is from addresses that were saved before a folder could be chosen.
      folder: q.get("folder") || (q.has("ungrouped") ? ON_WISHLIST : null),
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
  if (view.arrange !== "none") q.set("by", view.arrange);
  if (view.period !== "year") q.set("low", view.period);
  if (f.text) q.set("name", f.text);
  if (f.onSale) q.set("sale", "1");
  if (f.atLow) q.set("lowest", "1");
  if (f.maxPrice !== null) q.set("max", String(f.maxPrice));
  if (f.minDiscount !== null) q.set("off", String(f.minDiscount));
  if (f.minReviews !== null) q.set("reviews", String(f.minReviews));
  if (f.tag !== null) q.set("tag", String(f.tag));
  if (f.label !== null) q.set("label", f.label);
  if (f.status !== "all") q.set("status", f.status);
  if (f.folder !== null) q.set("folder", f.folder);
  if (f.recommended) q.set("recommended", "1");
  if (f.from.length) q.set("from", f.from.join());
  if (f.fromAll) q.set("everyone", "1");
  if (f.reply !== "open") q.set("answer", f.reply);
  return q.toString();
}

/** The last view of each page, so that returning to it restores its filters. */
const last: Record<string, string> = {};
/** Stands in the address for a view without any filters on a page that starts with some. */
const NOTHING = "all";

export const forgetView = (path: string) => void delete last[path];

/** `base` is the view that the page starts with, such as the criteria of a dynamic group. */
export function useView(path: string, sortFirst: SortKey, base = "") {
  const [view, setView] = useState(() => readView(location.search || (last[path] ?? base), sortFirst));
  const query = writeView(view, sortFirst);
  const edited = query !== writeView(readView(base, sortFirst), sortFirst);
  useEffect(() => {
    const address = edited ? query || NOTHING : "";
    if (edited) last[path] = address;
    else forgetView(path);
    // The state holds the open game window, see gameWindow.ts.
    history.replaceState(history.state, "", address ? `${path}?${address}` : path);
  }, [query, edited, path]);
  return {
    view,
    query,
    /** True when the view differs from the one that the page starts with. */
    edited,
    change: (part: Partial<View>) => setView((v) => ({ ...v, ...part })),
    filter: (part: Partial<Filters>) => setView((v) => ({ ...v, filters: { ...v.filters, ...part } })),
    clear: () => setView((v) => ({ ...v, filters: NO_FILTERS })),
    reset: () => setView(readView(base, sortFirst)),
  };
}

export type ViewState = ReturnType<typeof useView>;
