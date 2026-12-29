import { useEffect, useRef, useState, type RefObject } from "react";
import { followDrags, type Handlers, type Motion } from "./pointer";

/**
 * Desktop-style selecting and dragging for a list of games.
 *
 * Markup that takes part:
 *   data-game="<appid>"   a game in the list. It can be selected and dragged.
 *   data-held="<appid>"   a game in the collection. It can be dragged.
 *   data-loose            a list whose games touch each other. There, only the artwork and the name of a game
 *                         that is not selected drag it, and its blank parts start a selection box.
 *   data-drop="<key>"     a place that accepts games. data-name is its name, data-says replaces "Move to" and the name.
 *   data-scroll           an area with its own scroll bar that follows the pointer during a drag.
 *   data-top              a part that stays at the top of the window while the list scrolls below it.
 *   data-still            a part that leaves the pointer alone, such as buttons and filters.
 */
interface Options {
  selected: ReadonlySet<number>;
  onSelect: (selected: ReadonlySet<number>) => void;
  /** True when dropping these games on this place would change something. */
  canDrop: (appids: number[], key: string) => boolean;
  /** `held` tells that the game came from the collection. */
  onDrop: (appids: number[], key: string, held: boolean) => void;
}

export interface Drag {
  appids: number[];
  /** What letting go would do, or null where nothing would happen. */
  over: string | null;
  touch: boolean;
}

/** Distance from the edge of the window at which scrolling starts, and its greatest speed in pixels per frame. */
const EDGE = 70;
const SPEED = 18;
const HEADER = 64;
/** How far outside the list of groups a dragged group can still be dropped. */
const NEAR = 60;
const STILL = "input, select, textarea, label, nav, dialog, [data-still]";

/** Scrolls the list, or a small list under the pointer, when the pointer is near an edge. */
function scroll(m: Motion, under: Element | null, area: Element, box: boolean) {
  const pull = (at: number, start: number, end: number) => {
    const near = Math.min(EDGE, (end - start) / 4);
    if (at < start + near) return -SPEED * Math.min(1, (start + near - at) / near);
    if (at > end - near) return SPEED * Math.min(1, (at - end + near) / near);
    return 0;
  };
  if (!box) {
    const inner = under?.closest("[data-scroll]");
    if (inner) {
      const edge = inner.getBoundingClientRect();
      inner.scrollBy(pull(m.x, edge.left, edge.right), pull(m.y, edge.top, edge.bottom));
    }
    // The list stays where it is while the pointer is over a folder or the collection.
    if (inner || under?.closest('nav, [data-drop]:not([data-drop="list"])')) return;
  }
  const top = area.querySelector("[data-top]")?.getBoundingClientRect();
  window.scrollBy(0, pull(m.y, top && top.top <= HEADER + 1 ? top.bottom : HEADER, innerHeight));
}

export function useDrag(area: RefObject<HTMLElement | null>, options: Options) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const root = area.current;
    if (!root) return;
    /** The game that a Shift-click extends the selection from. */
    let anchor: number | null = null;

    const items = () => [...root.querySelectorAll<HTMLElement>("[data-game]")];
    const idOf = (el: Element) => Number(el.getAttribute("data-game") ?? el.getAttribute("data-held"));
    const select = (next: ReadonlySet<number>) => {
      const now = latest.current.selected;
      if (next.size !== now.size || [...next].some((id) => !now.has(id))) latest.current.onSelect(next);
    };
    const toggle = (appid: number) => {
      const next = new Set(latest.current.selected);
      if (!next.delete(appid)) next.add(appid);
      anchor = appid;
      select(next);
    };
    const selectRange = (appid: number) => {
      const ids = items().map(idOf);
      const from = anchor === null ? -1 : ids.indexOf(anchor);
      const to = ids.indexOf(appid);
      if (from < 0) anchor = appid;
      const range = from < 0 ? [appid] : ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      select(new Set([...latest.current.selected, ...range]));
    };

    const dragGames = (item: Element): Handlers => {
      const appid = idOf(item);
      const held = item.hasAttribute("data-held");
      const { selected } = latest.current;
      const appids = !held && selected.has(appid) ? [...selected] : [appid];
      let target: HTMLElement | null = null;
      return {
        start: ({ touch }) => {
          const dragged = new Set(appids);
          for (const el of held ? [item] : items()) if (dragged.has(idOf(el))) el.setAttribute("data-dragged", "");
          setDrag({ appids, over: null, touch });
        },
        frame: (m, under) => {
          if (m.moved) scroll(m, under, root, false);
          const place = under?.closest<HTMLElement>("[data-drop]") ?? null;
          const next = place && latest.current.canDrop(appids, place.dataset.drop!) ? place : null;
          if (next !== target) {
            target?.removeAttribute("data-over");
            next?.setAttribute("data-over", "");
            target = next;
            setDrag({ appids, touch: m.touch, over: next ? (next.dataset.says ?? `Move to ${next.dataset.name}`) : null });
          }
          if (ghost.current) ghost.current.style.transform = `translate(${m.x}px, ${m.y}px)`;
        },
        end: (m, done) => {
          for (const el of root.querySelectorAll("[data-dragged]")) el.removeAttribute("data-dragged");
          target?.removeAttribute("data-over");
          setDrag(null);
          if (done && target) latest.current.onDrop(appids, target.dataset.drop!, held);
          // A long press without a movement selects, as it does in phone apps.
          else if (done && m.touch && !m.moved && !held) toggle(appid);
        },
      };
    };

    const drawBox = (): Handlers => {
      const before = latest.current.selected;
      // The start stays at its place in the page while the page scrolls.
      let pageX = 0;
      let pageY = 0;
      return {
        start: (m) => {
          pageX = m.startX + scrollX;
          pageY = m.startY + scrollY;
        },
        frame: (m, under) => {
          scroll(m, under, root, true);
          const x = pageX - scrollX;
          const y = pageY - scrollY;
          const [left, right] = [Math.min(x, m.x), Math.max(x, m.x)];
          const [top, bottom] = [Math.min(y, m.y), Math.max(y, m.y)];
          if (box.current) Object.assign(box.current.style, { display: "block", left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
          const next = new Set(before);
          for (const el of items()) {
            const r = el.getBoundingClientRect();
            if (r.left < right && r.right > left && r.top < bottom && r.bottom > top) next.add(idOf(el));
          }
          select(next);
        },
        end: (_, done) => {
          if (box.current) box.current.style.display = "none";
          if (!done) select(before);
        },
      };
    };

    const drags = followDrags(root, (e) => {
      const target = e.target as Element;
      const held = target.closest("[data-held]");
      if (held && !target.closest("[data-remove]")) return dragGames(held);
      if (target.closest(STILL)) return null;
      const item = target.closest("[data-game]");
      if (!item) return e.pointerType === "touch" || target.closest("a, button") ? null : drawBox();
      const grip = e.pointerType === "touch" || latest.current.selected.has(idOf(item)) || !item.closest("[data-loose]") || target.closest("h3, [data-art]");
      return grip ? dragGames(item) : drawBox();
    });

    const click = (e: MouseEvent) => {
      const target = e.target as Element;
      const item = target.closest("[data-game]");
      if (item && target.closest("label, input")) {
        if (!e.shiftKey) {
          anchor = idOf(item);
          return;
        }
        e.preventDefault();
        // The browser puts a stopped check box back after the click, so the change waits for that.
        setTimeout(() => selectRange(idOf(item)));
        return;
      }
      // The title and the buttons keep their own purpose. Everything else on a game selects it.
      if (target.closest(STILL) || target.closest("a, button")) return;
      if (!item) {
        if ((e as PointerEvent).pointerType !== "touch") select(new Set());
      } else if (e.shiftKey) selectRange(idOf(item));
      else toggle(idOf(item));
    };

    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.("input:not([type=checkbox]), select, textarea");
      if (e.defaultPrevented || typing || drags.active() || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") select(new Set());
      else if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        select(new Set([...latest.current.selected, ...items().map(idOf)]));
      }
    };

    root.addEventListener("click", click, true);
    addEventListener("keydown", key);
    return () => {
      drags.stop();
      root.removeEventListener("click", click, true);
      removeEventListener("keydown", key);
    };
  }, [area]);

  return { drag, ghost, box };
}

