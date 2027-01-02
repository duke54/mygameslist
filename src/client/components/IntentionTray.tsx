import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Ellipsis, FolderPlus, Inbox, Maximize2, Minimize2, PanelRight, Gamepad2, Plus, Settings2, X } from "lucide-react";
import { LIMITS, type Area } from "../../shared/types";
import { hasExtension, startExtension } from "../lib/extension";
import { isAvailable, total, type Entry } from "../lib/games";
import { startGuide } from "../lib/guideWindows";
import { openGame } from "../lib/gameWindow";
import { areaSum, COLLECTION_ID, DROP_AREA, DROP_NEW_AREA, type Placed } from "../lib/intentions";
import { usePlacedLink } from "../lib/placedLink";
import { changeTray, useTray } from "../lib/tray";
import { usePlacing } from "../lib/useIntend";
import type { Library } from "../lib/useLibrary";
import { AreaDialog, AreaIcon, PlanDialog } from "./Intentions";
import { ShortPrice } from "./PriceTag";
import { RecommendDialog } from "./RecommendDialog";
import { SaveCollection } from "./SaveCollection";
import { Art, Link, plural, type Say } from "./ui";

export const DROP_COLLECTION = "collection";
/** The list of the page, where a game from the tray can be put back. */
export const DROP_LIST = "list";

export const COLLECTION_TEXT = "For games that belong together in some way that has no name yet. They return to their lists when they are taken out.";

type Open = { kind: "area"; area: Area | null } | { kind: "game"; appid: number } | { kind: "ask"; appids: number[] } | { kind: "save" };

/**
 * The second level of order: what the person means to do with each game. It lies outside all groups, so a game
 * keeps its group and its tags. On wide screens it is a bar at the bottom of the window that slides open, with
 * places to drop games on in both states. On small ones it fills the window.
 */
