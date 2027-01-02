import { useCallback } from "react";

/**
 * The parts above a list stay in place while it scrolls: the name with its prices, the Collection, the sorting, the line with
 * the filters in use and the sections, and the column titles. Each of them starts where the one above ends, so each reports its height
 * to the style sheet, which adds them up (see theme.css).
 */
const LAP = 2;
export type Pinned = "head" | "box" | "sort" | "select" | "bottom";

/** A ref for one of the parts, or for the bar that appears at the bottom while games or folders are selected. Its height is 0 while it is not on the page. */
export function usePinned(part: Pinned) {
  return useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const root = document.documentElement;
    const name = `--h-${part}`;
    // The exact height, which is not a whole number at every zoom. The next part begins a little earlier, see [data-top] in styles.css.
    const tell = () => root.style.setProperty(name, `${el.getBoundingClientRect().height - LAP}px`);
    const watch = new ResizeObserver(tell);
    watch.observe(el, { box: "border-box" });
    tell();
    return () => {
      watch.disconnect();
      root.style.removeProperty(name);
    };
  }, [part]);
}

/** Where the list begins below the parts that stay in place. */
export function listTop(): number {
  let edge = document.querySelector("[data-bar]")?.getBoundingClientRect().bottom ?? 0;
  for (const el of document.querySelectorAll("[data-top]")) {
    const { top, bottom, height } = el.getBoundingClientRect();
    if (height > 0 && top <= edge + 1) edge = Math.max(edge, bottom);
  }
  return edge;
}
