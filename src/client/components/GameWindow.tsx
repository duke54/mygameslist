import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, FolderInput, Inbox, MonitorDown, Send, Gamepad2, X } from "lucide-react";
import { LIMITS, type Game, type GameDetails } from "../../shared/types";
import { api } from "../lib/api";
import { formatDate } from "../lib/dates";
import { newGroupName, pathName, whereAre, type FolderId } from "../lib/folders";
import { isAvailable, type Entry } from "../lib/games";
import { closeGame, GAME_TABS, goBack, neighbours, turnGame, useGameShown, type GameTab, type Shown } from "../lib/gameWindow";
import { canFloat, startGuide, visitSteam } from "../lib/guideWindows";
import { clientUrl } from "../lib/links";
import { useIntend } from "../lib/useIntend";
import { useLoaded } from "../lib/useLoaded";
import type { Library } from "../lib/useLibrary";
import { CommunityTab } from "./CommunityTab";
import { DetailsTab } from "./DetailsTab";
import { Gallery } from "./Gallery";
import { releaseText, Score, TagChips } from "./GameParts";
import { PlanPanel } from "./Intentions";
import { NewsTab } from "./NewsTab";
import { DROP_WISHLIST, groupChoices } from "./GroupDialogs";
import { PickDialog } from "./PickDialog";
import { PricesTab } from "./PricesTab";
import { PriceTag } from "./PriceTag";
import { RecommendationPanel } from "./Recommended";
import { RecommendDialog } from "./RecommendDialog";
import { RichText } from "./RichText";
import { Reviews } from "./Reviews";
import { Art, Failed, plural, type Say } from "./ui";

const TAB_KEYS = Object.keys(GAME_TABS) as GameTab[];
/** A game that is in none of the lists, such as an add-on. */
const alone = (game: Game): Entry => ({ ...game, wishlist: null, labels: [], lows: null, recs: [], area: null, collected: false });

/** Everything that Steam's page of a game shows, above the list that it was opened from. */
export function GameWindow({ library, say }: { library: Library; say: Say }) {
  const shown = useGameShown();
  return shown && <OpenWindow shown={shown} library={library} say={say} />;
}