export function IntentionTray({ library, current, say }: { library: Library; /** The list on the page. That of an intention is "area:" with its ID. */ current: string | null; say: Say }) {
  const { areas, placed, entries, collection, money } = library;
  const [{ open, tall, place }, change] = useTray();
  const { intend, takeOut } = usePlacing(library, say);
  const [dialog, setDialog] = useState<Open | null>(null);
  const close = () => setDialog(null);
  const held = collection.flatMap((id) => entries.get(id) ?? []);
  const plan = dialog?.kind === "game" ? entries.get(dialog.appid) : undefined;

  return (
    <div data-still className={open ? "max-lg:fixed max-lg:inset-x-0 max-lg:top-(--bar) max-lg:bottom-(--nav) max-lg:flex max-lg:flex-col max-lg:bg-panel" : "max-lg:hidden"}>
      {open ? (
        <section aria-label="Intentions" className="flex min-h-0 flex-1 flex-col border-t border-line bg-panel lg:shadow-[0_-12px_32px_rgb(0_0_0/0.12)]">
          <header data-title className="flex items-center gap-2 py-1 pr-1.5 pl-3 lg:pl-4">
            <h2 className="text-base">Intentions</h2>
            <p className="min-w-0 truncate text-sm text-soft max-sm:sr-only">A second set of folders, for what to do with each game. Drag games here, and open one with its title.</p>
            <PlacedLink />
            <button className="btn btn-quiet btn-small ml-auto px-3" onClick={() => setDialog({ kind: "area", area: null })} disabled={areas.length >= LIMITS.areas}>
              <Plus size={18} aria-hidden />
              Add
            </button>
            <button className="btn btn-quiet btn-icon btn-small max-lg:hidden" onClick={() => change({ tall: !tall })} aria-label={tall ? "Make smaller" : "Make larger"} title={tall ? "Make smaller" : "Make larger"}>
              {tall ? <Minimize2 size={18} aria-hidden /> : <Maximize2 size={18} aria-hidden />}
            </button>
            <button className="btn btn-quiet btn-icon btn-small" onClick={() => change({ open: false })} aria-label="Close the intentions" title="Close">
              <ChevronDown size={20} aria-hidden />
            </button>
          </header>
          <div data-scroll className={`flex min-h-0 flex-1 gap-2 lg:flex-none overflow-x-auto px-3 pb-2.5 max-lg:snap-x max-lg:snap-mandatory lg:gap-2.5 lg:px-4 lg:pb-3 ${tall ? "lg:h-[calc(100dvh-var(--bar)-140px)]" : "lg:h-[236px]"}`}>
            {areas.map((area) => (
              <AreaColumn
                key={area.id}
                area={area}
                on={current === `area:${area.id}`}
                placed={placed.get(area.id) ?? []}
                money={money}
                say={say}
                onEdit={() => setDialog({ kind: "area", area })}
                onTake={(appids) => void intend(appids, null)}
                onGame={(appid) => setDialog({ kind: "game", appid })}
                onAsk={(appids) => setDialog({ kind: "ask", appids })}
              />
            ))}
            <CollectionColumn on={current === `area:${COLLECTION_ID}`} library={library} games={held} say={say} onTake={takeOut} onSave={() => setDialog({ kind: "save" })} />
            <button data-drop={DROP_NEW_AREA} data-says="New intention" className="flex w-20 shrink-0 snap-center flex-col items-center justify-center gap-1 rounded-card border border-dashed border-line p-1 text-center text-xs font-semibold text-soft hover:border-link hover:text-ink" onClick={() => setDialog({ kind: "area", area: null })} disabled={areas.length >= LIMITS.areas}>
              <Plus size={20} aria-hidden />
              New intention
            </button>
          </div>
        </section>
      ) : (
        place === "bottom" && (
          <section aria-label="Intentions" className="flex h-13 items-center gap-1.5 border-t border-line bg-panel px-2.5">
            <button className="btn btn-quiet btn-small shrink-0 px-2 text-ink" onClick={() => change({ open: true })} aria-expanded={false}>
              <ChevronUp size={18} aria-hidden />
              Intentions
            </button>
            <PlacedLink />
            <div data-scroll className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1.5 [scrollbar-width:none]">
              {areas.map((area) => {
                const { games, ready } = areaSum(placed.get(area.id) ?? []);
                return (
                  <Pill key={area.id} drop={`${DROP_AREA}${area.id}`} says={area.title} name={area.title} icon={<AreaIcon kind={area.kind} size={16} />} count={games} ready={area.kind === "price" || area.kind === "friends" ? ready : 0} to={`/intentions/${area.id}`} on={current === `area:${area.id}`} />
                );
              })}
              <Pill dashed drop={DROP_COLLECTION} says="Add to the Collection" name="Collection" icon={<Inbox size={16} className="shrink-0" aria-hidden />} count={held.length} ready={0} to={`/intentions/${COLLECTION_ID}`} on={current === `area:${COLLECTION_ID}`} />
            </div>
          </section>
        )
      )}

      {dialog?.kind === "area" && <AreaDialog library={library} area={dialog.area} say={say} onClose={close} />}
      {plan && <PlanDialog entry={plan} library={library} onIntend={intend} say={say} onClose={close} />}
      {dialog?.kind === "ask" && <RecommendDialog asking library={library} appids={dialog.appids} say={say} onClose={close} />}
      {dialog?.kind === "save" && <SaveCollection library={library} say={say} onClose={close} />}
    </div>
  );
}

/** Shows or hides the games of the list on the page that have been placed. */
function PlacedLink() {
  const link = usePlacedLink();
  if (!link) return null;
  return (
    <button
      className="min-h-8 shrink-0 text-sm font-semibold text-link underline touch:min-h-11"
      title="Games of the list above that are in an intention or in the Collection. They still belong to that list."
      onClick={() => {
        link.turn();
        // On phones the panel covers the list, so it makes way.
        if (!matchMedia("(width >= 64rem)").matches) changeTray({ open: false });
      }}
    >
      {link.hidden > 0 ? `${link.hidden.toLocaleString("en")} placed, show` : "Hide placed games"}
    </button>
  );
}

/** One intention in the bar. It takes games in, and opens like a folder. */
function Pill({ drop, says, name, icon, count, ready, to, on, dashed = false }: { drop: string; says: string; name: string; icon: ReactNode; count: number; ready: number; to: string; /** True while its games are on the page. */ on: boolean; dashed?: boolean }) {
  return (
    <Link to={to} aria-current={on ? "page" : undefined} data-drop={drop} data-says={says} title={`Open "${name}"`} className={`flex h-9 ${ready > 0 ? "min-w-40" : "min-w-24"} max-w-64 flex-auto items-center gap-2 rounded-control border px-3 text-left text-sm font-semibold ${on ? "border-link bg-tint text-on-tint" : `hover:border-link ${dashed ? "border-dashed border-line text-soft" : "border-line bg-raised"}`}`}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {ready > 0 && <span className="shrink-0 rounded-full bg-(--color-step-1) px-2 text-on-step-1">{ready} ready</span>}
      <span className="shrink-0 font-medium opacity-75">{count}</span>
    </Link>
  );
}

