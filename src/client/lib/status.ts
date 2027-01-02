import { useEffect, useSyncExternalStore } from "react";
import { CLASSIC } from "./design";

/** The name of the list on the page, for the title bar of the classic design. */
let shown: string | null = null;
const listeners = new Set<() => void>();
function show(name: string | null) {
  shown = name;
  listeners.forEach((listener) => listener());
}

/** Reports the list on the page. */
export function useStatus(name: string) {
  useEffect(() => {
    if (!CLASSIC) return;
    show(name);
    return () => show(null);
  }, [name]);
}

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
  const now = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => shown);
  return now ?? PAGES.find(([page]) => page.test(path))?.[1] ?? null;
}
