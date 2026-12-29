import { BellRing, Folder, Gift, Heart, Link2, Plus, Wallet } from "lucide-react";
import { total } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import { Link, plural } from "./ui";

/** The wishlist, recommended games and groups: a column on wide screens, a sideways strip on small ones. */
export function GroupRail({ library, current, onNew }: { library: Library; /** A group, "recommended", "budget", or null for the wishlist. */ current: string | null; onNew?: () => void }) {
  const item =
    "flex min-h-14 shrink-0 items-center gap-3 rounded-control border px-3 py-2 max-lg:max-w-[240px] transition-colors";
  const state = (active: boolean) =>
    active ? "border-primary bg-primary/25" : "border-line bg-panel hover:border-link/60 lg:border-transparent lg:bg-transparent";
  const recommended = new Set(library.received.map((r) => r.appid)).size;
  return (
    <nav aria-label="Groups" className="min-w-0">
      <div className="mb-2 flex items-center justify-between max-lg:sr-only">
        <h2 className="text-lg">Groups</h2>
        {onNew && (
          <button className="btn btn-quiet btn-icon max-lg:hidden" onClick={onNew} aria-label="Create a group" title="Create a group">
            <Plus size={20} aria-hidden />
          </button>
        )}
      </div>
      <div className="flex gap-2 max-lg:overflow-x-auto max-lg:pb-2 lg:flex-col lg:gap-1">
        <Link to="/" className={`${item} ${state(current === null)}`} aria-current={current === null ? "page" : undefined}>
          <Heart size={18} className="shrink-0 text-deal" aria-hidden />
          <span className="min-w-0">
            <span className="block font-semibold">Wishlist</span>
            <span className="block text-sm text-soft">{plural(library.wishlist.length, "game")}</span>
          </span>
        </Link>
        <Link to="/budget" className={`${item} ${state(current === "budget")}`} aria-current={current === "budget" ? "page" : undefined}>
          <Wallet size={18} className="shrink-0 text-link" aria-hidden />
          <span className="min-w-0">
            <span className="block font-semibold">Budget planner</span>
            <span className="block text-sm text-soft">Best set for an amount</span>
          </span>
        </Link>
        <Link to="/recommended" className={`${item} ${state(current === "recommended")}`} aria-current={current === "recommended" ? "page" : undefined}>
          <Gift size={18} className="shrink-0 text-good" aria-hidden />
          <span className="min-w-0">
            <span className="block font-semibold">From friends</span>
            <span className="block text-sm text-soft">{plural(recommended, "game")}</span>
          </span>
        </Link>
        {library.groups.map((g) => {
          const sum = total(g.appids.flatMap((id) => library.entries.get(id) ?? []));
          return (
            <Link key={g.id} to={`/groups/${g.id}`} className={`${item} ${state(current === g.id)}`} aria-current={current === g.id ? "page" : undefined}>
              <Folder size={18} className="shrink-0 text-link" aria-hidden />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className="truncate">{g.name}</span>
                  {g.shareSlug && <Link2 size={14} className="shrink-0 text-soft" aria-label="Shared" />}
                  {g.alert && <BellRing size={14} className="shrink-0 text-good" aria-label="Alert set" />}
                </span>
                <span className="block text-sm text-soft">
                  {plural(g.appids.length, "game")}, {library.money(sum.final)}
                </span>
              </span>
            </Link>
          );
        })}
        {onNew && (
          <button className={`${item} ${state(false)} text-soft lg:hidden`} onClick={onNew}>
            <Plus size={18} className="shrink-0" aria-hidden />
            New group
          </button>
        )}
      </div>
      {library.groups.length === 0 && (
        <p className="mt-2 text-sm text-soft">Select games in the list, then choose "Add to group" to create the first group.</p>
      )}
    </nav>
  );
}