function OpenWindow({ shown, library, say }: { shown: Shown; library: Library; say: Say }) {
  const { appid, tab } = shown;
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [others, setOthers] = useState<ReadonlyMap<number, Entry | null>>(new Map());
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const known = library.entries.get(appid);
  const entry = known ?? others.get(appid);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (entry !== undefined || library.loading) return;
    let current = true;
    setError(null);
    let found: Game | undefined;
    api.games([appid], (games) => (found = games[0])).then(
      () => current && setOthers((map) => new Map(map).set(appid, found ? alone(found) : null)),
      (reason: unknown) => current && setError(reason),
    );
    return () => {
      current = false;
    };
  }, [appid, entry, library.loading, attempt]);
  // Another game or tab starts at its top.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [appid, tab]);

  const around = neighbours(shown);
  const tabs = TAB_KEYS.filter((key) => (key !== "prices" || entry?.price || tab === "prices"));
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = tabs[(tabs.indexOf(tab) + by + tabs.length) % tabs.length]!;
    turnGame({ tab: to });
    document.getElementById(`game-tab-${to}`)?.focus();
  };

  return (
    <dialog
      ref={ref}
      data-window
      aria-labelledby="game-title"
      className="panel h-[calc(100dvh-32px)] max-h-none w-[min(1240px,calc(100vw-32px))] max-w-none overflow-hidden p-0 text-ink max-sm:h-dvh max-sm:w-screen [@media(height<500px)]:h-dvh max-sm:rounded-none max-sm:border-0"
      onClose={(e) => e.target === e.currentTarget && closeGame()}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="flex h-full flex-col">
        <header className="border-b border-line bg-panel px-3 pt-2 sm:px-5">
          <div className="flex items-start gap-1">
            {shown.depth > 1 && (
              <button className="btn btn-quiet btn-icon -ml-2 shrink-0" onClick={goBack} aria-label="Back to the game before" title="Back to the game before">
                <ArrowLeft size={20} aria-hidden />
              </button>
            )}
            <h2 id="game-title" className="line-clamp-2 min-w-0 flex-1 py-2.5 text-lg break-words sm:text-2xl">
              {entry?.name ?? "Game"}
            </h2>
            {around && (
              <div className="flex shrink-0 items-center" role="group" aria-label="Games of this list">
                <button className="btn btn-quiet btn-icon" disabled={around.before === null} onClick={() => turnGame({ appid: around.before! })} aria-label="Previous game" title="Previous game">
                  <ChevronLeft size={20} aria-hidden />
                </button>
                <span className="text-sm whitespace-nowrap text-soft max-sm:sr-only">
                  {around.place} of {around.count}
                </span>
                <button className="btn btn-quiet btn-icon" disabled={around.after === null} onClick={() => turnGame({ appid: around.after! })} aria-label="Next game" title="Next game">
                  <ChevronRight size={20} aria-hidden />
                </button>
              </div>
            )}
            <button className="btn btn-quiet btn-icon -mr-2 shrink-0" onClick={() => ref.current?.close()} aria-label="Close">
              <X size={20} aria-hidden />
            </button>
          </div>
          <div role="tablist" aria-label="Parts of the game page" className="-mx-1 flex gap-1 overflow-x-auto px-1" onKeyDown={keys}>
            {tabs.map((key) => (
              <button
                key={key}
                role="tab"
                id={`game-tab-${key}`}
                aria-selected={key === tab}
                aria-controls="game-panel"
                tabIndex={key === tab ? 0 : -1}
                className={`min-h-11 shrink-0 border-b-3 px-3 font-semibold ${key === tab ? "border-link text-ink" : "border-transparent text-soft hover:text-ink"}`}
                onClick={() => turnGame({ tab: key })}
              >
                {GAME_TABS[key]}
              </button>
            ))}
          </div>
        </header>
        <div ref={body} id="game-panel" role="tabpanel" aria-labelledby={`game-tab-${tab}`} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {entry ? (
            <Page key={appid} entry={entry} known={known !== undefined} tab={tab} at={shown.at} library={library} say={say} />
          ) : error ? (
            <Failed error={error} retry={() => setAttempt((n) => n + 1)} />
          ) : entry === null ? (
            <p>Steam has no page for this game in the country of this account.</p>
          ) : (
            <p role="status" className="text-soft">
              Loading the game…
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}

interface PageProps {
  entry: Entry;
  /** False for a game that is in none of the lists. */
  known: boolean;
  tab: GameTab;
  at?: Shown["at"];
  library: Library;
  say: Say;
}

function Page({ entry, known, tab, at, library, say }: PageProps) {
  const details = useLoaded(() => api.details(entry.appid));
  const { data } = details;
  const [blocked, setBlocked] = useState(false);
  const visit = async (page: Parameters<typeof visitSteam>[1]) => setBlocked(!(await visitSteam({ appid: entry.appid, name: entry.name, art: entry.header }, page)));

  const reviews = useRef<HTMLElement>(null);
  const settled = data !== undefined || details.error !== undefined;
  const toReviews = (behavior: ScrollBehavior) => {
    const panel = reviews.current?.closest("[role=tabpanel]");
    if (panel) panel.scrollBy({ top: reviews.current!.getBoundingClientRect().top - panel.getBoundingClientRect().top, behavior });
  };
  // What stands above the reviews changes its height while it loads. They stay in view until the reader moves.
  useEffect(() => {
    const el = reviews.current;
    const panel = el?.closest("[role=tabpanel]");
    if (at !== "reviews" || tab !== "overview" || !el || !panel) return;
    const watch = new ResizeObserver(() => toReviews("instant"));
    for (const part of el.parentElement!.children) watch.observe(part);
    const moves = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const stop = () => {
      watch.disconnect();
      for (const move of moves) panel.removeEventListener(move, stop);
    };
    for (const move of moves) panel.addEventListener(move, stop, { passive: true });
    return stop;
  }, [at, tab]);

  const waiting = details.error ? (
    <Failed error={details.error} retry={details.retry} />
  ) : (
    <p role="status" className="text-soft">
      Loading the game's page from Steam…
    </p>
  );
  const main: Record<GameTab, ReactNode> = {
    overview: data && <Description details={data} appid={entry.appid} />,
    prices: <PricesTab game={entry} money={library.money} />,
    news: <NewsTab appid={entry.appid} />,
    details: data ? <DetailsTab entry={entry} details={data} onSteam={() => void visit("store")} /> : waiting,
    community: <CommunityTab onVisit={(page) => void visit(page)} />,
  };
  return (
    <div className={`lg:grid lg:grid-cols-[minmax(0,1fr)_320px] ${tab === "overview" ? "lg:grid-rows-[auto_1fr_auto]" : "lg:grid-rows-[auto_1fr]"} lg:gap-x-6`}>
      {tab === "overview" && (
        <div className="min-w-0">
          {data ? <Gallery details={data} name={entry.name} /> : <div className={details.error ? "" : "aspect-video rounded-card bg-raised p-4"}>{waiting}</div>}
        </div>
      )}
      <div className={`lg:col-start-2 lg:row-span-2 lg:row-start-1 ${tab === "overview" ? "max-lg:mt-4" : "max-lg:hidden"}`}>
        <Aside entry={entry} known={known} details={data} library={library} say={say} onReviews={() => (tab === "overview" ? toReviews(matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth") : turnGame({ tab: "overview", at: "reviews" }))} />
      </div>
      <div className={`min-w-0 lg:col-start-1 ${tab === "overview" ? "mt-5 lg:row-start-2" : "lg:row-span-2 lg:row-start-1"}`}>
        {blocked && (
          <p role="alert" className="mb-4 rounded-control border border-line p-3 text-negative">
            The browser blocked Steam's page. Allow pop-ups for this site, then try again.
          </p>
        )}
        {main[tab]}
      </div>
      {tab === "overview" && !entry.comingSoon && (
        <section ref={reviews} aria-labelledby="reviews-title" className="mt-8 min-w-0 border-t border-line pt-6 lg:col-span-2 lg:row-start-3">
          <Reviews game={entry} ready={settled || at === "reviews"} onSteam={() => void visit("reviews")} />
        </section>
      )}
    </div>
  );
}

/** Longer descriptions start folded, so that the reader sees what follows. */
const FOLDED = 460;

function Description({ details, appid }: { details: GameDetails; appid: number }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const text = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    // Pictures arrive later and make the text longer.
    const watch = new ResizeObserver(() => setLong(el.scrollHeight > FOLDED + 80));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const folded = long && !open;
  return (
    <section aria-labelledby="about-title">
      <h3 id="about-title" className="text-xl">
        About this game
      </h3>
      {!details.description && <p className="mt-3 text-soft">{details.summary || "Steam has no description of this game."}</p>}
      <div className={`relative mt-3 ${folded ? "overflow-hidden" : ""}`} style={folded ? { maxHeight: FOLDED } : undefined}>
        <div ref={text} inert={folded}>
          <RichText source={details.description} appid={appid} />
        </div>
        {folded && <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-raised to-transparent" />}
      </div>
      {long && (
        <button className="btn mt-3 w-full" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Read the whole description"}
        </button>
      )}
    </section>
  );
}

/** What stays in view beside every tab: price, purchase, and the place of the game on this site. */
function Aside({ entry, known, details, library, say, onReviews }: Omit<PageProps, "tab" | "at"> & { details?: GameDetails; onReviews: () => void }) {
  const { appid, name, price } = entry;
  const { actions, collection, folders, groups, held } = library;
  const [dialog, setDialog] = useState<"move" | "recommend" | null>(null);
  const place = folders.get(appid) ?? null;
  const group = groups.find((g) => g.id === place);
  const inCollection = held.has(appid);

  const intend = useIntend(library, say);

  const buy = () => {
    // Where the guide's panel cannot float, it stands on the page below this window.
    if (!canFloat()) closeGame();
    void startGuide(name, [entry]);
  };
  const collect = () => {
    actions.setCollection(inCollection ? collection.filter((id) => id !== appid) : [...collection, appid]);
    say(inCollection ? `${name} taken out of the Collection.` : `${name} is in the Collection.`);
  };
  const report = (message: string, from: Map<FolderId, number[]>, made?: string) =>
    say(message, {
      label: "Undo",
      run: async () => {
        for (const [folder, ids] of from) if (!(await actions.moveGames(ids, folder))) return;
        if (made) await actions.deleteIfUnused(made);
        say("The move was undone.");
      },
    });
  const move = async (to: FolderId) => {
    const from = whereAre(groups, [appid]);
    if (!(await actions.moveGames([appid], to))) return false;
    report(`${name} moved to ${to === null ? "the wishlist" : `"${groups.find((g) => g.id === to)?.name}"`}.`, from);
    return true;
  };
  const fact = (title: string, value: ReactNode) =>
    value && (
      <>
        <dt className="text-soft">{title}</dt>
        <dd className="min-w-0 break-words">{value}</dd>
      </>
    );
  const makers = details?.developers.join(", ");
  const publishers = details?.publishers.join(", ");
  return (
    <div className="grid gap-4">
      <Art src={entry.header} name={name} className="aspect-[460/215] w-full rounded-control max-lg:hidden" />
      {details?.summary && <p>{details.summary}</p>}
      <div className="rounded-card border border-line bg-raised/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PriceTag game={entry} />
          {price?.discountEnds && <span className="text-sm text-soft">until {formatDate(price.discountEnds)}</span>}
        </div>
        {price && price.regular > price.final && <p className="mt-1 font-semibold text-good">Saves {library.money(price.regular - price.final)}</p>}
        {isAvailable(entry) && (
          <button className="btn btn-primary mt-3 w-full" onClick={buy}>
            <Gamepad2 size={18} aria-hidden />
            Get this game
          </button>
        )}
        {known && (
          <div className="mt-3">
            <PlanPanel entry={entry} library={library} onIntend={intend} say={say} />
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:px-2">
          {known && (
            <>
              <button className={`btn ${inCollection ? "border-link text-link" : ""}`} aria-pressed={inCollection} onClick={collect}>
                <Inbox size={18} aria-hidden />
                {inCollection ? "Collected" : "Collect"}
              </button>
              <button className="btn" onClick={() => setDialog("move")}>
                <FolderInput size={18} aria-hidden />
                Move to…
              </button>
            </>
          )}
          <button className="btn" onClick={() => setDialog("recommend")}>
            <Send size={18} aria-hidden />
            Recommend
          </button>
          <a className="btn touch:hidden" href={clientUrl(appid)}>
            <MonitorDown size={18} aria-hidden />
            Steam app
          </a>
        </div>
        {known && (
          <p className="mt-2 text-sm text-soft">
            {group ? `In the group "${pathName(groups, group.id)}"` : entry.wishlist ? "On the wishlist" : "Not on the wishlist"}
            {inCollection && ", also in the Collection"}
          </p>
        )}
      </div>
      <RecommendationPanel
        entry={entry}
        onReply={async (id, reply) => {
          if (await actions.reply(id, reply)) say(reply ? "Answer sent to the friends who recommended it." : "Answer withdrawn.");
        }}
      />
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        {fact("Reviews", entry.reviews && <button className="text-left hover:text-link" onClick={onReviews} title="Go to the user reviews">{entry.reviews.label}<br /><Score entry={entry} /></button>)}
        {fact("Released", releaseText(entry))}
        {fact("Developer", makers)}
        {fact("Publisher", publishers !== makers && publishers)}
        {fact("Series", details?.franchises.join(", "))}
        {fact("Systems", details?.systems.join(", "))}
        {fact("Playing now", details?.players ? plural(details.players, "person", "people") : null)}
      </dl>
      <TagChips entry={entry} tagNames={library.tagNames} onRemoveLabel={(label) => void actions.removeLabel(label, [appid])} limit={8} all />

      {dialog === "recommend" && <RecommendDialog library={library} appids={[appid]} names={{ [appid]: name }} say={say} onClose={() => setDialog(null)} />}
      {dialog === "move" && (
        <PickDialog
          title={`Move ${name}`}
          newLabel="New group"
          initialName={groups.length === 0 ? newGroupName(groups) : ""}
          maxLength={LIMITS.nameLength}
          choices={groupChoices(library, { wishlist: place !== null, except: place ? [place] : [] })}
          taken={groups.map((g) => g.name)}
          onPick={(key) => move(key === DROP_WISHLIST ? null : key)}
          onCreate={async (title) => {
            const from = whereAre(groups, [appid]);
            const made = await actions.createGroup(title, [appid]);
            if (made) report(`"${made.name}" created with ${name}.`, from, made.id);
            return made;
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
