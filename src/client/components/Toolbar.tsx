import { useId, useState, type ReactNode } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, SlidersHorizontal, X } from "lucide-react";
import { PERIODS, type Period } from "../../shared/types";
import { describe, PERIOD_NAMES, PERIOD_WORDS, REPLY_TEXT } from "../lib/criteria";
import { ARRANGEMENTS, asksFriends, ON_WISHLIST, SORTS, type Arrangement, type Entry, type Filters, type SortKey } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import type { ViewState } from "../lib/view";
import { FriendFilter } from "./Recommended";
import { plural } from "./ui";

interface Props {
  library: Library;
  /** The games that the filters apply to. */
  entries: Entry[];
  /** "recommended" has its own choice of friends. "dynamic" draws from every folder. */
  kind: "folder" | "recommended" | "dynamic";
  state: ViewState;
  /** Opens the filters at first, on the page that exists for choosing them. */
  startOpen?: boolean;
  /** Buttons that save the criteria. */
  children: ReactNode;
}

export function Toolbar({ library, entries, kind, state, startOpen = false, children }: Props) {
  const { view, change, filter, clear } = state;
  const criteria = describe(view.filters, view.period, library);
  const [open, setOpen] = useState(startOpen);
  const option = SORTS[view.sort];
  const social = library.received.length > 0;
  const ascending = (option.first === "asc") !== view.reversed;
  const folded = open ? "" : "max-sm:hidden";

  return (
    <section aria-label="Sort and filter" className="panel p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] xl:items-end">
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
            <select id="sort" className="field" value={view.sort} onChange={(e) => change({ sort: e.target.value as SortKey, reversed: false })}>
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
        <div className={folded}>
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
        <div className={folded}>
          <label className="label" htmlFor="period">
            {library.importing ? "Importing past prices…" : "Lowest price"}
          </label>
          <select id="period" className="field" value={view.period} onChange={(e) => change({ period: e.target.value as Period })}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_NAMES[p]}
              </option>
            ))}
          </select>
        </div>
        <button className="btn max-sm:order-last max-xl:sm:col-span-2" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={18} aria-hidden />
          <span className="sm:hidden">Sections and filters</span>
          <span className="max-sm:hidden">Filters</span>
          {criteria.length > 0 && `(${criteria.length})`}
        </button>
      </div>
      <KnownPrices library={library} entries={entries} state={state} className={folded} />
      {open && <FilterPanel library={library} entries={entries} kind={kind} state={state} />}
      {/* The row is there from the start, so that the first filter does not push the list down. */}
      <div className={`mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3 ${criteria.length || state.edited ? "" : "max-sm:hidden"}`}>
        {criteria.length ? (
          <ul aria-label="Filters in use" className="flex min-w-0 flex-wrap items-center gap-2">
            {criteria.map((c) => (
              <li key={c.key} className="min-w-0 max-w-full">
                <button className="flex min-h-9 max-w-full items-center gap-2 rounded-full border border-link/50 bg-primary/20 py-1 pl-4 pr-3 text-left hover:border-link touch:min-h-11 max-sm:min-h-11" onClick={() => filter(c.off)} aria-label={`Remove filter: ${c.text}`} title="Remove this filter">
                  <span className="truncate">{c.text}</span>
                  <X size={16} className="shrink-0 text-soft" aria-hidden />
                </button>
              </li>
            ))}
            {criteria.length > 1 && (
              <li>
                <button className="min-h-9 px-2 font-semibold text-link underline touch:min-h-11 max-sm:min-h-11" onClick={clear}>
                  Clear all
                </button>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-soft">No filters in use</p>
        )}
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>.btn]:flex-1">{children}</div>
      </div>
    </section>
  );
}

/** Says how many games have a past price, as long as some of them have none. */
function KnownPrices({ library, entries, state, className }: Pick<Props, "library" | "entries" | "state"> & { className: string }) {
  const { period, sort, filters } = state.view;
  const priced = entries.filter((e) => e.price);
  const known = priced.filter((e) => e.lows?.[period]).length;
  const inUse = filters.atLow || sort === "low" || sort === "aboveLow";
  if (library.loading || library.importing || known === priced.length) return null;
  const what = period === "sale" ? "an earlier sale" : "an earlier price";
  return (
    <p className={`mt-3 text-sm text-soft ${inUse ? "" : className}`}>
      {known === 0 ? `No game here has ${what} on record yet, so there is no lowest price to show.` : `${plural(known, "game")} of ${priced.length.toLocaleString("en")} ${known === 1 ? "has" : "have"} ${what} on record.`}
    </p>
  );
}

