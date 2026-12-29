import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Bell, BellRing, Link2, Pencil, Send, Trash2 } from "lucide-react";
import { LIMITS, type Group, type Reply } from "../../shared/types";
import { AlertDialog } from "../components/AlertDialog";
import { DisplaySwitch } from "../components/DisplaySwitch";
import { GameList } from "../components/GameList";
import { GroupRail } from "../components/GroupRail";
import { GroupSummary } from "../components/GroupSummary";
import { RecommendDialog } from "../components/RecommendDialog";
import { AdSpace, CopyField, Dialog, Link } from "../components/ui";
import { alertWords, joinWords } from "../lib/alerts";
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
  const [dialog, setDialog] = useState<"rename" | "share" | "delete" | "recommend" | "alert" | null>(null);
  const [display, setDisplay] = useDisplay();
  const games = useMemo(() => group.appids.flatMap((id) => entries.get(id) ?? []), [group, entries]);
  const remove = useCallback((appid: number) => void actions.removeFromGroup(group.id, [appid]), [actions, group.id]);
  const removeLabel = useCallback((label: string, appid: number) => void actions.removeLabel(label, [appid]), [actions]);
  const [recommending, setRecommending] = useState<number | null>(null);
  const reply = useCallback((appid: number, answer: Reply | null) => void actions.reply(appid, answer), [actions]);
  const close = () => setDialog(null);

  return (
    <main>
      <GroupSummary name={group.name} games={games} money={money} say={say}>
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
            <GameList entries={games} display={display} tagNames={tagNames} money={money} since={startOfDay(since)} onRemove={remove} onRemoveLabel={removeLabel} onRecommend={setRecommending} onReply={reply} reviews />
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

      {dialog === "alert" && <AlertDialog library={library} group={group} games={games} say={say} onClose={close} />}
      {dialog === "recommend" && <RecommendDialog library={library} appids={group.appids} say={say} onClose={close} />}
      {recommending !== null && <RecommendDialog library={library} appids={[recommending]} say={say} onClose={() => setRecommending(null)} />}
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
