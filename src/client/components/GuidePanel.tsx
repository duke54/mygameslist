import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, ExternalLink, ShoppingCart, SkipForward } from "lucide-react";
import { formatLike, percentOff } from "../../shared/money";
import { addedGames, answer, goTo, standard, sumOf, type Answer, type Guide, type Sum } from "../lib/guide";
import { storeUrl } from "../lib/links";
import { plural } from "./ui";

const CART_URL = "https://store.steampowered.com/cart/";

interface Props {
  guide: Guide;
  onSave: (guide: Guide) => void;
  /** Shows a page in the guide's Steam tab. Returns false if the browser blocked it. */
  onOpen: (url: string) => boolean | Promise<boolean>;
  onEnd: () => void;
  /** Buttons beside the group's name. */
  controls?: ReactNode;
}

/** The buying guide's contents, shared by the site and the browser extension. */
export function GuidePanel({ guide, onSave, onOpen, onEnd, controls }: Props) {
  const [blocked, setBlocked] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const game = guide.games.find((g) => g.appid === guide.current);
  const position = guide.games.findIndex((g) => g.appid === guide.current) + 1;
  const sum = sumOf(addedGames(guide));
  const whole = sumOf(guide.games);
  const { count } = sum;
  const sample = guide.games.find((g) => g.final !== null)?.text;
  const money = (amount: number) => formatLike(sample ?? "$0.00", amount);
  const answered = Object.keys(guide.answers).length;

  useEffect(() => heading.current?.focus(), [guide.current]);

  const open = async (url: string) => setBlocked(!(await onOpen(url)));
  const goToGame = (appid: number) => {
    onSave({ ...goTo(guide, appid), started: true });
    void open(storeUrl(appid));
  };
  const choose = (choice: Answer) => {
    const next = answer(guide, choice);
    onSave(next);
    if (next.current !== null) void open(storeUrl(next.current));
    else if (addedGames(next).length > 0) void open(CART_URL);
  };

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-line bg-panel px-4 pt-3 pb-3">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 min-w-0 pt-2 font-display text-lg leading-tight break-words">{guide.name}</p>
          {controls && <div className="flex shrink-0 gap-1">{controls}</div>}
        </div>
        <p className="mt-1" role="status">
          {count} of {plural(guide.games.length, "game")} added
          {sample && (
            <>
              , <strong>{money(sum.cost)}</strong>
            </>
          )}
        </p>
        {/* Always one line, so that the buttons below stay in place from game to game. */}
        {whole.regular > whole.cost && <p className="text-sm">{sum.regular > sum.cost ? <Saved sum={sum} money={money} /> : <span className="text-soft">The whole group saves {money(whole.regular - whole.cost)} ({percentOff(whole.regular, whole.cost)}%)</span>}</p>}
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
            {game.final === null ? (
              <p className="mt-2 text-lg">Free on Steam</p>
            ) : (
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 [&>dd]:text-right">
                <dt className="text-soft">Standard price</dt>
                <dd>{money(standard(game))}</dd>
                <dt className="text-lg">Expected price</dt>
                <dd className="text-lg font-bold">{game.text}</dd>
                <dt className={standard(game) > game.final ? "font-semibold text-good" : "text-soft"}>Saves</dt>
                <dd className={standard(game) > game.final ? "font-bold text-good" : "text-soft"}>
                  {money(standard(game) - game.final)} ({percentOff(standard(game), game.final)}%)
                </dd>
              </dl>
            )}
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
                  <button className="btn px-2" onClick={() => void open(storeUrl(game.appid))}>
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
                ? `The cart should hold ${plural(count, "new game")}. Payment takes place on Steam.`
                : "Every game was skipped. Choose a game below to return to it."}
            </p>
            {count > 0 && sample && (
              <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 [&>dd]:text-right">
                <dt className="text-soft">Standard total</dt>
                <dd>{money(sum.regular)}</dd>
                <dt className="text-lg">Expected total</dt>
                <dd className="text-lg font-bold">{money(sum.cost)}</dd>
                {sum.regular > sum.cost && (
                  <>
                    <dt className="text-lg font-semibold text-good">Total saved</dt>
                    <dd className="text-lg font-bold text-good">
                      {money(sum.regular - sum.cost)} ({percentOff(sum.regular, sum.cost)}%)
                    </dd>
                  </>
                )}
              </dl>
            )}
            {count > 0 && (
              <button className="btn btn-primary mt-4 w-full" onClick={() => void open(CART_URL)}>
                <ShoppingCart size={18} aria-hidden />
                Open the Steam cart
              </button>
            )}
            <button className="btn mt-2 w-full" onClick={onEnd}>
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
                <span className="shrink-0 text-right text-sm text-soft">
                  {state === "skipped" ? (
                    "Skipped"
                  ) : (
                    <>
                      <span className="block whitespace-nowrap">
                        {g.final !== null && standard(g) > g.final && (
                          <s className="mr-1.5">
                            <span className="sr-only">Standard price </span>
                            {money(standard(g))}
                          </s>
                        )}{" "}
                        <span className="text-ink">{g.text}</span>
                      </span>
                      {g.final !== null && standard(g) > g.final && (
                        <span className="block whitespace-nowrap text-good">
                          saves {money(standard(g) - g.final)} ({percentOff(standard(g), g.final)}%)
                        </span>
                      )}
                    </>
                  )}
                </span>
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

function Saved({ sum, money }: { sum: Sum; money: (amount: number) => string }) {
  return (
    <>
      <span className="text-soft">instead of {money(sum.regular)}, </span>
      <strong className="text-good">
        {money(sum.regular - sum.cost)} saved ({percentOff(sum.regular, sum.cost)}%)
      </strong>
    </>
  );
}
