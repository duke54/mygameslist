import { useRef, useState } from "react";
import type { Game } from "../../shared/types";
import type { Say } from "../components/ui";
import { plural } from "../components/ui";
import { hasExtension, startExtension } from "./extension";
import { isAvailable } from "./games";
import { startGuide } from "./guideWindows";
import { isTouchDevice, openStorePages } from "./links";
import { recordPurchase, reportAdded } from "./purchases";

/** Above this number, opening every store page asks for confirmation first. */
export const MANY_PAGES = 10;
/** One click opens at most this many. */
export const OPEN_AT_ONCE = 15;

/** Store pages that are still to be opened. */
interface Pages {
  left: Game[];
  opened: number;
  /** The browser stopped the last attempt. */
  blocked: boolean;
}

/** The ways to buy a list of games. A way that this device does not offer is null. */
export function useBuying(name: string, games: Game[], say: Say) {
  const [pages, setPages] = useState<Pages | null>(null);
  /** The purchase that belongs to the open pages. It counts only the games whose pages were opened. */
  const purchase = useRef<{ id: Promise<string | null>; appids: number[] } | null>(null);
  const buyable = games.filter(isAvailable);

  const finish = () => {
    const done = purchase.current;
    purchase.current = null;
    setPages(null);
    if (done && done.appids.length < buyable.length) void done.id.then((id) => (id ? reportAdded(id, done.appids) : undefined));
  };
  const open = ({ left, opened, blocked }: Pages, count: number) => {
    const wanted = left.slice(0, count);
    const allowed = openStorePages(wanted.map((g) => g.appid));
    if (allowed > 0) {
      purchase.current ??= { id: recordPurchase(name, buyable), appids: [] };
      purchase.current.appids.push(...wanted.slice(0, allowed).map((g) => g.appid));
    }
    const rest = left.slice(allowed);
    // One tab for each click always works, so it does not show that pop-ups are allowed.
    if (rest.length > 0) return setPages({ left: rest, opened: opened + allowed, blocked: allowed < wanted.length || (blocked && count === 1) });
    finish();
    say(`Opened ${plural(opened + allowed, "store page")}.`);
  };
  const all: Pages = { left: buyable, opened: 0, blocked: false };
  return {
    count: buyable.length,
    /** The games that the guide opens. */
    appids: buyable.map((g) => g.appid),
    start: () => void startGuide(name, buyable),
    withExtension: hasExtension()
      ? async () => {
          const answered = await startExtension(name, buyable);
          if (!answered) say("The extension did not answer. Reload this page and try again.");
          return answered;
        }
      : null,
    // Phones and tablets allow one new tab for each tap.
    openAll: !isTouchDevice() && buyable.length > 1 ? () => (buyable.length > MANY_PAGES ? setPages(all) : open(all, buyable.length)) : null,
    /** Set while a window asks how to go on. */
    pages,
    openPages: (count: number) => pages && open(pages, count),
    closePages: finish,
  };
}

export type Buying = ReturnType<typeof useBuying>;