const COLUMN = "flex min-h-0 w-[min(84vw,340px)] shrink-0 snap-center flex-col rounded-card border border-line bg-page lg:w-auto lg:min-w-[204px] lg:max-w-[380px] lg:flex-1";

/** Sends games to the guide, or to the browser extension where that is installed. */
function GetButtons({ name, games, label, say }: { name: string; games: Entry[]; label: string; say: Say }) {
  return (
    <>
      <button className="btn btn-primary btn-small min-w-0 flex-1 px-2" disabled={games.length === 0} onClick={() => void startGuide(name, games)}>
        <Gamepad2 size={16} aria-hidden />
        <span className="truncate">{label}</span>
      </button>
      {hasExtension() && (
        <button className="btn btn-icon btn-small" disabled={games.length === 0} aria-label="Get games with the extension" title="Get games with the extension" onClick={async () => !(await startExtension(name, games)) && say("The extension did not answer. Reload this page and try again.")}>
          <PanelRight size={16} aria-hidden />
        </button>
      )}
    </>
  );
}

function AreaColumn({ area, on, placed, money, say, onEdit, onTake, onGame, onAsk }: { area: Area; on: boolean; placed: Placed[]; money: (amount: number) => string; say: Say; onEdit: () => void; onTake: (appids: number[]) => void; onGame: (appid: number) => void; onAsk: (appids: number[]) => void }) {
  const sum = areaSum(placed);
  const ready = placed.filter((p) => p.ready).map((p) => p.entry);
  const unasked = area.kind === "friends" ? placed.filter((p) => p.asked.length === 0).map((p) => p.entry.appid) : [];
  const ids = placed.map((p) => p.entry.appid);
  return (
    <section data-area={area.id} data-drop={`${DROP_AREA}${area.id}`} data-says={area.title} aria-label={area.title} className={`${COLUMN} ${on ? "border-link!" : ""}`}>
      <header className="flex min-h-12 items-center gap-2 pt-1 pr-1 pl-3">
        <AreaIcon kind={area.kind} size={17} className="text-link" />
        <ColumnTitle to={`/intentions/${area.id}`} title={area.title} about={sum.games ? `${sum.games} for ${money(sum.final)}` : "No games yet"} onClear={ids.length ? () => onTake(ids) : undefined} />
        <button className="btn btn-quiet btn-icon btn-small" onClick={onEdit} aria-label={`Change "${area.title}"`} title="Change the title, how it is carried out, and the order">
          <Settings2 size={16} aria-hidden />
        </button>
      </header>
      <GameRows games={placed} money={money} ids={ids} empty={EMPTY_TEXT[area.kind]} from={area.id} onMore={onGame} />
      {(ready.length > 0 || unasked.length > 0) && (
        <footer className="flex gap-1.5 p-2 pt-1.5">
          {unasked.length > 0 && (
            <button className="btn btn-small min-w-0 flex-1 px-2" onClick={() => onAsk(unasked)}>
              Ask friends
            </button>
          )}
          {ready.length > 0 && <GetButtons name={area.title} games={ready} label={area.kind === "now" ? `Get ${plural(ready.length, "game")}` : `Get ${ready.length} ready`} say={say} />}
        </footer>
      )}
    </section>
  );
}

function ColumnTitle({ to, title, about, onClear }: { to: string; title: string; about: string; /** Takes every game out, which brings them back into their lists. */ onClear?: () => void }) {
  return (
    <div className="min-w-0 flex-1 leading-tight">
      <h3 className="text-sm">
        {/* On phones the tray covers the list, so it makes way. */}
        <Link to={to} className="flex items-center gap-0.5 hover:text-link hover:underline touch:-my-1.5 touch:py-1.5" title={`Open "${title}" in the list`} onGo={() => !matchMedia("(width >= 64rem)").matches && changeTray({ open: false })}>
          <span className="truncate">{title}</span>
          <ChevronRight size={14} className="shrink-0 text-soft" aria-hidden />
        </Link>
      </h3>
      <p className="flex items-center gap-2 text-xs text-soft">
        <span className="truncate">{about}</span>
        {onClear && (
          <button className="shrink-0 font-semibold text-link underline touch:-my-2 touch:px-2 touch:py-3" title="Take every game out. They return to their lists." aria-label={`Clear "${title}"`} onClick={onClear}>
            Clear
          </button>
        )}
      </p>
    </div>
  );
}

