import { useMemo, useState, type FormEvent } from "react";
import { ListFilter } from "lucide-react";
import { LIMITS } from "../../shared/types";
import { describe, suggestName } from "../lib/criteria";
import { dynamicPool, filterEntries } from "../lib/games";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";
import { useDraft } from "../lib/view";
import { FilterColumn } from "./FilterColumn";
import { Dialog, plural, type Say } from "./ui";

/** Makes a dynamic list from nothing: a name, and every filter of the right column. */
export function NewListDialog({ library, say, onClose }: { library: Library; say: Say; onClose: () => void }) {
  const { entries, places, actions } = library;
  const draft = useDraft();
  const { filters, period } = draft.view;
  const pool = useMemo(() => dynamicPool(entries.values(), filters, places), [entries, filters, places]);
  const found = useMemo(() => filterEntries(pool, filters, places, period).length, [pool, filters, places, period]);
  const criteria = describe(filters, period, library);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const suggestion = suggestName(criteria, LIMITS.nameLength);
  const nothing = criteria.length === 0;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (nothing || busy) return;
    setBusy(true);
    const made = await actions.createDynamic(name.trim() || suggestion, draft.criteria);
    setBusy(false);
    if (!made) return;
    onClose();
    navigate(`/dynamic/${made.id}`);
    say(`Dynamic list "${made.name}" created.`);
  };

  return (
    <Dialog title="New dynamic list" size="large" onClose={onClose}>
      <p className="text-soft">The list fills itself with every game that meets the filters, from the wishlist and all folders. Games join and leave by themselves, and stay in the folders they are in.</p>
      <form id="new-list" onSubmit={save} className="mt-4">
        <label className="label" htmlFor="new-list-name">
          Name
        </label>
        <input id="new-list-name" data-focus className="field" maxLength={LIMITS.nameLength} placeholder={suggestion || "Such as: Half price role play"} value={name} onChange={(e) => setName(e.target.value)} />
      </form>
      <h3 className="mt-5 mb-2 text-base">Filters</h3>
      <FilterColumn spread library={library} entries={pool} kind="dynamic" state={draft} criteria={criteria} hasInner={false} onSave={() => {}} />
      <div className="sticky bottom-0 z-10 -mx-5 mt-4 -mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-raised px-5 py-3">
        <p role="status" className="min-w-0 flex-1 basis-60 text-sm">
          {nothing ? (
            <span className="text-soft">Choose at least one filter.</span>
          ) : (
            <>
              <strong>{library.loading ? "Loading…" : `${plural(found, "game")} now`}</strong>
              <span className="line-clamp-2 text-soft">{criteria.map((c) => c.text).join(", ")}</span>
            </>
          )}
        </p>
        {!nothing && (
          <button type="button" className="btn btn-quiet px-3" onClick={draft.clear}>
            Clear filters
          </button>
        )}
        <button form="new-list" className="btn btn-primary" disabled={nothing || busy}>
          <ListFilter size={18} aria-hidden />
          Save dynamic list
        </button>
      </div>
    </Dialog>
  );
}
