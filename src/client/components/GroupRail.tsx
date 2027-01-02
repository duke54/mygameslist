import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Bell, BellRing, ChevronRight, Folder, FolderHeart, FolderOpen, FolderPlus, Gift, Heart, Inbox, Link2, ListFilter, ListPlus, PanelBottom, PiggyBank, Plus, Square, SquareCheckBig, Wallet } from "lucide-react";
import { LIMITS } from "../../shared/types";
import { canLieIn, inside, pathTo, tree } from "../../shared/tree";
import { drawsGroupBox, useReorder, type Place } from "../lib/drag";
import { CLASSIC } from "../lib/design";
import { besides, pathName, WISHLIST_ALL, WISHLIST_UNSORTED } from "../lib/folders";
import { total, type Entry } from "../lib/games";
import { outermost, useGroupSelection } from "../lib/groupSelection";
import { COLLECTION_ID, DROP_AREA } from "../lib/intentions";
import { savingsOf } from "../lib/purchases";
import { askNew } from "../lib/newItem";
import { changeTray, useTray } from "../lib/tray";
import type { Library } from "../lib/useLibrary";
import { DROP_WISHLIST } from "./GroupDialogs";
import { GroupIcon } from "./GroupIcon";
import { AreaIcon } from "./Intentions";
import { DROP_COLLECTION } from "./IntentionTray";
import { Link } from "./ui";

/** The classic design shows all of them as folders, in different colours. */
const WishlistIcon = CLASSIC ? FolderOpen : Heart;
const UnsortedIcon = CLASSIC ? Folder : FolderHeart;
const DynamicIcon = CLASSIC ? Folder : ListFilter;

/** How far each level of the tree is indented, in pixels. The fixed entry below the wishlist has the same. */
const STEP = 16;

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
 * The folders, which are the wishlist and the groups below it, then the dynamic lists, the intentions, and more pages below
 * them. Each of these parts has a box and a title of its own, because each has another purpose.
 * A column on wide screens, a sideways strip on small ones. Games and groups can be dropped on the groups.
 */
