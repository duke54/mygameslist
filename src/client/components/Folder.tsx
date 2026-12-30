import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Folder as FolderIcon, FolderInput, FolderPlus, Heart, Inbox, ListFilter, Save, Send, Tag, Undo2, X } from "lucide-react";
import { LIMITS, type DynamicGroup, type Reply } from "../../shared/types";
import { useDisplay } from "../lib/display";
import { useDrag, type Drag } from "../lib/drag";
import { newGroupName, whereAre, type FolderId } from "../lib/folders";
import { arrange, countFilters, dynamicPool, filterEntries, filterReplies, isSetAside, sortEntries, total, type Entry, type SortKey } from "../lib/games";
import { openGame, type GameTab } from "../lib/gameWindow";
import type { Library } from "../lib/useLibrary";
import { useView } from "../lib/view";
import { Collection, DROP_COLLECTION, DROP_LIST } from "./Collection";
import { DisplaySwitch } from "./DisplaySwitch";
import { DynamicDialog } from "./DynamicDialog";
import { GameList } from "./GameList";
import { DROP_NEW, DROP_WISHLIST } from "./GroupRail";
import { PickDialog } from "./PickDialog";
import { FriendFilter } from "./Recommended";
import { RecommendDialog } from "./RecommendDialog";
import { Toolbar } from "./Toolbar";
import { AdSpace, Art, plural, type Say } from "./ui";
import { useArea } from "./Workspace";

interface Props {
  library: Library;
  /** The address of the page, which also keeps the filters. */
  path: string;
  /** A group, "recommended", "dynamic" with or without an ID, or null for the wishlist. */
  current: string | null;
  /** The games in the folder. For a dynamic group, the games that it can choose from. */
  listed: Entry[];
  sortFirst?: SortKey;
  say: Say;
  /** Shown when the folder holds nothing. */
  empty: ReactNode;
  /** Makes the list a dynamic group, whose filters and sorting are saved. `group` is null for a new one. */
  dynamic?: { group: DynamicGroup | null };
  /** Drawn at the top, from the games that the list shows. */
  header?: (games: Entry[]) => ReactNode;
}

interface Pick {
  kind: "move" | "create" | "tag" | "recommend" | "dynamic";
  appids: number[];
  name?: string;
  /** The games come from the collection, which has done its work once they are in a group. */
  held?: boolean;
}

