import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
addEventListener("popstate", notify);

export function navigate(path: string) {
  history.pushState(null, "", path);
  window.scrollTo(0, 0);
  notify();
}

/** The address of an invitation from a friend. */
export const INVITE = /^\/invite\/(\w+)$/;

export function usePath(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => location.pathname,
  );
}
