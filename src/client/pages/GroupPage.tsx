import { useMemo, useState } from "react";
import { Bell, FolderInput, FolderPlus, Link2, Pencil, Send, Shapes, Trash2 } from "lucide-react";
import type { Group } from "../../shared/types";
import { branch, hasRoom, inside, pathTo } from "../../shared/tree";
import { AlertDialog } from "../components/AlertDialog";
import { Dashboard } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import { MoveGroupDialog, NewGroupDialog } from "../components/GroupDialogs";
import { GroupIcon } from "../components/GroupIcon";
import { IconDialog } from "../components/IconDialog";
import { RecommendDialog } from "../components/RecommendDialog";
import { RenameDialog } from "../components/RenameDialog";
import { CopyField, Dialog, Link, plural, type Say } from "../components/ui";
import { WISHLIST_UNSORTED } from "../lib/folders";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

interface Props {
  library: Library;
  group: Group;
  say: Say;
}

export function GroupPage({ library, group, say }: Props) {
  const { entries, groups, branches, actions } = library;
  const [dialog, setDialog] = useState<"rename" | "share" | "delete" | "recommend" | "alert" | "move" | "new" | "icon" | null>(null);
  const games = useMemo(() => group.appids.flatMap((id) => entries.get(id) ?? []), [group, entries]);
  /** With the games of the groups inside, for everything that is done with the whole group. */
  const all = branches.get(group.id) ?? games;
  const inner = inside(groups, group.id);
  const parent = groups.find((g) => g.id === group.parent);
  const gone = parent ? 0 : games.filter((e) => !e.wishlist).length;
  const close = () => setDialog(null);

  return (
    <>
      <Folder
        library={library}
        path={`/folders/${group.id}`}
        current={group.id}
        header={(_, state) => (
          <Dashboard
            library={library}
            name={group.name}
            icon={
              <button className="btn btn-quiet btn-icon -mx-1.5 shrink-0" onClick={() => setDialog("icon")} aria-label="Change the icon" title="Change the icon">
                <GroupIcon icon={group.icon} size={26} />
              </button>
            }
            above={pathTo(groups, group.parent)}
            group={group}
            games={all}
            state={state}
            buy
            say={say}
            actions={[
              { label: group.alert ? "Change alert" : "Set alert", Icon: Bell, run: () => setDialog("alert"), disabled: all.length === 0 && !group.alert, direct: true },
              { label: group.shareSlug ? "Shared link" : "Share", Icon: Link2, run: () => setDialog("share"), direct: true },
              { label: "Recommend", Icon: Send, run: () => setDialog("recommend"), disabled: all.length === 0, direct: true },
              { label: "Rename", Icon: Pencil, run: () => setDialog("rename") },
              { label: "Change icon", Icon: Shapes, run: () => setDialog("icon") },
              { label: "Move into a folder", Icon: FolderInput, run: () => setDialog("move") },
              { label: "New folder inside", Icon: FolderPlus, run: () => setDialog("new"), disabled: !hasRoom(groups, group.id) },
              { label: "Delete", Icon: Trash2, run: () => setDialog("delete") },
            ]}
          />
        )}
        listed={games}
        say={say}
        empty={
          <>
            <p className="text-lg font-semibold">This folder has no games yet</p>
            <p className="mt-2 text-soft">Drag games from the wishlist onto this folder, or select them there and choose "Move to…".</p>
            <Link to="/" className="btn btn-primary mt-5">
              Go to the wishlist
            </Link>
          </>
        }
      />

      {dialog === "alert" && <AlertDialog library={library} group={group} games={all} say={say} onClose={close} />}
      {dialog === "recommend" && <RecommendDialog library={library} appids={[...new Set(all.map((e) => e.appid))]} say={say} onClose={close} />}
      {dialog === "rename" && <RenameDialog name={group.name} taken={groups.filter((g) => g !== group).map((g) => g.name)} onSave={(name) => actions.updateGroup(group.id, { name })} onClose={close} />}
      {dialog === "icon" && <IconDialog title={`Icon for "${group.name}"`} icon={group.icon} onSave={(icon) => actions.updateGroup(group.id, { icon })} onClose={close} />}
      {dialog === "move" && <MoveGroupDialog library={library} group={group} say={say} onClose={close} />}
      {dialog === "new" && <NewGroupDialog library={library} parent={group.id} say={say} onClose={close} />}
      {dialog === "share" && <Share group={group} inner={branch(groups, group.id).length - 1} library={library} say={say} onClose={close} />}
      {dialog === "delete" && (
        <Dialog title={`Delete "${group.name}"?`} onClose={close}>
          <p className="text-soft">The folder and its shared link will be removed. Its games{inner.length > 0 && " and the folders inside it"} move {parent ? `to "${parent.name}"` : inner.length > 0 ? `to "${WISHLIST_UNSORTED}" and the top level` : `to "${WISHLIST_UNSORTED}"`}.{gone > 0 && ` ${plural(gone, "game")} no longer on the Steam wishlist will not be shown there.`}</p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.deleteGroup(group.id)) {
                navigate(parent ? `/folders/${parent.id}` : "/");
                say(`Folder "${group.name}" deleted.`);
              }
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete folder
          </button>
        </Dialog>
      )}
    </>
  );
}

function Share({ group, inner, library, say, onClose }: { group: Group; /** How many groups lie inside it. */ inner: number; library: Library; say: (message: string) => void; onClose: () => void }) {
  const link = group.shareSlug ? `${location.origin}/shared/${group.shareSlug}` : "";
  const turn = (shared: boolean) => library.actions.updateGroup(group.id, { shared });
  return (
    <Dialog title="Share this folder" onClose={onClose}>
      {link ? (
        <>
          <CopyField id="share-link" label="Anyone with this link can view the folder" value={link} say={say} />
          <button className="btn mt-4 w-full" onClick={() => turn(false)}>
            Turn off the link
          </button>
        </>
      ) : (
        <>
          <p className="text-soft">
            A shared link shows the folder's name, games and prices, with buttons that open each game on Steam. It does not
            show the owner's Steam ID.
          </p>
          {inner > 0 && <p className="mt-2">The games of the {inner === 1 ? "group" : `${inner} folders`} inside are shown as well.</p>}
          <button className="btn btn-primary mt-5 w-full" onClick={() => turn(true)}>
            <Link2 size={18} aria-hidden />
            Create a link
          </button>
        </>
      )}
    </Dialog>
  );
}
