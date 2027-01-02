import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ListFilter, Minus, Save, Search, SlidersHorizontal, Undo2, X } from "lucide-react";
import { GAME_KINDS, PERIODS, SYSTEMS, type DynamicGroup, type Period } from "../../shared/types";
import { LANGUAGE_NAMES } from "../../shared/languages";
import { PERIOD_NAMES, REPLY_TEXT, type Criterion } from "../lib/criteria";
import { DECK_NAMES, KIND_NAMES, priceStops, SYSTEM_NAMES, TRAIT_SECTIONS, VR_ONLY, type Deck } from "../lib/facets";
import { ALL_AREAS, discountStep, NO_AREA, asksFriends, countFacets, ON_WISHLIST, type Entry, type Filters } from "../lib/games";
import { pathName } from "../lib/folders";
import type { Library } from "../lib/useLibrary";
import type { ViewState } from "../lib/view";
import { tree } from "../../shared/tree";
import { FriendFilter } from "./Recommended";
import { AdSpace, plural } from "./ui";

export interface FilterProps {
  library: Library;
  /** The games that the filters apply to. */
  entries: Entry[];
  /** "recommended" has its own choice of friends. Only "folder" does not draw from every folder. */
  kind: "folder" | "wishlist" | "recommended" | "dynamic" | "intention";
  state: ViewState;
  criteria: Criterion[];
  /** Set for the page of a dynamic list. */
  dynamic?: { group: DynamicGroup } | undefined;
  /** Offers to list the games of the groups inside this one as well. */
  hasInner: boolean;
  onSave: () => void;
  /** Offers to save the filters as a new dynamic list. */
  onSaveAs?: (() => void) | undefined;
  /** Leaves out the buttons, and spreads the menus over several columns. For the window of a new dynamic list. */
  spread?: boolean;
}

/** Lists longer than this show their most common choices, and find the others by name. */
const SHORT = { tags: 5, labels: 8, languages: 6 };
/** The steps of the colours that discounts have in the lists. */
const DISCOUNTS = [40, 60, 75, 90];
const REVIEWS = [70, 80, 90, 95];

const toggled = <T,>(list: readonly T[], value: T) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

/**
 * Everything that decides which games the list contains. What the person has added comes first, then Steam's own facts, in the
 * order and with the names of Steam's search. Sorting has its own row.
 */
