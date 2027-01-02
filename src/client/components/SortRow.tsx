import { ArrowDownWideNarrow, ArrowUpNarrowWide, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { PERIODS, type Period } from "../../shared/types";
import { PERIOD_NAMES } from "../lib/criteria";
import { ARRANGEMENTS, SORTS, type Arrangement, type SortKey } from "../lib/games";
import { usePinned } from "../lib/stack";
import type { Library } from "../lib/useLibrary";
import type { ViewState } from "../lib/view";
import { FiltersButton } from "./FilterColumn";
import { DisplayMenu } from "./ViewMenu";

interface Props {
  library: Library;
  state: ViewState;
  /** How many filters are in use, for the button that small screens have in place of the filter column. */
  filters: number;
  onFilters: () => void;
  /** The filter column is on the page, and has the button itself. */
  filtering: boolean;
  /** Stands before the sorting, such as "Select all". */
  before?: ReactNode;
  /** Stands before the choice of the display, such as the totals. */
  after?: ReactNode;
}

/** The order of the list and its look. What the list contains is decided in the filter column. */
export function SortRow({ library, state, filters, filtering, onFilters, before, after }: Props) {
  const { view, change } = state;
  const social = library.received.length > 0;
  const option = SORTS[view.sort];
  const ascending = (option.first === "asc") !== view.reversed;
  const row = usePinned("sort");
  const byLow = view.sort === "low" || view.sort === "aboveLow";
  return (
    <div ref={row} data-top data-still role="group" aria-label="Sort" className="z-7 flex flex-wrap items-center gap-2 bg-page px-3 pt-2 lg:sticky lg:top-(--top-sort) lg:min-h-11 lg:gap-1.5 lg:px-4 lg:py-1 lg:[&_.field]:min-h-9 lg:[&_.field]:text-sm">
      <button className="btn btn-small px-3 lg:hidden" onClick={onFilters} aria-haspopup="dialog">
        <SlidersHorizontal size={18} aria-hidden />
        Filters{filters > 0 && ` (${filters})`}
      </button>
      {before}
      {/* From here on, large windows have one line. Its fields give way first, and their names are only read aloud where it is short. */}
      {/* Small screens have two rows: the filters with the display, then everything about the order. */}
      <div className="flex min-w-0 items-center gap-2 max-sm:order-1 max-sm:flex-1 lg:max-w-[220px] lg:flex-[1_1_150px] min-[100rem]:max-w-[290px]">
        <label className="shrink-0 text-sm text-soft max-[100rem]:sr-only" htmlFor="sort">
          Sort by
        </label>
        <select id="sort" className="field px-2 sm:max-lg:w-[180px]" value={view.sort} onChange={(e) => change({ sort: e.target.value as SortKey, reversed: false })}>
          {Object.entries(SORTS)
            .filter(([key, option]) => social || key === view.sort || !("needsFriends" in option))
            .map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
        <button className="btn btn-icon btn-small shrink-0" onClick={() => change({ reversed: !view.reversed })} aria-label={`Reverse the order. Now ${ascending ? "lowest" : "highest"} first.`} title="Reverse the order">
          {ascending ? <ArrowUpNarrowWide size={18} aria-hidden /> : <ArrowDownWideNarrow size={18} aria-hidden />}
        </button>
      </div>
      {byLow && (
        <select className="field w-auto px-2 lg:flex-[0_1_130px] max-sm:order-2 max-sm:w-full" aria-label="Lowest price in this time" value={view.period} onChange={(e) => change({ period: e.target.value as Period })}>
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_NAMES[p]}
            </option>
          ))}
        </select>
      )}
      <div className="flex min-w-0 items-center gap-2 max-sm:order-1 max-sm:flex-1 lg:ml-2 lg:max-w-[150px] lg:flex-[1_1_105px] min-[100rem]:max-w-[290px]">
        <label className="shrink-0 text-sm text-soft max-[100rem]:sr-only" htmlFor="arrange">
          Split into sections
        </label>
        <select id="arrange" className="field px-2 sm:max-lg:w-[140px]" value={view.arrange} onChange={(e) => change({ arrange: e.target.value as Arrangement })}>
          {Object.entries(ARRANGEMENTS)
            .filter(([key]) => social || key === view.arrange || key !== "friend")
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
      </div>
      <div className="ml-auto flex items-center gap-3 max-sm:contents">
        {after}
        {/* Ends the first row on phones. */}
        <span className="grow sm:hidden" />
        <DisplayMenu />
        {!filtering && <FiltersButton count={filters} className="max-lg:hidden" onClick={onFilters} />}
        <span className="basis-full sm:hidden" />
      </div>
    </div>
  );
}
