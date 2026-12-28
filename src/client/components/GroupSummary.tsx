import { useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { Game } from "../../shared/types";
import { total } from "../lib/games";
import { openStorePages } from "../lib/links";
import { Art, Dialog, plural } from "./ui";

/** Above this number, opening every store page asks for confirmation first. */
const MANY_TABS = 8;

interface Props {
  name: string;
  games: Game[];
  money: (amount: number) => string;
  say: (message: string) => void;
  children?: ReactNode;
}

/** The top of a group's purchase page: artwork, total price and the button that opens every store page. */
export function GroupSummary({ name, games, money, say, children }: Props) {
  const [confirming, setConfirming] = useState(false);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const buyable = games.filter((g) => g.price || g.isFree);
  const open = () => {
    const blocked = openStorePages(buyable.map((g) => g.appid));
    say(
      blocked
        ? `The browser blocked ${plural(blocked, "page")}. Allow pop-ups for this site, then try again.`
        : `Opened ${plural(buyable.length, "store page")}.`,
    );
  };
  const art = games.filter((g) => g.header).slice(0, 5);

  return (
    <section className="relative isolate overflow-hidden border-b border-line bg-panel">
      <div aria-hidden className="absolute inset-0 -z-10 flex">
        {art.map((g) => (
          <div key={g.appid} className="h-full flex-1 -skew-x-6 scale-x-110 overflow-hidden border-r-4 border-page">
            <Art src={g.header} name="" className="size-full" />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-page via-page/85 to-page/55" />
      <div className="page flex min-h-[280px] flex-wrap items-end justify-between gap-x-12 gap-y-6 py-8">
        <div className="min-w-0 max-w-[760px]">
          <h1 className="break-words text-[clamp(1.9rem,4.2vw,3.1rem)]">{name}</h1>
          <p className="mt-3 text-lg">
            {plural(sum.games, "game")} for <strong className="text-2xl">{money(sum.final)}</strong>
            {saved > 0 && (
              <>
                {" "}
                <span className="discount ml-1">-{Math.round((saved / sum.regular) * 100)}%</span> saves {money(saved)}
              </>
            )}
          </p>
          {sum.unpriced > 0 && <p className="mt-1 text-soft">{plural(sum.unpriced, "game")} without a price not counted.</p>}
          {children}
        </div>
        <button className="btn btn-primary min-h-13 px-6 text-lg" disabled={buyable.length === 0} onClick={() => (buyable.length > MANY_TABS ? setConfirming(true) : open())}>
          <ExternalLink size={20} aria-hidden />
          Open all store pages
        </button>
      </div>
      {confirming && (
        <Dialog title={`Open ${buyable.length} browser tabs?`} onClose={() => setConfirming(false)}>
          <p className="text-soft">Each game opens on Steam in its own tab, where it can be added to the cart.</p>
          <button
            className="btn btn-primary mt-5 w-full"
            onClick={() => {
              setConfirming(false);
              open();
            }}
          >
            Open all store pages
          </button>
        </Dialog>
      )}
    </section>
  );
}
