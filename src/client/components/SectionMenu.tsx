import { useCallback, useEffect, useRef, useState } from "react";
import { ListTree } from "lucide-react";
import type { Section } from "../lib/games";
import { listTop } from "../lib/stack";
import { Menu, MENU_ITEM } from "./Menu";

/** How far below the parts that stay in place a section counts as reached. Column titles take some of it. */
const NEAR = 64;
const headings = () => [...document.querySelectorAll<HTMLElement>("[data-section]")];

/** The titles of the sections, while a list is split. Each leads to its section, and the one in view is marked. */
export function SectionMenu({ sections }: { sections: Section[] }) {
  const [now, setNow] = useState(sections[0]?.key);
  const strip = useRef<HTMLDivElement>(null);
  /** The section that is on its way into view, so that those in between are not marked. */
  const target = useRef<string | null>(null);

  const look = useCallback(() => {
    if (target.current !== null) return;
    const edge = listTop() + NEAR;
    const passed = headings().filter((el) => el.getBoundingClientRect().top <= edge);
    setNow((passed.at(-1) ?? headings()[0])?.dataset.section);
  }, []);
  useEffect(() => {
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(look);
    };
    later();
    addEventListener("scroll", later, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", later);
    };
  }, [look, sections]);

  // The strip follows the list. Only the strip moves, never the page.
  useEffect(() => {
    const box = strip.current;
    const chip = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && chip) box.scrollTo({ left: chip.offsetLeft - (box.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [now]);

  const go = (key: string) => {
    const find = () => headings().find((el) => el.dataset.section === key);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.current = key;
    setNow(key);
    find()?.scrollIntoView({ block: "start", behavior: still ? "instant" : "smooth" });
    // Games get their real height once they are drawn, so the place is checked when the movement ends.
    const stop = new AbortController();
    const { signal } = stop;
    const end = (fix: boolean) => {
      stop.abort();
      clearTimeout(timer);
      if (fix) find()?.scrollIntoView({ block: "start", behavior: "instant" });
      requestAnimationFrame(() => (target.current = null));
    };
    const timer = setTimeout(() => end(true), still ? 50 : 2500);
    addEventListener("scrollend", () => end(true), { signal });
    for (const type of ["wheel", "touchstart", "keydown"]) addEventListener(type, () => end(false), { signal, passive: true });
  };

  return (
    <nav aria-label="Sections of the list" className="flex items-center gap-1.5 pb-1.5">
      <Menu
        name="All sections"
        align="left"
        closes
        className="btn btn-small ml-3 px-2.5 text-sm lg:ml-4"
        label={
          <>
            <ListTree size={16} aria-hidden />
            {sections.length}
            <span className="max-sm:sr-only"> sections</span>
          </>
        }
      >
        <div className="grid max-h-[min(50dvh,420px)] min-w-60 overflow-y-auto overscroll-contain">
          {sections.map((s) => (
            <button key={s.key} className={`${MENU_ITEM} ${s.key === now ? "bg-tint text-on-tint" : ""}`} onClick={() => go(s.key)}>
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="text-sm opacity-75">{s.entries.length.toLocaleString("en")}</span>
            </button>
          ))}
        </div>
      </Menu>
      <div ref={strip} data-scroll className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto py-0.5 pr-3 [scrollbar-width:none] lg:pr-4">
        {sections.map((s) => (
          <button
            key={s.key}
            aria-current={s.key === now ? "true" : undefined}
            className={`flex min-h-8 max-w-56 shrink-0 items-center gap-1.5 rounded-control border px-2.5 text-sm font-semibold touch:min-h-11 ${s.key === now ? "border-link bg-tint text-on-tint" : "border-line bg-raised hover:border-link"}`}
            title={`Go to "${s.title}"`}
            onClick={() => go(s.key)}
          >
            <span className="truncate">{s.title}</span>
            <span className="font-medium opacity-75">{s.entries.length.toLocaleString("en")}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
