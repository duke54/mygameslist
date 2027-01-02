import { useEffect, useState } from "react";
import { RefreshCw, Send, X } from "lucide-react";
import type { Me } from "../../shared/types";
import { Picture } from "../components/Person";
import { Plans } from "../components/Plans";
import { RecommendDialog } from "../components/RecommendDialog";
import { REPLY_TEXT } from "../lib/criteria";
import { AdSpace, Art, CopyField, Dialog, Link, plural } from "../components/ui";
import { api, explain } from "../lib/api";
import type { Library } from "../lib/useLibrary";

interface Props {
  library: Library;
  me: Me;
  say: (message: string) => void;
}

export function FriendsPage({ library, me, say }: Props) {
  const { friends, received } = library;
  const [recommending, setRecommending] = useState<string[] | null>(null);
  const countFrom = (id: string) => received.filter((r) => r.from === id).length;
  return (
    <main className="page max-w-[1100px]! py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">Friends</h1>
        <Link to="/profile" className="btn max-w-full">
          <Picture person={me.profile} size={28} />
          <span className="truncate">Edit profile</span>
        </Link>
      </div>

      <Plans library={library} />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-label="Friend list">
          {friends.length === 0 ? (
            <div className="panel p-8 text-center">
              <h2 className="text-xl">No friends here yet</h2>
              <p className="mt-2 text-soft">Send the invitation link to someone who plays on Steam. Games can be recommended as soon as they accept.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
              {friends.map((f) => {
                const count = countFrom(f.id);
                return (
                  <li key={f.id} className="panel flex flex-wrap items-center gap-x-4 gap-y-3 p-3">
                    <Link to={`/friends/${f.id}`} className="group flex min-w-0 flex-1 basis-60 items-center gap-3">
                      <Picture person={f} size={52} />
                      <span className="min-w-0">
                        <span className="block truncate text-lg font-bold leading-snug group-hover:text-link group-hover:underline">{f.name}</span>
                        {f.about && <span className="block truncate text-sm text-soft">{f.about}</span>}
                        <span className="block text-sm text-soft">{count ? `Recommended ${plural(count, "game")}` : "No recommendations yet"}</span>
                      </span>
                    </Link>
                    <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                      {count > 0 && (
                        <Link to={`/recommended?from=${f.id}`} className="btn">
                          See games
                        </Link>
                      )}
                      <button className="btn btn-primary" onClick={() => setRecommending([f.id])} aria-label={`Recommend games to ${f.name}`}>
                        <Send size={18} aria-hidden />
                        Recommend
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <Invite say={say} />
      </div>

      <div className="py-8">
        <AdSpace place="banner" />
      </div>
      {friends.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl">Games recommended to friends</h2>
            <button className="btn" onClick={() => setRecommending([])}>
              <Send size={18} aria-hidden />
              Recommend a game
            </button>
          </div>
          <SentList library={library} />
        </section>
      )}
      {recommending && <RecommendDialog library={library} to={recommending} say={say} onClose={() => setRecommending(null)} />}
    </main>
  );
}

function Invite({ say }: { say: (message: string) => void }) {
  const [code, setCode] = useState("");
  const [renewing, setRenewing] = useState(false);
  useEffect(() => {
    api.invite().then((r) => setCode(r.code), (e) => say(explain(e)));
  }, [say]);
  return (
    <section className="panel p-4">
      <h2 className="text-xl">Invite a friend</h2>
      <p className="mt-2 mb-3 text-soft">Anyone who opens this link and signs in through Steam can become a friend. Send it only to friends.</p>
      <CopyField id="invite-link" label="Invitation link" value={code && `${location.origin}/invite/${code}`} say={say} />
      <button className="btn btn-quiet mt-2 w-full" onClick={() => setRenewing(true)}>
        <RefreshCw size={18} aria-hidden />
        Replace the link
      </button>
      {renewing && (
        <Dialog title="Replace the invitation link?" onClose={() => setRenewing(false)}>
          <p className="text-soft">The current link stops working for anyone who has not used it yet. Existing friends are not affected.</p>
          <button
            className="btn btn-primary mt-5 w-full"
            onClick={() =>
              api.newInvite().then(
                (r) => {
                  setCode(r.code);
                  setRenewing(false);
                  say("The invitation link was replaced.");
                },
                (e) => say(explain(e)),
              )
            }
          >
            Replace the link
          </button>
        </Dialog>
      )}
    </section>
  );
}

/** Games this person recommended, with each friend's answer. `to` limits the list to one friend. */
export function SentList({ library, to }: { library: Library; to?: string }) {
  const { entries, friends, actions } = library;
  const sent = to ? library.sent.filter((r) => r.to === to) : library.sent;
  const names = new Map(friends.map((f) => [f.id, f]));
  const games = [...new Set(sent.map((r) => r.appid))].map((appid) => ({ appid, list: sent.filter((r) => r.appid === appid) }));
  const [all, setAll] = useState(false);
  if (games.length === 0) return <p className="panel p-6 text-center text-soft">No games have been recommended yet.</p>;
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {games.slice(0, all ? undefined : 20).map(({ appid, list }) => {
          const game = entries.get(appid);
          const name = game?.name ?? (library.loading ? "Loading…" : `Game ${appid}`);
          return (
            <li key={appid} className="panel flex flex-wrap items-center gap-x-4 gap-y-2 p-2.5">
              <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                <Art src={game?.header ?? null} name="" className="aspect-[460/215] w-[92px] shrink-0 rounded-control" />
                <h3 className="min-w-0 truncate font-body font-semibold">{name}</h3>
              </div>
              <ul className="flex min-w-0 flex-wrap gap-1.5">
                {list.map((r) => {
                  const friend = names.get(r.to);
                  return (
                    friend && (
                      <li key={r.to} className="chip max-w-full pl-1 pr-0" title={r.note || undefined}>
                        <Picture person={friend} size={22} />
                        <span className="truncate text-ink">{friend.name}</span>
                        {r.reply && <span className={`whitespace-nowrap ${r.reply === "interested" ? "text-good" : ""}`}>{REPLY_TEXT[r.reply]}</span>}
                        <button className="shrink-0 rounded-full p-2 hover:text-link touch:p-3" onClick={() => actions.withdraw(appid, r.to)} aria-label={`Withdraw ${name} from ${friend.name}`} title="Withdraw">
                          <X size={14} aria-hidden />
                        </button>
                      </li>
                    )
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
      {!all && games.length > 20 && (
        <button className="btn mt-3 w-full" onClick={() => setAll(true)}>
          Show all {games.length} games
        </button>
      )}
    </>
  );
}
