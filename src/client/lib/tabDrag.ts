import { useEffect, useRef, useState, type RefObject } from "react";
import { moveTab, type TabKey } from "./headerTabs";
import { followDrags } from "./pointer";

interface Options {
  tabs: TabKey[];
  /** While the tabs are edited, they can also be dragged to the disabled ones and back. */
  editing: boolean;
  onTabs: (tabs: TabKey[]) => void;
}

export interface TabDrag {
  key: TabKey;
  /** Where letting go would put it, or null where nothing would change. */
  over: "row" | "pool" | null;
  touch: boolean;
}

/** How far above and below the row a tab can still be dropped into it. */
const NEAR = 14;

/**
 * Lets the tabs of the header be dragged. Markup that takes part: data-tab="<key>" on every tab, data-tab-row
 * around those in use, and data-tab-pool around the disabled ones.
 */
export function useTabDrag(area: RefObject<HTMLElement | null>, options: Options) {
  const [drag, setDrag] = useState<TabDrag | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const root = area.current;
    if (!root) return;
    const drags = followDrags(root, (e) => {
      const item = (e.target as Element).closest<HTMLElement>("[data-tab]");
      if (!item) return null;
      const key = item.dataset.tab as TabKey;
      let marked: HTMLElement | null = null;
      let next: TabKey[] | null = null;
      let shown: TabDrag["over"] = null;
      const mark = (el: HTMLElement | null, side = "") => {
        if (marked !== el) marked?.removeAttribute("data-insert");
        el?.setAttribute("data-insert", side);
        marked = el;
      };
      return {
        start: ({ touch }) => {
          document.documentElement.classList.add("sorting");
          item.setAttribute("data-dragged", "");
          setDrag({ key, over: null, touch });
        },
        frame: (m) => {
          const { tabs, editing } = latest.current;
          const row = root.querySelector("[data-tab-row]")!.getBoundingClientRect();
          const pool = root.querySelector("[data-tab-pool]")?.getBoundingClientRect();
          const within = (r: DOMRect, near: number) => m.x >= r.left && m.x <= r.right && m.y >= r.top - near && m.y <= r.bottom + near;
          let over: TabDrag["over"] = null;
          next = null;
          if (m.moved && pool && within(pool, 0)) {
            if (editing && tabs.includes(key) && tabs.length > 1) {
              over = "pool";
              next = tabs.filter((t) => t !== key);
            }
            mark(null);
          } else if (m.moved && within(row, NEAR)) {
            const list = root.querySelector("[role=tablist]")!;
            const edge = list.getBoundingClientRect();
            list.scrollBy(m.x < edge.left + 40 ? -8 : m.x > edge.right - 40 ? 8 : 0, 0);
            const all = [...list.querySelectorAll<HTMLElement>("[data-tab]")];
            const after = all.find((el) => {
              const r = el.getBoundingClientRect();
              return m.x < r.left + r.width / 2;
            });
            const moved = moveTab(tabs, key, after?.dataset.tab === key ? (tabs[tabs.indexOf(key) + 1] ?? null) : ((after?.dataset.tab as TabKey) ?? null));
            if (moved.join() !== tabs.join()) {
              over = "row";
              next = moved;
              if (after) mark(after, "before");
              else mark(all.at(-1)!, "after");
            } else mark(null);
          } else mark(null);
          if (over !== shown) {
            shown = over;
            setDrag({ key, over, touch: m.touch });
          }
          if (ghost.current) ghost.current.style.transform = `translate(${m.x}px, ${m.y}px)`;
        },
        end: (_, done) => {
          document.documentElement.classList.remove("sorting");
          item.removeAttribute("data-dragged");
          mark(null);
          setDrag(null);
          if (done && next) latest.current.onTabs(next);
        },
      };
    });
    return drags.stop;
  }, [area]);
  return { drag, ghost };
}
