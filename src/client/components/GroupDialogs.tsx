import { useState, type FormEvent } from "react";
import { FolderPlus } from "lucide-react";
import { LIMITS, type Group } from "../../shared/types";
import { canLieIn, hasRoom, tree } from "../../shared/tree";
import { pathName, WISHLIST_ALL, WISHLIST_UNSORTED } from "../lib/folders";
import type { Library } from "../lib/useLibrary";
import { PickDialog } from "./PickDialog";
import { sameName } from "../../shared/names";
import { Dialog, Link, plural, type Say } from "./ui";

/** The name of the wishlist among the places that take games in. */
export const DROP_WISHLIST = "wishlist";

const TOP = "top";

/** Makes an empty group, at the top level or inside another one. */
export function NewGroupDialog({ library, parent, say, onClose }: { library: Library; /** The group that is offered first as the place. */ parent: string | null; say: Say; onClose: () => void }) {
  const { groups, actions } = library;
  const [name, setName] = useState("");
  const [place, setPlace] = useState(parent !== null && hasRoom(groups, parent) ? parent : "");
  const [busy, setBusy] = useState(false);
  const same = groups.find((g) => sameName(g.name, name));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || same) return;
    setBusy(true);
    const made = await actions.createGroup(name.trim(), [], place || null);
    setBusy(false);
    if (!made) return;
    say(place ? `Folder "${pathName([...groups, made], made.id)}" created.` : `Folder "${made.name}" created.`);
    onClose();
  };
  const places = tree(groups).filter(({ group }) => hasRoom(groups, group.id));
  return (
    <Dialog title="Create a folder" onClose={onClose}>
      <form onSubmit={save}>
        <label className="label" htmlFor="new-group">
          Folder name
        </label>
        <input id="new-group" data-focus className="field" maxLength={LIMITS.nameLength} value={name} onChange={(e) => setName(e.target.value)} />
        <p role="status" className="mt-1.5 min-h-6 text-sm text-dynamic">
          {same && (
            <>
              This folder exists already.{" "}
              <Link to={`/folders/${same.id}`} className="font-semibold text-link underline" onGo={onClose}>
                Open it
              </Link>
            </>
          )}
        </p>
        {places.length > 0 && (
          <>
            <label className="label mt-1" htmlFor="new-group-place">
              Inside
            </label>
            <select id="new-group-place" className="field" value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="">{WISHLIST_ALL}</option>
              {places.map(({ group }) => (
                <option key={group.id} value={group.id}>
                  {pathName(groups, group.id)}
                </option>
              ))}
            </select>
          </>
        )}
        <button className="btn btn-primary mt-4 w-full" disabled={busy || same !== undefined || !name.trim()}>
          <FolderPlus size={18} aria-hidden />
          Create
        </button>
      </form>
    </Dialog>
  );
}

/** Every group as a choice for games, and the wishlist where some of them could go back to it. */
export function groupChoices({ groups, onWishlist }: Library, { wishlist, except = [] }: { wishlist: boolean; /** Groups that already hold the games. */ except?: string[] }) {
  return [
    ...(wishlist ? [{ key: DROP_WISHLIST, name: WISHLIST_UNSORTED, label: WISHLIST_UNSORTED, note: plural(onWishlist, "game") }] : []),
    ...tree(groups)
      .filter(({ group: g }) => !except.includes(g.id))
      .map(({ group: g }) => ({ key: g.id, name: pathName(groups, g.id), label: g.name, note: plural(g.appids.length, "game") })),
  ];
}

/** Puts a group into another one or back to the top level, where dragging is not possible. */
export function MoveGroupDialog({ library, group, say, onClose }: { library: Library; group: Group; say: Say; onClose: () => void }) {
  const { groups, branches, actions } = library;
  const choices = [
    ...(group.parent !== null ? [{ key: TOP, name: WISHLIST_ALL, note: "In no other folder" }] : []),
    ...tree(groups)
      .filter(({ group: g }) => g.id !== group.parent && canLieIn(groups, group.id, g.id))
      .map(({ group: g }) => ({ key: g.id, name: pathName(groups, g.id), note: plural(branches.get(g.id)?.length ?? 0, "game") })),
  ];
  return (
    <PickDialog
      title={`Move "${group.name}" into`}
      note={choices.length === 0 ? "There is no other folder that it could be put into." : undefined}
      choices={choices}
      onPick={async (key) => {
        const to = key === TOP ? null : key;
        const done = await actions.placeGroup(group.id, to, null);
        if (done) say(to === null ? `"${group.name}" is directly under "${WISHLIST_ALL}" now.` : `"${group.name}" is inside "${groups.find((g) => g.id === to)?.name}" now.`);
        return done;
      }}
      onClose={onClose}
    />
  );
}
