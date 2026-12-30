/** What this browser remembers about visits, to tell which prices have fallen since the last one. */
export interface Visit {
  /** The person and the country whose prices these are. */
  who: string;
  /** Unix seconds of the last look at the prices. */
  seen: number;
  /** When the visit before this one ended. Null during the first visit. */
  since: number | null;
  /** The prices at that time, by app ID, in the smallest currency unit. */
  before: Record<number, number>;
  /** The latest prices. */
  prices: Record<number, number>;
}

/** Someone who comes back within this time is still on the same visit, in seconds. */
export const SAME_VISIT = 3600;

export function nextVisit(last: Visit | null, who: string, prices: Record<number, number>, now: number): Visit {
  if (!last || last.who !== who) return { who, seen: now, since: null, before: {}, prices };
  if (now - last.seen > SAME_VISIT) return { who, seen: now, since: last.seen, before: last.prices, prices };
  return { ...last, seen: now, prices };
}

export const VISIT = "visit";

export function readVisit(): Visit | null {
  try {
    const visit = JSON.parse(localStorage.getItem(VISIT) ?? "null") as Visit | null;
    return visit && typeof visit.prices === "object" && typeof visit.before === "object" ? visit : null;
  } catch {
    return null;
  }
}
