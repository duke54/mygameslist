import { useMemo, useState, type FormEvent } from "react";
import { ListFilter } from "lucide-react";
import { LIMITS } from "../../shared/types";
import { describe, suggestName } from "../lib/criteria";
import { asksFriends, dynamicPool, filterEntries, ON_WISHLIST, type Filters } from "../lib/games";
import { WISHLIST_UNSORTED } from "../lib/folders";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";
import { writeCriteria, type View } from "../lib/view";
import { Dialog, plural, type Say } from "./ui";

interface Props {
  library: Library;
  view: View;
  /** The list that the view belongs to: a group, "recommended", a dynamic list, "all" for the whole wishlist, or null for its games in no group. */
  current: string | null;
  say: Say;
  onClose: () => void;
}

/** Saves the filters of a list as a dynamic list, and opens it. Its sorting is not part of that. */
export function DynamicDialog({ library, view, current, say, onClose }: Props) {
  const { entries, places, groups, actions } = library;
  const group = groups.find((g) => g.id === current);
  /** Where the games may come from. The first is the usual wish, because criteria can apply to any game. */
  const sources = useMemo(() => {
    const f = { ...view.filters, deep: false };
    const use = (label: string, part: Partial<Filters> = {}) => ({ label, filters: { ...f, ...part } });
    if (current === "recommended") return [use("Games from friends", asksFriends(f) ? {} : { recommended: true })];
    // In the folder of an intention, that intention is part of what the list shows.
    if (current?.startsWith("area:")) return [use("The games of this intention", { area: current.slice(5) })];
    if (f.folder !== null || (current !== null && !group)) return [use("The wishlist and every folder")];
    return [use("The wishlist and every folder"), group ? use(`Only "${group.name}"${groups.some((g) => g.parent === group.id) ? " and the folders inside it" : ""}`, { folder: group.id }) : use(`Only "${WISHLIST_UNSORTED}"`, { folder: ON_WISHLIST })];
  }, [view, current, group]);
  const counts = useMemo(() => {
    const all = [...entries.values()];
    return sources.map(({ filters }) => filterEntries(dynamicPool(all, filters, places), filters, places, view.period).length);
  }, [sources, entries, places, view.period]);
  const [source, setSource] = useState(0);
  const { filters } = sources[source]!;
  const criteria = describe(filters, view.period, library);
  const [name, setName] = useState(() => suggestName(describe(view.filters, view.period, library), LIMITS.nameLength));
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const made = await actions.createDynamic(name.trim(), writeCriteria({ ...view, filters }));
    setBusy(false);
    if (!made) return;
    onClose();
    navigate(`/dynamic/${made.id}`);
    say(`Dynamic list "${made.name}" created.`);
  };

  return (
    <Dialog title="Save filters as dynamic list" onClose={onClose}>
      <p className="text-soft">The list always holds the games that meet these filters. Games join and leave by themselves, and stay in the folders they are in.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {criteria.map((c) => (
          <li key={c.key} className="max-w-full truncate rounded-full border border-dynamic/60 bg-dynamic/10 px-3 py-1 text-sm">
            {c.text}
          </li>
        ))}
      </ul>
      <form onSubmit={save} className="mt-4">
        <label className="label" htmlFor="dynamic-name">
          Name
        </label>
        <input id="dynamic-name" data-focus className="field" maxLength={LIMITS.nameLength} value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
        <fieldset className="mt-4">
          <legend className="label">Games from</legend>
          {sources.map(({ label }, i) => (
            <label key={label} className="flex min-h-11 cursor-pointer items-center gap-3">
              {sources.length > 1 && <input type="radio" name="source" className="size-5 shrink-0 accent-primary" checked={source === i} onChange={() => setSource(i)} />}
              <span className="min-w-0 flex-1 break-words">{label}</span>
              <span className="shrink-0 text-sm text-soft">{plural(counts[i]!, "game")} now</span>
            </label>
          ))}
        </fieldset>
        <button className="btn btn-primary mt-4 w-full" disabled={busy || !name.trim()}>
          <ListFilter size={18} aria-hidden />
          Save dynamic list
        </button>
      </form>
    </Dialog>
  );
}
