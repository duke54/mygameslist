import { LIMITS } from "../../shared/types";
import type { Library } from "../lib/useLibrary";
import { groupChoices } from "./GroupDialogs";
import { PickDialog } from "./PickDialog";
import { plural, type Say } from "./ui";

/** Moves every game of the Collection into a folder, which empties the Collection. */
export function SaveCollection({ library, say, onClose }: { library: Library; say: Say; onClose: () => void }) {
  const { collection, groups, folders, actions } = library;
  return (
    <PickDialog
      title={`Save ${plural(collection.length, "game")} as a folder`}
      note="A game is in one folder at a time. These games move there from their present folder."
      newLabel="New folder"
      maxLength={LIMITS.nameLength}
      choices={groupChoices(library, { wishlist: false, except: groups.filter((g) => collection.every((id) => folders.get(id) === g.id)).map((g) => g.id) })}
      taken={groups.map((g) => g.name)}
      onCreate={async (name) => {
        const made = await actions.createGroup(name, collection);
        if (made) actions.setCollection([]);
        if (made) say(`Folder "${made.name}" created with ${plural(collection.length, "game")}.`);
        return made;
      }}
      onPick={async (key) => {
        const done = await actions.moveGames(collection, key);
        if (done) actions.setCollection([]);
        if (done) say(`${plural(collection.length, "game")} moved to "${groups.find((g) => g.id === key)?.name}".`);
        return done;
      }}
      onClose={onClose}
    />
  );
}