export const EMPTY_TEXT: Record<Area["kind"], string> = {
  now: "Drag games here to get them next. The guide then opens them on Steam one by one.",
  friends: "Drag games here to get them together. Friends can then be asked, and confirm.",
  price: "Drag games here to wait. A message follows once a price is low enough.",
  open: "Drag games here that need more thought.",
};

/** The games of one column. `from` tells dragging where they come from. */
function GameRows({ games, ids, money, empty, from, onMore, onTake }: { games: (Pick<Placed, "entry"> & Partial<Placed>)[]; ids: number[]; money: (amount: number) => string; empty: string; from: string; onMore?: (appid: number) => void; onTake?: (appid: number) => void }) {
  if (games.length === 0) {
    return (
      <p className="flex min-h-0 flex-1 items-center overflow-y-auto px-4 pb-3 text-sm text-soft">
        <span className="touch:hidden">{empty}</span>
        <span className="hidden touch:inline">{from === "collection" ? empty : 'No games yet. Choose "Decide…" beside a game, or press and hold a game and drag it.'}</span>
      </p>
    );
  }
  return (
    <ul data-scroll className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1.5 [scrollbar-width:thin]">
      {games.map(({ entry, ready, text, game }) => (
        <li key={entry.appid} data-held={entry.appid} data-from={from} className="item flex items-center gap-2 rounded-control py-1 pr-0.5 pl-1.5 [--item:44px] hover:bg-panel touch:select-none">
          <Art src={entry.header} name="" className="aspect-[460/215] w-14 shrink-0 cursor-grab rounded-[calc(var(--radius-control)*0.6)]" />
          <span className="min-w-0 flex-1">
            <button className="block max-w-full truncate text-left text-sm font-semibold hover:text-link hover:underline touch:py-1" title={entry.name} onClick={() => openGame(entry.appid, "overview", ids)}>
              {entry.name}
            </button>
            <span className="flex items-center gap-1.5 text-xs">
              {text && entry.price ? <span className="font-bold">{entry.price.text}</span> : <ShortPrice game={entry} />}
              {text && (
                <span className={`truncate ${ready ? "font-semibold text-good" : "text-soft"}`} title={`${text}${game?.price != null ? `. ${money(game.price)} on the day of placing.` : ""}`}>
                  {text}
                </span>
              )}
            </span>
          </span>
          {onMore && (
            <button data-remove className="btn btn-quiet btn-icon btn-small min-w-7!" aria-label={`Plan for ${entry.name}`} title="Plan for this game" onClick={() => onMore(entry.appid)}>
              <Ellipsis size={16} aria-hidden />
            </button>
          )}
          {onTake && (
            <button data-remove className="btn btn-quiet btn-icon btn-small min-w-7!" aria-label={`Take ${entry.name} out of the Collection`} title="Take out of the Collection" onClick={() => onTake(entry.appid)}>
              <X size={16} aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** A place without a meaning of its own, like a desk beside a filing cabinet. Its games are out of sight in the lists, but still belong to their group. */
function CollectionColumn({ on, library, games, onSave, onTake, say }: { on: boolean; library: Library; games: Entry[]; onSave: () => void; onTake: (appids: number[]) => void; say: Say }) {
  const { collection, money } = library;
  const sum = total(games);
  return (
    <section data-area="collection" data-drop={DROP_COLLECTION} data-says="Add to the Collection" aria-label="Collection" className={`${COLUMN} border-dashed bg-transparent! ${on ? "border-link!" : ""}`}>
      <header className="flex min-h-12 items-center gap-2 pt-1 pr-1 pl-3">
        <Inbox size={17} className="shrink-0 text-soft" aria-hidden />
        <ColumnTitle to={`/intentions/${COLLECTION_ID}`} title="Collection" about={sum.games ? `${sum.games} for ${money(sum.final)}` : "Without an intention"} onClear={games.length ? () => onTake(collection) : undefined} />
      </header>
      <GameRows games={games.map((entry) => ({ entry }))} ids={collection} money={money} empty={COLLECTION_TEXT} from="collection" onTake={(appid) => onTake([appid])} />
      {games.length > 0 && (
        <footer className="flex gap-1.5 p-2 pt-1.5">
          <button className="btn btn-small min-w-0 flex-1 px-2" onClick={onSave} title="Save as a folder" aria-label="Save as a folder">
            <FolderPlus size={16} className="shrink-0" aria-hidden />
            Save
          </button>
          <GetButtons name="Collection" games={games.filter(isAvailable)} label={`Get ${games.filter(isAvailable).length}`} say={say} />
        </footer>
      )}
    </section>
  );
}
