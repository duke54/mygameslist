import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { REVIEW_LANGUAGES, type ReviewCounts, type ReviewFilter, type ReviewLanguage } from "../../shared/types";
import { api } from "../lib/api";
import { DISPLAY_NAMES, KIND_NAMES, languageChoice, PERIOD_NAMES, placeOf, playTime, playTimeText, SOURCE_NAMES, STOPS, type ReviewDisplay } from "../lib/reviewChoices";

/** Valve's own explanation of its helpfulness system. */
const HELPFULNESS_URL = "https://store.steampowered.com/news/app/593110/view/4326355263805583415";

const LANGUAGES = Object.entries(REVIEW_LANGUAGES) as [ReviewLanguage, string][];
const MENUS = { kind: "Review type", source: "Origin of the copy", languages: "Language", period: "Date range", hours: "Playtime", display: "Display" } as const;
type Menu = keyof typeof MENUS;
/** Menus that say how many reviews each choice has. */
const COUNTED: Menu[] = ["kind", "source", "languages"];

interface Props {
  appid: number;
  filter: ReviewFilter;
  display: ReviewDisplay;
  onChange: (part: Partial<ReviewFilter>, display?: ReviewDisplay) => void;
}

/** The menus above the reviews, in the order that Steam has them. A choice applies at once. */
export function ReviewBar({ appid, filter, display, onChange }: Props) {
  const [open, setOpen] = useState<Menu | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const counts = useCounts(appid, filter, open !== null && COUNTED.includes(open));
  const [custom, setCustom] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !bar.current?.contains(e.target as Node) && setOpen(null);
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, [open]);

  // Afterwards the languages themselves say which choice it is.
  useEffect(() => {
    if (open !== "languages") setCustom(false);
  }, [open]);

  const language = custom ? "custom" : languageChoice(filter.languages);
  const content: Record<Menu, () => ReactNode> = {
    kind: () => <Radios name="kind" legend="Review type" options={KIND_NAMES} counts={counts?.kind} value={filter.kind} onPick={(kind) => onChange({ kind })} />,
    source: () => (
      <>
        <Radios name="source" legend="Origin of the copy" options={SOURCE_NAMES} counts={counts?.source} value={filter.source} onPick={(source) => onChange({ source })} />
        <p className="mt-2 text-sm text-soft">"Other" are copies that did not come from Steam, such as keys from other shops.</p>
      </>
    ),
    languages: () => (
      <>
        <Radios
          name="languages"
          legend="Language"
          options={{ english: "English", all: "All languages", custom: "Customize" }}
          counts={counts?.languages}
          value={language}
          onPick={(pick) => {
            setCustom(pick === "custom");
            if (pick === "english") onChange({ languages: ["english"] });
            if (pick === "all") onChange({ languages: [] });
            if (pick === "custom" && filter.languages.length === 0) onChange({ languages: ["english"] });
          }}
        />
        {language === "custom" && <Languages chosen={filter.languages} onChange={(languages) => onChange({ languages })} />}
      </>
    ),
    period: () => <Radios name="period" legend="Date range" options={PERIOD_NAMES} value={filter.period} onPick={(period) => onChange({ period })} />,
    hours: () => (
      <>
        <p className="mb-2 text-sm text-soft">Hours played when the review was written</p>
        <Radios
          name="hours"
          legend="Playtime"
          options={{ none: "No minimum", one: "Over 1 hour", ten: "Over 10 hours" }}
          value={filter.minHours === null ? "none" : filter.minHours === 1 ? "one" : filter.minHours === 10 ? "ten" : ""}
          onPick={(pick) => onChange(playTime(placeOf({ none: null, one: 1, ten: 10 }[pick], "min"), placeOf(filter.maxHours, "max")))}
        />
        <PlayTime filter={filter} onChange={onChange} />
        <Radios
          name="deck"
          legend="Device"
          options={{ any: "Played across all devices", deck: "Played mostly on Steam Deck" }}
          value={filter.deck ? "deck" : "any"}
          onPick={(pick) => onChange({ deck: pick === "deck" })}
        />
      </>
    ),
    display: () => (
      <>
        <p className="mb-2 text-sm text-soft">Show reviews in this order</p>
        <Radios name="display" legend="Display" options={DISPLAY_NAMES} value={display} onPick={(pick) => onChange({}, pick)} />
        <label className="mt-2 flex cursor-pointer items-start gap-3 border-t border-line pt-3">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={filter.quality} onChange={(e) => onChange({ quality: e.target.checked })} />
          <span>
            Use Steam's helpfulness system
            <span className="mt-1 block text-sm text-soft">Moves jokes, one-word reviews and pictures made of text behind the others. For "Summary" and "Most helpful" only.</span>
          </span>
        </label>
        <a className="mt-2 inline-flex min-h-9 items-center text-sm text-link underline touch:min-h-11" href={HELPFULNESS_URL} target="_blank" rel="noopener">
          Learn more on Steam
        </a>
      </>
    ),
  };

  return (
    <div
      ref={bar}
      role="group"
      aria-label="Sort and filter the reviews"
      className="relative mt-4 grid grid-cols-2 rounded-control bg-raised p-1 min-[480px]:grid-cols-3 lg:flex lg:flex-wrap"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        // The window around it stays open.
        e.preventDefault();
        e.stopPropagation();
        document.getElementById(`${id}-${open}`)?.focus();
        setOpen(null);
      }}
    >
      {(Object.keys(MENUS) as Menu[]).map((menu) => (
        <div key={menu} className="lg:relative">
          <button
            id={`${id}-${menu}`}
            className={`flex min-h-11 w-full items-center justify-between gap-1.5 rounded-control px-3 font-semibold hover:text-link ${open === menu ? "bg-page text-link" : ""}`}
            aria-expanded={open === menu}
            aria-controls={`${id}-menu`}
            onClick={() => setOpen(open === menu ? null : menu)}
          >
            {MENUS[menu]}
            <ChevronDown size={16} className={`shrink-0 ${open === menu ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {open === menu && (
            <div id={`${id}-menu`} role="group" aria-label={MENUS[menu]} className={`absolute inset-x-0 top-full z-20 mt-1 rounded-card border border-line bg-page p-4 shadow-[0_12px_32px_rgb(0_0_0/0.6)] lg:right-auto ${menu === "languages" && language === "custom" ? "lg:w-120" : "lg:w-80"}`}>
              {content[menu]()}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function useCounts(appid: number, filter: ReviewFilter, wanted: boolean) {
  const key = JSON.stringify([appid, { ...filter, quality: true }]);
  const [counts, setCounts] = useState<{ key: string; value: ReviewCounts } | null>(null);
  useEffect(() => {
    if (!wanted || counts?.key === key) return;
    let current = true;
    api.reviewCounts(appid, filter).then(
      (value) => current && setCounts({ key, value }),
      // The menus work without the numbers.
      (error: unknown) => console.warn(error),
    );
    return () => {
      current = false;
    };
  }, [key, wanted, counts?.key]);
  return counts?.key === key ? counts.value : undefined;
}

function Radios<T extends string>(props: { name: string; legend: string; options: Record<T, string>; counts?: Partial<Record<string, number>> | undefined; value: string; onPick: (value: T) => void }) {
  const group = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{props.legend}</legend>
      {(Object.entries(props.options) as [T, string][]).map(([value, text]) => (
        <label key={value} className="flex min-h-9 cursor-pointer items-center gap-3 touch:min-h-11">
          <input type="radio" name={`${props.name}${group}`} className="size-4.5 shrink-0 accent-primary" checked={props.value === value} onChange={() => props.onPick(value)} />
          <span>
            {text}
            {props.counts?.[value] !== undefined && <span className="text-soft"> ({props.counts[value].toLocaleString("en")})</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Languages({ chosen, onChange }: { chosen: ReviewLanguage[]; onChange: (languages: ReviewLanguage[]) => void }) {
  return (
    <fieldset className="mt-2 min-w-0 border-t border-line pt-2">
      <legend className="sr-only">Languages to show</legend>
      <div className="grid max-h-72 grid-cols-1 gap-x-4 overflow-y-auto overscroll-contain min-[360px]:grid-cols-2">
        {LANGUAGES.map(([key, name]) => {
          const on = chosen.includes(key);
          return (
            <label key={key} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm has-disabled:cursor-default touch:min-h-11">
              <input
                type="checkbox"
                className="size-4.5 shrink-0 accent-primary"
                checked={on}
                // At least one language stays.
                disabled={on && chosen.length === 1}
                onChange={() => onChange(LANGUAGES.map(([l]) => l).filter((l) => (l === key ? !on : chosen.includes(l))))}
              />
              {name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A slider with two handles. The reviews change when a handle comes to rest. */
function PlayTime({ filter, onChange }: Pick<Props, "filter" | "onChange">) {
  const [places, setPlaces] = useState([placeOf(filter.minHours, "min"), placeOf(filter.maxHours, "max")] as const);
  const [min, max] = places;
  const last = STOPS.length - 1;
  const chosen = playTime(min, max);
  const rest = useRef(0);
  useEffect(() => setPlaces([placeOf(filter.minHours, "min"), placeOf(filter.maxHours, "max")]), [filter.minHours, filter.maxHours]);
  const slide = (from: number, to: number) => {
    setPlaces([from, to]);
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => onChange(playTime(from, to)), 500);
  };
  const handle = (value: number, label: string, text: string, move: (to: number) => void) => (
    <input type="range" className="range-end" min={0} max={last} step={1} value={value} aria-label={label} aria-valuetext={text} onChange={(e) => move(Number(e.target.value))} />
  );
  const from = chosen.minHours === null ? "No minimum" : `${STOPS[min]} h`;
  const to = chosen.maxHours === null ? "No maximum" : `${STOPS[max]} h`;
  return (
    <div className="my-3 border-y border-line py-3">
      <p className="font-semibold" title={playTimeText(chosen)}>
        {from} <span className="font-normal text-soft">to</span> {to}
      </p>
      <div className="relative mt-2 h-11">
        <div aria-hidden className="absolute inset-x-2.5 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised">
          <div className="absolute inset-y-0 rounded-full bg-primary" style={{ left: `${(min / last) * 100}%`, right: `${100 - (max / last) * 100}%` }} />
        </div>
        {handle(min, "Shortest play time", from, (to) => slide(Math.min(to, max - 1), max))}
        {handle(max, "Longest play time", to, (to) => slide(min, Math.max(to, min + 1)))}
      </div>
    </div>
  );
}
