import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { BellRing, ChevronRight, FolderPlus, Gift, Heart, Link2, ListFilter, ListPlus, PiggyBank, Square, SquareCheckBig, Wallet } from "lucide-react";
import { canLieIn, inside, pathTo, tree } from "../../shared/tree";
import { drawsGroupBox, useReorder, type Place } from "../lib/drag";
import { besides, pathName } from "../lib/folders";
import { total } from "../lib/games";
import { outermost, useGroupSelection } from "../lib/groupSelection";
import { savingsOf } from "../lib/purchases";
import type { Library } from "../lib/useLibrary";
import { DROP_WISHLIST } from "./GroupDialogs";
import { GroupIcon } from "./GroupIcon";
import { Link, plural } from "./ui";

/** The drop place that makes a group. */
export const DROP_NEW = "new";

/** Where the browser keeps which groups show the groups inside them. */
const OPEN = "groups-open";
const readOpen = (): ReadonlySet<string> => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(OPEN) ?? "[]");
    return new Set(Array.isArray(list) ? list.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
};

/**
 * The folders, which are the wishlist and the groups, then the dynamic lists, and more pages below them.
 * A column on wide screens, a sideways strip on small ones. Games and groups can be dropped on the groups.
 */
export function GroupRail({ library, current, onNew, hints }: { library: Library; /** A group, "dynamic" with or without an ID, "recommended", "budget", "savings", or null for the wishlist. */ current: string | null; onNew: () => void; /** Explains dragging, on pages that have games to drag. */ hints: boolean }) {
  const item =
    "flex min-h-14 shrink-0 items-center gap-3 rounded-control border px-3 py-2 max-lg:max-w-[240px] transition-colors";
  const state = (active: boolean) =>
    active ? "border-primary bg-primary/25" : "border-line bg-panel hover:border-link/60 lg:border-transparent lg:bg-transparent";
  const page = (active: boolean, more = "") => ({ className: `${item} lg:pl-[calc(12px+var(--in,0px))] ${state(active)} ${more}`, "aria-current": active ? ("page" as const) : undefined });
  /** Dynamic lists are tinted and carry a coloured edge, which sets them apart from the folders. */
  const dynamicPage = (active: boolean, more = "") => ({
    className: `${item} border-l-4 border-l-dynamic ${active ? "border-dynamic bg-dynamic/20" : "border-dynamic/25 bg-dynamic/7 hover:border-dynamic/70"} ${more}`,
    "aria-current": active ? ("page" as const) : undefined,
  });
  const nav = useRef<HTMLElement>(null);
  const selecting = useGroupSelection();
  const { groups, dynamicGroups, branches, actions } = library;
  const dynamicIds = dynamicGroups.map((g) => g.id);
  const [opened, setOpened] = useState(readOpen);
  const turn = (id: string, on: boolean) =>
    setOpened((set) => {
      if (set.has(id) === on) return set;
      const next = new Set(set);
      if (on) next.add(id);
      else next.delete(id);
      localStorage.setItem(OPEN, JSON.stringify([...next].filter((x) => groups.some((g) => g.id === x))));
      return next;
    });
  // The group on the page is always in sight, so the groups around it open.
  const around = pathTo(groups, current).slice(0, -1).map((g) => g.id).join();
  useEffect(() => {
    for (const id of around.split(",")) if (id) turn(id, true);
  }, [around]);
  const shown = tree(groups).filter(({ group }) => pathTo(groups, group.parent).every((g) => opened.has(g.id)));
  const nested = groups.some((g) => g.parent !== null);

  /** The group around the new place, and the one that would follow there. */
  const spot = (id: string, { target, side }: Place): { parent: string | null; before: string | null } | null => {
    if (target === null) return { parent: null, before: null };
    if (target === id) return null;
    const group = groups.find((g) => g.id === target);
    if (!group) return null;
    if (side === "into") return { parent: target, before: null };
    if (side === "before") return { parent: group.parent, before: target };
    // Below an open group is the place in front of the first group inside it.
    const first = opened.has(target) ? inside(groups, target)[0] : undefined;
    return first ? { parent: target, before: first.id } : { parent: group.parent, before: besides(groups, target)[1]?.id ?? null };
  };
  const changes = (id: string, to: { parent: string | null; before: string | null } | null) => {
    if (!to || to.before === id || !canLieIn(groups, id, to.parent)) return false;
    const now = groups.find((g) => g.id === id);
    return now?.parent !== to.parent || (besides(groups, id)[1]?.id ?? null) !== to.before;
  };
  /** Selected groups move together, in their order. Those inside another selected one stay in it. */
  const together = (id: string) => {
    if (!selecting.ids.has(id)) return [id];
    const roots = new Set(outermost(groups, selecting.ids).map((g) => g.id));
    return tree(groups).flatMap(({ group }) => (roots.has(group.id) ? group.id : []));
  };
  /** Moving groups are put in front of the next one that stays. */
  const landing = (moving: string[], to: { parent: string | null; before: string | null } | null) => {
    let before = to?.before ?? null;
    while (before && moving.includes(before)) before = besides(groups, before)[1]?.id ?? null;
    return to && { parent: to.parent, before };
  };
  const orderDynamic = (id: string, before: string | null) => {
    const rest = dynamicIds.filter((other) => other !== id);
    rest.splice(before === null ? rest.length : rest.indexOf(before), 0, id);
    void actions.orderDynamic(rest, dynamicIds);
  };
  /** The dynamic list that would follow, undefined where nothing would change. */
  const follower = (id: string, { target, side }: Place) => {
    const at = dynamicIds.indexOf(id);
    const to = target === null ? dynamicIds.length : dynamicIds.indexOf(target) + (side === "after" ? 1 : 0);
    return to === at || to === at + 1 ? undefined : (dynamicIds[to] ?? null);
  };
  useReorder(nav, {
    skip: drawsGroupBox,
    together,
    canPlace: (id, place) => {
      if (dynamicIds.includes(id)) return follower(id, place) !== undefined;
      const moving = together(id);
      const to = landing(moving, spot(id, place));
      return to !== null && moving.every((g) => canLieIn(groups, g, to.parent)) && moving.some((g) => changes(g, to));
    },
    onPlace: (id, place) => {
      if (dynamicIds.includes(id)) return orderDynamic(id, follower(id, place) ?? null);
      const moving = together(id);
      const { parent, before } = landing(moving, spot(id, place))!;
      if (parent) turn(parent, true);
      void (async () => {
        for (const g of moving) if (!(await actions.placeGroup(g, parent, before))) return;
      })();
    },
  });
  useEffect(() => {
    const el = nav.current;
    const open = (e: Event) => turn((e as CustomEvent<string>).detail, true);
    el?.addEventListener("linger", open);
    return () => el?.removeEventListener("linger", open);
  });
  /** Alt with the arrow keys moves a group without a mouse: up and down in its order, right into the group above, left out of its group. */
  const shiftGroup = (e: KeyboardEvent, id: string) => {
    if (!e.altKey || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const { parent } = groups.find((g) => g.id === id)!;
    const [above, below] = besides(groups, id);
    const go = (to: string | null, before: string | null) => {
      if (!canLieIn(groups, id, to)) return;
      if (to) turn(to, true);
      void actions.placeGroup(id, to, before);
    };
    if (e.key === "ArrowUp" && above) go(parent, above.id);
    else if (e.key === "ArrowDown" && below) go(parent, besides(groups, below.id)[1]?.id ?? null);
    else if (e.key === "ArrowRight" && above) go(above.id, null);
    else if (e.key === "ArrowLeft" && parent) go(groups.find((g) => g.id === parent)!.parent, besides(groups, parent)[1]?.id ?? null);
  };
  const shiftDynamic = (e: KeyboardEvent, id: string) => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!e.altKey || !step) return;
    e.preventDefault();
    const to = dynamicIds.indexOf(id) + step;
    if (to >= 0 && to < dynamicIds.length) orderDynamic(id, dynamicIds[step < 0 ? to : to + 1] ?? null);
  };
  const recommended = new Set(library.received.map((r) => r.appid)).size;
  const savings = savingsOf(library.purchases);
  return (
    <nav ref={nav} data-rail {...(selecting.on && { "data-selecting": "" })} aria-label="Wishlist and groups" className="min-w-0 lg:select-none">
      <div className="mb-2 flex min-h-8 items-center justify-between max-lg:sr-only">
        <h2 className="text-lg">Folders</h2>
        {groups.length > 0 && (
          <button className="min-h-8 rounded-control px-2 text-sm font-semibold text-link hover:underline max-lg:hidden" aria-pressed={selecting.on} onClick={() => selecting.setOn(!selecting.on)} title={selecting.on ? "Stop selecting groups" : "Select several groups with clicks or by drawing a box. A click with Ctrl or Shift does the same."}>
            {selecting.on ? "Done" : "Select"}
          </button>
        )}
      </div>
      {/* On small screens the two other lists follow the wishlist, where they are seen without scrolling sideways. */}
      <div data-scroll className="flex gap-2 max-lg:overflow-x-auto max-lg:pb-2 lg:max-h-[calc(100dvh-235px)] lg:flex-col lg:gap-1 lg:overflow-y-auto">
        <Link to="/" {...page(current === null)} data-drop={DROP_WISHLIST} data-name="Wishlist">
          <Heart size={18} className="shrink-0 text-deal" aria-hidden />
          <span className="min-w-0">
            <span className="block font-semibold">
              Wishlist <span className="font-medium text-soft">(unsorted)</span>
            </span>
            <span className="block text-sm text-soft">{plural(library.onWishlist, "game")}</span>
          </span>
        </Link>
        {shown.map(({ group: g, level }) => {
          const games = branches.get(g.id) ?? [];
          const inner = inside(groups, g.id).length;
          const isOpen = opened.has(g.id);
          const marked = selecting.ids.has(g.id);
          const Box = marked ? SquareCheckBig : Square;
          return (
            // Groups inside others are indented in the column. The strip of small screens names the group around them.
            <div key={g.id} data-tile={g.id} {...(marked && { "data-marked": "" })} className={`relative shrink-0 rounded-control max-lg:order-2 ${marked ? "outline-2 -outline-offset-2 outline-link" : ""}`} style={{ "--in": `${level * 14 + (nested ? 14 : 0)}px` } as CSSProperties} onClickCapture={(e) => !(e.target as Element).closest("button") && selecting.click(e, g.id)}>
              <Link
                to={`/groups/${g.id}`}
                {...page(current === g.id, inner > 0 ? "max-lg:pl-9" : "")}
                data-drop={g.id}
                data-name={pathName(groups, g.id)}
                data-sort={g.id}
                data-nests
                {...(inner > 0 && !isOpen && { "data-folded": g.id })}
                onKeyDown={(e) => shiftGroup(e, g.id)}
              >
                {selecting.on ? <Box size={18} className={`shrink-0 ${marked ? "text-link" : "text-soft"}`} aria-label={marked ? "Selected" : "Not selected"} /> : <span data-grip className="flex shrink-0"><GroupIcon icon={g.icon} open={isOpen && inner > 0} /></span>}
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <span data-grip className="truncate">{g.name}</span>
                    {g.shareSlug && <Link2 size={14} className="shrink-0 text-soft" aria-label="Shared" />}
                    {g.alert && <BellRing size={14} className="shrink-0 text-good" aria-label="Alert set" />}
                  </span>
                  <span className="block truncate text-sm text-soft">
                    <span data-grip>
                      {level > 0 && <span className="lg:hidden">in {groups.find((p) => p.id === g.parent)?.name}, </span>}
                      {plural(games.length, "game")}, {library.money(total(games).final)}
                    </span>
                  </span>
                </span>
              </Link>
              {inner > 0 && (
                <button
                  className="absolute inset-y-0 left-0 flex w-8 items-center justify-center rounded-control text-soft hover:text-ink lg:left-[calc(var(--in)-14px)] lg:w-6 touch:w-9"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Hide" : "Show"} the groups inside ${g.name}`}
                  title={isOpen ? "Hide the groups inside" : "Show the groups inside"}
                  onClick={() => turn(g.id, !isOpen)}
                >
                  <ChevronRight size={16} className={isOpen ? "rotate-90" : ""} aria-hidden />
                </button>
              )}
            </div>
          );
        })}
        <button className={`${item} border-dashed border-line text-soft hover:border-link hover:text-ink max-lg:order-3`} onClick={onNew} data-drop={DROP_NEW} data-name="New group">
          <FolderPlus size={18} className="shrink-0" aria-hidden />
          <span className="font-semibold">New group</span>
        </button>
        {groups.length > 0 && (
          <button className={`${item} border-line bg-panel text-soft max-lg:order-3 lg:hidden`} aria-pressed={selecting.on} onClick={() => selecting.setOn(!selecting.on)}>
            <SquareCheckBig size={18} className="shrink-0" aria-hidden />
            <span className="font-semibold">{selecting.on ? "Stop selecting" : "Select groups"}</span>
          </button>
        )}
        <div role="group" aria-label="Dynamic lists" className="contents max-lg:[&>a]:order-4">
          <h2 className="mt-4 mb-1 text-lg max-lg:hidden">Dynamic lists</h2>
          {dynamicGroups.map((g) => {
            const games = library.dynamicGames.get(g.id) ?? [];
            return (
              <Link key={g.id} to={`/dynamic/${g.id}`} {...dynamicPage(current === `dynamic:${g.id}`)} data-fills data-sort={g.id} data-list="dynamic" onKeyDown={(e) => shiftDynamic(e, g.id)}>
                <ListFilter size={18} className="shrink-0 text-dynamic" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{g.name}</span>
                  <span className="block text-sm text-soft">
                    {plural(games.length, "game")}, {library.money(total(games).final)}
                  </span>
                </span>
              </Link>
            );
          })}
          <Link to="/dynamic" {...dynamicPage(current === "dynamic", "border-dashed text-soft hover:text-ink")} data-fills>
            <ListPlus size={18} className="shrink-0 text-dynamic" aria-hidden />
            <span className="font-semibold">New dynamic list</span>
          </Link>
        </div>
        <div className="contents max-lg:[&>a]:order-1">
          <hr className="my-2 w-full border-line max-lg:hidden" />
          <Link to="/savings" {...page(current === "savings")}>
            <PiggyBank size={18} className="shrink-0 text-good" aria-hidden />
            <span className="min-w-0">
              <span className="block font-semibold">Savings</span>
              <span className={`block text-sm ${savings.length ? "font-semibold text-good" : "text-soft"}`}>{savings.length ? `${savings.map((s) => s.money(s.saved)).join(" + ")} saved` : "Purchase history"}</span>
            </span>
          </Link>
          <Link to="/recommended" {...page(current === "recommended")}>
            <Gift size={18} className="shrink-0 text-good" aria-hidden />
            <span className="min-w-0">
              <span className="block font-semibold">From friends</span>
              <span className="block text-sm text-soft">{plural(recommended, "game")}</span>
            </span>
          </Link>
          <Link to="/budget" {...page(current === "budget")}>
            <Wallet size={18} className="shrink-0 text-link" aria-hidden />
            <span className="min-w-0">
              <span className="block font-semibold">Budget planner</span>
              <span className="block text-sm text-soft">Best set for an amount</span>
            </span>
          </Link>
        </div>
      </div>
      {hints && (
        <>
          <p className="mt-3 px-3 text-sm text-soft max-lg:hidden [@media(height<46rem)]:hidden touch:hidden">Drag games onto a folder, or a group onto another group to put it inside. Dragging from an empty spot selects games or groups with a box, and with Shift it can start anywhere.</p>
          <p className={`hidden text-sm text-soft touch:block ${groups.length ? "touch:max-lg:hidden" : ""}`}>Press and hold a game, then drag it onto a folder.</p>
        </>
      )}
    </nav>
  );
}
