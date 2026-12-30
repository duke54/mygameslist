import { useState } from "react";
import type { Game } from "../../shared/types";
import type { Say } from "../components/ui";
import { plural } from "../components/ui";
import { hasExtension, startExtension } from "./extension";
import { isAvailable } from "./games";
import { startGuide } from "./guideWindows";
import { isTouchDevice, openStorePages } from "./links";
import { recordPurchase } from "./purchases";

/** Above this number, opening every store page asks for confirmation first. */
const MANY_TABS = 8;

/** The ways to buy a list of games. A way that this device does not offer is null. */
export function useBuying(name: string, games: Game[], say: Say) {
  const [confirming, setConfirming] = useState(false);
  const buyable = games.filter(isAvailable);
  const openAll = () => {
    setConfirming(false);
    const blocked = openStorePages(buyable.map((g) => g.appid));
    void recordPurchase(name, buyable);
    say(blocked ? `The browser blocked ${plural(blocked, "page")}. "Start buying" opens the games one at a time.` : `Opened ${plural(buyable.length, "store page")}.`);
  };
  return {
    count: buyable.length,
    start: () => void startGuide(name, buyable),
    withExtension: hasExtension()
      ? async () => {
          if (!(await startExtension(name, buyable))) say("The extension did not answer. Reload this page and try again.");
        }
      : null,
    // Phones and tablets allow one new tab for each tap.
    openAll: !isTouchDevice() && buyable.length > 1 ? () => (buyable.length > MANY_TABS ? setConfirming(true) : openAll()) : null,
    confirming,
    confirm: openAll,
    cancel: () => setConfirming(false),
  };
}

export type Buying = ReturnType<typeof useBuying>;
