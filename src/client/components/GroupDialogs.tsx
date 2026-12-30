import { useState, type FormEvent } from "react";
import { FolderPlus } from "lucide-react";
import { LIMITS, type Group } from "../../shared/types";
import { canLieIn, hasRoom, tree } from "../../shared/tree";
import { pathName } from "../lib/folders";
import type { Library } from "../lib/useLibrary";
import { PickDialog } from "./PickDialog";
import { Dialog, plural, type Say } from "./ui";

const TOP = "top";

/** Makes an empty group, at the top level or inside another one. */
export function NewGroupDialog({ library, parent, say, onClose }: { library: Library; /** The group that is offered first as the place. */ parent: string | null; say: Say; onClose: () => void }) {
  const { groups, actions } = library;
  const [name, setName] = useState("");
  const [place, setPlace] = useState(parent !== null && hasRoom(groups, parent) ? parent : "");
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const made = await actions.createGroup(name.trim(), [], place || null);
    setBusy(false);
    if (!made) return;
    say(place ? `Group "${pathName([...groups, made], made.id)}" created.` : `Group "${made.name}" created.`);
    onClose();
  };
  const places = tree(groups).filter(({ group }) => hasRoom(groups, group.id));
  return (
    <Dialog title="Create a group" onClose={onClose}>
      <form onSubmit={save}>
        <label className="label" htmlFor="new-group">
          Group name
        </label>
        <input id="new-group" data-focus className="field" maxLength={LIMITS.nameLength} value={name} onChange={(e) => setName(e.target.value)} />
        {places.length > 0 && (
          <>
            <label className="label mt-3" htmlFor="new-group-place">
              Inside
            </label>
            <select id="new-group-place" className="field" value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="">No other group (top level)</option>
              {places.map(({ group }) => (
                <option key={group.id} value={group.id}>
                  {pathName(groups, group.id)}
                </option>
              ))}
            </select>
          </>
        )}
        <button className="btn btn-primary mt-4 w-full" disabled={busy || !name.trim()}>
          <FolderPlus size={18} aria-hidden />
          Create
        </button>
      </form>
    </Dialog>
  );
}

/** Puts a group into another one or back to the top level, where dragging is not possible. */
export function MoveGroupDialog({ library, group, say, onClose }: { library: Library; group: Group; say: Say; onClose: () => void }) {
  const { groups, branches, actions } = library;
  const choices = [
    ...(group.parent !== null ? [{ key: TOP, name: "Top level", note: "In no other group" }] : []),
    ...tree(groups)
      .filter(({ group: g }) => g.id !== group.parent && canLieIn(groups, group.id, g.id))
      .map(({ group: g }) => ({ key: g.id, name: pathName(groups, g.id), note: plural(branches.get(g.id)?.length ?? 0, "game") })),
  ];
  return (
    <PickDialog
      title={`Move "${group.name}" into`}
      note={choices.length === 0 ? "There is no other group that it could be put into." : undefined}
      choices={choices}
      onPick={async (key) => {
        const to = key === TOP ? null : key;
        const done = await actions.placeGroup(group.id, to, null);
        if (done) say(to === null ? `"${group.name}" is at the top level now.` : `"${group.name}" is inside "${groups.find((g) => g.id === to)?.name}" now.`);
        return done;
      }}
      onClose={onClose}
    />
  );
}
