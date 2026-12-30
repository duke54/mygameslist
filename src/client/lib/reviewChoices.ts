import { REVIEW_LANGUAGES, type ReviewFilter, type ReviewLanguage, type ReviewOrder } from "../../shared/types";

/** "summary" shows the most helpful and the newest reviews side by side, as Steam does. */
export type ReviewDisplay = "summary" | ReviewOrder;

export const DISPLAY_NAMES: Record<ReviewDisplay, string> = { summary: "Summary", helpful: "Most helpful", newest: "Recent", funny: "Funny" };
export const KIND_NAMES = { all: "All", positive: "Positive", negative: "Negative" } as const;
export const SOURCE_NAMES = { all: "All", steam: "Steam purchasers", other: "Other" } as const;
export const PERIOD_NAMES = { ever: "Lifetime", quarter: "In the last 3 months", year: "In the last year" } as const;

export const NO_FILTER: ReviewFilter = { kind: "all", source: "all", languages: ["english"], period: "ever", minHours: null, maxHours: null, deck: false, quality: true };

/** Places of the play time slider, in hours. The first and last stand for no limit. */
export const STOPS = [0, 1, 2, 5, 10, 20, 50, 100, 200] as const;
const LAST = STOPS.length - 1;

export const placeOf = (hours: number | null, end: "min" | "max") => (hours === null ? (end === "min" ? 0 : LAST) : Math.max(0, STOPS.indexOf(hours as (typeof STOPS)[number])));

/** Turns two places of the slider into limits. The handles stay at least one place apart. */
export function playTime(min: number, max: number): Pick<ReviewFilter, "minHours" | "maxHours"> {
  const from = Math.min(Math.max(min, 0), LAST - 1);
  const to = Math.max(Math.min(max, LAST), from + 1);
  return { minHours: from === 0 ? null : STOPS[from]!, maxHours: to === LAST ? null : STOPS[to]! };
}

const hour = (count: number) => `${count} ${count === 1 ? "hour" : "hours"}`;

export function playTimeText({ minHours, maxHours }: Pick<ReviewFilter, "minHours" | "maxHours">): string {
  if (minHours !== null && maxHours !== null) return `Played ${minHours} to ${hour(maxHours)}`;
  if (minHours !== null) return `Played over ${hour(minHours)}`;
  return maxHours !== null ? `Played up to ${hour(maxHours)}` : "Any play time";
}

const onlyEnglish = (languages: ReviewLanguage[]) => languages.length === 1 && languages[0] === "english";
export const languageChoice = (languages: ReviewLanguage[]) => (languages.length === 0 ? "all" : onlyEnglish(languages) ? "english" : "custom");

export function languageText(languages: ReviewLanguage[]): string {
  const names = languages.map((l) => REVIEW_LANGUAGES[l]);
  if (names.length === 0) return "All languages";
  return names.length > 3 ? `${names.length} languages` : names.join(", ");
}

export interface UsedFilter {
  key: string;
  text: string;
  off: Partial<ReviewFilter>;
}

/** The filters that differ from the first choice of their menu, in the order of the bar. */
export function usedFilters(f: ReviewFilter): UsedFilter[] {
  const list: (UsedFilter | false)[] = [
    f.kind !== "all" && { key: "kind", text: `${KIND_NAMES[f.kind]} reviews`, off: { kind: "all" } },
    f.source !== "all" && { key: "source", text: f.source === "steam" ? "Steam purchasers" : "Not bought on Steam", off: { source: "all" } },
    !onlyEnglish(f.languages) && { key: "languages", text: languageText(f.languages), off: { languages: ["english"] } },
    f.period !== "ever" && { key: "period", text: PERIOD_NAMES[f.period], off: { period: "ever" } },
    (f.minHours !== null || f.maxHours !== null) && { key: "hours", text: playTimeText(f), off: { minHours: null, maxHours: null } },
    f.deck && { key: "deck", text: "Mostly on Steam Deck", off: { deck: false } },
  ];
  return list.filter((x) => x !== false);
}

const KEY = "reviews";

export interface Kept {
  display: ReviewDisplay;
  filter: ReviewFilter;
}

/** Languages, display and helpfulness belong to the reader, so they last. The other filters belong to one game. */
export function readKept(saved: string | null): Kept {
  const [display = "", quality, languages = "english"] = (saved ?? "").split(" ");
  const known = languages.split(",").filter((l): l is ReviewLanguage => Object.hasOwn(REVIEW_LANGUAGES, l));
  return {
    display: Object.hasOwn(DISPLAY_NAMES, display) ? (display as ReviewDisplay) : "summary",
    filter: { ...NO_FILTER, quality: quality !== "0", languages: languages === "all" ? [] : known.length ? known : ["english"] },
  };
}

export const writeKept = ({ display, filter }: Kept) => `${display} ${filter.quality ? 1 : 0} ${filter.languages.join(",") || "all"}`;

export const loadKept = () => readKept(localStorage.getItem(KEY));
export const saveKept = (kept: Kept) => localStorage.setItem(KEY, writeKept(kept));
