import { useSyncExternalStore } from "react";

/** Whether the window for a new dynamic list is open. Every page can open it, and the page below stays as it is. */
let open = false;
const listeners = new Set<() => void>();

export function askNewList(next: boolean) {
  open = next;
  listeners.forEach((listener) => listener());
}

export const useNewList = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => open);
