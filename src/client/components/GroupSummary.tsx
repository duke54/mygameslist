import { useState, type ReactNode } from "react";
import { Check, ExternalLink, ListChecks } from "lucide-react";
import type { Game } from "../../shared/types";
import { total } from "../lib/games";
import { hasGuide, startGuide } from "../lib/guide";
import { isTouchDevice, openStorePages, storeUrl } from "../lib/links";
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
  const [dialog, setDialog] = useState<"confirm" | "steps" | null>(null);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const buyable = games.filter((g) => g.price || g.isFree);
  const open = () => {
    const blocked = openStorePages(buyable.map((g) => g.appid));
    if (blocked) {
      setDialog("steps");
      say(`The browser blocked ${plural(blocked, "page")}. Each game can be opened from this list.`);
    } else {
      setDialog(null);
      say(`Opened ${plural(buyable.length, "store page")}.`);
    }
  };
  const start = () => {
    if (isTouchDevice() && buyable.length > 1) setDialog("steps");
    else if (buyable.length > MANY_TABS) setDialog("confirm");
    else open();
  };
  const guided = hasGuide();
  const guide = async () => {
    const started = await startGuide(name, buyable);
    if (!started) say("The buying guide did not answer. Reload this page and try again.");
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
      <div className="page flex flex-wrap items-end justify-between gap-x-12 gap-y-6 py-6 sm:min-h-[280px] sm:py-8">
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
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          {guided && (
            <button className="btn btn-primary min-h-13 px-6 text-lg max-sm:w-full" disabled={buyable.length === 0} onClick={() => void guide()}>
              <ListChecks size={20} aria-hidden />
              Buy with the guide
            </button>
          )}
          <button className={`btn min-h-13 px-6 text-lg max-sm:w-full ${guided ? "" : "btn-primary"}`} disabled={buyable.length === 0} onClick={start}>
            <ExternalLink size={20} aria-hidden />
            Open all store pages
          </button>
        </div>
      </div>
      {dialog === "steps" && <StepsDialog games={buyable} onClose={() => setDialog(null)} />}
      {dialog === "confirm" && (
        <Dialog title={`Open ${buyable.length} browser tabs?`} onClose={() => setDialog(null)}>
          <p className="text-soft">Each game opens on Steam in its own tab, where it can be added to the cart.</p>
          <button className="btn btn-primary mt-5 w-full" onClick={open}>
            Open all store pages
          </button>
        </Dialog>
      )}
    </section>
  );
}

/** Opens the games one tap at a time, for browsers that allow a single new tab per tap. */
function StepsDialog({ games, onClose }: { games: Game[]; onClose: () => void }) {
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const mark = (appid: number) => setOpened((set) => new Set(set).add(appid));
  const next = games.find((g) => !opened.has(g.appid));
  return (
    <Dialog title="Open each game" onClose={onClose}>
      <p className="text-soft">
        {next ? "Add each game to the cart on Steam, then come back here for the next one." : "Every store page has been opened."}
      </p>
      <ul className="mt-4 max-h-[45dvh] overflow-y-auto">
        {games.map((g) => (
          <li key={g.appid}>
            <a href={storeUrl(g.appid)} target="_blank" rel="noopener" onClick={() => mark(g.appid)} className="flex min-h-12 items-center justify-between gap-3 border-t border-line py-2">
              <span className={opened.has(g.appid) ? "text-soft" : "font-semibold"}>{g.name}</span>
              {opened.has(g.appid) ? (
                <Check size={18} className="shrink-0 text-good" aria-label="Opened" />
              ) : (
                <ExternalLink size={18} className="shrink-0 text-link" aria-hidden />
              )}
            </a>
          </li>
        ))}
      </ul>
      {next ? (
        <a href={storeUrl(next.appid)} target="_blank" rel="noopener" onClick={() => mark(next.appid)} className="btn btn-primary mt-4 w-full">
          Open {opened.size ? "the next game" : "the first game"} ({opened.size + 1} of {games.length})
        </a>
      ) : (
        <button className="btn btn-primary mt-4 w-full" onClick={onClose}>
          Done
        </button>
      )}
    </Dialog>
  );
}
