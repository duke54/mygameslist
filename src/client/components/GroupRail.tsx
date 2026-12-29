import { useRef, type KeyboardEvent } from "react";
import { BellRing, Folder, FolderPlus, Gift, Heart, Link2, ListFilter, ListPlus, PiggyBank, Wallet } from "lucide-react";
import { useReorder } from "../lib/drag";
import { total } from "../lib/games";
import { savingsOf } from "../lib/purchases";
import type { Library } from "../lib/useLibrary";
import { Link, plural } from "./ui";

/** Names of the two drop places that are not groups. */
export const DROP_WISHLIST = "wishlist";
export const DROP_NEW = "new";

/**
 * The folders, which are the wishlist and the groups, then the dynamic groups, and two more lists below them.
 * A column on wide screens, a sideways strip on small ones. Games can be dropped on the folders.
 */
export function GroupRail({ library, current, onNew, hints }: { library: Library; /** A group, "dynamic" with or without an ID, "recommended", "budget", "savings", or null for the wishlist. */ current: string | null; onNew: () => void; /** Explains dragging, on pages that have games to drag. */ hints: boolean }) {
  const item =
    "flex min-h-14 shrink-0 items-center gap-3 rounded-control border px-3 py-2 max-lg:max-w-[240px] transition-colors";
  const state = (active: boolean) =>
    active ? "border-primary bg-primary/25" : "border-line bg-panel hover:border-link/60 lg:border-transparent lg:bg-transparent";
  const page = (active: boolean) => ({ className: `${item} ${state(active)}`, "aria-current": active ? ("page" as const) : undefined });
  /** Dynamic groups are tinted and carry a coloured edge, which sets them apart from the folders. */
  const dynamicPage = (active: boolean, more = "") => ({
    className: `${item} border-l-4 border-l-dynamic ${active ? "border-dynamic bg-dynamic/20" : "border-dynamic/25 bg-dynamic/7 hover:border-dynamic/70"} ${more}`,
    "aria-current": active ? ("page" as const) : undefined,
  });
  const nav = useRef<HTMLElement>(null);
  const groupIds = library.groups.map((g) => g.id);
  const dynamicIds = library.dynamicGroups.map((g) => g.id);
  /** Both lists can be put into another order, each on its own. */
  const listOf = (id: string) => (dynamicIds.includes(id) ? dynamicIds : groupIds);
  const place = (id: string, before: string | null) => {
    const ids = listOf(id);
    const rest = ids.filter((other) => other !== id);
    rest.splice(before === null ? rest.length : rest.indexOf(before), 0, id);
    void (ids === dynamicIds ? library.actions.orderDynamic(rest, dynamicIds) : library.actions.orderGroups(rest));
  };
  useReorder(nav, place);
  /** Alt with an arrow key moves a group without a mouse. */
  const shift = (e: KeyboardEvent, id: string) => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!e.altKey || !step) return;
    e.preventDefault();
    const ids = listOf(id);
    const to = ids.indexOf(id) + step;
    if (to >= 0 && to < ids.length) place(id, ids[step < 0 ? to : to + 1] ?? null);
  };
  const recommended = new Set(library.received.map((r) => r.appid)).size;
  const savings = savingsOf(library.purchases);
  return (
    <nav ref={nav} aria-label="Wishlist and groups" className="min-w-0">
      <h2 className="mb-2 text-lg max-lg:sr-only">Folders</h2>
      {/* On small screens the two other lists follow the wishlist, where they are seen without scrolling sideways. */}
      <div data-scroll className="flex gap-2 max-lg:overflow-x-auto max-lg:pb-2 lg:max-h-[calc(100dvh-235px)] lg:flex-col lg:gap-1 lg:overflow-y-auto">
        <Link to="/" {...page(current === null)} data-drop={DROP_WISHLIST} data-name="Wishlist">
          <Heart size={18} className="shrink-0 text-deal" aria-hidden />
          <span className="min-w-0">
            <span className="block font-semibold">Wishlist</span>
            <span className="block text-sm text-soft">{plural(library.onWishlist, "game")}</span>
          </span>
        </Link>
        {library.groups.map((g) => {
          const shown = g.appids.filter((id) => !library.held.has(id));
          const sum = total(shown.flatMap((id) => library.entries.get(id) ?? []));
          return (
            <div key={g.id} className="contents max-lg:[&>a]:order-2">
              <Link to={`/groups/${g.id}`} {...page(current === g.id)} data-drop={g.id} data-name={g.name} data-sort={g.id} onKeyDown={(e) => shift(e, g.id)}>
                <Folder size={18} className="shrink-0 text-link" aria-hidden />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <span className="truncate">{g.name}</span>
                    {g.shareSlug && <Link2 size={14} className="shrink-0 text-soft" aria-label="Shared" />}
                    {g.alert && <BellRing size={14} className="shrink-0 text-good" aria-label="Alert set" />}
                  </span>
                  <span className="block text-sm text-soft">
                    {plural(shown.length, "game")}, {library.money(sum.final)}
                  </span>
                </span>
              </Link>
            </div>
          );
        })}
        <button className={`${item} border-dashed border-line text-soft hover:border-link hover:text-ink max-lg:order-3`} onClick={onNew} data-drop={DROP_NEW} data-name="New group">
          <FolderPlus size={18} className="shrink-0" aria-hidden />
          <span className="font-semibold">New group</span>
        </button>
        <div role="group" aria-label="Dynamic groups" className="contents max-lg:[&>a]:order-4">
          <h2 className="mt-4 mb-1 text-lg max-lg:hidden">Dynamic groups</h2>
          {library.dynamicGroups.map((g) => {
            const games = (library.dynamicGames.get(g.id) ?? []).filter((e) => !library.held.has(e.appid));
            return (
              <Link key={g.id} to={`/dynamic/${g.id}`} {...dynamicPage(current === `dynamic:${g.id}`)} data-fills data-sort={g.id} data-list="dynamic" onKeyDown={(e) => shift(e, g.id)}>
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
            <span className="font-semibold">New dynamic group</span>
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
          <p className="mt-3 px-3 text-sm text-soft max-lg:hidden touch:hidden">Drag a game onto a folder to move it. Drag across an empty area to select several. Groups can be dragged into another order. Dynamic groups fill themselves from saved filters.</p>
          <p className={`hidden text-sm text-soft touch:block ${library.groups.length ? "touch:max-lg:hidden" : ""}`}>Press and hold a game, then drag it onto a folder.</p>
        </>
      )}
    </nav>
  );
}
