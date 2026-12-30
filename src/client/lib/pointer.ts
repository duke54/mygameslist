/** One press of the mouse or a finger, from the moment it starts to move something. */
export interface Motion {
  touch: boolean;
  /** False until the pointer has left the place where it went down. */
  moved: boolean;
  /** Position inside the window, now and at the start. */
  x: number;
  y: number;
  startX: number;
  startY: number;
}

export interface Handlers {
  start: (m: Motion) => void;
  /** Runs before each frame. `under` is the element below the pointer. */
  frame: (m: Motion, under: Element | null) => void;
  /** `done` is false when the movement was called off, such as with Escape. */
  end: (m: Motion, done: boolean) => void;
}

/** Clicks before this time belong to a finished drag. */
let ignoreClicks = 0;
/** True for the click that a browser reports when a drag ends. */
export const endsDrag = () => performance.now() < ignoreClicks;

const SLOP = 5;
const TOUCH_SLOP = 10;
const HOLD_MS = 400;

/**
 * Follows drags that start inside an area. A mouse starts one by moving, a finger by a long press,
 * so that a short swipe still scrolls the page. `pick` decides what a press would drag, if anything.
 */
export function followDrags(area: HTMLElement, pick: (e: PointerEvent) => Handlers | null): { active: () => boolean; stop: () => void } {
  let press: (Motion & { pointer: number; handlers: Handlers; started: boolean }) | null = null;
  let timer = 0;
  let frame = 0;

  const step = () => {
    if (!press) return;
    press.handlers.frame(press, document.elementFromPoint(press.x, press.y));
    frame = requestAnimationFrame(step);
  };
  const begin = () => {
    if (!press) return;
    press.started = true;
    document.documentElement.classList.add("dragging");
    press.handlers.start(press);
    frame = requestAnimationFrame(step);
  };
  const end = (done: boolean) => {
    const p = press;
    if (!p) return;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    // The last movement may be newer than the last frame.
    if (p.started && done) p.handlers.frame(p, document.elementFromPoint(p.x, p.y));
    press = null;
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", cancel);
    removeEventListener("blur", cancel);
    removeEventListener("selectstart", prevent);
    if (!p.started) return;
    ignoreClicks = performance.now() + 100;
    document.documentElement.classList.remove("dragging");
    p.handlers.end(p, done);
  };
  const cancel = () => end(false);
  const prevent = (e: Event) => e.preventDefault();
  const move = (e: PointerEvent) => {
    if (e.pointerId !== press?.pointer) return;
    press.x = e.clientX;
    press.y = e.clientY;
    if (Math.hypot(press.x - press.startX, press.y - press.startY) <= (press.touch ? TOUCH_SLOP : SLOP)) return;
    press.moved = true;
    if (press.started) return;
    if (press.touch) end(false); // The finger scrolls the page.
    else begin();
  };
  const up = (e: PointerEvent) => e.pointerId === press?.pointer && end(true);

  const down = (e: PointerEvent) => {
    if (press) return end(false); // A second finger.
    const handlers = e.isPrimary && e.button === 0 ? pick(e) : null;
    if (!handlers) return;
    const { clientX: x, clientY: y } = e;
    press = { pointer: e.pointerId, handlers, started: false, touch: e.pointerType === "touch", moved: false, x, y, startX: x, startY: y };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    addEventListener("blur", cancel);
    addEventListener("selectstart", prevent);
    if (press.touch) {
      timer = window.setTimeout(() => {
        navigator.vibrate?.(15);
        begin();
      }, HOLD_MS);
    }
  };
  const click = (e: MouseEvent) => {
    if (!endsDrag()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !press) return;
    e.preventDefault();
    end(false);
  };
  // Without these, a phone would scroll or open a menu instead of dragging.
  const touchMove = (e: TouchEvent) => press?.started && e.cancelable && e.preventDefault();
  const menu = (e: Event) => press?.touch && e.preventDefault();
  const nativeDrag = (e: Event) => !(e.target instanceof Element && e.target.closest("input, textarea")) && e.preventDefault();

  area.addEventListener("pointerdown", down);
  area.addEventListener("click", click, true);
  area.addEventListener("touchmove", touchMove, { passive: false });
  area.addEventListener("contextmenu", menu);
  area.addEventListener("dragstart", nativeDrag);
  addEventListener("keydown", key, true);
  return {
    active: () => press !== null,
    stop: () => {
      end(false);
      area.removeEventListener("pointerdown", down);
      area.removeEventListener("click", click, true);
      area.removeEventListener("touchmove", touchMove);
      area.removeEventListener("contextmenu", menu);
      area.removeEventListener("dragstart", nativeDrag);
      removeEventListener("keydown", key, true);
    },
  };
}
