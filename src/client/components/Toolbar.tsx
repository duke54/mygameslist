import { useState } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, SlidersHorizontal, X } from "lucide-react";
import { dateValue, oneYearAgo } from "../lib/dates";
import { ARRANGEMENTS, countFilters, SORTS, type Arrangement, type Entry, type Filters, type SortKey } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import type { useView } from "../lib/view";
import { FriendFilter, REPLY_TEXT } from "./Recommended";

interface Props {
  library: Library;
  /** The games that the filters apply to. */
  entries: Entry[];
  /** True on the page of recommended games, which has its own choice of friends. */
  recommended: boolean;
  state: ReturnType<typeof useView>;
  since: string;
  onSince: (value: string) => void;
}

export function Toolbar({ library, entries, recommended, state, since, onSince }: Props) {
  const { view, change, filter, clear } = state;
  const active = countFilters(view.filters);
  const [open, setOpen] = useState(active > 0);
  const option = SORTS[view.sort];
  const social = library.received.length > 0;
  const ascending = (option.first === "asc") !== view.reversed;

  const chooseSort = (sort: SortKey) => {
    if ("needsDate" in SORTS[sort] && !since) onSince(oneYearAgo());
    change({ sort, reversed: false });
  };

  return (
    <section aria-label="Sort and filter" className="panel p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] xl:items-end">
        <div>
          <label className="label max-sm:sr-only" htmlFor="search">
            Find by name
          </label>
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3 top-3.5 text-soft" aria-hidden />
            <input id="search" type="search" placeholder="Game name" className="field pl-10" value={view.filters.text} onChange={(e) => filter({ text: e.target.value })} />
          </div>
        </div>
        <div className="max-sm:flex max-sm:items-center max-sm:gap-3">
          <label className="label max-sm:mb-0 max-sm:shrink-0" htmlFor="sort">
            Sort by
          </label>
          <div className="flex gap-2 max-sm:min-w-0 max-sm:flex-1">
            <select id="sort" className="field" value={view.sort} onChange={(e) => chooseSort(e.target.value as SortKey)}>
              {Object.entries(SORTS)
                .filter(([key, option]) => social || key === view.sort || !("needsFriends" in option))
                .map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
            <button
              className="btn btn-icon shrink-0"
              onClick={() => change({ reversed: !view.reversed })}
              aria-label={`Reverse the order. Now ${ascending ? "lowest" : "highest"} first.`}
              title="Reverse the order"
            >
              {ascending ? <ArrowUpNarrowWide size={18} aria-hidden /> : <ArrowDownWideNarrow size={18} aria-hidden />}
            </button>
          </div>
        </div>
        <div className={open ? "" : "max-sm:hidden"}>
          <label className="label" htmlFor="arrange">
            Split into sections
          </label>
          <select id="arrange" className="field" value={view.arrange} onChange={(e) => change({ arrange: e.target.value as Arrangement })}>
            {Object.entries(ARRANGEMENTS)
              .filter(([key]) => social || key === view.arrange || key !== "friend")
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </div>
        <div className={open ? "" : "max-sm:hidden"}>
          <label className="label" htmlFor="since">
            {library.importing ? "Importing past prices…" : "Lowest price since"}
          </label>
          <input id="since" type="date" className="field" max={dateValue(new Date())} value={since} onChange={(e) => onSince(e.target.value)} />
        </div>
        <button className="btn max-sm:order-last max-xl:sm:col-span-2" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={18} aria-hidden />
          <span className="sm:hidden">Sections and filters</span>
          <span className="max-sm:hidden">Filters</span>
          {active > 0 && `(${active})`}
        </button>
      </div>
      {open && <FilterPanel library={library} entries={entries} recommended={recommended} state={state} />}
      {active > 0 && (
        <button className="btn btn-quiet mt-2" onClick={clear}>
          <X size={18} aria-hidden />
          Clear all filters
        </button>
      )}
    </section>
  );
}

const DISCOUNTS = [10, 25, 50, 75, 90];
const REVIEWS = [70, 80, 90, 95];

function FilterPanel({ library, entries, recommended, state }: Pick<Props, "library" | "entries" | "recommended" | "state">) {
  const { filter } = state;
  const f = state.view.filters;
  const counts = new Map<number, number>();
  for (const entry of entries) {
    for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const tags = [...counts]
    .flatMap(([id, count]) => (library.tagNames[id] ? { id, count, name: library.tagNames[id] } : []))
    .sort((a, b) => a.name.localeCompare(b.name));
  const labels = Object.keys(library.labels);
  const number = (value: string) => (value === "" ? null : Number(value));

  return (
    <div id="filters" className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <label className="label" htmlFor="max-price">
          Highest price
        </label>
        <input id="max-price" type="number" min={0} step={1} inputMode="numeric" className="field" placeholder="Any" value={f.maxPrice ?? ""} onChange={(e) => filter({ maxPrice: number(e.target.value) })} />
      </div>
      <Choice id="min-discount" label="Smallest discount" value={f.minDiscount} options={DISCOUNTS.map((n) => [n, `${n}% off or more`])} onChange={(v) => filter({ minDiscount: number(v) })} />
      <Choice id="min-reviews" label="Lowest review score" value={f.minReviews} options={REVIEWS.map((n) => [n, `${n}% positive or more`])} onChange={(v) => filter({ minReviews: number(v) })} />
      <Choice id="steam-tag" label="Steam tag" value={f.tag} options={tags.map((t) => [t.id, `${t.name} (${t.count})`])} onChange={(v) => filter({ tag: number(v) })} />
      <Choice id="custom-tag" label="Custom tag" value={f.label} options={labels.map((l) => [l, l])} onChange={(v) => filter({ label: v || null })} />
      <Choice id="status" label="Release" value={f.status === "all" ? null : f.status} options={[["released", "Released"], ["upcoming", "Not released yet"]]} onChange={(v) => filter({ status: (v || "all") as typeof f.status })} />
      {recommended && (
        <Choice
          id="answer"
          label="Answer"
          any="Waiting or interested"
          value={f.reply === "open" ? null : f.reply}
          options={[["all", "All answers"], ...Object.entries(REPLY_TEXT)]}
          onChange={(v) => filter({ reply: (v || "open") as Filters["reply"] })}
        />
      )}
      <Check label="On sale only" checked={f.onSale} onChange={(onSale) => filter({ onSale })} />
      {!recommended && <Check label="Recommended by friends" checked={f.recommended} onChange={(value) => filter({ recommended: value })} />}
      {/* Elsewhere it is known: the wishlist holds no game that is in a group. */}
      {recommended && <Check label="Not in any group" checked={f.ungrouped} onChange={(ungrouped) => filter({ ungrouped })} />}
      {!recommended && entries.some((e) => e.recs.length > 0) && (
        <div className="min-w-0 sm:col-span-full">
          <FriendFilter library={library} entries={entries} filters={f} onChange={filter} />
        </div>
      )}
    </div>
  );
}

function Choice(props: { id: string; label: string; any?: string; value: string | number | null; options: (string | number)[][]; onChange: (value: string) => void }) {
  return (
    <div>
      <label className="label" htmlFor={props.id}>
        {props.label}
      </label>
      <select id={props.id} className="field" value={props.value ?? ""} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">{props.any ?? "Any"}</option>
        {props.options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-5 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
