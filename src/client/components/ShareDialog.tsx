import type { ReactNode } from "react";
import { Link2 } from "lucide-react";
import type { Group } from "../../shared/types";
import type { Library } from "../lib/useLibrary";
import { CopyField, Dialog } from "./ui";

/** Turns the link to a folder or to the Collection on and off. */
export function ShareDialog({ group, title, step, inner = 0, library, say, onClose }: { /** Null while the games are not in a folder yet, which `step` changes. */ group: Group | null; title?: string; step?: ReactNode; /** How many folders lie inside it. */ inner?: number; library: Library; say: (message: string) => void; onClose: () => void }) {
  const link = group?.shareSlug ? `${location.origin}/shared/${group.shareSlug}` : "";
  const turn = (shared: boolean) => group && library.actions.updateGroup(group.id, { shared });
  const gathered = group?.id === library.collection.id;
  const what = gathered ? "Collection" : "folder";
  return (
    <Dialog title={title ?? (gathered ? "Share the Collection" : "Share this folder")} onClose={onClose}>
      {step}
      {link ? (
        <>
          <CopyField id="share-link" label={`Anyone with this link can view the ${what}`} value={link} say={say} />
          {gathered && <p className="mt-3 text-sm text-soft">The link always shows the games that are in the Collection at that moment. For a list that stays as it is, the games can be moved to a folder first.</p>}
          <button className="btn mt-4 w-full" onClick={() => turn(false)}>
            Turn off the link
          </button>
        </>
      ) : (
        <>
          <p className="text-soft">
            A shared link shows the {gathered ? "games of the Collection and their" : "folder's name, games and"} prices, with buttons that open each game on Steam. It does not
            show the owner's Steam ID.
          </p>
          {gathered && <p className="mt-2 text-soft">It always shows the games that are in the Collection at that moment. For a list that stays as it is, the games can be moved to a folder first.</p>}
          {inner > 0 && <p className="mt-2">The games of the {inner === 1 ? "folder" : `${inner} folders`} inside are shown as well.</p>}
          <button className="btn btn-primary mt-5 w-full" disabled={!group} onClick={() => turn(true)}>
            <Link2 size={18} aria-hidden />
            Create a link
          </button>
        </>
      )}
    </Dialog>
  );
}
