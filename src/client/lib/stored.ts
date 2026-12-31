import { useSyncExternalStore } from "react";

/** A setting that this browser remembers. Every part of the page that uses it changes at the same moment. */
export function stored<T>(key: string, read: (saved: string | null) => T, write: (value: T) => string) {
  const listeners = new Set<() => void>();
  let value: T;
  let known = false;
  const get = () => {
    if (!known) [value, known] = [read(localStorage.getItem(key)), true];
    return value;
  };
  return {
    get,
    set(next: T) {
      [value, known] = [next, true];
      localStorage.setItem(key, write(next));
      listeners.forEach((listener) => listener());
    },
    use: () =>
      useSyncExternalStore((listener) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      }, get),
  };
}
