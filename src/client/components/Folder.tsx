import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FolderHeart, FolderPlus, Inbox, Tag, X } from "lucide-react";
import { LIMITS, type AreaKind, type DynamicGroup, type Reply } from "../../shared/types";
import { FIRST_AREAS } from "../../shared/intentions";
import { inside, tree } from "../../shared/tree";
import { useActionsPlace } from "../lib/actionsPlace";
import { useFilterColumn } from "../lib/columns";
import { describe } from "../lib/criteria";
import { useDisplay } from "../lib/display";
import { useDrag, type Drag } from "../lib/drag";
import { newGroupName, pathName, whereAre, WISHLIST_UNSORTED, type FolderId } from "../lib/folders";
import { ALL_AREAS, arrange, dynamicPool, filterEntries, filterReplies, isAvailable, isFiltered, isSetAside, onScreen, sortEntries, total, type Entry, type SortKey } from "../lib/games";
import { openGame, type GameTab } from "../lib/gameWindow";
import { useGroupSelection } from "../lib/groupSelection";
import type { Library } from "../lib/useLibrary";
import { DROP_AREA, DROP_NEW_AREA } from "../lib/intentions";
import { startGuide } from "../lib/guideWindows";
import { usePlacing } from "../lib/useIntend";
import { useReportPlaced } from "../lib/placedLink";
import { usePinned } from "../lib/stack";
import { useView, type ViewState } from "../lib/view";
import { useLarge, useWide } from "../lib/wide";
import { CollectionBox, DROP_COLLECTION } from "./CollectionBox";
import { DROP_NEW_IN, DROP_NEW_TAG, DROP_TAG, GroupTile } from "./Dashboard";
import { DynamicDialog } from "./DynamicDialog";
import { FilterAside, FilterDrawer, type FilterProps } from "./FilterColumn";
import { GameList } from "./GameList";
import { GatheredDialogs } from "./GatheredDialogs";
import { DROP_WISHLIST, groupChoices } from "./GroupDialogs";
import { GroupIcon } from "./GroupIcon";
import { DROP_NEW } from "./GroupRail";
import { InBottom, ListActions } from "./ListActions";
import { AreaDialog, AreaIcon, PlanDialog } from "./Intentions";
import { DROP_LIST } from "./IntentionTray";
import { PickDialog } from "./PickDialog";
import { RecommendDialog } from "./RecommendDialog";
import { SectionMenu } from "./SectionMenu";
import { SortRow } from "./SortRow";
import { AdSpace, Art, plural, SelectionBox, type Say } from "./ui";
import { useArea } from "./Workspace";

interface Props {
  library: Library;
  /** The address of the page, which also keeps the filters. */
  path: string;
  /** A group, "recommended", "dynamic:" or "area:" with an ID, "all" for the whole wishlist, or null for its games in no group. */
  current: string | null;
  /** The games in the folder. For a dynamic list, the games that it can choose from. */
  listed: Entry[];
  sortFirst?: SortKey;
  say: Say;
  /** Shown when the folder holds nothing. */
  empty: ReactNode;
  /** Makes this a dynamic list, whose filters are saved. */
  dynamic?: { group: DynamicGroup };
  /** Makes this the folder of an intention. */
  intention?: { id: string; title: string };
  /** Draws the top of the page, from the games that meet the filters and the state of the list. */
  header: (games: Entry[], state: ViewState) => ReactNode;
}

interface Pick {
  kind: "move" | "create" | "tag" | "recommend" | "dynamic" | "area" | "plan" | "ask" | "intend" | "share" | "alert";
  appids: number[];
  /** The games are those of the Collection, so the selection in the list stays. */
  gathered?: boolean;
  name?: string;
}