/** The contents of the wishlist, a group, a dynamic group or the recommended games: filters, sections, selection and dragging. */
export function Folder({ library, path, current, listed: contents, sortFirst = "discount", say, empty, dynamic, header }: Props) {
  const { folders, tagNames, money, actions, friends, groups, collection, held } = library;
  const recommended = current === "recommended";
  const group = groups.find((g) => g.id === current);
  const isDynamic = dynamic !== undefined;
  const saved = useView(path, sortFirst, dynamic?.group?.query);
  // An address can name a friend who has been removed since. The criteria of a dynamic group stay as they are,
  // because it would otherwise fill with games that nobody asked for.
  const state = useMemo(() => {
    const { filters } = saved.view;
    const from = filters.from.filter((id) => friends.some((f) => f.id === id));
    return isDynamic || from.length === filters.from.length ? saved : { ...saved, view: { ...saved.view, filters: { ...filters, from } } };
  }, [saved, friends, isDynamic]);
  const { view } = state;
  const [marked, setMarked] = useState<ReadonlySet<number>>(new Set());
  const [dialog, setDialog] = useState<Pick | null>(null);
  const [display, setDisplay] = useDisplay();
  const area = useArea();

  // Games in the collection are out of the way until they are taken out of it. Their folder does not change.
  const listed = useMemo(() => contents.filter((e) => !held.has(e.appid)), [contents, held]);

  const { reply } = view.filters;
  const answered = useMemo(() => (recommended ? filterReplies(listed, reply) : listed), [listed, recommended, reply]);
  const [shown, away] = useMemo(() => {
    const { filters, period, sort, reversed } = view;
    const pool = isDynamic ? dynamicPool(contents, filters, folders) : recommended ? filterReplies(contents, filters.reply) : contents;
    const all = filterEntries(pool, filters, folders, period);
    const here = all.filter((e) => !held.has(e.appid));
    return [sortEntries(here, sort, reversed, period), all.length - here.length];
  }, [contents, held, view, folders, isDynamic, recommended]);
  const { from } = view.filters;
  const sections = useMemo(() => arrange(shown, view.arrange, tagNames, money, from), [shown, view.arrange, tagNames, money, from]);
  /** The list in its present order, through which the game window can leaf. */
  const order = useRef<number[]>([]);
  order.current = [...new Set(sections.flatMap((s) => s.entries.map((e) => e.appid)))];
  const open = useCallback((appid: number, tab: GameTab, at?: "reviews") => openGame(appid, tab, order.current, at), []);
  const setAside = recommended && reply === "open" ? listed.filter(isSetAside).length : 0;

  // Games that have left the folder are no longer selected.
  const chosen = useMemo(() => listed.filter((e) => marked.has(e.appid)), [listed, marked]);
  const selected = useMemo(() => new Set(chosen.map((e) => e.appid)), [chosen]);

  const select = useCallback((appid: number, on: boolean) => {
    setMarked((set) => {
      const next = new Set(set);
      if (on) next.add(appid);
      else next.delete(appid);
      return next;
    });
  }, []);
  const clear = () => setMarked(new Set());
  const removeLabel = useCallback((label: string, appid: number) => void actions.removeLabel(label, [appid]), [actions]);
  const recommend = useCallback((appid: number) => setDialog({ kind: "recommend", appids: [appid] }), []);
  const answer = useCallback(
    async (appid: number, value: Reply | null) => {
      if (await actions.reply(appid, value)) say(value ? "Answer sent to the friends who recommended it." : "Answer withdrawn.");
    },
    [actions, say],
  );

  const { entries } = library;
  /** Reports a move, with a button that puts every game back where it was. `made` is a group that the move created. */
  const report = useCallback(
    (message: string, places: Map<FolderId, number[]>, made?: string) =>
      say(message, {
        label: "Undo",
        run: async () => {
          for (const [folder, appids] of places) if (!(await actions.moveGames(appids, folder))) return;
          if (made) await actions.deleteIfUnused(made);
          say("The move was undone.");
        },
      }),
    [actions, say],
  );
  const move = useCallback(
    async (appids: number[], to: FolderId) => {
      const places = whereAre(groups, appids);
      places.delete(to);
      const moving = [...places.values()].flat();
      const target = groups.find((g) => g.id === to);
      if (moving.length === 0 || !(await actions.moveGames(moving, to))) return false;
      setMarked((set) => new Set([...set].filter((id) => !moving.includes(id))));
      const gone = to === null ? moving.filter((id) => !entries.get(id)?.wishlist).length : 0;
      const name = moving.length === 1 ? (entries.get(moving[0]!)?.name ?? "1 game") : plural(moving.length, "game");
      report(
        `${name} moved to ${target ? `"${target.name}"` : "the wishlist"}.` +
          (gone ? ` ${plural(gone, "game")} no longer on the Steam wishlist ${gone === 1 ? "is" : "are"} not shown there.` : ""),
        places,
      );
      return true;
    },
    [actions, entries, groups, report],
  );
  /** Puts dropped games into a new group at once. It can be renamed on its own page. */
  const dropIntoNew = async (appids: number[], fromCollection: boolean) => {
    const places = whereAre(groups, appids);
    const made = await actions.createGroup(newGroupName(groups), appids);
    if (!made) return;
    setMarked((set) => new Set([...set].filter((id) => !appids.includes(id))));
    if (fromCollection) letGo(appids);
    report(`"${made.name}" created with ${plural(appids.length, "game")}.`, places, made.id);
  };
  const remove = useCallback((appid: number) => void move([appid], null), [move]);

  const letGo = (appids: number[]) => actions.setCollection(collection.filter((id) => !appids.includes(id)));

  const { drag, ghost, box } = useDrag(area, {
    selected,
    onSelect: setMarked,
    canDrop: (appids, key) => {
      const fromCollection = appids.every((id) => held.has(id));
      if (key === DROP_COLLECTION) return !fromCollection;
      if (fromCollection || key === DROP_LIST) return fromCollection;
      const to = key === DROP_WISHLIST ? null : key;
      return key === DROP_NEW || appids.some((id) => (folders.get(id) ?? null) !== to);
    },
    onDrop: (appids, key, fromCollection) => {
      if (key === DROP_COLLECTION) {
        actions.setCollection([...collection, ...appids]);
        setMarked((set) => new Set([...set].filter((id) => !appids.includes(id))));
      } else if (key === DROP_LIST) letGo(appids);
      else if (key === DROP_NEW) void dropIntoNew(appids, fromCollection);
      else {
        const to = key === DROP_WISHLIST ? null : key;
        // Dropped on the folder that it belongs to, a held game only goes back.
        if (fromCollection && appids.every((id) => (folders.get(id) ?? null) === to)) letGo(appids);
        else void move(appids, to).then((moved) => moved && fromCollection && letGo(appids));
      }
    },
  });

  const shownIds = shown.map((e) => e.appid);
  const allShown = shownIds.length > 0 && shownIds.every((id) => selected.has(id));
  const hidden = chosen.length - shownIds.filter((id) => selected.has(id)).length;
  /** Sorts by a column of the grid, or turns the order around when it is already the one in use. */
  const sortBy = (sort: SortKey) => {
    state.change(sort === view.sort ? { reversed: !view.reversed } : { sort, reversed: false });
  };
  const chosenIds = () => shownFirst(chosen, shownIds);

  const saveChanges = async () => {
    const { id, name } = dynamic!.group!;
    if (await actions.updateDynamic(id, { query: saved.query })) say(`"${name}" now uses these criteria.`);
  };
  const isNew = dynamic?.group === null;
  const nothingToSave = countFilters(view.filters) === 0 && !view.filters.text.trim();

  return (
    <>
      {header?.(shown)}
      {/* On phones the space inside the list is used instead, so that games appear sooner. */}
      <div className="mt-4 md:my-5">
        <div className="max-md:hidden">
          <AdSpace place="banner" />
        </div>
      </div>
      {recommended && (
        <div data-still className="mb-4">
          <FriendFilter library={library} entries={answered} filters={view.filters} onChange={state.filter} />
        </div>
      )}
      <div data-still>
        <Toolbar library={library} entries={listed} kind={isDynamic ? "dynamic" : recommended ? "recommended" : "folder"} state={state} startOpen={isNew}>
          {dynamic?.group && saved.edited && (
            <>
              <button className="btn btn-primary" onClick={saveChanges} disabled={nothingToSave}>
                <Save size={18} aria-hidden />
                Save changes
              </button>
              <button className="btn" onClick={saved.reset}>
                <Undo2 size={18} aria-hidden />
                Undo changes
              </button>
            </>
          )}
          {(!dynamic?.group || saved.edited) && (
            <button
              className={`btn ${isNew ? "btn-primary" : "border-dynamic/70"}`}
              onClick={() => setDialog({ kind: "dynamic", appids: [] })}
              disabled={nothingToSave}
              title={nothingToSave ? "Choose at least one filter first" : undefined}
            >
              <ListFilter size={18} className={isNew ? "" : "text-dynamic"} aria-hidden />
              {dynamic?.group ? "Save as new" : "Save as dynamic group"}
            </button>
          )}
        </Toolbar>
        <div className="mt-4">
          <DisplaySwitch display={display} onChange={setDisplay} />
        </div>
      </div>
      <Collection library={library} say={say} onSave={(appids) => setDialog({ kind: "create", appids, held: true })} />
      <div data-drop={DROP_LIST} data-says="Put back in the list" className="min-h-[50dvh] rounded-card">
        <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 pl-3">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={allShown}
              disabled={shown.length === 0}
              onChange={(e) => setMarked(e.target.checked ? new Set([...selected, ...shownIds]) : new Set())}
            />
            Select all shown
          </label>
          <p role="status" className="text-soft">
            {library.loading
              ? `Loading ${entries.size.toLocaleString("en")} of ${plural(library.expected, "game")}…`
              : `${plural(shown.length, "game")}, ${money(total(shown).final)}${away ? ` (${away} more in the Collection)` : ""}`}
          </p>
        </div>

        {setAside > 0 && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 pl-3 text-sm text-soft">
            {plural(setAside, "game")} already owned or not wanted {setAside === 1 ? "is" : "are"} hidden.
            <button className="min-h-11 font-semibold text-link underline" onClick={() => state.filter({ reply: "all" })}>
              Show all answers
            </button>
          </p>
        )}

        {listed.length > 0 && shown.length === 0 && !library.loading && (
          <div className="panel mt-3 p-8 text-center">
            <p className="text-lg font-semibold">{away ? "Every matching game is in the Collection" : dynamic?.group && !saved.edited ? "No game meets the criteria at the moment" : "No games match these filters"}</p>
            {dynamic?.group && !saved.edited ? (
              <p className="mt-2 text-soft">Games appear here by themselves as soon as they meet the criteria.</p>
            ) : (
              <button className="btn mt-4" onClick={state.clear}>
                Clear all filters
              </button>
            )}
          </div>
        )}
        {contents.length > 0 && listed.length === 0 && !library.loading && (
          <div className="panel mt-3 p-8 text-center">
            <p className="text-lg font-semibold">Every game of this list is in the Collection</p>
            <p className="mt-2 text-soft">Games return here when they are taken out of it.</p>
          </div>
        )}
        {contents.length === 0 && !library.loading && empty && <div className="panel mt-3 p-8 text-center">{empty}</div>}
        {sections.map((section, s) => (
          <div key={section.key}>
            {section.title && <SectionHeading section={section} money={money} onSave={(appids) => setDialog({ kind: "create", appids, name: section.title })} />}
            <div className="mt-3">
              <GameList
                entries={section.entries}
                display={display}
                tagNames={tagNames}
                money={money}
                period={view.period}
                selected={selected}
                onSelect={select}
                onRemove={group && remove}
                onRemoveLabel={removeLabel}
                onRecommend={recommend}
                onReply={answer}
                sorting={{ sort: view.sort, reversed: view.reversed, onSort: sortBy }}
                ad={s === 0}
                onOpen={open}
              />
            </div>
          </div>
        ))}
      </div>

      {chosen.length > 0 && (
        <SelectionBar
          chosen={chosen}
          hidden={hidden}
          money={money}
          onMove={() => setDialog({ kind: "move", appids: chosenIds() })}
          onCollect={() => {
            actions.setCollection([...collection, ...chosenIds()]);
            clear();
          }}
          onTag={() => setDialog({ kind: "tag", appids: chosenIds() })}
          onRecommend={() => setDialog({ kind: "recommend", appids: chosenIds() })}
          onClear={clear}
        />
      )}

      <div ref={box} aria-hidden className="pointer-events-none fixed z-30 hidden rounded-sm border border-link bg-primary/25" />
      {drag && <DropTray library={library} current={current} />}
      {drag && <Ghost ref={ghost} drag={drag} library={library} />}

      {dialog?.kind === "dynamic" && <DynamicDialog library={library} view={view} current={current} say={say} onClose={() => setDialog(null)} />}
      {dialog?.kind === "recommend" && <RecommendDialog library={library} appids={dialog.appids} say={say} onDone={clear} onClose={() => setDialog(null)} />}
      {(dialog?.kind === "move" || dialog?.kind === "create") && (
        <PickDialog
          title={dialog.kind === "move" ? `Move ${plural(dialog.appids.length, "game")}` : dialog.appids.length ? `New group with ${plural(dialog.appids.length, "game")}` : "Create a group"}
          newLabel={dialog.kind === "move" ? "New group" : "Group name"}
          initialName={dialog.name}
          maxLength={LIMITS.nameLength}
          choices={
            dialog.kind === "move"
              ? [
                  ...(dialog.appids.some((id) => folders.has(id)) ? [{ key: DROP_WISHLIST, name: "Wishlist", note: plural(library.onWishlist, "game") }] : []),
                  ...groups.filter((g) => g !== group).map((g) => ({ key: g.id, name: g.name, note: plural(g.appids.filter((id) => !held.has(id)).length, "game") })),
                ]
              : []
          }
          onCreate={async (name) => {
            const places = whereAre(groups, dialog.appids);
            const made = await actions.createGroup(name, dialog.appids);
            if (made && dialog.appids.length === 0) say(`Group "${made.name}" created.`);
            else if (made) {
              clear();
              if (dialog.held) letGo(dialog.appids);
              report(`Group "${made.name}" created with ${plural(dialog.appids.length, "game")}.`, places);
            }
            return made;
          }}
          onPick={(key) => move(dialog.appids, key === DROP_WISHLIST ? null : key)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "tag" && (
        <PickDialog
          title={`Tag ${plural(dialog.appids.length, "game")}`}
          newLabel="New tag, such as a mechanic or art style"
          maxLength={LIMITS.labelLength}
          choices={Object.entries(library.labels).map(([label, ids]) => ({ key: label, name: label, note: plural(ids.length, "game") }))}
          {...(() => {
            const add = async (label: string) => {
              const done = await actions.addLabel(label, dialog.appids);
              if (done) {
                say(`Tag "${label}" added.`);
                clear();
              }
              return done;
            };
            return { onCreate: add, onPick: add };
          })()}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** Selected games in the order of the list, then those that the filters hide. */
function shownFirst(chosen: Entry[], shownIds: number[]): number[] {
  const ids = new Set(chosen.map((e) => e.appid));
  return [...new Set([...shownIds.filter((id) => ids.has(id)), ...ids])];
}

/** The folders, shown at the bottom of small screens during a drag, where the folder list may be out of sight. */
function DropTray({ library, current }: { library: Library; current: string | null }) {
  const place = "flex min-h-12 min-w-0 max-w-full items-center gap-2 rounded-control border border-line bg-raised px-3 font-semibold";
  return (
    <div data-tray data-scroll className="fixed inset-x-0 bottom-0 z-40 max-h-[45dvh] overflow-y-auto border-t border-link bg-panel p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
      <p className="mb-2 text-sm text-soft">Drop here</p>
      <div className="flex flex-wrap gap-2">
        <div data-drop={DROP_COLLECTION} data-says="Add to the Collection" className={place}>
          <Inbox size={18} className="shrink-0 text-soft" aria-hidden />
          Collection
        </div>
        {current !== null && (
          <div data-drop={DROP_WISHLIST} data-name="Wishlist" className={place}>
            <Heart size={18} className="shrink-0 text-deal" aria-hidden />
            Wishlist
          </div>
        )}
        {library.groups
          .filter((g) => g.id !== current)
          .map((g) => (
            <div key={g.id} data-drop={g.id} data-name={g.name} className={place}>
              <FolderIcon size={18} className="shrink-0 text-link" aria-hidden />
              <span className="truncate">{g.name}</span>
            </div>
          ))}
        <div data-drop={DROP_NEW} data-name="New group" className={place}>
          <FolderPlus size={18} className="shrink-0 text-good" aria-hidden />
          New group
        </div>
      </div>
    </div>
  );
}

/** The games being dragged, drawn beside the pointer. */
function Ghost({ ref, drag, library }: { ref: React.Ref<HTMLDivElement>; drag: Drag; library: Library }) {
  const games = drag.appids.slice(0, 3).flatMap((id) => library.entries.get(id) ?? []);
  const count = drag.appids.length;
  return (
    // It starts outside the window, until the first frame puts it beside the pointer.
    <div ref={ref} aria-hidden className="pointer-events-none fixed left-0 top-0 z-50" style={{ transform: "translate(-999px, 0)" }}>
      <div className={`absolute w-[150px] ${drag.touch ? "-left-[75px] bottom-8" : "left-4 top-4"}`}>
        <div className="relative aspect-[460/215]">
          {games.map((g, i) => (
            <div key={g.appid} className="absolute inset-0 overflow-hidden rounded-control border border-link shadow-lg" style={{ transform: `translate(${i * 6}px, ${i * 6}px)`, zIndex: 3 - i }}>
              <Art src={g.header} name={g.name} className="size-full" />
            </div>
          ))}
          {count > 1 && <span className="absolute -right-3 -top-3 z-10 min-w-8 rounded-full bg-deal px-2 py-0.5 text-center font-bold text-on-deal">{count}</span>}
        </div>
        <p className={`mt-4 w-max max-w-[240px] truncate rounded-control border px-2.5 py-1 text-sm font-semibold ${drag.over ? "border-link bg-primary text-on-primary" : "border-line bg-raised text-soft"}`}>
          {drag.over ?? (count > 1 ? plural(count, "game") : (games[0]?.name ?? "1 game"))}
        </p>
      </div>
    </div>
  );
}

function SectionHeading({ section, money, onSave }: { section: { title: string; entries: Entry[] }; money: (amount: number) => string; onSave: (appids: number[]) => void }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h2 className="text-xl">{section.title}</h2>
      <div className="flex items-center gap-3">
        <span className="text-soft">
          {plural(section.entries.length, "game")}, {money(total(section.entries).final)}
        </span>
        <button className="btn" onClick={() => onSave(section.entries.map((e) => e.appid))}>
          <FolderPlus size={18} aria-hidden />
          Save as group
        </button>
      </div>
    </div>
  );
}

function SelectionBar(props: { chosen: Entry[]; hidden: number; money: (amount: number) => string; onMove: () => void; onCollect: () => void; onTag: () => void; onRecommend: () => void; onClear: () => void }) {
  const sum = total(props.chosen);
  return (
    <section data-still aria-label="Selected games" className="sticky bottom-0 z-10 mt-6 rounded-t-card border border-b-0 border-link bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 max-[359px]:px-2">
        <p className="font-semibold">
          {plural(sum.games, "game")} selected, <span className="text-lg font-bold">{props.money(sum.final)}</span>
          {sum.regular > sum.final && <span className="text-soft"> (saves {props.money(sum.regular - sum.final)})</span>}
          {props.hidden > 0 && <span className="text-soft">, {props.hidden} hidden by filters</span>}
        </p>
        <div className="flex gap-2 max-sm:w-full max-sm:gap-1.5 max-sm:[&>.btn]:px-1.5 max-[359px]:[&>.btn]:px-1 max-[359px]:[&>.btn]:text-sm max-sm:[&>.btn:not(.icon-only)]:flex-1 max-[430px]:[&>.btn:not(.icon-only)>svg]:hidden">
          <button className="btn btn-primary" onClick={props.onMove}>
            <FolderInput size={18} aria-hidden />
            Move to…
          </button>
          <button className="btn" onClick={props.onCollect}>
            <Inbox size={18} aria-hidden />
            Collect
          </button>
          <button className="btn" onClick={props.onTag}>
            <Tag size={18} aria-hidden />
            Tag
          </button>
          <button className="btn icon-only max-sm:min-w-11" onClick={props.onRecommend}>
            <Send size={18} aria-hidden />
            <span className="max-sm:sr-only">Recommend</span>
          </button>
          <button className="btn btn-quiet btn-icon icon-only" onClick={props.onClear} aria-label="Clear the selection" title="Clear the selection">
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}
