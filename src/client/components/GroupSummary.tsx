import { ExternalLink, PanelRight, Gamepad2 } from "lucide-react";
import type { Game } from "../../shared/types";
import { percentOff } from "../../shared/money";
import { formatDate } from "../lib/dates";
import { total } from "../lib/games";
import { useBuying } from "../lib/useBuying";
import { OpenPages } from "./OpenPages";
import { getText, plural, type Say } from "./ui";
import { Discount } from "./PriceTag";

interface Props {
  name: string;
  games: Game[];
  money: (amount: number) => string;
  say: Say;
}

/** What a visitor learns first behind a shared link: the name, one large sum, and one button that leads on. */
export function GroupSummary({ name, games, money, say }: Props) {
  const buying = useBuying(name, games, say);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const ends = Math.min(...games.flatMap((g) => g.price?.discountEnds ?? []));
  return (
    <section aria-label={name} className="panel flex flex-col items-start rounded-[calc(var(--radius-card)*1.6)] px-5 py-6 sm:px-10 sm:py-11 lg:sticky lg:top-[calc(var(--bar)+2rem)]">
      <h1 className="text-2xl break-words sm:text-3xl">{name}</h1>
      <p className="mt-4 -ml-0.5 font-display text-[clamp(3.4rem,17vw,4.6rem)] leading-none font-(weight:--weight-display) tracking-tight lg:text-[clamp(3.4rem,6.4vw,6.8rem)]">
        <span className="sr-only">All games together: </span>
        {money(sum.final)}
      </p>
      {saved > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg">
          <Discount percent={percentOff(sum.regular, sum.final)} />
          <strong className="text-good">Saves {money(saved)}</strong>
          <s className="text-soft">
            <span className="sr-only">Standard price </span>
            {money(sum.regular)}
          </s>
        </p>
      )}
      <p className="mt-4">
        {plural(sum.games, "game")} on Steam{Number.isFinite(ends) && `, the first sale ends on ${formatDate(ends)}`}.{sum.unpriced > 0 && ` ${plural(sum.unpriced, "game")} without a price ${sum.unpriced === 1 ? "is" : "are"} not counted.`}
      </p>
      <div className="mt-6 flex w-full flex-wrap gap-2.5 max-sm:[&>*]:w-full">
        <button className="btn btn-primary min-h-12 px-6 text-lg" disabled={buying.count === 0} onClick={buying.start}>
          <Gamepad2 size={20} aria-hidden />
          {getText(buying.count)}
        </button>
        {buying.withExtension && (
          <button className="btn min-h-12 px-5" disabled={buying.count === 0} onClick={buying.withExtension}>
            <PanelRight size={18} aria-hidden />
            Use the extension
          </button>
        )}
        {buying.openAll && (
          <button className="btn min-h-12 px-5" onClick={buying.openAll}>
            <ExternalLink size={18} aria-hidden />
            Open all Steam pages
          </button>
        )}
      </div>
      <p className="mt-6 border-t border-faint pt-4 text-sm text-soft">The button opens the games on Steam one after the other. Steam handles everything from there, and this site never charges anything.</p>
      <OpenPages buying={buying} />
    </section>
  );
}
