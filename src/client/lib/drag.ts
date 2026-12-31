import { useEffect, useRef, useState, type RefObject } from "react";
import { followDrags, type Handlers, type Motion } from "./pointer";

/**
 * Desktop-style selecting and dragging for a list of games.
 *
 * Markup that takes part:
 *   data-game="<appid>"   a game in the list. It can be selected and dragged.
 *   data-held="<appid>"   a game in the tray. It can be dragged. data-from names its place there: the ID of an intention, or "collection".
 *                         Unless it is selected, only its artwork and its name drag it. Its other parts start
 *                         a selection box, as the space around the games does. With Shift or Ctrl every part does.
 *   data-tag="<label>"    a tag, which can be dragged onto a game.
 *   data-tile="<id>"      a group, which a selection box can select. In the column of groups its name and its icon,
 *                         marked data-grip, drag it, and its other parts start a box.
 *   data-rail             the column of groups.
 *   data-drop="<key>"     a place that accepts games. data-name is its name, data-says replaces "Move to" and the name.
 *   data-scroll           an area with its own scroll bar that follows the pointer during a drag.
 *   data-top              a part that stays at the top of the window while the list scrolls below it.
 *   data-bottom           a part that stays at the bottom of the window in the same way.
 *   data-still            a part that leaves the pointer alone, such as buttons and filters. A selection box can
 *                         start on the empty space of one that is also marked data-blank.
 */
interface Options {
  selected: ReadonlySet<number>;
  onSelect: (selected: ReadonlySet<number>) => void;
  /** True when dropping these games on this place would change something. */
  canDrop: (appids: number[], key: string, from: string | null) => boolean;
  /** `from` is the place in the tray that the game came from, or null for the list. */
  onDrop: (appids: number[], key: string, from: string | null) => void;
  /** True when some of these games do not have the tag yet. */
  canTag: (label: string, appids: number[]) => boolean;
  onTag: (label: string, appids: number[]) => void;
  groups: GroupMarks;
}

/** The selected groups. */
interface GroupMarks {
  ids: ReadonlySet<string>;
  set: (ids: ReadonlySet<string>) => void;
}

export interface Drag {
  appids: number[];
  /** Set while a tag is dragged. Then `appids` are the games below the pointer. */
  tag?: string;
  /** What letting go would do, or null where nothing would happen. */
  over: string | null;
  touch: boolean;
}

/** Distance from the edge of the window at which scrolling starts, and its greatest speed in pixels per frame. */
const EDGE = 70;
const SPEED = 18;
const HEADER = 48;
/** How far outside the list of groups a dragged group can still be dropped. */
const NEAR = 60;
const STILL = "input, select, textarea, label, nav, dialog, [data-still]";

/** True on the empty space of a part marked data-blank: not on a control, and not on text that could be copied. */
const isBlank = (el: Element) => el.closest("[data-blank]") !== null && !el.closest("a, button, input, select, label, nav, dialog, p, h1, h2, dl, ul") && ![...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());

/** How far to scroll when the pointer is near the start or the end of an area. */
function pull(at: number, start: number, end: number, edge = EDGE) {
  const near = Math.min(edge, (end - start) / 4);
  if (at < start + near) return -SPEED * Math.min(1, (start + near - at) / near);
  if (at > end - near) return SPEED * Math.min(1, (at - end + near) / near);
  return 0;
}

/** Scrolls the list, or a small list under the pointer, when the pointer is near an edge. */
function scroll(m: Motion, under: Element | null, area: Element, box: boolean) {
  if (!box) {
    const inner = under?.closest("[data-scroll]");
    if (inner) {
      const edge = inner.getBoundingClientRect();
      inner.scrollBy(pull(m.x, edge.left, edge.right), pull(m.y, edge.top, edge.bottom));
    }
    // The list stays where it is while the pointer is over a folder or the tray.
    if (inner || under?.closest('nav, [data-bottom], [data-drop]:not([data-drop="list"])')) return;
  }
  const top = area.querySelector("[data-top]")?.getBoundingClientRect();
  const bottom = area.querySelector("[data-bottom]")?.getBoundingClientRect();
  window.scrollBy(0, pull(m.y, top && top.top <= HEADER + 1 ? top.bottom : HEADER, bottom?.height ? Math.min(bottom.top, innerHeight) : innerHeight));
}

