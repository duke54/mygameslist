import { useState } from "react";
import { Bell, ChevronDown, ChevronRight, Ellipsis, Eraser, ExternalLink, Eye, EyeOff, FolderInput, Gamepad2, Inbox, Link2, PanelRight, Send, Tag, Target, Users, X, type LucideIcon } from "lucide-react";
import { openGame } from "../lib/gameWindow";
import { total } from "../lib/games";
import { usePinned } from "../lib/stack";
import { stored } from "../lib/stored";
import { useBuying } from "../lib/useBuying";
import type { Library } from "../lib/useLibrary";
import { useRoomy } from "../lib/wide";
import { AlertDialog } from "./AlertDialog";
import { Menu, MENU_ITEM } from "./Menu";
import { OpenPages } from "./OpenPages";
import { ShortPrice } from "./PriceTag";
import { ShareDialog } from "./ShareDialog";
import { Art, plural, type Say } from "./ui";

/** Takes games in, and begins no name of another place. */
export const DROP_COLLECTION = "collection";

/** What is done with every game of the Collection in a window of its own, which the page opens. */
export type GatheredAction = "move" | "recommend" | "ask" | "intend" | "tag" | "share" | "alert";

/** Phones begin with the thin line, which leaves the room to the list. */
const unfolded = stored("collection-open", (saved) => (saved === null ? matchMedia("(width >= 64rem)").matches : saved === "1"), (open) => (open ? "1" : "0"));

/**
 * The Collection: a place to gather games on impulse, before anything is decided about them. It is neither a folder nor an
 * intention, and asks for no knowledge of either. The same box stands directly above the games of every list, below the
 * line with the sorting on phones.
 * Every action of its menu ends the gathering: it puts the games in a folder or gives them an intention. Those after the
 * line in the menu are the exceptions. Folded, it is one
 * line, which takes games in as well.
 */
