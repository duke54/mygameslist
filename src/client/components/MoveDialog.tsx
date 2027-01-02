import { useId, useState, type FormEvent, type ReactNode } from "react";
import { FolderInput, FolderPlus } from "lucide-react";
import { LIMITS } from "../../shared/types";
import { sameName } from "../../shared/names";
import { hasRoom, tree } from "../../shared/tree";
import { freeName, leavingText, pathName, WISHLIST_ALL } from "../lib/folders";
import type { Library } from "../lib/useLibrary";
import { groupChoices } from "./GroupDialogs";
import { Dialog, plural } from "./ui";

/** Puts games in a folder: in a new one, whose name is suggested, or in an existing one. */
export function MoveDialog({ library, appids, suggestion, gathered = false, wishlist, onCreate, onMove, onClose }: { library: Library; appids: number[]; /** The first name of the new folder. */ suggestion: string; /** The games are those of the Collection. */ gathered?: boolean; /** Offers to take the games out of their folders. */ wishlist: boolean; onCreate: (name: string, parent: string | null) => Promise<unknown>; /** Hears the key of a choice, as `groupChoices` has it. */ onMove: (key: string) => Promise<unknown>; onClose: () => void }) {
  const { groups, folders } = library;
  const [name, setName] = useState(() => freeName(groups, suggestion.slice(0, LIMITS.nameLength)));
  const [parent, setParent] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();
  const used = groups.some((g) => sameName(g.name, name));
  const games = plural(appids.length, "game");
  const places = tree(groups).filter(({ group }) => hasRoom(groups, group.id));
  // A folder that holds all of these games already is no choice.
  const choices = groupChoices(library, { wishlist, except: groups.filter((g) => appids.every((appid) => folders.get(appid) === g.id)).map((g) => g.id) });
  const leaving = leavingText(groups, appids);
  const run = (work: () => Promise<unknown>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const done = await work();
    setBusy(false);
    if (done) onClose();
  };
  const field = (key: string, label: string, content: ReactNode) => (
    <div className="min-w-0">
      <label className="label" htmlFor={`${id}-${key}`}>
        {label}
      </label>
      {content}
    </div>
  );
  return (
    <Dialog title={`Move ${games} to a folder`} onClose={onClose}>
      {(gathered || leaving) && (
        <p className="mb-3 text-sm text-soft">
          The games leave {gathered ? "the Collection" : ""}
          {gathered && leaving ? " and " : ""}
          {leaving}. "Undo" puts them back.
        </p>
      )}
      <form onSubmit={run(() => onCreate(name.trim(), parent || null))} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {field("name", "New folder", <input id={`${id}-name`} data-focus className="field" maxLength={LIMITS.nameLength} value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} aria-describedby={`${id}-hint`} />)}
        <p id={`${id}-hint`} role="status" className="-mt-2 text-sm text-dynamic empty:hidden">
          {used && `"${name.trim()}" exists already. It can be chosen below, or the new folder needs another name.`}
        </p>
        {places.length > 0 &&
          field(
            "place",
            "Inside",
            <select id={`${id}-place`} className="field" value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">{WISHLIST_ALL}</option>
              {places.map(({ group }) => (
                <option key={group.id} value={group.id}>
                  {pathName(groups, group.id)}
                </option>
              ))}
            </select>,
          )}
        <button className="btn btn-primary w-full" disabled={busy || used || !name.trim()}>
          <FolderPlus size={18} aria-hidden />
          Create folder and move
        </button>
      </form>
      {choices.length > 0 && (
        <form onSubmit={run(() => onMove(to))} className="mt-5 border-t border-line pt-4">
          {field(
            "existing",
            "Or an existing folder",
            <div className="flex gap-2">
              <select id={`${id}-existing`} className="field" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="" disabled>
                  Choose a folder
                </option>
                {choices.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name} ({c.note})
                  </option>
                ))}
              </select>
              <button className="btn shrink-0" disabled={busy || !to}>
                <FolderInput size={18} aria-hidden />
                Move
              </button>
            </div>,
          )}
        </form>
      )}
    </Dialog>
  );
}