type Box = RefObject<HTMLDivElement | null>;

/** Draws the box between two points of the window, and tells whether it touches an element. */
function stretch(box: Box, x: number, y: number, m: Motion) {
  const [left, right] = [Math.min(x, m.x), Math.max(x, m.x)];
  const [top, bottom] = [Math.min(y, m.y), Math.max(y, m.y)];
  if (box.current) Object.assign(box.current.style, { display: "block", left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
  return (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.left < right && r.right > left && r.top < bottom && r.bottom > top;
  };
}

/** The page looks different while a box is drawn, because nothing can be dropped then. */
function boxing(on: boolean, box: Box) {
  document.documentElement.classList.toggle("boxing", on);
  if (!on && box.current) box.current.style.display = "none";
}

const same = <T,>(a: ReadonlySet<T>, b: ReadonlySet<T>) => a.size === b.size && [...a].every((id) => b.has(id));
const tileOf = (el: HTMLElement) => el.dataset.tile!;

/** A box over the groups of an area with its own scroll bar. It starts at a place of its content, not of the window. */
function boxInPane(pane: Element, box: Box, marks: () => GroupMarks): Handlers {
  const before = marks().ids;
  let startX = 0;
  let startY = 0;
  const select = (next: ReadonlySet<string>) => !same(next, marks().ids) && marks().set(next);
  return {
    start: (m) => {
      boxing(true, box);
      const r = pane.getBoundingClientRect();
      startX = m.startX - r.left + pane.scrollLeft;
      startY = m.startY - r.top + pane.scrollTop;
    },
    frame: (m) => {
      const r = pane.getBoundingClientRect();
      pane.scrollBy(pull(m.x, r.left, r.right, 24), pull(m.y, r.top, r.bottom, 24));
      const touches = stretch(box, startX + r.left - pane.scrollLeft, startY + r.top - pane.scrollTop, m);
      select(new Set([...before, ...[...pane.querySelectorAll<HTMLElement>("[data-tile]")].filter(touches).map(tileOf)]));
    },
    end: (_, done) => {
      boxing(false, box);
      if (!done) select(before);
    },
  };
}

/** True for a press in the column of groups, or on the empty page around it. */
function inRail(e: PointerEvent, root: Element): boolean {
  const target = e.target as Element;
  const rail = root.querySelector("[data-rail]");
  if (!rail || rail.contains(target)) return rail !== null;
  return target.contains(rail) && matchMedia("(width >= 64rem)").matches && e.clientX < rail.getBoundingClientRect().right;
}

/** In the column of groups, a press draws a box or drags a group. This decides which. */
export function drawsGroupBox(e: PointerEvent): boolean {
  const target = e.target as Element;
  if (e.pointerType === "touch") return false;
  // The scroll bar of the column.
  if (target.matches("[data-scroll]") && (e.offsetX >= target.clientWidth || e.offsetY >= target.clientHeight)) return false;
  const tile = target.closest("[data-tile]");
  if (e.shiftKey || e.ctrlKey || e.metaKey) return true;
  if (!tile) return !target.closest("[data-sort]");
  if (tile.hasAttribute("data-marked")) return false;
  return target.closest("[data-selecting]") !== null || !target.closest("[data-grip]");
}

/** Selects groups in their column with a box. */
export function useGroupBox(area: RefObject<HTMLElement | null>, marks: GroupMarks) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(marks);
  useEffect(() => {
    latest.current = marks;
  });
  useEffect(() => {
    const root = area.current;
    if (!root) return;
    const drags = followDrags(root, (e) => {
      const pane = inRail(e, root) && drawsGroupBox(e) && root.querySelector("[data-rail] [data-scroll]");
      return pane ? boxInPane(pane, box, () => latest.current) : null;
    });
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.("input:not([type=checkbox]), select, textarea");
      if (e.key === "Escape" && !e.defaultPrevented && !typing && latest.current.ids.size > 0 && !document.querySelector("dialog[open]")) latest.current.set(new Set());
    };
    addEventListener("keydown", key);
    return () => {
      drags.stop();
      removeEventListener("keydown", key);
    };
  }, [area]);
  return box;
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
      const from = item.getAttribute("data-from");
      const { selected } = latest.current;
      const appids = !held && selected.has(appid) ? [...selected] : [appid];
      const linger = lingering();
      let target: HTMLElement | null = null;
      return {
        start: ({ touch }) => {
          const dragged = new Set(appids);
          for (const el of held ? [item] : items()) if (dragged.has(idOf(el))) el.setAttribute("data-dragged", "");
          setDrag({ appids, over: null, touch });
        },
        frame: (m, under) => {
          if (m.moved) scroll(m, under, root, false);
          linger(under);
          const place = under?.closest<HTMLElement>("[data-drop]") ?? null;
          const next = place && latest.current.canDrop(appids, place.dataset.drop!, from) ? place : null;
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
          if (done && target) latest.current.onDrop(appids, target.dataset.drop!, from);
          // A long press without a movement selects, as it does in phone apps.
          else if (done && m.touch && !m.moved && !held) toggle(appid);
        },
      };
    };

    /** A tag that is dropped on a selected game goes to every selected one. */
    const dragTag = (label: string): Handlers => {
      let target: HTMLElement | null = null;
      let appids: number[] = [];
      return {
        start: ({ touch }) => {
          document.documentElement.classList.add("tagging");
          setDrag({ appids: [], tag: label, over: null, touch });
        },
        frame: (m, under) => {
          if (m.moved) scroll(m, under, root, false);
          const place = under?.closest<HTMLElement>("[data-game], [data-held]") ?? null;
          if (place !== target) {
            for (const el of root.querySelectorAll("[data-tagged]")) el.removeAttribute("data-tagged");
            target = place;
            const { selected, canTag } = latest.current;
            appids = place ? (selected.has(idOf(place)) && place.hasAttribute("data-game") ? [...selected] : [idOf(place)]) : [];
            const change = appids.length > 0 && canTag(label, appids);
            if (change) for (const el of root.querySelectorAll("[data-game], [data-held]")) if (appids.includes(idOf(el))) el.setAttribute("data-tagged", "");
            const what = appids.length === 1 ? "this game" : `${appids.length} selected games`;
            setDrag({ appids, tag: label, touch: m.touch, over: change ? `Tag ${what}` : place ? "Has this tag already" : null });
          }
          if (ghost.current) ghost.current.style.transform = `translate(${m.x}px, ${m.y}px)`;
        },
        end: (_, done) => {
          document.documentElement.classList.remove("tagging");
          for (const el of root.querySelectorAll("[data-tagged]")) el.removeAttribute("data-tagged");
          setDrag(null);
          if (done && appids.length > 0 && latest.current.canTag(label, appids)) latest.current.onTag(label, appids);
        },
      };
    };

    /**
     * Selects games, or groups if the box touches only those. Both have different actions, so they are never
     * selected together. One that starts on a group selects groups only.
     */
    const drawBox = (onlyGroups = false): Handlers => {
      const before = latest.current.selected;
      const groupsBefore = latest.current.groups.ids;
      const mark = (next: ReadonlySet<string>) => !same(next, latest.current.groups.ids) && latest.current.groups.set(next);
      // The start stays at its place in the page while the page scrolls.
      let pageX = 0;
      let pageY = 0;
      return {
        start: (m) => {
          boxing(true, box);
          pageX = m.startX + scrollX;
          pageY = m.startY + scrollY;
        },
        frame: (m, under) => {
          scroll(m, under, root, true);
          const touches = stretch(box, pageX - scrollX, pageY - scrollY, m);
          const games = onlyGroups ? [] : items().filter(touches).map(idOf);
          const tiles = games.length ? [] : [...root.querySelectorAll<HTMLElement>("[data-tile]")].filter((el) => !el.closest("[data-rail]") && touches(el)).map(tileOf);
          if (tiles.length) return mark(new Set([...groupsBefore, ...tiles]));
          mark(games.length ? new Set() : groupsBefore);
          select(new Set([...before, ...games]));
        },
        end: (_, done) => {
          boxing(false, box);
          if (done) return;
          mark(groupsBefore);
          select(before);
        },
      };
    };

    const drags = followDrags(root, (e) => {
      const target = e.target as Element;
      if (inRail(e, root)) return null;
      const held = target.closest("[data-held]");
      if (held && !target.closest("[data-remove]")) return dragGames(held);
      const tag = target.closest<HTMLElement>("[data-tag]");
      if (tag) return dragTag(tag.dataset.tag!);
      const touch = e.pointerType === "touch";
      const tile = target.closest("[data-tile]");
      const pane = target.closest("[data-scroll]");
      if (!touch && pane?.querySelector("[data-tile]") && (tile || isBlank(target))) return boxInPane(pane, box, () => latest.current.groups);
      if (tile) return touch ? null : drawBox(true);
      if (target.closest(STILL) && (touch || !isBlank(target))) return null;
      const item = target.closest("[data-game]");
      if (!item) return touch || target.closest("a, button") ? null : drawBox();
      if (!touch && (e.shiftKey || e.ctrlKey || e.metaKey)) return drawBox();
      return touch || latest.current.selected.has(idOf(item)) || target.closest("h3 button, [data-art]") ? dragGames(item) : drawBox();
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

/** Where a dragged group goes: next to another one, into it, or behind all others when `target` is null. */
export interface Place {
  target: string | null;
  side: "before" | "after" | "into";
}

interface OrderOptions {
  /** False where the place would change nothing or is not allowed. */
  canPlace: (id: string, place: Place) => boolean;
  onPlace: (id: string, place: Place) => void;
  /** Everything that moves with this one. */
  together?: (id: string) => string[];
  /** True for a press that does something else. */
  skip?: (e: PointerEvent) => boolean;
}

/** How long a drag rests on a folded group before it opens, in milliseconds. */
const LINGER_MS = 700;

/** Opens folded groups under a resting drag. They are marked data-folded, and the list hears a "linger" event from them. */
function lingering() {
  let on: Element | null = null;
  let since = 0;
  return (under: Element | null) => {
    const folded = under?.closest("[data-folded]") ?? null;
    if (folded !== on) {
      on = folded;
      since = performance.now();
    } else if (on && performance.now() - since > LINGER_MS) {
      on.dispatchEvent(new CustomEvent("linger", { bubbles: true, detail: on.getAttribute("data-folded") }));
      since = Infinity;
    }
  };
}

/**
 * Lets the elements marked data-sort="<id>" inside an area be dragged into another order, within lists of the
 * same data-list. Those with data-nests also take others in, when they are dropped on their middle.
 */
export function useReorder(area: RefObject<HTMLElement | null>, options: OrderOptions) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const root = area.current;
    if (!root) return;
    const drags = followDrags(root, (e) => {
      const item = (e.target as Element).closest<HTMLElement>("[data-sort]");
      if (!item || latest.current.skip?.(e)) return null;
      const id = item.dataset.sort!;
      const linger = lingering();
      let marked: HTMLElement | null = null;
      let place: Place | null = null;
      const mark = (el: HTMLElement | null, next: Place | null) => {
        if (marked !== el) marked?.removeAttribute("data-insert");
        if (el && next) el.setAttribute("data-insert", next.side);
        marked = el;
        place = next;
      };
      return {
        start: () => {
          document.documentElement.classList.add("sorting");
          const all = latest.current.together?.(id) ?? [id];
          for (const el of root.querySelectorAll<HTMLElement>("[data-sort]")) if (all.includes(el.dataset.sort!)) el.setAttribute("data-dragged", "");
        },
        frame: (m, under) => {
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
          if (!m.moved || outside) return mark(null, null);
          linger(under);
          const at = row ? m.x : m.y;
          const ends = rects.map((r) => (row ? [r.left, r.right] : [r.top, r.bottom]) as [number, number]);
          const index = ends.findIndex(([, end]) => at < end);
          const el = all[index < 0 ? all.length - 1 : index]!;
          let next: Place;
          if (index < 0) next = { target: null, side: "after" };
          else {
            const [start, end] = ends[index]!;
            const part = (at - start) / (end - start);
            const nests = el.hasAttribute("data-nests");
            next = { target: el.dataset.sort!, side: part < (nests ? 0.27 : 0.5) ? "before" : nests && part <= 0.73 ? "into" : "after" };
          }
          if (latest.current.canPlace(id, next)) mark(el, next);
          else mark(null, null);
        },
        end: (_, done) => {
          document.documentElement.classList.remove("sorting");
          for (const el of root.querySelectorAll("[data-dragged]")) el.removeAttribute("data-dragged");
          const last = place;
          mark(null, null);
          if (done && last) latest.current.onPlace(id, last);
        },
      };
    });
    return drags.stop;
  }, [area]);
}