export function GroupRail({ library, current, hints }: { library: Library; /** A group, "dynamic:" or "area:" with an ID, "recommended", "alerts", "budget", "savings", "all" for the whole wishlist, or null for its games in no group. */ current: string | null; /** Explains dragging, on pages that have games to drag. */ hints: boolean }) {
  const item = "flex min-h-11 shrink-0 items-center gap-2.5 rounded-control border px-2.5 py-1 max-lg:max-w-[240px] lg:min-h-9 lg:border-transparent touch:min-h-11";
  const page = (active: boolean, more = "") => ({
    className: `${item} ${active ? "border-link bg-tint text-on-tint" : "border-line bg-raised hover:border-link/60 lg:bg-transparent lg:hover:border-transparent lg:hover:bg-faint"} ${more}`,
    "aria-current": active ? ("page" as const) : undefined,
  });
  /** The number of games at the end of a line, with the total price for those who point at it. */
  const count = (games: Entry[]) => (
    <span data-count className="ml-auto shrink-0 pl-1 text-sm opacity-75" title={library.money(total(games).final)}>
      {games.length.toLocaleString("en")}
      <span className="sr-only"> games</span>
    </span>
  );
  const wishes = (games: number) => (
    <span data-count className="ml-auto shrink-0 pl-1 text-sm opacity-75">
      {games.toLocaleString("en")}
      <span className="sr-only"> games</span>
    </span>
  );
  const [tray] = useTray();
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
    <nav ref={nav} data-rail {...(selecting.on && { "data-selecting": "" })} aria-label="Wishlist and folders" className="min-w-0 lg:h-full lg:select-none">
      {/* On small screens this is a strip that moves sideways, where the two other lists follow the wishlist. */}
      <div data-scroll className="relative flex gap-2 max-lg:overflow-x-auto max-lg:px-3 max-lg:py-2 lg:h-full lg:flex-col lg:gap-2.5 lg:overflow-y-auto lg:overscroll-contain lg:p-2.5 lg:[scrollbar-width:thin]">
        <Part
          name="Folders"
          side={
            groups.length > 0 && (
              <button className={SIDE} aria-pressed={selecting.on} onClick={() => selecting.setOn(!selecting.on)} title={selecting.on ? "Stop selecting folders" : "Select several folders with clicks or by drawing a box. A click with Ctrl or Shift does the same."}>
                {selecting.on ? "Done" : "Select"}
              </button>
            )
          }
        >
        {/* The top of the tree. Everything below it is indented, and the strip of small screens shows the lines side by side. */}
        <Link to="/" {...page(current === "all")} title="Every game of the wishlist, in whatever folder">
          <WishlistIcon size={18} data-folder="wishlist" className="shrink-0 text-deal" aria-hidden />
          <FixedName>{WISHLIST_ALL}</FixedName>
          {wishes(library.wishlist.length)}
        </Link>
        <Link to="/unsorted" {...page(current === null, "lg:pr-1.5 lg:pl-[26px]")} data-drop={DROP_WISHLIST} data-name={WISHLIST_UNSORTED} title="The games of the wishlist that are in no folder yet">
          <UnsortedIcon size={18} data-folder="wishlist" className="shrink-0 text-deal" aria-hidden />
          <FixedName>{WISHLIST_UNSORTED}</FixedName>
          {wishes(library.onWishlist)}
        </Link>
        {shown.map(({ group: g, level }) => {
          const inner = inside(groups, g.id).length;
          const isOpen = opened.has(g.id);
          const marked = selecting.ids.has(g.id);
          const Box = marked ? SquareCheckBig : Square;
          return (
            // Groups inside others are indented in the column. The strip of small screens names the group around them.
            <div key={g.id} data-tile={g.id} {...(marked && { "data-marked": "" })} className={`relative shrink-0 rounded-control max-lg:order-2 ${marked ? "outline-2 -outline-offset-2 outline-link" : ""}`} style={{ "--in": `${(level + 1) * STEP}px` } as CSSProperties} onClickCapture={(e) => !(e.target as Element).closest("button") && selecting.click(e, g.id)}>
              <Link
                to={`/folders/${g.id}`}
                {...page(current === g.id, `lg:pl-[calc(10px+var(--in))] ${inner > 0 ? "max-lg:pl-9" : ""}`)}
                data-drop={g.id}
                data-name={pathName(groups, g.id)}
                data-sort={g.id}
                data-nests
                {...(inner > 0 && !isOpen && { "data-folded": g.id })}
                onKeyDown={(e) => shiftGroup(e, g.id)}
              >
                {selecting.on ? <Box size={18} className={`shrink-0 ${marked ? "text-link" : "text-soft"}`} aria-label={marked ? "Selected" : "Not selected"} /> : <span data-grip className="flex shrink-0"><GroupIcon icon={g.icon} open={isOpen && inner > 0} /></span>}
                <span data-grip className="min-w-0 truncate font-semibold" title={g.name}>
                  {g.name}
                </span>
                {g.shareSlug && <Link2 size={14} className="shrink-0 opacity-75" aria-label="Shared" />}
                {g.alert && <BellRing size={14} className="shrink-0 text-good" aria-label="Alert set" />}
                {level > 0 && <span className="truncate text-sm opacity-75 lg:hidden">in {groups.find((p) => p.id === g.parent)?.name}</span>}
                {count(branches.get(g.id) ?? [])}
              </Link>
              {inner > 0 && (
                <button
                  className="absolute inset-y-0 left-0 flex w-8 items-center justify-center rounded-control text-soft hover:text-ink lg:left-[calc(var(--in)-12px)] lg:w-6 touch:w-9"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Hide" : "Show"} the folders inside ${g.name}`}
                  title={isOpen ? "Hide the folders inside" : "Show the folders inside"}
                  onClick={() => turn(g.id, !isOpen)}
                >
                  <ChevronRight size={16} className={isOpen ? "rotate-90" : ""} aria-hidden />
                </button>
              )}
            </div>
          );
        })}
        <button className={`${item} ${NEW} max-lg:order-3`} onClick={() => askNew("folder")} data-drop={DROP_NEW} data-name="New folder">
          <FolderPlus size={18} className="shrink-0" aria-hidden />
          <span className="font-semibold">New folder</span>
        </button>
        {groups.length > 0 && (
          <button className={`${item} border-line bg-raised text-soft max-lg:order-3 lg:hidden`} aria-pressed={selecting.on} onClick={() => selecting.setOn(!selecting.on)}>
            <SquareCheckBig size={18} className="shrink-0" aria-hidden />
            <span className="font-semibold">{selecting.on ? "Stop selecting" : "Select folders"}</span>
          </button>
        )}
        </Part>
        <Part name="Dynamic lists" order="max-lg:[&>*]:order-4">
          {dynamicGroups.map((g) => (
            <Link key={g.id} to={`/dynamic/${g.id}`} {...page(current === `dynamic:${g.id}`)} data-fills data-sort={g.id} data-list="dynamic" onKeyDown={(e) => shiftDynamic(e, g.id)}>
              <DynamicIcon size={18} data-folder="dynamic" className="shrink-0 text-dynamic" aria-hidden />
              <span className="truncate font-semibold" title={g.name}>
                {g.name}
              </span>
              {count(library.dynamicGames.get(g.id) ?? [])}
            </Link>
          ))}
          <button className={`${item} ${NEW}`} data-fills onClick={() => askNew("list")}>
            <ListPlus size={18} className="shrink-0 text-dynamic" aria-hidden />
            <span className="font-semibold">New dynamic list</span>
          </button>
        </Part>
        <Part
          name="Intentions"
          order="max-lg:[&>*]:order-5"
          side={
            <button className={SIDE} aria-pressed={tray.open} onClick={() => changeTray({ open: !tray.open })} title={tray.open ? "Close the panel" : "Shows every intention side by side, to drag games between them"}>
              <PanelBottom size={16} className="inline-block" aria-hidden /> Panel
            </button>
          }
        >
          {library.areas.map((a) => (
            <Link key={a.id} to={`/intentions/${a.id}`} {...page(current === `area:${a.id}`)} data-drop={`${DROP_AREA}${a.id}`} data-says={a.title}>
              <AreaIcon kind={a.kind} className="text-link" />
              <span className="truncate font-semibold" title={a.title}>
                {a.title}
              </span>
              {count((library.placed.get(a.id) ?? []).map((p) => p.entry))}
            </Link>
          ))}
          <Link to={`/intentions/${COLLECTION_ID}`} {...page(current === `area:${COLLECTION_ID}`)} data-drop={DROP_COLLECTION} data-says="Add to the Collection">
            <Inbox size={18} className="shrink-0 text-soft" aria-hidden />
            <span className="font-semibold">Collection</span>
            {count(library.collection.flatMap((id) => library.entries.get(id) ?? []))}
          </Link>
          <button className={`${item} ${NEW}`} onClick={() => askNew("intention")} disabled={library.areas.length >= LIMITS.areas}>
            <Plus size={18} className="shrink-0" aria-hidden />
            <span className="font-semibold">New intention</span>
          </button>
        </Part>
        <Part name="More" order="max-lg:[&>*]:order-1">
          <Link to="/recommended" {...page(current === "recommended")}>
            <Gift size={18} className="shrink-0 text-good" aria-hidden />
            <span className="font-semibold">From friends</span>
            <span data-count className="ml-auto pl-1 text-sm opacity-75">{recommended.toLocaleString("en")}</span>
          </Link>
          {/* Phones have it at the bottom. */}
          <Link to="/alerts" {...page(current === "alerts", "max-lg:hidden")}>
            <Bell size={18} className="shrink-0 text-soft" aria-hidden />
            <span className="font-semibold">Alerts</span>
          </Link>
          <Link to="/budget" {...page(current === "budget")}>
            <Wallet size={18} className="shrink-0 text-link" aria-hidden />
            <span className="truncate font-semibold" title="Finds the best set of games for an amount">
              Budget planner
            </span>
          </Link>
          <Link to="/savings" {...page(current === "savings")}>
            <PiggyBank size={18} className="shrink-0 text-good" aria-hidden />
            <span className="font-semibold">Savings</span>
            {savings.length > 0 && <span className="ml-auto truncate pl-1 text-sm font-semibold text-good">{savings.map((s) => s.money(s.saved)).join(" + ")}</span>}
          </Link>
        </Part>
        {hints && <p className="mt-auto px-2.5 pt-6 pb-1 text-sm text-soft max-lg:hidden touch:hidden [@media(height<62rem)]:hidden">Drag games onto a folder, or a folder onto another one to put it inside. Dragging from an empty spot selects with a box.</p>}
      </div>
      {hints && groups.length === 0 && <p className="hidden px-3 pb-2 text-sm text-soft touch:block lg:hidden">Press and hold a game, then drag it onto a folder or an intention.</p>}
    </nav>
  );
}

