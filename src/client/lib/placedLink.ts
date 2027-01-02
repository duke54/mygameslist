import { useEffect, useSyncExternalStore } from "react";

/** Games of the list on the page that are out of sight because they have an intention. The header of the intentions panel can show them. */
export interface PlacedLink {
  /** How many are hidden now, or 0 while they are shown. */
  hidden: number;
  turn: () => void;
}

let now: PlacedLink | null = null;
const listeners = new Set<() => void>();
function set(next: PlacedLink | null) {
  now = next;
  listeners.forEach((listener) => listener());
}

/** Reports the placed games of the list on the page: how many are hidden, or null where there is nothing to show or hide. */
export function useReportPlaced(hidden: number | null, turn: () => void) {
  useEffect(() => {
    set(hidden === null ? null : { hidden, turn });
    return () => set(null);
  }, [hidden]);
}

export const usePlacedLink = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => now);
