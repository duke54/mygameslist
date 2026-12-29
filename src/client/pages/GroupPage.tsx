import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { Copy, Link2, Pencil, Trash2 } from "lucide-react";
import { LIMITS, type Group } from "../../shared/types";
import { DisplaySwitch } from "../components/DisplaySwitch";
import { GameList } from "../components/GameList";
import { GroupRail } from "../components/GroupRail";
import { GroupSummary } from "../components/GroupSummary";
import { AdSpace, Dialog, Link } from "../components/ui";
import { startOfDay } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

interface Props {
  library: Library;
  group: Group;
  since: string;
  say: (message: string) => void;
}

export function GroupPage({ library, group, since, say }: Props) {
  const { entries, tagNames, money, actions } = library;
  const [dialog, setDialog] = useState<"rename" | "share" | "delete" | null>(null);
  const [display, setDisplay] = useDisplay();
  const games = useMemo(() => group.appids.flatMap((id) => entries.get(id) ?? []), [group, entries]);
  const remove = useCallback((appid: number) => void actions.removeFromGroup(group.id, [appid]), [actions, group.id]);
  const removeLabel = useCallback((label: string, appid: number) => void actions.removeLabel(label, [appid]), [actions]);
  const close = () => setDialog(null);

  return (
    <main>
      <GroupSummary name={group.name} games={games} money={money} say={say}>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn" onClick={() => setDialog("share")}>
            <Link2 size={18} aria-hidden />
            {group.shareSlug ? "Shared link" : "Share"}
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
      <div className="py-6">
        <AdSpace place="banner" />
      </div>
      <div className="page grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)] 3xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        <GroupRail library={library} current={group.id} />
        {games.length > 0 ? (
          <div className="min-w-0">
            <div className="mb-3">
              <DisplaySwitch display={display} onChange={setDisplay} />
            </div>
            <GameList entries={games} display={display} tagNames={tagNames} money={money} since={startOfDay(since)} onRemove={remove} onRemoveLabel={removeLabel} reviews />
          </div>
        ) : (
          <div className="panel p-8 text-center">
            {library.loading ? (
              <p className="text-soft">Loading games…</p>
            ) : (
              <>
                <p className="text-lg font-semibold">This group has no games yet</p>
                <p className="mt-2 text-soft">Select games on the wishlist page, then choose "Add to group".</p>
                <Link to="/" className="btn btn-primary mt-5">
                  Go to the wishlist
                </Link>
              </>
            )}
          </div>
        )}
        <AdSpace place="side" />
      </div>

      {dialog === "rename" && <Rename group={group} library={library} onClose={close} />}
      {dialog === "share" && <Share group={group} library={library} say={say} onClose={close} />}
      {dialog === "delete" && (
        <Dialog title={`Delete "${group.name}"?`} onClose={close}>
          <p className="text-soft">The group and its shared link will be removed. The games stay on the Steam wishlist.</p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.deleteGroup(group.id)) {
                navigate("/");
                say("Group deleted.");
              }
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete group
          </button>
        </Dialog>
      )}
    </main>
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
  const field = useRef<HTMLInputElement>(null);
  // Browsers offer the clipboard on secure addresses only, which excludes a home network address.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      say("Link copied.");
    } catch {
      field.current?.select();
      say("The link is selected and ready to copy.");
    }
  };
  return (
    <Dialog title="Share this group" onClose={onClose}>
      {link ? (
        <>
          <label className="label" htmlFor="share-link">
            Anyone with this link can view the group
          </label>
          <div className="flex gap-2">
            <input ref={field} id="share-link" className="field" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="btn btn-primary" onClick={copy}>
              <Copy size={18} aria-hidden />
              Copy
            </button>
          </div>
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
