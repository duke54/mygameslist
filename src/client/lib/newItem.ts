import { useSyncExternalStore } from "react";

/** Which window for something new is open. Every page can open them, and the page below stays as it is. */
export type NewItem = "folder" | "list" | "intention";

let open: NewItem | null = null;
const listeners = new Set<() => void>();

export function askNew(next: NewItem | null) {
  open = next;
  listeners.forEach((listener) => listener());
}

export const useNewItem = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => open);