const DISCOUNTS = [10, 25, 50, 75, 90];
const REVIEWS = [70, 80, 90, 95];

function FilterPanel({ library, entries, kind, state }: Pick<Props, "library" | "entries" | "kind" | "state">) {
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
  const recommended = kind === "recommended";
  const friends = !recommended && entries.some((e) => e.recs.length > 0);

  return (
    <div id="filters" className="mt-4 grid gap-5 border-t border-line pt-4">
      <Part title="Show only">
        <Check label="On sale only" checked={f.onSale} onChange={(onSale) => filter({ onSale })} />
        {!recommended && <Check label="Recommended by friends" checked={f.recommended} onChange={(value) => filter({ recommended: value })} />}
        <Check label="At its lowest price" note={PERIOD_WORDS[state.view.period]} checked={f.atLow} onChange={(atLow) => filter({ atLow })} />
      </Part>
      <Part title="Price and reviews">
        <div>
          <label className="label" htmlFor="max-price">
            Highest price
          </label>
          <input id="max-price" type="number" min={0} step={1} inputMode="numeric" className="field" placeholder="Any" value={f.maxPrice ?? ""} onChange={(e) => filter({ maxPrice: number(e.target.value) })} />
        </div>
        <Choice label="Smallest discount" value={f.minDiscount} options={DISCOUNTS.map((n) => [n, `${n}% off or more`])} onChange={(v) => filter({ minDiscount: number(v) })} />
        <Choice label="Lowest review score" value={f.minReviews} options={REVIEWS.map((n) => [n, `${n}% positive or more`])} onChange={(v) => filter({ minReviews: number(v) })} />
      </Part>
      <Part title="Kind of game">
        <Choice label="Release" value={f.status === "all" ? null : f.status} options={[["released", "Released"], ["upcoming", "Not released yet"]]} onChange={(v) => filter({ status: (v || "all") as typeof f.status })} />
        <Choice label="Steam tag" value={f.tag} options={tags.map((t) => [t.id, `${t.name} (${t.count})`])} onChange={(v) => filter({ tag: number(v) })} />
        <Choice label="Custom tag" value={f.label} options={labels.map((l) => [l, l])} onChange={(v) => filter({ label: v || null })} />
      </Part>
      {(kind !== "folder" || friends) && (
        <Part title={recommended ? "Folder and answer" : kind === "folder" ? "Friends" : "Folder and friends"}>
          {/* In a folder it is known where the games are. */}
          {kind !== "folder" && (
            <Choice
              label="Folder"
              value={f.folder}
              options={[
                [ON_WISHLIST, "Wishlist, in no group"],
                ...library.groups.map((g) => [g.id, g.name]),
                ...(f.folder !== null && f.folder !== ON_WISHLIST && !library.groups.some((g) => g.id === f.folder) ? [[f.folder, "A deleted group"]] : []),
              ]}
              onChange={(v) => filter({ folder: v || null })}
            />
          )}
          {(recommended || (kind === "dynamic" && asksFriends(f))) && (
            <Choice
              label="Answer"
              any="Waiting or interested"
              value={f.reply === "open" ? null : f.reply}
              options={[["all", "All answers"], ...Object.entries(REPLY_TEXT)]}
              onChange={(v) => filter({ reply: (v || "open") as Filters["reply"] })}
            />
          )}
          {friends && (
            <div className="col-span-full min-w-0">
              <FriendFilter library={library} entries={entries} filters={f} onChange={filter} />
            </div>
          )}
        </Part>
      )}
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-display text-link">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-3">{children}</div>
    </fieldset>
  );
}

function Choice(props: { label: string; any?: string; value: string | number | null; options: (string | number)[][]; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>
        {props.label}
      </label>
      <select id={id} className="field" value={props.value ?? ""} onChange={(e) => props.onChange(e.target.value)}>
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

function Check({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {note && <span className="block text-sm text-soft">{note}</span>}
      </span>
    </label>
  );
}