/** Lets the elements marked data-sort="<id>" inside an area be dragged into another order. */
export function useReorder(area: RefObject<HTMLElement | null>, onOrder: (id: string, before: string | null) => void) {
  const latest = useRef(onOrder);
  useEffect(() => {
    latest.current = onOrder;
  });
  useEffect(() => {
    const root = area.current;
    if (!root) return;
    const drags = followDrags(root, (e) => {
      const item = (e.target as Element).closest<HTMLElement>("[data-sort]");
      if (!item) return null;
      const id = item.dataset.sort!;
      let line: HTMLElement | null = null;
      /** The group that the dragged one goes in front of, null for the end, or undefined while nothing changes. */
      let before: string | null | undefined;
      const mark = (el: HTMLElement | null, side: string) => {
        if (line !== el) line?.removeAttribute("data-insert");
        el?.setAttribute("data-insert", side);
        line = el;
      };
      return {
        start: () => {
          document.documentElement.classList.add("sorting");
          item.setAttribute("data-dragged", "");
        },
        frame: (m) => {
          const list = item.closest<HTMLElement>("[data-scroll]");
          const all = [...root.querySelectorAll<HTMLElement>("[data-sort]")].filter((el) => el.dataset.list === item.dataset.list);
          const rects = all.map((el) => el.getBoundingClientRect());
          // The list is a column on wide screens and a row on small ones.
          const row = rects.length > 1 && rects[1]!.top === rects[0]!.top;
          if (list) {
            const edge = list.getBoundingClientRect();
            const [at, from, to] = row ? [m.x, edge.left, edge.right] : [m.y, edge.top, edge.bottom];
            const pull = at < from + 40 ? -8 : at > to - 40 ? 8 : 0;
            list.scrollBy(row ? pull : 0, row ? 0 : pull);
          }
          // A pointer that has left the list by more than a little changes nothing.
          const near = root.getBoundingClientRect();
          const outside = m.x < near.left - NEAR || m.x > near.right + NEAR || m.y < near.top - NEAR || m.y > near.bottom + NEAR;
          if (!m.moved || outside) {
            before = undefined;
            return mark(null, "");
          }
          const next = rects.findIndex((r) => (row ? m.x < r.left + r.width / 2 : m.y < r.top + r.height / 2));
          before = next < 0 ? null : all[next]!.dataset.sort!;
          const own = all.indexOf(item);
          if (next === own || next === own + 1 || (next < 0 && own === all.length - 1)) {
            before = undefined;
            return mark(null, "");
          }
          if (next < 0) mark(all.at(-1)!, "after");
          else mark(all[next]!, "before");
        },
        end: (_, done) => {
          document.documentElement.classList.remove("sorting");
          item.removeAttribute("data-dragged");
          mark(null, "");
          if (done && before !== undefined) latest.current(id, before);
        },
      };
    });
    return drags.stop;
  }, [area]);
}
