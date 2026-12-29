import { useEffect, useState } from "react";
import { REPLIES } from "../../shared/types";
import { ARRANGEMENTS, NO_FILTERS, SORTS, type Arrangement, type Filters, type SortKey } from "./games";

/** How a list of games is shown. Kept in the address, so a view can be bookmarked or reloaded. */
export interface View {
  filters: Filters;
  sort: SortKey;
  reversed: boolean;
  arrange: Arrangement;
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
  const answer = q.get("answer") as Filters["reply"];
  return {
    sort: Object.hasOwn(SORTS, sort) ? (sort as SortKey) : sortFirst,
    reversed: q.has("reversed"),
    arrange: Object.hasOwn(ARRANGEMENTS, by) ? (by as Arrangement) : "none",
    filters: {
      text: q.get("name") ?? "",
      onSale: q.has("sale"),
      maxPrice: number("max"),
      minDiscount: number("off"),
      minReviews: number("reviews"),
      tag: number("tag"),
      label: q.get("label"),
      status: status === "released" || status === "upcoming" ? status : "all",
      ungrouped: q.has("ungrouped"),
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
  if (f.text) q.set("name", f.text);
  if (f.onSale) q.set("sale", "1");
  if (f.maxPrice !== null) q.set("max", String(f.maxPrice));
  if (f.minDiscount !== null) q.set("off", String(f.minDiscount));
  if (f.minReviews !== null) q.set("reviews", String(f.minReviews));
  if (f.tag !== null) q.set("tag", String(f.tag));
  if (f.label !== null) q.set("label", f.label);
  if (f.status !== "all") q.set("status", f.status);
  if (f.ungrouped) q.set("ungrouped", "1");
  if (f.recommended) q.set("recommended", "1");
  if (f.from.length) q.set("from", f.from.join());
  if (f.fromAll) q.set("everyone", "1");
  if (f.reply !== "open") q.set("answer", f.reply);
  return q.toString();
}

/** The last view of each page, so that returning to it restores its filters. */
const last: Record<string, string> = {};

export function useView(path: string, sortFirst: SortKey) {
  const [view, setView] = useState(() => readView(location.search || (last[path] ?? ""), sortFirst));
  useEffect(() => {
    const query = writeView(view, sortFirst);
    last[path] = query;
    history.replaceState(null, "", query ? `${path}?${query}` : path);
  }, [view, path, sortFirst]);
  return {
    view,
    change: (part: Partial<View>) => setView((v) => ({ ...v, ...part })),
    filter: (part: Partial<Filters>) => setView((v) => ({ ...v, filters: { ...v.filters, ...part } })),
    clear: () => setView((v) => ({ ...v, filters: NO_FILTERS })),
  };
}
