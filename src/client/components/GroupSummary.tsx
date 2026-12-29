import { useState, type ReactNode } from "react";
import { ExternalLink, PanelRight, ShoppingCart } from "lucide-react";
import type { Game } from "../../shared/types";
import { hasExtension, startExtension } from "../lib/extension";
import { isAvailable, total } from "../lib/games";
import { startGuide } from "../lib/guideWindows";
import { recordPurchase } from "../lib/purchases";
import { percentOff } from "../../shared/money";
import { isTouchDevice, openStorePages } from "../lib/links";
import { Art, Dialog, plural } from "./ui";

/** Above this number, opening every store page asks for confirmation first. */
const MANY_TABS = 8;

interface Props {
  name: string;
  games: Game[];
  money: (amount: number) => string;
  say: (message: string) => void;
  /** Shown over the name. */
  above?: ReactNode;
  children?: ReactNode;
  /** Draws a box inside a column instead of a band across the page. */
  boxed?: boolean;
}

/** The top of a group's purchase page: artwork, total price and the buttons that lead to Steam. */
export function GroupSummary({ name, games, money, say, above, children, boxed = false }: Props) {
  const [confirming, setConfirming] = useState(false);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const buyable = games.filter((g) => isAvailable(g));
  const useExtension = async () => {
    if (!(await startExtension(name, buyable))) say("The extension did not answer. Reload this page and try again.");
  };
  const openAll = () => {
    setConfirming(false);
    const blocked = openStorePages(buyable.map((g) => g.appid));
    void recordPurchase(name, buyable);
    say(
      blocked
        ? `The browser blocked ${plural(blocked, "page")}. "Start buying" opens the games one at a time.`
        : `Opened ${plural(buyable.length, "store page")}.`,
    );
  };
  const art = games.filter((g) => g.header).slice(0, 5);

  return (
    <section className={`relative isolate overflow-hidden ${boxed ? "panel" : "border-b border-line bg-panel"}`}>
      <div aria-hidden className="absolute inset-0 -z-10 flex">
        {art.map((g) => (
          <div key={g.appid} className="h-full flex-1 -skew-x-6 scale-x-110 overflow-hidden border-r-4 border-page">
            <Art src={g.header} name="" className="size-full" />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-page via-page/85 to-page/55" />
      <div className={`flex flex-wrap items-end justify-between gap-x-12 gap-y-6 ${boxed ? "p-5 sm:p-7" : "page py-6 sm:min-h-[280px] sm:py-8"}`}>
        <div className="min-w-0 max-w-[760px]">
          {above}
          <h1 className="break-words text-[clamp(1.9rem,4.2vw,3.1rem)]">{name}</h1>
          <p className="mt-3 text-lg">
            {plural(sum.games, "game")} for <strong className="text-2xl">{money(sum.final)}</strong>
            {saved > 0 && (
              <>
                {" "}
                <s className="text-soft">
                  <span className="sr-only">Standard price </span>
                  {money(sum.regular)}
                </s>{" "}
                <span className="discount ml-1">-{percentOff(sum.regular, sum.final)}%</span> <strong className="text-good">saves {money(saved)}</strong>
              </>
            )}
          </p>
          {/* Where filters change the games, the line keeps its place so that nothing below it moves. */}
          {(sum.unpriced > 0 || above) && <p className="mt-1 min-h-6 text-soft">{sum.unpriced > 0 && `${plural(sum.unpriced, "game")} without a price not counted.`}</p>}
          {children}
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          <button className="btn btn-primary min-h-13 px-6 text-lg max-sm:w-full" disabled={buyable.length === 0} onClick={() => void startGuide(name, buyable)}>
            <ShoppingCart size={20} aria-hidden />
            Start buying
          </button>
          {hasExtension() && (
            <button className="btn min-h-13 px-6 text-lg max-sm:w-full" disabled={buyable.length === 0} onClick={() => void useExtension()}>
              <PanelRight size={20} aria-hidden />
              Buy with the extension
            </button>
          )}
          {/* Phones and tablets allow one new tab for each tap. */}
          {!isTouchDevice() && buyable.length > 1 && (
            <button className="btn min-h-13 px-6 text-lg max-sm:w-full" onClick={() => (buyable.length > MANY_TABS ? setConfirming(true) : openAll())}>
              <ExternalLink size={20} aria-hidden />
              Open all store pages
            </button>
          )}
        </div>
      </div>
      {confirming && (
        <Dialog title={`Open ${buyable.length} browser tabs?`} onClose={() => setConfirming(false)}>
          <p className="text-soft">Each game opens on Steam in its own tab, where it can be added to the cart.</p>
          <button className="btn btn-primary mt-5 w-full" onClick={openAll}>
            Open all store pages
          </button>
        </Dialog>
      )}
    </section>
  );
}
