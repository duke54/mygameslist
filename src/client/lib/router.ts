import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Runs after every change of the address or of the state kept with it. */
export function listen(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const notify = () => listeners.forEach((listener) => listener());

interface Position {
  y: number;
  /** The first game in view and its distance to the top. Heights above it can differ when the page opens again. */
  game: string | null;
  top: number;
}

const topOf = (el: Element) => el.getBoundingClientRect().top;

/** Folders were called groups once. Their old addresses, as in earlier notifications, lead to the same place. */
if (location.pathname.startsWith("/groups/")) history.replaceState(history.state, "", location.pathname.replace("/groups/", "/folders/") + location.search);

/** Where each page was when it was left. */
const positions = new Map<string, Position>();
let shown = location.pathname;
function leave() {
  const first = scrollY > 0 ? [...document.querySelectorAll<HTMLElement>("[data-game]")].find((el) => topOf(el) > 0) : undefined;
  positions.set(shown, { y: scrollY, game: first?.dataset.game ?? null, top: first ? topOf(first) : 0 });
  shown = location.pathname;
}
addEventListener("popstate", () => {
  leave();
  notify();
});

export function navigate(path: string) {
  history.pushState(null, "", path);
  leave();
  notify();
}

/** Goes to another address in place of this one, which then is not in the history. */
export function redirect(path: string) {
  history.replaceState(null, "", path);
  shown = path;
  notify();
}

/** The address of an invitation from a friend. */
export const INVITE = /^\/invite\/(\w+)$/;

export function usePath(): string {
  return useSyncExternalStore(
    listen,
    () => location.pathname,
  );
}

/** Opens each page where it was left, and a new one at its start. */
export function useScrollMemory(path: string) {
  const before = useRef(path);
  useLayoutEffect(() => {
    if (before.current === path) return;
    before.current = path;
    const last = positions.get(path);
    window.scrollTo(0, last?.y ?? 0);
    if (!last?.game) return;
    // Games get their real height once they are drawn, so the place is checked again in the next frames.
    let frames = 4;
    let frame = 0;
    const settle = () => {
      const first = document.querySelector(`[data-game="${last.game}"]`);
      if (first) window.scrollBy(0, topOf(first) - last.top);
      if (first && --frames > 0) frame = requestAnimationFrame(settle);
    };
    settle();
    return () => cancelAnimationFrame(frame);
  }, [path]);
}
