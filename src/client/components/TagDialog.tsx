import { useState, type FormEvent } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { LIMITS } from "../../shared/types";
import type { Library } from "../lib/useLibrary";
import { Dialog, plural, type Say } from "./ui";

/** Renames and removes tags for every game that has them. */
export function TagDialog({ library, say, onClose }: { library: Library; say: Say; onClose: () => void }) {
  const { labels, actions } = library;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState("");
  const names = Object.keys(labels);
  const rename = async (e: FormEvent) => {
    e.preventDefault();
    const label = renaming!;
    const next = name.trim();
    if (!next || next === label) return setRenaming(null);
    if (!(await actions.renameLabel(label, next, labels[label]!))) return;
    setRenaming(null);
    say(`Tag "${label}" is now "${next}".`);
  };
  const remove = async (label: string) => {
    const games = labels[label]!;
    if (await actions.removeLabel(label, games)) say(`Tag "${label}" removed from ${plural(games.length, "game")}.`, { label: "Undo", run: () => void actions.addLabel(label, games) });
  };
  return (
    <Dialog title="Manage tags" onClose={onClose}>
      <p className="text-soft">A tag says what a game is like, and one game can have many. Tags that begin with the same word and a colon, such as "Mechanic: deck building" and "Mechanic: stealth", are shown together under "Mechanic".</p>
      {names.length === 0 && <p className="mt-4">There are no tags yet. Select games in a list, then choose "Tag".</p>}
      <ul className="mt-3 max-h-[50vh] overflow-y-auto">
        {names.map((label) => (
          <li key={label} className="border-t border-line first:border-t-0">
            {renaming === label ? (
              <form onSubmit={rename} className="flex items-center gap-1.5 py-1.5">
                <input data-focus autoFocus className="field" aria-label={`New name for ${label}`} maxLength={LIMITS.labelLength} value={name} onChange={(e) => setName(e.target.value)} />
                <button className="btn btn-primary btn-icon shrink-0" aria-label="Save" title="Save" disabled={!name.trim()}>
                  <Check size={18} aria-hidden />
                </button>
                <button type="button" className="btn btn-quiet btn-icon shrink-0" aria-label="Cancel" title="Cancel" onClick={() => setRenaming(null)}>
                  <X size={18} aria-hidden />
                </button>
              </form>
            ) : (
              <div className="flex min-h-14 items-center gap-1">
                <span className="min-w-0 flex-1 break-words font-semibold">{label}</span>
                <span className="shrink-0 px-2 text-sm text-soft">{plural(labels[label]!.length, "game")}</span>
                <button
                  className="btn btn-quiet btn-icon shrink-0"
                  aria-label={`Rename ${label}`}
                  title="Rename"
                  onClick={() => {
                    setName(label);
                    setRenaming(label);
                  }}
                >
                  <Pencil size={18} aria-hidden />
                </button>
                <button className="btn btn-quiet btn-icon shrink-0" aria-label={`Remove ${label} from every game`} title="Remove from every game" onClick={() => void remove(label)}>
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
