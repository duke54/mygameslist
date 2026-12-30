import { ExternalLink, PanelRight, ShoppingCart } from "lucide-react";
import type { Game } from "../../shared/types";
import { percentOff } from "../../shared/money";
import { total } from "../lib/games";
import { useBuying, type Buying } from "../lib/useBuying";
import { Art, Dialog, plural, type Say } from "./ui";

interface Props {
  name: string;
  games: Game[];
  money: (amount: number) => string;
  say: Say;
}

/** The top of the page behind a shared link: artwork, total price and the buttons that lead to Steam. */
export function GroupSummary({ name, games, money, say }: Props) {
  const buying = useBuying(name, games, say);
  const sum = total(games);
  const saved = sum.regular - sum.final;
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
      <div className="page flex flex-wrap items-end justify-between gap-x-12 gap-y-6 py-6 sm:min-h-[280px] sm:py-8">
        <div className="min-w-0 max-w-[760px]">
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
          {sum.unpriced > 0 && <p className="mt-1 text-soft">{plural(sum.unpriced, "game")} without a price not counted.</p>}
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          <button className="btn btn-primary min-h-13 px-6 text-lg max-sm:w-full" disabled={buying.count === 0} onClick={buying.start}>
            <ShoppingCart size={20} aria-hidden />
            Start buying
          </button>
          {buying.withExtension && (
            <button className="btn min-h-13 px-6 text-lg max-sm:w-full" disabled={buying.count === 0} onClick={buying.withExtension}>
              <PanelRight size={20} aria-hidden />
              Buy with the extension
            </button>
          )}
          {buying.openAll && (
            <button className="btn min-h-13 px-6 text-lg max-sm:w-full" onClick={buying.openAll}>
              <ExternalLink size={20} aria-hidden />
              Open all store pages
            </button>
          )}
        </div>
      </div>
      <ConfirmTabs buying={buying} />
    </section>
  );
}

/** Asks before a click that opens many tabs. */
export function ConfirmTabs({ buying }: { buying: Buying }) {
  if (!buying.confirming) return null;
  return (
    <Dialog title={`Open ${buying.count} browser tabs?`} onClose={buying.cancel}>
      <p className="text-soft">Each game opens on Steam in its own tab, where it can be added to the cart.</p>
      <button className="btn btn-primary mt-5 w-full" onClick={buying.confirm}>
        Open all store pages
      </button>
    </Dialog>
  );
}