/** The contents of the wishlist, a group, a dynamic list or the recommended games: filters, sections, selection and dragging. */
export function Folder({ library, path, current, listed: own, sortFirst = "discount", say, empty, dynamic, intention, header }: Props) {
  const { folders, places, branches, tagNames, money, actions, friends, groups, held, labels } = library;
  const recommended = current === "recommended";
  const group = groups.find((g) => g.id === current);
  const isDynamic = dynamic !== undefined;
  const saved = useView(path, sortFirst, dynamic?.group.query);
  // An address can name a friend who has been removed since. The criteria of a dynamic list stay as they are,
  // because it would otherwise fill with games that nobody asked for.
  const state = useMemo(() => {
    const { filters } = saved.view;
    const from = filters.from.filter((id) => friends.some((f) => f.id === id));
    return isDynamic || from.length === filters.from.length ? saved : { ...saved, view: { ...saved.view, filters: { ...filters, from } } };
  }, [saved, friends, isDynamic]);
  const { view } = state;
  const [marked, setMarked] = useState<ReadonlySet<number>>(new Set());
  const [dialog, setDialog] = useState<Pick | null>(null);
  const [display] = useDisplay();
  const area = useArea();
  const wide = useWide();
  const [drawer, setDrawer] = useState(false);
  const [column, showColumn] = useFilterColumn();
  const { intend, collect: putInCollection, takeOut } = usePlacing(library, say);

  const inner = useMemo(() => (group ? inside(groups, group.id) : []), [groups, group]);
  const { deep } = view.filters;
  const listed = useMemo(() => (group && deep ? (branches.get(group.id) ?? own) : own), [group, deep, branches, own]);

  const { reply } = view.filters;
  const { filters, period, sort, reversed } = view;
  /** What the filters choose from. */
  const pool = useMemo(() => (isDynamic ? dynamicPool(listed, filters, places) : recommended ? filterReplies(listed, filters.reply) : listed), [listed, filters, places, isDynamic, recommended]);
  const matching = useMemo(() => filterEntries(pool, filters, places, period), [pool, filters, places, period]);
  const isIntention = intention !== undefined;
  const shown = useMemo(() => sortEntries(onScreen(matching, view, isIntention), sort, reversed, period), [matching, view, sort, reversed, period, isIntention]);
  /** Games of this list that lie in the Collection, and those out of sight because they have an intention. */
  const gathered = matching.filter((e) => e.collected).length;
  const away = matching.length - shown.length - (view.collected ? 0 : gathered);
  // The link to them stands in the header of the intentions panel.
  useReportPlaced(!library.loading && (away > 0 || filters.area === ALL_AREAS) ? away : null, () => state.filter({ area: away > 0 ? ALL_AREAS : null }));
  const criteria = describe(filters, period, library);
  const { from } = view.filters;
  const sections = useMemo(() => arrange(shown, view.arrange, tagNames, money, from), [shown, view.arrange, tagNames, money, from]);
  const split = view.arrange !== "none" && sections.length > 0;
  const selectLine = usePinned("select");
  /** The list in its present order, through which the game window can leaf. */
  const order = useRef<number[]>([]);
  order.current = [...new Set(sections.flatMap((s) => s.entries.map((e) => e.appid)))];
  const open = useCallback((appid: number, tab: GameTab, at?: "reviews") => openGame(appid, tab, order.current, at), []);
  const setAside = recommended && reply === "open" ? listed.filter(isSetAside).length : 0;

  // Games that have left the folder are no longer selected.
  const chosen = useMemo(() => listed.filter((e) => marked.has(e.appid)), [listed, marked]);
  const selected = useMemo(() => new Set(chosen.map((e) => e.appid)), [chosen]);

  // Games and groups have different actions, so one selection ends the other.
  const groupSelection = useGroupSelection();
  const { ids: groupIds, clear: clearGroups } = groupSelection;
  useEffect(() => {
    if (marked.size > 0) clearGroups();
  }, [marked]);
  useEffect(() => {
    if (groupIds.size > 0) setMarked(new Set());
  }, [groupIds]);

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
  /** Puts every game back where it was before a move. `collected` were in the Collection, and `made` is a group that the move created. */
  const putBack = useCallback(
    async (before: Map<FolderId, number[]>, collected: number[], made?: string) => {
      for (const [folder, appids] of before) if (!(await actions.moveGames(appids, folder))) return;
      if (collected.length && !(await actions.collect(collected))) return;
      if (made) await actions.deleteIfUnused(made);
      say("The move was undone.");
    },
    [actions, say],
  );
  /** Reports a move, with a button that puts every game back. */
  const report = useCallback(
    (message: string, before: Map<FolderId, number[]>, collected: number[], made?: string) => say(message, { label: "Undo", run: () => void putBack(before, collected, made) }),
    [say, putBack],
  );
  const move = useCallback(
    async (appids: number[], to: FolderId) => {
      const collected = appids.filter((id) => held.has(id));
      const before = whereAre(groups, appids);
      before.delete(to);
      const moving = [...before.values()].flat();
      const target = groups.find((g) => g.id === to);
      // Gathered games that are in this folder anyway only leave the Collection.
      if (moving.length === 0) {
        if (collected.length) await takeOut(collected);
        return collected.length > 0;
      }
      if (!(await actions.moveGames(appids, to))) return false;
      setMarked((set) => new Set([...set].filter((id) => !moving.includes(id))));
      const gone = to === null ? moving.filter((id) => !entries.get(id)?.wishlist).length : 0;
      const name = moving.length === 1 ? (entries.get(moving[0]!)?.name ?? "1 game") : plural(moving.length, "game");
      report(
        `${name} moved to "${target?.name ?? WISHLIST_UNSORTED}".` +
          (gone ? ` ${plural(gone, "game")} no longer on the Steam wishlist ${gone === 1 ? "is" : "are"} not shown there.` : ""),
        before,
        collected,
      );
      return true;
    },
    [actions, entries, groups, held, report, takeOut],
  );
  /** Puts dropped games into a new group at once. It can be renamed on its own page. */
  const dropIntoNew = async (appids: number[], parent: string | null) => {
    const before = whereAre(groups, appids);
    const collected = appids.filter((id) => held.has(id));
    const made = await actions.createGroup(newGroupName(groups), appids, parent);
    if (!made) return;
    setMarked((set) => new Set([...set].filter((id) => !appids.includes(id))));
    report(`"${made.name}" created with ${plural(appids.length, "game")}.`, before, collected, made.id);
  };
  const tag = async (label: string, appids: number[]) => {
    const has = new Set(labels[label]);
    const added = appids.filter((id) => !has.has(id));
    const done = await actions.addLabel(label, appids);
    if (done) say(`Tag "${label}" added to ${plural(appids.length, "game")}.`, { label: "Undo", run: () => void actions.removeLabel(label, added) });
    return done;
  };
  const remove = useCallback((appid: number) => void move([appid], null), [move]);

  /** Placed games leave the screen, so they are no longer selected. */
  const unmark = (appids: number[]) => setMarked((set) => new Set([...set].filter((id) => !appids.includes(id))));
  const place = async (appids: number[], to: string | null) => {
    if (await intend(appids, to)) unmark(appids);
  };
  /** In the folder of an intention, the button beside a game takes it out of there. */
  const { id: here } = intention ?? { id: null };
  const withdraw = useCallback((appid: number) => void intend([appid], null), [intend]);
  const openPlan = useCallback((appid: number) => setDialog({ kind: "plan", appids: [appid] }), []);
  const plans = useMemo(() => new Map([...library.placed.values()].flat().map((p) => [p.entry.appid, p])), [library.placed]);
  const planned = dialog?.kind === "plan" ? library.entries.get(dialog.appids[0]!) : undefined;
  const collect = (appids: number[]) => {
    unmark(appids);
    void putInCollection(appids);
  };
  /** Moves gathered games to the first intention of a kind, which is made if there is none. `first` is said before the report. */
  const settle = async (appids: number[], kind: AreaKind, first: string): Promise<boolean> => {
    const there = library.areas.find((a) => a.kind === kind);
    if (there) return intend(appids, there.id, first);
    const made = await actions.createArea(FIRST_AREAS.find((a) => a.kind === kind)!.title, kind, null);
    if (!made || !(await actions.placeInArea(appids, made.id))) return false;
    say(`${first}${plural(appids.length, "game")}: "${made.title}".`);
    return true;
  };
  /** Puts gathered games in a folder of their own, before an action that belongs to a folder. */
  const keep = async (name: string, appids: number[]) => {
    const before = whereAre(groups, appids);
    const folder = await actions.createGroup(name, appids);
    return folder && { folder, undo: () => void putBack(before, appids, folder.id) };
  };

  const { drag, ghost, box } = useDrag(area, {
    selected,
    groups: groupSelection,
    canTag: (label, appids) => appids.some((id) => !labels[label]?.includes(id)),
    onTag: (label, appids) => void tag(label, appids),
    onSelect: setMarked,
    canDrop: (appids, key, from) => {
      if (key === DROP_COLLECTION) return appids.some((id) => !held.has(id));
      if (key === DROP_NEW_TAG || key === DROP_NEW_AREA) return true;
      if (key.startsWith(DROP_TAG)) return appids.some((id) => !labels[key.slice(DROP_TAG.length)]?.includes(id));
      if (key.startsWith(DROP_AREA)) return appids.some((id) => held.has(id) || entries.get(id)?.area?.id !== key.slice(DROP_AREA.length));
      if (key === DROP_LIST) return from !== null && from !== here;
      if (key === DROP_NEW || key.startsWith(DROP_NEW_IN)) return true;
      const to = key === DROP_WISHLIST ? null : key;
      return appids.some((id) => held.has(id) || (folders.get(id) ?? null) !== to);
    },
    onDrop: (appids, key, from) => {
      if (key === DROP_COLLECTION) {
        collect(appids);
      } else if (key === DROP_LIST) {
        if (from === DROP_COLLECTION) void takeOut(appids);
        else if (here) void place(appids, here);
        else void intend(appids, null);
      } else if (key === DROP_NEW_TAG) setDialog({ kind: "tag", appids });
      // Tagged games stay where they are, and stay selected for the next tag.
      else if (key.startsWith(DROP_TAG)) void tag(key.slice(DROP_TAG.length), appids);
      else if (key === DROP_NEW_AREA) setDialog({ kind: "area", appids });
      else if (key.startsWith(DROP_AREA)) void place(appids, key.slice(DROP_AREA.length));
      else if (key === DROP_NEW) void dropIntoNew(appids, null);
      else if (key.startsWith(DROP_NEW_IN)) void dropIntoNew(appids, key.slice(DROP_NEW_IN.length));
      // Groups stand apart from the intentions: a game changes its group and keeps its intention.
      else void move(appids, key === DROP_WISHLIST ? null : key);
    },
  });

  /** Groups inside this one are listed like the games: as rows, or as small boxes. */
  const tiled = display.layout !== "rows" && display.layout !== "grid";
  const shownIds = shown.map((e) => e.appid);
  const allShown = shownIds.length > 0 && shownIds.every((id) => selected.has(id));
  const hidden = chosen.length - shownIds.filter((id) => selected.has(id)).length;
  /** Sorts by a column of the grid, or turns the order around when it is already the one in use. */
  const sortBy = (sort: SortKey) => {
    state.change(sort === view.sort ? { reversed: !view.reversed } : { sort, reversed: false });
  };
  const chosenIds = () => shownFirst(chosen, shownIds);
  /** Ends the selection, unless the action was for the games of the Collection. */
  const finished = () => dialog?.gathered || clear();

  const saveChanges = async () => {
    const { id, name } = dynamic!.group;
    if (await actions.updateDynamic(id, { query: saved.criteria })) say(`"${name}" now uses these filters.`);
  };
  const filterProps: FilterProps = {
    library,
    entries: pool,
    kind: isDynamic ? "dynamic" : recommended ? "recommended" : intention ? "intention" : current === "all" ? "wishlist" : "folder",
    state,
    criteria,
    dynamic,
    hasInner: inner.length > 0,
    onSave: () => void saveChanges(),
    onSaveAs: () => {
      setDrawer(false);
      setDialog({ kind: "dynamic", appids: [] });
    },
  };
  // Once there were chips, their line stays, so that removing the last one does not move the list.
  const hadChips = useRef(false);
  hadChips.current ||= criteria.length > 0;

  const beside = wide && column;
  /** Large windows have "Select all" and the totals in the line with the sorting, which leaves more room for the games. */
  const oneLine = useLarge();
  const selection = {
    areas: library.areas,
    chosen,
    hidden,
    money,
    onMove: () => setDialog({ kind: "move", appids: chosenIds() }),
    onIntend: (to: string | null) => (to === "new" ? setDialog({ kind: "area", appids: chosenIds() }) : void place(chosenIds(), to)),
    onCollect: () => collect(chosenIds()),
    onTag: () => setDialog({ kind: "tag", appids: chosenIds() }),
    onRecommend: () => setDialog({ kind: "recommend", appids: chosenIds() }),
    onGet: () => void startGuide(plural(chosen.length, "game"), chosen.filter(isAvailable)),
    onClear: clear,
  } as const;

  const [actionsPlace] = useActionsPlace();
  const actionsOnTop = oneLine && actionsPlace === "top" && chosen.length > 0;

  const gathering = (
    <CollectionBox
      library={library}
      hidden={library.loading || gathered === 0 ? null : view.collected ? 0 : gathered}
      onShow={() => state.change({ collected: !view.collected })}
      onAction={(kind) => setDialog({ kind, appids: library.collection.appids, gathered: true })}
      onGet={(appids) => void settle(appids, "now", "")}
      onTakeOut={(appids) => void takeOut(appids)}
      say={say}
    />
  );
  const selectAll = (
    <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-3 text-sm lg:mr-2 lg:min-h-9">
      <input
        type="checkbox"
        className="size-5 accent-primary"
        checked={allShown}
        disabled={shown.length === 0}
        onChange={(e) => setMarked(e.target.checked ? new Set([...selected, ...shownIds]) : new Set())}
      />
      Select all
    </label>
  );
  const totals = (
    <p role="status" className="shrink-0 text-sm text-soft max-md:ml-auto">
      {library.loading
        ? `Loading ${entries.size.toLocaleString("en")} of ${plural(library.expected, "game")}…`
        : `${plural(shown.length, "game")}, ${money(total(shown).final)}`}
    </p>
  );

  return (
    <div className={`grid min-h-full grid-cols-[minmax(0,1fr)] items-start ${beside ? "xl:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
      <div className="min-w-0 pb-6">
        {header(matching, state)}
        {oneLine && gathering}
        <SortRow library={library} state={state} filters={criteria.length} filtering={beside} onFilters={() => (wide ? showColumn(true) : setDrawer(true))} {...(oneLine && { before: selectAll, after: totals })} />
        {/* Small windows have "Select all" in the line below this one. */}
        {!oneLine && gathering}
        {(!oneLine || split || criteria.length > 0 || actionsOnTop) && (
          <div ref={selectLine} data-top data-still className="sticky top-(--top-select) z-6 bg-page">
            {(!oneLine || criteria.length > 0) && (
              <div className="flex min-h-11 flex-wrap items-center gap-x-4 px-3 lg:min-h-10 lg:px-4">
                {!oneLine && selectAll}
                <div className={`flex h-11 lg:h-10 min-w-0 flex-1 items-center gap-1.5 overflow-x-auto max-md:order-1 max-md:basis-full [scrollbar-width:none] ${hadChips.current ? "" : "max-md:hidden"}`}>
                  {criteria.map((c) => (
                    <button key={c.key} className="flex min-h-8 max-w-[260px] shrink-0 items-center gap-1.5 rounded-full border border-transparent bg-tint pr-2 pl-3 text-sm font-semibold text-on-tint hover:border-link touch:min-h-10" title="Remove this filter" onClick={() => state.filter(c.off)}>
                      <span className="truncate">{c.text}</span>
                      <X size={14} className="shrink-0" aria-hidden />
                    </button>
                  ))}
                  {criteria.length > 1 && (
                    <button className="min-h-8 shrink-0 px-2 text-sm font-semibold text-link underline touch:min-h-10" onClick={state.clear}>
                      Clear all
                    </button>
                  )}
                </div>
                {!oneLine && totals}
              </div>
            )}
            {split && <SectionMenu sections={sections} />}
            {actionsOnTop && <ListActions top {...selection} />}
          </div>
        )}
        <div data-drop={DROP_LIST} data-says={intention ? intention.title : "Back to its list"} className="min-h-[50dvh]">
          {dynamic && saved.edited && !wide && (
            <div data-still className="mx-3 flex flex-wrap items-center gap-2 rounded-control border border-dynamic/60 bg-dynamic/10 px-3 py-1.5 lg:mx-4">
              <span className="mr-auto text-sm">The filters differ from the saved ones.</span>
              <button className="btn btn-small btn-primary px-3" onClick={() => void saveChanges()} disabled={criteria.length === 0}>
                Save
              </button>
              <button className="btn btn-small px-3" onClick={saved.reset}>
                Undo
              </button>
            </div>
          )}
          {inner.length > 0 && !isFiltered(filters.area === ALL_AREAS ? { ...filters, area: null } : filters) && (
            <ul data-still aria-label="Folders inside this one" className={`mt-1 mb-3 grid gap-2 px-3 lg:px-4 ${tiled ? "grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))]" : "grid-cols-[minmax(0,1fr)]"}`}>
              {inner.map((g) => (
                <li key={g.id} className="min-w-0">
                  <GroupTile library={library} group={g} wide={!tiled} listed />
                </li>
              ))}
            </ul>
          )}

          {setAside > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 px-3 text-sm text-soft lg:px-4">
              {plural(setAside, "game")} already owned or not wanted {setAside === 1 ? "is" : "are"} hidden.
              <button className="min-h-11 font-semibold text-link underline" onClick={() => state.filter({ reply: "all" })}>
                Show all answers
              </button>
            </p>
          )}

          {listed.length > 0 && shown.length === 0 && !library.loading && (
            <div className="panel mx-3 mt-3 p-8 text-center lg:mx-4">
              <p className="text-lg font-semibold">{matching.length ? "Every game here has been placed" : dynamic && !saved.edited ? "No game meets the filters at the moment" : "No games match these filters"}</p>
              {matching.length ? (
                <>
                  <p className="mt-2 text-soft">The games {away && gathered ? "have an intention or are in the Collection" : away ? "have an intention" : "are in the Collection"}. They return here when they are taken out.</p>
                  <button className="btn mt-4" onClick={() => state.change({ collected: gathered > 0, filters: away ? { ...filters, area: ALL_AREAS } : filters })}>
                    Show placed games
                  </button>
                </>
              ) : dynamic && !saved.edited ? (
                <p className="mt-2 text-soft">Games appear here by themselves as soon as they meet the filters.</p>
              ) : (
                <button className="btn mt-4" onClick={state.clear}>
                  Clear all filters
                </button>
              )}
            </div>
          )}
          {listed.length === 0 && inner.length === 0 && !library.loading && empty && <div className="panel mx-3 mt-3 p-8 text-center lg:mx-4">{empty}</div>}
          <GameList
            sections={sections}
            heading={(section) => <SectionHeading section={section} money={money} onSave={(appids) => setDialog({ kind: "create", appids, name: section.title })} />}
            pinned
            plans={plans}
            onPlan={openPlan}
            display={display}
            tagNames={tagNames}
            money={money}
            period={view.period}
            selected={selected}
            onSelect={select}
            onRemove={intention ? withdraw : group && remove}
            removeFrom={intention ? "the intention" : "the folder"}
            onRemoveLabel={removeLabel}
            onRecommend={recommend}
            onReply={answer}
            areas={library.areas}
            onIntend={intend}
            sorting={{ sort: view.sort, reversed: view.reversed, onSort: sortBy }}
            ad
            onOpen={open}
          />
        </div>
        <div className="mt-8">
          <AdSpace place="banner" />
        </div>

        {chosen.length > 0 && !actionsOnTop && (
          <InBottom>
            <ListActions {...selection} />
          </InBottom>
        )}
      </div>
      {beside && <FilterAside {...filterProps} onHide={() => showColumn(false)} />}
      {!wide && drawer && <FilterDrawer {...filterProps} shown={matching.length} onClose={() => setDrawer(false)} />}

      <SelectionBox ref={box} />
      {drag && drag.tag === undefined && <DropTray library={library} current={current} />}
      {drag && <Ghost ref={ghost} drag={drag} library={library} />}

      {planned && <PlanDialog entry={planned} library={library} onIntend={intend} say={say} onClose={() => setDialog(null)} />}
      {dialog?.kind === "dynamic" && <DynamicDialog library={library} view={view} current={current} say={say} onClose={() => setDialog(null)} />}
      {dialog?.kind === "area" && <AreaDialog library={library} area={null} appids={dialog.appids} say={say} onDone={finished} onClose={() => setDialog(null)} />}
      {(dialog?.kind === "share" || dialog?.kind === "alert" || (dialog?.kind === "recommend" && dialog.gathered)) && (
        <GatheredDialogs
          kind={dialog.kind}
          library={library}
          appids={dialog.appids}
          say={say}
          onKeep={keep}
          onWait={async (appids, targets) => (await settle(appids, "price", "Alert set. ")) && (targets.length === 0 || (await actions.setTargets(targets)) !== null)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "recommend" && !dialog.gathered && <RecommendDialog library={library} appids={dialog.appids} say={say} onDone={finished} onClose={() => setDialog(null)} />}
      {dialog?.kind === "ask" && <RecommendDialog asking library={library} appids={dialog.appids} say={say} onDone={(appids) => void settle(appids, "friends", "Friends asked. ")} onClose={() => setDialog(null)} />}
      {dialog?.kind === "intend" && (
        <PickDialog
          title={`Intention for ${plural(dialog.appids.length, "game")}`}
          choices={[...library.areas.map((a) => ({ key: a.id, name: a.title, note: plural(a.games.length, "game") })), ...(library.areas.length < LIMITS.areas ? [{ key: DROP_NEW_AREA, name: "New intention", note: "" }] : [])]}
          onPick={async (key) => {
            if (key !== DROP_NEW_AREA) return intend(dialog.appids, key);
            setDialog({ ...dialog, kind: "area" });
            return false;
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog?.kind === "move" || dialog?.kind === "create") && (
        <PickDialog
          title={dialog.kind === "move" ? `Move ${plural(dialog.appids.length, "game")}` : `Save ${plural(dialog.appids.length, "game")} as a folder`}
          note={dialog.gathered && "A game is in one folder at a time. These games leave the Collection and their present folder."}
          newLabel="New folder"
          initialName={dialog.name}
          maxLength={LIMITS.nameLength}
          choices={groupChoices(library, {
            wishlist: dialog.kind === "move" && dialog.appids.some((id) => folders.has(id)),
            // A group that holds all of these games already is no choice.
            except: groups.filter((g) => dialog.appids.every((id) => folders.get(id) === g.id)).map((g) => g.id),
          })}
          taken={groups.map((g) => g.name)}
          onCreate={async (name) => {
            const before = whereAre(groups, dialog.appids);
            const collected = dialog.appids.filter((id) => held.has(id));
            const made = await actions.createGroup(name, dialog.appids);
            if (made) {
              finished();
              report(`Folder "${made.name}" created with ${plural(dialog.appids.length, "game")}.`, before, collected);
            }
            return made;
          }}
          onPick={async (key) => {
            const to = key === DROP_WISHLIST ? null : key;
            return move(dialog.appids.filter((id) => held.has(id) || (folders.get(id) ?? null) !== to), to);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "tag" && (
        <PickDialog
          title={`Tag ${plural(dialog.appids.length, "game")}`}
          newLabel="New tag, such as a mechanic or art style"
          maxLength={LIMITS.labelLength}
          choices={Object.entries(labels).map(([label, ids]) => ({ key: label, name: label, note: plural(ids.length, "game") }))}
          {...(() => {
            const add = async (label: string) => {
              const done = await tag(label, dialog.appids);
              if (done) finished();
              return done;
            };
            return { onCreate: add, onPick: add };
          })()}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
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
      <div data-drop={DROP_COLLECTION} data-says="Add to the Collection" className={`${place} mb-3 border-2 border-dotted border-soft/70`}>
        <Inbox size={18} className="shrink-0 text-soft" aria-hidden />
        Collection, to decide later
      </div>
      <p className="mb-2 text-sm text-soft">Or drop here to decide what to do with it</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {library.areas.map((a) => (
          <div key={a.id} data-drop={`${DROP_AREA}${a.id}`} data-says={a.title} className={place}>
            <AreaIcon kind={a.kind} className="text-link" />
            <span className="truncate">{a.title}</span>
          </div>
        ))}
      </div>
      <p className="mb-2 text-sm text-soft">Or in a folder</p>
      <div className="flex flex-wrap gap-2">
        {current !== null && (
          <div data-drop={DROP_WISHLIST} data-name={WISHLIST_UNSORTED} className={place}>
            <FolderHeart size={18} className="shrink-0 text-deal" aria-hidden />
            {WISHLIST_UNSORTED}
          </div>
        )}
        {tree(library.groups)
          .filter(({ group: g }) => g.id !== current)
          .map(({ group: g }) => (
            <div key={g.id} data-drop={g.id} data-name={pathName(library.groups, g.id)} className={place}>
              <GroupIcon icon={g.icon} />
              <span className="truncate">{pathName(library.groups, g.id)}</span>
            </div>
          ))}
        <div data-drop={DROP_NEW} data-name="New folder" className={place}>
          <FolderPlus size={18} className="shrink-0 text-good" aria-hidden />
          New folder
        </div>
      </div>
    </div>
  );
}

/** The games being dragged, drawn beside the pointer. */
function Ghost({ ref, drag, library }: { ref: React.Ref<HTMLDivElement>; drag: Drag; library: Library }) {
  if (drag.tag !== undefined) {
    return (
      <div ref={ref} aria-hidden className="pointer-events-none fixed left-0 top-0 z-50" style={{ transform: "translate(-999px, 0)" }}>
        <div className={`absolute w-max max-w-[260px] ${drag.touch ? "bottom-8 left-0 -translate-x-1/2" : "left-4 top-4"}`}>
          <span className="flex min-h-8 items-center gap-1.5 rounded-full border border-link bg-primary px-3 text-sm font-semibold text-on-primary shadow-lg">
            <Tag size={14} className="shrink-0" />
            <span className="truncate">{drag.tag}</span>
          </span>
          <p className={`mt-1 w-max rounded-control border px-2.5 py-1 text-sm font-semibold ${drag.over?.startsWith("Tag") ? "border-link bg-primary text-on-primary" : "border-line bg-raised text-soft"}`}>{drag.over ?? "Drop on a game"}</p>
        </div>
      </div>
    );
  }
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
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 pt-5 pb-2 lg:px-4">
      <h2 className="text-lg">{section.title}</h2>
      <div className="flex items-center gap-3">
        <span className="text-soft">
          {plural(section.entries.length, "game")}, {money(total(section.entries).final)}
        </span>
        <button className="btn btn-small px-3 text-sm" onClick={() => onSave(section.entries.map((e) => e.appid))}>
          <FolderPlus size={18} aria-hidden />
          Save section as folder
        </button>
      </div>
    </div>
  );
}
