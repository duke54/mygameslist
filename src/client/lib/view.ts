import { useEffect, useState } from "react";
import { ARRANGEMENTS, NO_FILTERS, SORTS, type Arrangement, type Filters, type SortKey } from "./games";

/** How the wishlist is shown. Kept in the address, so a view can be bookmarked or reloaded. */
export interface View {
  filters: Filters;
  sort: SortKey;
  reversed: boolean;
  arrange: Arrangement;
}

export function readView(query: string): View {
  const q = new URLSearchParams(query);
  const number = (key: string) => {
    const value = Number(q.get(key));
    return q.get(key) && Number.isFinite(value) && value >= 0 ? value : null;
  };
  const sort = q.get("sort") ?? "";
  const by = q.get("by") ?? "";
  const status = q.get("status");
  return {
    sort: Object.hasOwn(SORTS, sort) ? (sort as SortKey) : "discount",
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
    },
  };
}

export function writeView({ filters: f, ...view }: View): string {
  const q = new URLSearchParams();
  if (view.sort !== "discount") q.set("sort", view.sort);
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
  return q.toString();
}

let last = "";

export function useView() {
  const [view, setView] = useState(() => readView(location.search || last));
  useEffect(() => {
    last = writeView(view);
    history.replaceState(null, "", last ? `/?${last}` : "/");
  }, [view]);
  return {
    view,
    change: (part: Partial<View>) => setView((v) => ({ ...v, ...part })),
    filter: (part: Partial<Filters>) => setView((v) => ({ ...v, filters: { ...v.filters, ...part } })),
    clear: () => setView((v) => ({ ...v, filters: NO_FILTERS })),
  };
}
