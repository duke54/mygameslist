import { useMemo, useState, type FormEvent } from "react";
import { Bell, BellRing, Link2, Pencil, Send, Trash2 } from "lucide-react";
import { LIMITS, type Group } from "../../shared/types";
import { AlertDialog } from "../components/AlertDialog";
import { Folder } from "../components/Folder";
import { GroupSummary } from "../components/GroupSummary";
import { RecommendDialog } from "../components/RecommendDialog";
import { CopyField, Dialog, Link, plural, type Say } from "../components/ui";
import { alertWords, joinWords } from "../lib/alerts";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

interface Props {
  library: Library;
  group: Group;
  since: string;
  onSince: (value: string) => void;
  say: Say;
}

export function GroupPage({ library, group, since, onSince, say }: Props) {
  const { entries, money, actions } = library;
  const [dialog, setDialog] = useState<"rename" | "share" | "delete" | "recommend" | "alert" | null>(null);
  const games = useMemo(() => group.appids.flatMap((id) => entries.get(id) ?? []), [group, entries]);
  const gone = games.filter((e) => !e.wishlist).length;
  const close = () => setDialog(null);

  return (
    <>
      <GroupSummary boxed name={group.name} games={games.filter((e) => !library.held.has(e.appid))} money={money} say={say}>
        {group.alert && (
          <p className="mt-2 flex max-w-[60ch] items-start gap-2">
            <BellRing size={18} className="mt-0.5 shrink-0 text-good" aria-hidden />
            <span>An alert reports when {joinWords(alertWords(group.alert, money))}.</span>
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn border-link" onClick={() => setDialog("alert")} disabled={games.length === 0 && !group.alert}>
            <Bell size={18} aria-hidden />
            {group.alert ? "Change alert" : "Set alert"}
          </button>
          <button className="btn" onClick={() => setDialog("share")}>
            <Link2 size={18} aria-hidden />
            {group.shareSlug ? "Shared link" : "Share"}
          </button>
          <button className="btn" onClick={() => setDialog("recommend")} disabled={games.length === 0}>
            <Send size={18} aria-hidden />
            Recommend
          </button>
          <button className="btn" onClick={() => setDialog("rename")}>
            <Pencil size={18} aria-hidden />
            Rename
          </button>
          <button className="btn" onClick={() => setDialog("delete")}>
            <Trash2 size={18} aria-hidden />
            Delete
          </button>
        </div>
      </GroupSummary>
      <Folder
        library={library}
        path={`/groups/${group.id}`}
        current={group.id}
        listed={games}
        since={since}
        onSince={onSince}
        say={say}
        empty={
          <>
            <p className="text-lg font-semibold">This group has no games yet</p>
            <p className="mt-2 text-soft">Drag games from the wishlist onto this group, or select them there and choose "Move to…".</p>
            <Link to="/" className="btn btn-primary mt-5">
              Go to the wishlist
            </Link>
          </>
        }
      />

      {dialog === "alert" && <AlertDialog library={library} group={group} games={games} say={say} onClose={close} />}
      {dialog === "recommend" && <RecommendDialog library={library} appids={group.appids} say={say} onClose={close} />}
      {dialog === "rename" && <Rename group={group} library={library} onClose={close} />}
      {dialog === "share" && <Share group={group} library={library} say={say} onClose={close} />}
      {dialog === "delete" && (
        <Dialog title={`Delete "${group.name}"?`} onClose={close}>
          <p className="text-soft">The group and its shared link will be removed. Its games return to the wishlist.{gone > 0 && ` ${plural(gone, "game")} no longer on the Steam wishlist will not be shown there.`}</p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.deleteGroup(group.id)) {
                navigate("/");
                say(`Group "${group.name}" deleted.`);
              }
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete group
          </button>
        </Dialog>
      )}
    </>
  );
}

function Rename({ group, library, onClose }: { group: Group; library: Library; onClose: () => void }) {
  const [name, setName] = useState(group.name);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && (await library.actions.updateGroup(group.id, { name }))) onClose();
  };
  return (
    <Dialog title="Rename the group" onClose={onClose}>
      <form onSubmit={save}>
        <label className="label" htmlFor="group-name">
          Group name
        </label>
        <input id="group-name" autoFocus className="field" maxLength={LIMITS.nameLength} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary mt-4 w-full" disabled={!name.trim()}>
          Save
        </button>
      </form>
    </Dialog>
  );
}

function Share({ group, library, say, onClose }: { group: Group; library: Library; say: (message: string) => void; onClose: () => void }) {
  const link = group.shareSlug ? `${location.origin}/shared/${group.shareSlug}` : "";
  const turn = (shared: boolean) => library.actions.updateGroup(group.id, { shared });
  return (
    <Dialog title="Share this group" onClose={onClose}>
      {link ? (
        <>
          <CopyField id="share-link" label="Anyone with this link can view the group" value={link} say={say} />
          <button className="btn mt-4 w-full" onClick={() => turn(false)}>
            Turn off the link
          </button>
        </>
      ) : (
        <>
          <p className="text-soft">
            A shared link shows the group's name, games and prices, with buttons that open each game on Steam. It does not
            show the owner's Steam ID.
          </p>
          <button className="btn btn-primary mt-5 w-full" onClick={() => turn(true)}>
            <Link2 size={18} aria-hidden />
            Create a link
          </button>
        </>
      )}
    </Dialog>
  );
}
