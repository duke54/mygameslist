import { useEffect, useSyncExternalStore } from "react";
import { CLASSIC } from "./design";
import { total, type Entry } from "./games";

/** What the title bar and the status bar of the classic design tell about the list on the page. */
export interface Status {
  name: string;
  games: number;
  unpriced: number;
  regular: number;
  final: number;
  money: (amount: number) => string;
  /** When the first sale of the list ends, in seconds. */
  ends: number | null;
}

let status: Status | null = null;
const listeners = new Set<() => void>();
function show(next: Status | null) {
  status = next;
  listeners.forEach((listener) => listener());
}

export function statusOf(name: string, entries: Entry[], money: Status["money"]): Status {
  const ends = entries.flatMap((e) => (e.price && e.price.discount > 0 && e.price.discountEnds) || []);
  return { name, ...total(entries), money, ends: ends.length ? Math.min(...ends) : null };
}

/** Reports the list on the page. */
export function useStatus(name: string, entries: Entry[], money: Status["money"]) {
  useEffect(() => {
    if (!CLASSIC) return;
    const mine = statusOf(name, entries, money);
    show(mine);
    return () => {
      if (status === mine) show(null);
    };
  }, [name, entries, money]);
}

export const useStatusNow = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => status);

const PAGES: [RegExp, string][] = [
  [/^\/alerts/, "Alerts"],
  [/^\/friends/, "Friends"],
  [/^\/profile/, "Edit profile"],
  [/^\/budget/, "Budget planner"],
  [/^\/savings/, "Savings"],
  [/^\/invite/, "Invitation"],
];

/** The name of the page in the title bar. Lists report theirs. */
export function useTitle(path: string): string | null {
  const now = useStatusNow();
  return now?.name ?? PAGES.find(([page]) => page.test(path))?.[1] ?? null;
}
