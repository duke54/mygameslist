import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/russo-one/latin-400.css";
import "../client/styles.css";
import "./panel.css";
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronRight, ExternalLink, ShoppingCart, SkipForward } from "lucide-react";
import { plural } from "../client/components/ui";
import { storeUrl } from "../client/lib/links";
import { formatLike } from "../shared/money";
import { load, onSaved, save, show } from "./browser";
import { added, answer, goTo, type Answer, type Guide } from "./guide";

const CART_URL = "https://store.steampowered.com/cart/";

function Panel() {
  const [guide, setGuide] = useState<Guide | null | undefined>(undefined);
  useEffect(() => {
    void load().then(setGuide);
    return onSaved(setGuide);
  }, []);

  if (guide === undefined) return null;
  if (!guide) {
    return (
      <main className="p-5">
        <h1 className="text-2xl">Buying guide</h1>
        <p className="mt-3 text-soft">Open a group on My Games List and choose "Buy with the guide". The games then appear here one at a time.</p>
      </main>
    );
  }
  return <Steps guide={guide} />;
}

function Steps({ guide }: { guide: Guide }) {
  // A second click during loading would answer for a game that has not been shown yet.
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const game = guide.games.find((g) => g.appid === guide.current);
  const { count, cost } = added(guide);
  const sample = guide.games.find((g) => g.final !== null)?.text;
  const sum = sample ? formatLike(sample, cost) : null;
  const answered = Object.keys(guide.answers).length;

  const open = async (next: Guide, url: string | null) => {
    setBusy(true);
    try {
      await save(next);
      if (url) await save({ ...next, tab: await show(url, next.tab) });
    } finally {
      setBusy(false);
      heading.current?.focus();
    }
  };
  const choose = (choice: Answer) => {
    const next = answer(guide, choice);
    void open(next, next.current === null ? (added(next).count > 0 ? CART_URL : null) : storeUrl(next.current));
  };

  return (
    <main className="flex h-dvh flex-col">
      <header className="border-b border-line bg-panel px-4 pt-4 pb-3">
        <h1 className="line-clamp-2 text-xl break-words">{guide.name}</h1>
        <p className="mt-1.5" role="status">
          {count} of {plural(guide.games.length, "game")} added{sum && <>, <strong>{sum}</strong></>}
        </p>
        <progress className="sr-only" aria-label="Games answered" value={answered} max={guide.games.length} />
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${(answered / guide.games.length) * 100}%` }} />
        </div>
      </header>

      <section className="border-b border-line p-4">
        {game ? (
          <>
            <h2 ref={heading} tabIndex={-1} className="text-2xl break-words outline-none">
              {game.name}
            </h2>
            <p className="mt-2 text-lg">
              {game.final === null ? "Free on Steam" : <>Expected price <strong>{game.text}</strong></>}
            </p>
            <p className="mt-2 text-soft">
              {game.final === null
                ? "Free games go to the Steam library, not the cart."
                : "Press Steam's Add to Cart button. If there are several editions, the price shows which one was counted."}
            </p>
            <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={() => choose("added")}>
              <Check size={18} aria-hidden />
              Added, continue
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button className="btn px-2" disabled={busy} onClick={() => choose("skipped")}>
                <SkipForward size={18} aria-hidden />
                Skip
              </button>
              <button className="btn px-2" disabled={busy} onClick={() => void open(guide, storeUrl(game.appid))}>
                <ExternalLink size={18} aria-hidden />
                Show page
              </button>
            </div>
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
              <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={() => void open(guide, CART_URL)}>
                <ShoppingCart size={18} aria-hidden />
                Open the Steam cart
              </button>
            )}
            <button className="btn mt-2 w-full" onClick={() => void save(null)}>
              Finish
            </button>
          </>
        )}
      </section>

      <ol className="min-h-0 flex-1 overflow-y-auto pb-4" aria-label="Games in this group">
        {guide.games.map((g) => {
          const state = guide.answers[g.appid];
          const here = g.appid === guide.current;
          return (
            <li key={g.appid}>
              <button
                className={`flex min-h-11 w-full items-center gap-3 border-b border-line/60 px-4 py-2 text-left hover:bg-raised ${here ? "bg-raised" : ""}`}
                aria-current={here ? "step" : undefined}
                disabled={busy}
                onClick={() => void open(goTo(guide, g.appid), storeUrl(g.appid))}
              >
                <span className={`min-w-0 flex-1 break-words ${state ? "text-soft" : ""} ${here ? "font-semibold" : ""}`}>{g.name}</span>
                <span className="shrink-0 text-sm text-soft">{state === "skipped" ? "Skipped" : g.text}</span>
                <span className="w-[18px] shrink-0">
                  {state === "added" ? <Check size={18} className="text-good" aria-label="Added" /> : here ? <ChevronRight size={18} className="text-link" aria-hidden /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Panel />
  </StrictMode>,
);