export function CollectionBox({ library, hidden, onShow, onAction, onGet, onTakeOut, say }: { library: Library; /** How many games of the list on the page are out of sight because they are in the Collection, 0 while they are shown, or null without any. */ hidden: number | null; onShow: () => void; onAction: (action: GatheredAction) => void; /** Hears which games the guide has opened. */ onGet: (appids: number[]) => void; onTakeOut: (appids: number[]) => void; say: Say }) {
  const { collection, entries, money } = library;
  const open = unfolded.use();
  const roomy = useRoomy();
  const pin = usePinned("box");
  const [dialog, setDialog] = useState<"alert" | "share" | null>(null);
  const games = collection.appids.flatMap((id) => entries.get(id) ?? []);
  const buying = useBuying("Collection", games, say);
  const get = () => {
    const { appids } = buying;
    buying.start();
    onGet(appids);
  };
  const getWithExtension = async () => {
    const { appids } = buying;
    if (await buying.withExtension!()) onGet(appids);
  };
  const sum = total(games);
  const empty = games.length === 0;
  const row = open && !empty;
  // In small windows the open box scrolls away with the list, and the thin line stays.
  const stays = roomy || !row;
  const placed = hidden === null ? null : hidden > 0 ? `${hidden.toLocaleString("en")} placed, show` : "Hide placed games";
  const item = (label: string, Icon: LucideIcon, run: () => void, disabled = empty) => (
    <button key={label} className={MENU_ITEM} onClick={run} disabled={disabled}>
      <Icon size={18} className="shrink-0 text-soft" aria-hidden />
      {label}
    </button>
  );
  return (
    <>
      <section ref={stays ? pin : undefined} data-top data-still aria-label="Collection" className={`z-8 bg-page px-3 py-1.5 lg:px-4 ${stays ? "sticky top-(--top-box)" : ""}`}>
        <div data-drop={DROP_COLLECTION} data-says="Add to the Collection" data-gather className="@container rounded-card border-2 border-dotted border-soft/70">
          <div className="flex min-h-10 items-center gap-x-2.5 pr-1 pl-1 touch:min-h-12 lg:gap-x-3">
            <h2 className="min-w-0 font-body text-sm">
              <button className="flex min-h-8 items-center gap-1.5 rounded-control pr-1.5 pl-1 font-semibold hover:text-link disabled:hover:text-ink touch:min-h-11" aria-expanded={row} disabled={empty} onClick={() => unfolded.set(!open)} title={empty ? undefined : open ? "Fold the Collection" : "Open the Collection"}>
                {row ? <ChevronDown size={16} className="shrink-0" aria-hidden /> : <ChevronRight size={16} className={`shrink-0 ${empty ? "opacity-30" : ""}`} aria-hidden />}
                <Inbox size={17} className="shrink-0 text-soft" aria-hidden />
                <span className="shrink-0">Collection</span>
              </button>
            </h2>
            <p className="min-w-0 flex-1 truncate text-sm text-soft" title={empty ? HINT : undefined}>
              {empty ? (
                <>
                  <span className="touch:hidden">{HINT}</span>
                  <span className="hidden touch:inline">Press and hold a game, then drag it here.</span>
                </>
              ) : (
                <>
                  <span className="@max-[540px]:hidden">{plural(sum.games, "game")}</span>
                  <span className="@min-[540px]:hidden">{sum.games.toLocaleString("en")}</span>, <strong className="text-ink">{money(sum.final)}</strong>
                  {sum.regular > sum.final && <span className="font-semibold text-good @max-[780px]:hidden">, saves {money(sum.regular - sum.final)}</span>}
                </>
              )}
            </p>
            {placed && (
              <button className="min-h-8 shrink-0 text-sm font-semibold text-link underline @max-[690px]:hidden touch:min-h-11" title="Games of the list below that are in the Collection. They still belong to that list." onClick={onShow}>
                {placed}
              </button>
            )}
            {/* An alert or a link of an empty Collection can still be turned off. */}
            {(!empty || collection.alert || collection.shareSlug) && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button className="btn btn-small border-link px-2.5 text-sm text-link lg:min-h-8" disabled={buying.count === 0} onClick={get} aria-label="Get games" title="Open the games of the Collection on Steam one after the other. They move to the intention for that.">
                  <Gamepad2 size={16} aria-hidden />
                  <span className="@max-[540px]:hidden">Get games</span>
                </button>
                <div className="flex">
                  <button className="btn btn-small rounded-r-none px-2.5 text-sm lg:min-h-8" onClick={() => onAction("move")} aria-label="Move to folder" disabled={empty} title="Move the games of the Collection to a folder">
                    <FolderInput size={16} aria-hidden />
                    <span className="@max-[540px]:hidden">Move to folder</span>
                  </button>
                  <Menu name="More for the Collection" className="btn btn-icon btn-small -ml-px rounded-l-none lg:min-h-8" label={roomy ? <ChevronDown size={16} aria-hidden /> : <Ellipsis size={16} aria-hidden />} closes>
                    <div className="grid min-w-56">
                      {item("Share", Link2, () => onAction("share"))}
                      {item("Set alert", Bell, () => onAction("alert"))}
                      {item("Recommend", Send, () => onAction("recommend"))}
                      {item("Ask friends", Users, () => onAction("ask"))}
                      {item("Give an intention", Target, () => onAction("intend"))}
                      {buying.withExtension && item("Get games with the extension", PanelRight, () => void getWithExtension(), buying.count === 0)}
                      <hr className="my-1 border-line" />
                      {buying.openAll && item("Open all store pages", ExternalLink, buying.openAll)}
                      {item("Tag", Tag, () => onAction("tag"))}
                      {placed && item(placed, hidden ? Eye : EyeOff, onShow)}
                      {/* Until January 2027 an alert and a link could belong to the Collection itself. */}
                      {collection.alert && item("Alert on the Collection", Bell, () => setDialog("alert"), false)}
                      {collection.shareSlug && item("Link to the Collection", Link2, () => setDialog("share"), false)}
                      {item("Empty the Collection", Eraser, () => onTakeOut(collection.appids))}
                    </div>
                  </Menu>
                </div>
              </div>
            )}
          </div>
          {row && (
            <ul data-scroll aria-label="Games in the Collection" className="flex gap-2 overflow-x-auto overscroll-x-contain px-2 pb-1.5 [scrollbar-width:thin]">
              {games.map((entry) => (
                <li key={entry.appid} data-held={entry.appid} data-from={DROP_COLLECTION} className="group/held relative w-[118px] shrink-0 touch:select-none">
                  <button className="block w-full cursor-grab rounded-control text-left" title={entry.name} aria-label={entry.name} onClick={() => openGame(entry.appid, "overview", collection.appids)}>
                    <Art src={entry.header} name={entry.name} className="aspect-[460/215] w-full rounded-control" />
                  </button>
                  <p className="flex min-h-5 items-center gap-1.5 text-xs">
                    <ShortPrice game={entry} />
                  </p>
                  <button data-remove className="absolute top-0 right-0 grid size-6 place-items-center rounded-bl-control bg-raised/90 text-ink opacity-0 group-hover/held:opacity-100 hover:text-link focus-visible:opacity-100 touch:size-8 touch:opacity-100" aria-label={`Take ${entry.name} out of the Collection`} title="Take out of the Collection" onClick={() => onTakeOut([entry.appid])}>
                    <X size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <OpenPages buying={buying} />
      {dialog === "alert" && <AlertDialog library={library} group={collection} games={games} say={say} onClose={() => setDialog(null)} />}
      {dialog === "share" && <ShareDialog library={library} group={collection} say={say} onClose={() => setDialog(null)} />}
    </>
  );
}

const HINT = "Drag games here to gather them first and decide later.";