export function FilterColumn({ library, entries, kind, state, criteria, dynamic, hasInner, onSave, onSaveAs, spread = false }: FilterProps) {
  const { filter, clear, change, reset, edited } = state;
  const { filters: f, period } = state.view;
  const { places, labels, tagNames } = library;
  const counts = useMemo(() => countFacets(entries, f, places, period), [entries, f, places, period]);
  /** The order of long lists follows the whole list, so that choices keep their place while filters change. */
  const common = useMemo(() => {
    const tags = new Map<number, number>();
    const languages = new Map<number, number>();
    for (const e of entries) {
      for (const id of e.tags) tags.set(id, (tags.get(id) ?? 0) + 1);
      for (const id of e.languages) languages.set(id, (languages.get(id) ?? 0) + 1);
    }
    const names = (map: Map<number, number>, name: (id: number) => string | undefined) =>
      [...map].sort((a, b) => b[1] - a[1]).flatMap(([id]) => {
        const text = name(id);
        return text ? [{ id, name: text }] : [];
      });
    return { tags: names(tags, (id) => tagNames[id]), languages: names(languages, (id) => LANGUAGE_NAMES[id]) };
  }, [entries, tagNames]);
  const highest = useMemo(() => Math.max(0, ...entries.map((e) => e.price?.final ?? 0)), [entries]);
  const friends = kind !== "recommended" && entries.some((e) => e.recs.length > 0);
  const saved = dynamic?.group;
  const nothing = criteria.length === 0;
  const priced = entries.filter((e) => e.price);
  const known = priced.filter((e) => e.lows?.[period]).length;

  const flip = (key: "tags" | "traits" | "labels", not: "notTags" | "notTraits" | "notLabels") => ({
    want: (value: never) => filter({ [key]: toggled(f[key] as readonly never[], value), [not]: (f[not] as readonly never[]).filter((x) => x !== value) }),
    refuse: (value: never) => filter({ [not]: toggled(f[not] as readonly never[], value), [key]: (f[key] as readonly never[]).filter((x) => x !== value) }),
  });
  const tagFlip = flip("tags", "notTags") as { want: (id: number) => void; refuse: (id: number) => void };
  const labelFlip = flip("labels", "notLabels") as unknown as { want: (label: string) => void; refuse: (label: string) => void };
  const traitFlip = flip("traits", "notTraits") as { want: (id: number) => void; refuse: (id: number) => void };

  const used = (n: number | boolean) => Number(n);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 pb-2.5">
        {!spread && (
          <div className="grid grid-cols-2 gap-2 text-sm">
            {saved && edited && (
              <>
                <button className="btn btn-primary px-2" onClick={onSave} disabled={nothing}>
                  <Save size={18} aria-hidden />
                  Save
                </button>
                <button className="btn px-2" onClick={reset}>
                  <Undo2 size={18} aria-hidden />
                  Undo
                </button>
              </>
            )}
            {onSaveAs && (!saved || edited) && (
              <button className="btn col-span-2 gap-1.5 border-dynamic/70 px-2" onClick={onSaveAs} disabled={nothing} title={nothing ? "Choose at least one filter first" : "Saves the filters as a list that keeps itself up to date"}>
                <ListFilter size={18} className="text-dynamic" aria-hidden />
                {saved ? "Save as a new list" : "Save filters as dynamic list"}
              </button>
            )}
            <button className="btn btn-small col-span-2 px-2" onClick={clear} disabled={nothing}>
              Clear filters
            </button>
          </div>
        )}
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3 top-3.5 text-soft" aria-hidden />
          <input type="search" placeholder="Find game by name" aria-label="Find game by name" className="field pl-10" value={f.text} onChange={(e) => filter({ text: e.target.value })} />
        </div>
        {hasInner && <Check label="Include folders inside this one" checked={f.deep} onChange={(deep) => filter({ deep })} />}
      </div>

      <div className={spread ? "gap-x-7 sm:columns-2 lg:columns-3 [&>*]:break-inside-avoid" : "grid grid-cols-[minmax(0,1fr)]"}>
      <Part title="Added on this site" spread={spread} />
      <Fold id="labels" title="Filter by my tags" used={f.labels.length + f.notLabels.length} open>
        {Object.keys(labels).length === 0 && <p className="py-1 text-sm text-soft">Tags of one's own appear here. Select games in the list, then choose "Tag".</p>}
        <Long items={Object.keys(labels).map((label) => ({ id: label, name: label }))} short={SHORT.labels} chosen={[...f.labels, ...f.notLabels]} find="search for more tags">
          {({ id, name }) => <Check key={id} label={name} count={counts.labels.get(id) ?? 0} checked={f.labels.includes(id)} onChange={() => labelFlip.want(id)} refused={f.notLabels.includes(id)} onRefuse={() => labelFlip.refuse(id)} />}
        </Long>
      </Fold>

      {kind !== "intention" && (
        <Fold id="intention" title="Filter by intention" used={used(f.area !== null)} open>
          <Pick
            label="Intention"
            hidden
            any="Games not placed yet"
            value={f.area}
            options={[[ALL_AREAS, "All games, placed or not"], ...library.areas.map((a) => [a.id, a.title]), ...(f.area === NO_AREA ? [[NO_AREA, "No intention yet"]] : []), ...(f.area !== null && f.area !== NO_AREA && f.area !== ALL_AREAS && !library.areas.some((a) => a.id === f.area) ? [[f.area, "A removed intention"]] : [])]}
            onChange={(v) => filter({ area: v || null })}
          />
        </Fold>
      )}

      {kind !== "folder" && (
        <Fold id="folder" title="Filter by folder" used={used(f.folder !== null)} open>
          <Pick
            label="Folder"
            hidden
            value={f.folder}
            any="Wishlist and all folders"
            options={[
              [ON_WISHLIST, "Only games in no folder"],
              ...tree(library.groups).map(({ group }) => [group.id, pathName(library.groups, group.id)]),
              ...(f.folder !== null && f.folder !== ON_WISHLIST && !library.groups.some((g) => g.id === f.folder) ? [[f.folder, "A deleted folder"]] : []),
            ]}
            onChange={(v) => filter({ folder: v || null })}
          />
        </Fold>
      )}

      {(friends || kind === "recommended" || asksFriends(f)) && (
        <Fold id="friends" title="Filter by friends" used={used(f.recommended) + f.from.length + used(f.reply !== "open")}>
          {kind !== "recommended" && <Check label="Recommended by friends" checked={f.recommended} onChange={(recommended) => filter({ recommended })} />}
          {friends && <FriendFilter library={library} entries={entries} filters={f} onChange={filter} />}
          {(kind === "recommended" || (kind === "dynamic" && asksFriends(f))) && (
            <Pick label="Answer" any="Waiting or interested" value={f.reply === "open" ? null : f.reply} options={[["all", "All answers"], ...Object.entries(REPLY_TEXT)]} onChange={(v) => filter({ reply: (v || "open") as Filters["reply"] })} />
          )}
        </Fold>
      )}

      <Part title="From Steam" spread={spread} />
      <Fold id="price" title="Filter by price" used={used(f.maxPrice !== null) + used(f.onSale) + used(f.hideFree) + used(f.minDiscount !== null) + used(f.atLow)} open>
        <PriceLimit highest={highest} value={f.maxPrice} money={library.money} onChange={(maxPrice) => filter({ maxPrice })} />
        <hr className="my-1.5 border-line" />
        <Check label="On sale" checked={f.onSale} onChange={(onSale) => filter({ onSale })} />
        <Check label="Hide free to play items" checked={f.hideFree} onChange={(hideFree) => filter({ hideFree })} />
        <DiscountSteps value={f.minDiscount} onChange={(minDiscount) => filter({ minDiscount })} />
        <Check label="At its lowest price" checked={f.atLow} onChange={(atLow) => filter({ atLow })} />
        <Pick label="Lowest price" hidden value={period} options={PERIODS.map((p) => [p, PERIOD_NAMES[p]])} onChange={(v) => change({ period: v as Period })} />
        {!library.loading && known < priced.length && (
          <p className="mt-1.5 text-xs text-soft">
            {library.importing ? "Importing past prices…" : `${known === 0 ? "No game has" : `${plural(known, "game")} of ${priced.length.toLocaleString("en")} ${known === 1 ? "has" : "have"}`} ${period === "sale" ? "an earlier sale" : "an earlier price"} on record.`}
          </p>
        )}
      </Fold>

      <Fold id="reviews" title="Filter by user reviews" used={used(f.minReviews !== null)}>
        {REVIEWS.map((n) => (
          <Check key={n} label={`${n}% positive or more`} checked={f.minReviews === n} onChange={(on) => filter({ minReviews: on ? n : null })} />
        ))}
      </Fold>

      <Fold id="tags" title="Filter by tag" used={f.tags.length + f.notTags.length} open>
        <Long items={common.tags} short={SHORT.tags} chosen={[...f.tags, ...f.notTags]} find="search for more tags">
          {({ id, name }) => <Check key={id} label={name} count={counts.tags.get(id) ?? 0} checked={f.tags.includes(id)} onChange={() => tagFlip.want(id)} refused={f.notTags.includes(id)} onRefuse={() => tagFlip.refuse(id)} />}
        </Long>
      </Fold>

      <Fold id="kinds" title="Show selected types" used={f.kinds.length}>
        {GAME_KINDS.map((k) => (
          <Check key={k} label={KIND_NAMES[k]} count={counts.kinds.get(k) ?? 0} checked={f.kinds.includes(k)} onChange={() => filter({ kinds: toggled(f.kinds, k) })} />
        ))}
      </Fold>

      <Fold id="release" title="Filter by release" used={used(f.status !== "all")}>
        <Check label="Released" checked={f.status === "released"} onChange={(on) => filter({ status: on ? "released" : "all" })} />
        <Check label="Not released yet" checked={f.status === "upcoming"} onChange={(on) => filter({ status: on ? "upcoming" : "all" })} />
      </Fold>

      {TRAIT_SECTIONS.map(({ key, title, parts }) => {
        const all = parts.flatMap((p) => p.options.map(([id]) => id));
        const section = (
          <Fold key={key} id={key} title={title} used={all.filter((id) => f.traits.includes(id) || f.notTraits.includes(id)).length}>
            {parts.map((part) => (
              <div key={part.title ?? ""} role={part.title ? "group" : undefined} aria-label={part.title}>
                {part.title && <p className="-mx-2.5 my-1 bg-raised px-2.5 py-1 text-sm font-semibold">{part.title}</p>}
                {part.options.map(([id, name]) => (
                  <Check
                    key={id}
                    label={name}
                    count={counts.traits(id)}
                    checked={f.traits.includes(id)}
                    onChange={() => traitFlip.want(id)}
                    {...(id === VR_ONLY && { refused: f.notTraits.includes(id), onRefuse: () => traitFlip.refuse(id) })}
                  />
                ))}
              </div>
            ))}
          </Fold>
        );
        // Steam has the Deck between accessibility and VR.
        return key !== "vr" ? section : [
          <Fold key="deck" id="deck" title="Filter by Deck compatibility" used={f.deck.length}>
            {(Object.keys(DECK_NAMES) as Deck[]).map((d) => (
              <Check key={d} label={DECK_NAMES[d]} count={counts.deck.get(d) ?? 0} checked={f.deck.includes(d)} onChange={() => filter({ deck: toggled(f.deck, d) })} />
            ))}
          </Fold>,
          section,
        ];
      })}

      <Fold id="systems" title="Filter by OS" used={f.systems.length}>
        {SYSTEMS.map((s) => (
          <Check key={s} label={SYSTEM_NAMES[s]} count={counts.systems.get(s) ?? 0} checked={f.systems.includes(s)} onChange={() => filter({ systems: toggled(f.systems, s) })} />
        ))}
      </Fold>

      <Fold id="languages" title="Show selected languages" used={f.languages.length}>
        <Long items={common.languages} short={SHORT.languages} chosen={f.languages} find="search for more languages">
          {({ id, name }) => <Check key={id} label={name} count={counts.languages.get(id) ?? 0} checked={f.languages.includes(id)} onChange={() => filter({ languages: toggled(f.languages, id) })} />}
        </Long>
      </Fold>
      </div>
    </div>
  );
}

