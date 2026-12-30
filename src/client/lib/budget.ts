import { isSetAside, rating, type Entry } from "./games";

/** What makes a set of games the best one. */
export const GOALS = {
  wanted: { label: "Most wanted", text: "Favours games near the top of the Steam wishlist and those recommended by friends." },
  reviews: { label: "Best reviewed", text: "Favours games with the highest user review scores." },
  savings: { label: "Biggest saving", text: "Saves the most money compared with the regular prices." },
  count: { label: "Most games", text: "Fits in as many games as possible." },
} as const;
export type Goal = keyof typeof GOALS;

const SAVED = "budget";

/** What the budget planner was set to last, in this browser. */
export interface BudgetSettings {
  /** In whole currency units. */
  amount: number;
  goal: Goal;
  onSale: boolean;
}

export function readBudget(): BudgetSettings {
  try {
    const { amount, goal, onSale } = JSON.parse(localStorage.getItem(SAVED) ?? "{}") as Partial<BudgetSettings>;
    return { amount: amount && amount > 0 ? amount : 40, goal: goal && Object.hasOwn(GOALS, goal) ? goal : "wanted", onSale: onSale ?? true };
  } catch {
    return { amount: 40, goal: "wanted", onSale: true };
  }
}
export const saveBudget = (settings: BudgetSettings) => localStorage.setItem(SAVED, JSON.stringify(settings));

/** Games that can be bought now and are still wanted. */
export const isBuyable = (e: Entry) => !e.isFree && !e.comingSoon && (e.price?.final ?? 0) > 0 && !isSetAside(e);

/** How much one game adds to a set. Always above zero, so that money left over is still used. */
export function worth(e: Entry, goal: Goal): number {
  const liked = rating(e) ?? 0.5;
  // Review scores lie close together, so the differences near the top are stretched.
  const quality = Math.max(0, (liked - 0.5) * 2) ** 4;
  switch (goal) {
    case "wanted": {
      const rank = e.wishlist?.priority;
      const wish = rank ? 1 / (1 + rank / 10) : 0.02;
      return wish * (1 + 0.5 * e.recs.length) + 0.01 * quality + 0.001;
    }
    case "reviews":
      return quality + 0.001;
    case "savings":
      return e.price!.regular - e.price!.final + 0.01 * (1 + quality);
    case "count":
      return 1 + 0.001 * quality;
  }
}

/** Budgets are divided into at most this many steps, which keeps the work small for any currency. */
const STEPS = 10_000;

export interface Plan {
  games: Entry[];
  spent: number;
  /** True when the games that must be included already cost more than the budget. */
  over: boolean;
}

/**
 * Finds the set of games with the highest total worth that fits the budget (the "knapsack problem").
 * Amounts are in the smallest currency unit.
 */
export function planBudget(entries: Entry[], budget: number, goal: Goal, include: ReadonlySet<number> = new Set()): Plan {
  const cost = (e: Entry) => e.price!.final;
  const sum = (list: Entry[]) => list.reduce((all, e) => all + cost(e), 0);
  const buyable = entries.filter(isBuyable);
  const fixed = buyable.filter((e) => include.has(e.appid));
  const left = budget - sum(fixed);
  if (left < 0) return { games: fixed, spent: sum(fixed), over: true };

  const open = buyable.filter((e) => !include.has(e.appid) && cost(e) <= left);
  const step = Math.max(1, Math.ceil(left / STEPS));
  const size = Math.floor(left / step);
  // Costs are rounded up to whole steps, so a plan never exceeds the budget.
  const steps = open.map((e) => Math.ceil(cost(e) / step));
  const best = new Float64Array(size + 1);
  const taken = open.map((e, i) => {
    const row = new Uint8Array(size + 1);
    const value = worth(e, goal);
    for (let s = size; s >= steps[i]!; s--) {
      const withGame = best[s - steps[i]!]! + value;
      if (withGame > best[s]!) {
        best[s] = withGame;
        row[s] = 1;
      }
    }
    return row;
  });

  const chosen: Entry[] = [];
  let s = size;
  for (let i = open.length - 1; i >= 0; i--) {
    if (taken[i]![s]) {
      chosen.push(open[i]!);
      s -= steps[i]!;
    }
  }
  // Rounding can leave a little money unused. It goes to the most worthwhile game that still fits.
  let rest = left - sum(chosen);
  const picked = new Set(chosen);
  for (const e of open.filter((e) => !picked.has(e)).sort((a, b) => worth(b, goal) - worth(a, goal))) {
    if (cost(e) <= rest) {
      chosen.push(e);
      rest -= cost(e);
    }
  }
  const games = [...fixed, ...chosen].sort((a, b) => worth(b, goal) - worth(a, goal) || a.name.localeCompare(b.name));
  return { games, spent: sum(games), over: false };
}
