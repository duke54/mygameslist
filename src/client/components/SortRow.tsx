import type { ReactNode } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, GalleryHorizontal, LayoutGrid, Maximize2, Rows3, Shrink, SlidersHorizontal, Table2, Tags } from "lucide-react";
import { PERIODS, type Period } from "../../shared/types";
import { PERIOD_NAMES } from "../lib/criteria";
import { LAYOUTS, type Display, type Layout } from "../lib/display";
import { ARRANGEMENTS, SORTS, type Arrangement, type SortKey } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import type { ViewState } from "../lib/view";
import { Menu, MENU_ITEM } from "./Menu";

interface Props {
  library: Library;
  state: ViewState;
  display: Display;
  onDisplay: (part: Partial<Display>) => void;
  /** How many filters are in use, for the button that small screens have in place of the filter column. */
  filters: number;
  onFilters: () => void;
}

/** The order of the list and its look. What the list contains is decided in the filter column. */
export function SortRow({ library, state, display, onDisplay, filters, onFilters }: Props) {
  const { view, change } = state;
  const social = library.received.length > 0;
  const option = SORTS[view.sort];
  const ascending = (option.first === "asc") !== view.reversed;
  const byLow = view.sort === "low" || view.sort === "aboveLow";
  return (
    <div data-still role="group" aria-label="Sort" className="flex flex-wrap items-center gap-2">
      <button className="btn px-3 xl:hidden" onClick={onFilters} aria-haspopup="dialog">
        <SlidersHorizontal size={18} aria-hidden />
        Filters{filters > 0 && ` (${filters})`}
      </button>
      {/* Small screens have two rows: the filters with the display, then everything about the order. */}
      <div className="flex min-w-0 items-center gap-2 max-sm:order-1 max-sm:flex-1">
        <label className="shrink-0 text-sm text-soft max-lg:sr-only" htmlFor="sort">
          Sort by
        </label>
        <select id="sort" className="field px-2 sm:w-[180px]" value={view.sort} onChange={(e) => change({ sort: e.target.value as SortKey, reversed: false })}>
          {Object.entries(SORTS)
            .filter(([key, option]) => social || key === view.sort || !("needsFriends" in option))
            .map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
        <button className="btn btn-icon shrink-0" onClick={() => change({ reversed: !view.reversed })} aria-label={`Reverse the order. Now ${ascending ? "lowest" : "highest"} first.`} title="Reverse the order">
          {ascending ? <ArrowUpNarrowWide size={18} aria-hidden /> : <ArrowDownWideNarrow size={18} aria-hidden />}
        </button>
      </div>
      {byLow && (
        <select className="field w-auto px-2 max-sm:order-2 max-sm:w-full" aria-label="Lowest price in this time" value={view.period} onChange={(e) => change({ period: e.target.value as Period })}>
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_NAMES[p]}
            </option>
          ))}
        </select>
      )}
      <div className="flex min-w-0 items-center gap-2 max-sm:order-1 max-sm:flex-1 lg:ml-2">
        <label className="shrink-0 text-sm text-soft max-lg:sr-only" htmlFor="arrange">
          Split into sections
        </label>
        <select id="arrange" className="field px-2 sm:w-[140px]" value={view.arrange} onChange={(e) => change({ arrange: e.target.value as Arrangement })}>
          {Object.entries(ARRANGEMENTS)
            .filter(([key]) => social || key === view.arrange || key !== "friend")
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
      </div>
      <div className="ml-auto max-sm:contents">
        {/* Ends the first row on phones. */}
        <span className="grow sm:hidden" />
        <DisplayMenu display={display} onChange={onDisplay} />
        <span className="basis-full sm:hidden" />
      </div>
    </div>
  );
}

const ICONS = { rows: Rows3, cards: LayoutGrid, tiles: GalleryHorizontal, grid: Table2, chips: Tags } satisfies Record<Layout, unknown>;

/** One button for the look of a list: its layout and the size of the games. */
export function DisplayMenu({ display, onChange }: { display: Display; onChange: (part: Partial<Display>) => void }) {
  const Now = ICONS[display.layout];
  const line = (on: boolean, icon: ReactNode, name: string, pick: () => void) => (
    <button key={name} role="menuitemradio" aria-checked={on} className={`${MENU_ITEM} ${on ? "bg-primary/25 text-ink" : "text-soft hover:text-ink"}`} onClick={pick}>
      {icon}
      {name}
    </button>
  );
  return (
    <Menu
      name={`Display: ${LAYOUTS[display.layout]}, ${display.compact ? "compact" : "full size"}`}
      className="btn gap-1 px-2.5"
      label={
        <>
          <Now size={20} aria-hidden />
          <ChevronDown size={14} aria-hidden />
        </>
      }
    >
      <div role="menu" className="grid w-44">
        {(Object.keys(LAYOUTS) as Layout[]).map((layout) => {
          const Icon = ICONS[layout];
          return line(display.layout === layout, <Icon size={18} aria-hidden />, LAYOUTS[layout], () => onChange({ layout }));
        })}
        <hr className="my-1.5 border-line" />
        {line(!display.compact, <Maximize2 size={18} aria-hidden />, "Full size", () => onChange({ compact: false }))}
        {line(display.compact, <Shrink size={18} aria-hidden />, "Compact", () => onChange({ compact: true }))}
      </div>
    </Menu>
  );
}
