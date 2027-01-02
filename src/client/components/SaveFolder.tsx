import { useState } from "react";
import { Check, FolderPlus } from "lucide-react";
import { LIMITS, type Group } from "../../shared/types";
import { sameName } from "../../shared/names";
import { freeName, whereAre } from "../lib/folders";
import type { Library } from "../lib/useLibrary";
import { Link, plural } from "./ui";

/** More names than this are only counted. */
const NAMED = 3;

/**
 * The step before an action of the Collection that needs a place for its games: a folder with a name that is suggested.
 * The button of the action stays off until the folder is saved.
 */
export function SaveFolder({ library, appids, suggestion, folder, before, onSave, onLeave }: { library: Library; appids: number[]; /** The name without the number of games. */ suggestion: string; /** Set once it has been saved. */ folder: Group | null; /** The name of the button that waits for this step. */ before: string; onSave: (name: string, appids: number[]) => Promise<unknown>; /** Closes the window, for the link to the folder. */ onLeave: () => void }) {
  const { groups } = library;
  /** Follows the suggestion until the person writes something else. */
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = typed ?? freeName(groups, `${appids.length} ${suggestion}`);
  const used = groups.some((g) => sameName(g.name, name));
  const from = [...whereAre(groups, appids)].flatMap(([id, ids]) => (id === null ? [] : [{ name: groups.find((g) => g.id === id)!.name, count: ids.length }]));
  const leaving = from.reduce((n, f) => n + f.count, 0);
  const save = async () => {
    if (busy || used || !name.trim() || appids.length === 0) return;
    setBusy(true);
    await onSave(name.trim(), appids);
    setBusy(false);
  };
  if (folder) {
    return (
      <p role="status" className="my-4 flex items-start gap-2 rounded-control border border-good/60 px-3 py-2.5">
        <Check size={18} className="mt-0.5 shrink-0 text-good" aria-hidden />
        <span className="min-w-0">
          {plural(folder.appids.length, "game")} saved in the folder{" "}
          <Link to={`/folders/${folder.id}`} className="font-semibold break-words text-link underline" onGo={onLeave}>
            {folder.name}
          </Link>
          .
        </span>
      </p>
    );
  }
  return (
    <div className="my-4 rounded-control border border-line px-3 pt-2.5 pb-2">
      <label className="label" htmlFor="folder-name">
        New folder for {plural(appids.length, "game")}
      </label>
      <div className="flex gap-2 max-sm:flex-col">
        <input
          id="folder-name"
          className="field"
          maxLength={LIMITS.nameLength}
          value={name}
          onChange={(e) => setTyped(e.target.value)}
          aria-describedby="folder-hint"
          // It stands inside the form of the action, which is not meant yet.
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            void save();
          }}
        />
        <button type="button" className="btn btn-primary shrink-0" disabled={busy || used || !name.trim() || appids.length === 0} onClick={() => void save()}>
          <FolderPlus size={18} aria-hidden />
          Save folder
        </button>
      </div>
      <p id="folder-hint" role="status" className="mt-1.5 text-sm text-soft">
        {used ? (
          <span className="text-dynamic">"{name.trim()}" is in use already. Another name is needed.</span>
        ) : (
          <>
            "{before}" becomes available once the folder is saved. The games then leave the Collection
            {leaving > 0 && (from.length <= NAMED ? ` and ${from.map((f) => `"${f.name}" (${f.count})`).join(", ")}` : `, and ${leaving} of them leave ${from.length} other folders`)}.
          </>
        )}
      </p>
    </div>
  );
}