/** Sets what the person has added apart from what Steam knows about the games. */
function Part({ title, spread }: { title: string; spread: boolean }) {
  return <h3 className={`filter-part border-t border-line bg-head py-1.5 font-body text-sm font-bold break-after-avoid ${spread ? "px-2" : "-mx-3 px-3.5"}`}>{title}</h3>;
}

const OPEN = "filters-open";
const readOpen = (): Record<string, boolean> => {
  try {
    return (JSON.parse(localStorage.getItem(OPEN) ?? "{}") as Record<string, boolean> | null) ?? {};
  } catch {
    return {};
  }
};

/** One menu, which opens and folds from its title. The browser remembers which ones are open. */
function Fold({ id, title, used, open: first = false, children }: { id: string; title: string; /** How many of its filters are in use. */ used: number; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => readOpen()[id] ?? first);
  const turn = () => {
    localStorage.setItem(OPEN, JSON.stringify({ ...readOpen(), [id]: !open }));
    setOpen(!open);
  };
  return (
    <section className="min-w-0 border-t border-line">
      <h4 className="font-body text-sm font-semibold">
        <button className="flex min-h-9 w-full items-center gap-2 px-0.5 text-left hover:text-link touch:min-h-11" aria-expanded={open} onClick={turn}>
          <span className="min-w-0 flex-1">{title}</span>
          {used > 0 && (
            <span className="rounded-full bg-primary px-2 text-xs font-bold text-on-primary">
              {used}
              <span className="sr-only"> in use</span>
            </span>
          )}
          <ChevronDown size={16} className={`shrink-0 text-soft ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h4>
      {open && <div className="px-1.5 pb-2.5">{children}</div>}
    </section>
  );
}

interface CheckProps {
  label: string;
  /** How many games of the list the choice stands for. */
  count?: number;
  checked: boolean;
  onChange: (on: boolean) => void;
  /** With `onRefuse` the choice can also be ruled out. */
  refused?: boolean;
  onRefuse?: () => void;
}

function Check({ label, count, checked, onChange, refused = false, onRefuse }: CheckProps) {
  return (
    <div className={`-mx-1.5 flex items-center rounded-control ${checked ? "bg-tint text-on-tint" : refused ? "bg-deal/20" : "hover:bg-faint"}`}>
      <label className="flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-1.5 touch:min-h-11">
        <input type="checkbox" className="size-4 shrink-0 accent-primary touch:size-5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className={`min-w-0 text-sm leading-tight break-words ${refused ? "text-negative line-through" : count === 0 && !checked ? "text-soft" : ""}`}>
          {label}
          {count !== undefined && <span className="text-soft italic"> {count.toLocaleString("en")}</span>}
        </span>
      </label>
      {onRefuse && (
        <button className={`mr-0.5 flex size-7 shrink-0 items-center justify-center rounded-control touch:size-11 ${refused ? "text-negative" : "text-soft hover:text-ink"}`} aria-pressed={refused} aria-label={`Exclude ${label}`} title={refused ? "No longer exclude" : "Exclude"} onClick={onRefuse}>
          <Minus size={14} aria-hidden className="rounded-sm bg-raised" />
        </button>
      )}
    </div>
  );
}

/** A long list of choices: the first ones, those in use, and a field that finds the others. */
function Long<T extends string | number>({ items, short, chosen, find, children }: { items: { id: T; name: string }[]; short: number; chosen: readonly T[]; find: string; children: (item: { id: T; name: string }) => ReactNode }) {
  const [text, setText] = useState("");
  const words = text.trim().toLocaleLowerCase();
  const shown = words ? items.filter((i) => i.name.toLocaleLowerCase().includes(words)).slice(0, 12) : items.filter((i, at) => at < short || chosen.includes(i.id));
  // What is in use stays visible, even when no game of the list has it.
  return (
    <>
      {shown.map(children)}
      {words && shown.length === 0 && <p className="py-1 text-sm text-soft">Nothing found in this list.</p>}
      {items.length > short && <input type="search" className="field mt-1.5 min-h-9 text-sm touch:min-h-11" placeholder={find} aria-label={find} value={text} onChange={(e) => setText(e.target.value)} />}
    </>
  );
}

function Pick({ label, hidden = false, any = "Any", value, options, onChange }: { label: string; hidden?: boolean; any?: string; value: string | number | null; options: (string | number)[][]; onChange: (value: string) => void }) {
  return (
    <label className="my-1 flex items-center gap-2 text-sm">
      <span className={hidden ? "sr-only" : "shrink-0 text-soft"}>{label}</span>
      <select className="field min-h-9 px-2 text-sm touch:min-h-11" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        {!options.some(([v]) => v === value) || !hidden || any !== "Any" ? <option value="">{any}</option> : null}
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The smallest discount, in the colours that the lists use. */
function DiscountSteps({ value, onChange }: { value: number | null; onChange: (percent: number | null) => void }) {
  const steps = [null, ...new Set([...DISCOUNTS, ...(value ? [value] : [])].sort((a, b) => a - b))];
  return (
    <fieldset className="my-1.5">
      <legend className="mb-1 text-sm text-soft">Smallest discount</legend>
      <div className="flex flex-wrap gap-1">
        {steps.map((n) => (
          <button
            key={n}
            aria-pressed={value === n}
            aria-label={n === null ? "Any discount" : `${n}% off or more`}
            className="min-h-8 flex-1 rounded-control border-2 border-transparent px-1 text-sm font-semibold aria-pressed:border-current touch:min-h-11"
            style={{ background: `var(--color-step-${discountStep(n ?? 0)})`, color: `var(--color-on-step-${discountStep(n ?? 0)})` }}
            onClick={() => onChange(n)}
          >
            {n === null ? "Any" : `${n}%`}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** A slider from "Free" to "Any price". The list changes when the handle comes to rest. */
function PriceLimit({ highest, value, money, onChange }: { highest: number; value: number | null; money: (amount: number) => string; onChange: (value: number | null) => void }) {
  const stops = priceStops(highest);
  const last = stops.length;
  const placeOf = (price: number | null) => (price === null ? last : Math.max(0, stops.findLastIndex((s) => s <= price)));
  const [place, setPlace] = useState(() => placeOf(value));
  const rest = useRef(0);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!moving) setPlace(placeOf(value));
  }, [value, last, moving]);
  const price = moving ? (stops[place] ?? null) : value;
  const text = price === null ? "Any price" : price === 0 ? "Free" : `${money(price * 100)} or less`;
  return (
    <div className="px-1">
      <input
        type="range"
        className="h-9 w-full accent-primary touch:h-11"
        min={0}
        max={last}
        step={1}
        value={place}
        aria-label="Highest price"
        aria-valuetext={text}
        onChange={(e) => {
          const to = Number(e.target.value);
          setPlace(to);
          setMoving(true);
          clearTimeout(rest.current);
          rest.current = window.setTimeout(() => {
            setMoving(false);
            onChange(stops[to] ?? null);
          }, 250);
        }}
      />
      <p className="text-center text-sm">{text}</p>
    </div>
  );
}

/** The column beside the list. It stays in view and scrolls on its own, below the button that hides it. */
export function FilterAside({ onHide, ...props }: FilterProps & { onHide: () => void }) {
  return (
    <aside data-still aria-label="Filters" className="self-stretch border-l border-line bg-panel">
      <div className="sticky top-(--bar) flex max-h-[calc(100dvh-var(--bar)-max(var(--tray),0px)-max(var(--h-bottom,0px),0px)-var(--nav))] flex-col">
        <div className="filter-head flex min-h-10 shrink-0 items-center border-b border-line px-3">
          <FiltersButton count={props.criteria.length} on onClick={onHide} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 [scrollbar-width:thin]">
          <FilterColumn {...props} />
          <AdSpace place="filters" />
        </div>
      </div>
    </aside>
  );
}

/** Shows or hides the column. It stands above the column, and at the end of the line with the sorting while that is hidden. */
export function FiltersButton({ count, on = false, className = "", onClick }: { count: number; on?: boolean; className?: string; onClick: () => void }) {
  return (
    <button className={`btn btn-small gap-1.5 px-2.5 text-sm aria-pressed:bg-tint aria-pressed:text-on-tint ${className}`} aria-pressed={on} title={on ? "Hide the filters" : "Show the filters"} onClick={onClick}>
      <SlidersHorizontal size={16} aria-hidden />
      Filters{count > 0 && ` (${count.toLocaleString("en")})`}
    </button>
  );
}

/** The same filters for smaller screens, in a drawer over the list. */
export function FilterDrawer({ shown, onClose, ...props }: FilterProps & { shown: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label="Filters" onClose={onClose} onClick={(e) => e.target === e.currentTarget && ref.current?.close()} className="mr-0 h-dvh max-h-none w-[min(380px,100vw)] max-w-none border-l border-line bg-panel text-ink">
      <div className="flex h-full flex-col">
        <header data-title className="flex items-center justify-between border-b border-line px-4 py-2">
          <h2 className="text-xl">Filters</h2>
          <button className="btn btn-quiet btn-icon" onClick={() => ref.current?.close()} aria-label="Close the filters">
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          <FilterColumn {...props} />
        </div>
        <footer className="border-t border-line p-3">
          <button className="btn btn-primary w-full" onClick={() => ref.current?.close()}>
            Show {plural(shown, "game")}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
