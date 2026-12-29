import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight, ExternalLink, PictureInPicture2, ShoppingCart, SkipForward, X } from "lucide-react";
import { formatLike } from "../../shared/money";
import { added, answer, goTo, type Answer, type Guide } from "../lib/guide";
import { canFloat, endGuide, floatPanel, saveGuide, showSteam, useGuide } from "../lib/guideWindows";
import { storeUrl } from "../lib/links";
import { plural } from "./ui";

const CART_URL = "https://store.steampowered.com/cart/";

/** Leads through a group on Steam, in a floating panel where the browser has one. */
export function BuyingGuide() {
  const { guide, panel } = useGuide();
  if (!guide) return null;
  if (panel) return createPortal(<Panel guide={guide} floating />, panel.document.body);
  return (
    <aside aria-label="Buying guide" className="fixed inset-y-0 left-0 z-40 w-full border-line bg-page shadow-2xl sm:w-[384px] sm:border-r">
      <Panel guide={guide} floating={false} />
    </aside>
  );
}

function Panel({ guide, floating }: { guide: Guide; floating: boolean }) {
  const [blocked, setBlocked] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const game = guide.games.find((g) => g.appid === guide.current);
  const position = guide.games.findIndex((g) => g.appid === guide.current) + 1;
  const { count, cost } = added(guide);
  const sample = guide.games.find((g) => g.final !== null)?.text;
  const sum = sample ? formatLike(sample, cost) : null;
  const answered = Object.keys(guide.answers).length;

  useEffect(() => heading.current?.focus(), [guide.current]);

  const open = (url: string) => setBlocked(!showSteam(url));
  const goToGame = (appid: number) => {
    saveGuide({ ...goTo(guide, appid), started: true });
    open(storeUrl(appid));
  };
  const choose = (choice: Answer) => {
    const next = answer(guide, choice);
    saveGuide(next);
    if (next.current !== null) open(storeUrl(next.current));
    else if (added(next).count > 0) open(CART_URL);
  };

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-line bg-panel px-4 pt-3 pb-3">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 min-w-0 pt-2 font-display text-lg leading-tight break-words">{guide.name}</p>
          {!floating && (
            <div className="flex shrink-0 gap-1">
              {canFloat() && (
                <button className="btn btn-quiet btn-icon" onClick={() => void floatPanel()} aria-label="Float above Steam" title="Float above Steam">
                  <PictureInPicture2 size={20} aria-hidden />
                </button>
              )}
              <button className="btn btn-quiet btn-icon" onClick={endGuide} aria-label="Close the guide">
                <X size={20} aria-hidden />
              </button>
            </div>
          )}
        </div>
        <p className="mt-1" role="status">
          {count} of {plural(guide.games.length, "game")} added
          {sum && (
            <>
              , <strong>{sum}</strong>
            </>
          )}
        </p>
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${(answered / guide.games.length) * 100}%` }} />
        </div>
      </header>

      <section className="border-b border-line p-4">
        {game ? (
          <>
            <p className="text-sm text-soft">
              Game {position} of {guide.games.length}
            </p>
            <h2 ref={heading} tabIndex={-1} className="mt-1 text-2xl break-words outline-none">
              {game.name}
            </h2>
            <p className="mt-2 text-lg">
              {game.final === null ? (
                "Free on Steam"
              ) : (
                <>
                  Expected price <strong>{game.text}</strong>
                </>
              )}
            </p>
            <p className="mt-1 text-soft">
              {game.final === null ? "Free games go to the Steam library, not the cart." : "Press Add to Cart on Steam at this price."}
            </p>
            {guide.started ? (
              <>
                <button className="btn btn-primary mt-4 w-full" onClick={() => choose("added")}>
                  <Check size={18} aria-hidden />
                  Added, continue
                </button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button className="btn px-2" onClick={() => choose("skipped")}>
                    <SkipForward size={18} aria-hidden />
                    Skip
                  </button>
                  <button className="btn px-2" onClick={() => open(storeUrl(game.appid))}>
                    <ExternalLink size={18} aria-hidden />
                    Show page
                  </button>
                </div>
              </>
            ) : (
              <button className="btn btn-primary mt-4 w-full" onClick={() => goToGame(game.appid)}>
                <ExternalLink size={18} aria-hidden />
                Open the first game on Steam
              </button>
            )}
          </>
        ) : (
          <>
            <h2 ref={heading} tabIndex={-1} className="text-2xl outline-none">
              {count > 0 ? "Check the cart" : "Nothing added"}
            </h2>
            <p className="mt-2 text-soft">
              {count > 0
                ? `The cart should hold ${plural(count, "new game")}${sum ? ` for ${sum}` : ""}. Payment takes place on Steam.`
                : "Every game was skipped. Choose a game below to return to it."}
            </p>
            {count > 0 && (
              <button className="btn btn-primary mt-4 w-full" onClick={() => open(CART_URL)}>
                <ShoppingCart size={18} aria-hidden />
                Open the Steam cart
              </button>
            )}
            <button className="btn mt-2 w-full" onClick={endGuide}>
              Finish
            </button>
          </>
        )}
        {blocked && (
          <p role="alert" className="mt-3 text-negative">
            The browser blocked Steam's page. Allow pop-ups for this site, then try again.
          </p>
        )}
      </section>

      <ol className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-label="Games in this group">
        {guide.games.map((g) => {
          const state = guide.answers[g.appid];
          const here = g.appid === guide.current;
          return (
            <li key={g.appid}>
              <button
                className={`flex min-h-11 w-full items-center gap-3 border-b border-line/60 px-4 py-2 text-left hover:bg-raised ${here ? "bg-raised" : ""}`}
                aria-current={here ? "step" : undefined}
                onClick={() => goToGame(g.appid)}
              >
                <span className={`min-w-0 flex-1 break-words ${state ? "text-soft" : ""} ${here ? "font-semibold" : ""}`}>{g.name}</span>
                <span className="shrink-0 text-sm text-soft">{state === "skipped" ? "Skipped" : g.text}</span>
                <span className="w-[18px] shrink-0">
                  {state === "added" ? (
                    <Check size={18} className="text-good" aria-label="Added" />
                  ) : here ? (
                    <ChevronRight size={18} className="text-link" aria-hidden />
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