const NEW = "border-dashed! border-line! text-left text-soft hover:border-link! hover:text-ink lg:hover:bg-faint";
const SIDE = "min-h-7 rounded-control px-1.5 text-sm font-semibold text-link hover:underline aria-pressed:bg-tint aria-pressed:text-on-tint";

/** The name of a fixed entry. The part in brackets tells the two apart, so it is smaller, to fit beside a large number. */
function FixedName({ children }: { children: string }) {
  const at = children.indexOf("(");
  return (
    <span className="truncate font-semibold">
      {children.slice(0, at)}
      <span className="text-[13px] font-medium tracking-tight">{children.slice(at)}</span>
    </span>
  );
}

/** One part of the column, in a box with its title. On small screens only its lines are left, in the strip. */
function Part({ name, side, order = "", children }: { name: string; side?: ReactNode; order?: string; children: ReactNode }) {
  return (
    <section aria-label={name} data-part={name} className="rail-part max-lg:contents">
      <header className="rail-head flex min-h-9 items-center justify-between gap-2 pr-1 pl-2.5 max-lg:hidden">
        <h2 className="truncate text-sm">{name}</h2>
        {side}
      </header>
      <div className={`max-lg:contents lg:grid lg:grid-cols-[minmax(0,1fr)] lg:gap-0.5 lg:p-1 ${order}`}>{children}</div>
    </section>
  );
}
