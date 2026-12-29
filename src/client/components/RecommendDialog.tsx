import { useState, type FormEvent } from "react";
import { Send, X } from "lucide-react";
import { LIMITS } from "../../shared/types";
import type { Library } from "../lib/useLibrary";
import { GameSearch } from "./GameSearch";
import { Picture } from "./Person";
import { Dialog, Link, plural } from "./ui";

interface Props {
  library: Library;
  /** Games to recommend. When empty, the window starts with a search. */
  appids?: number[];
  /** Names of games that are in none of the lists. */
  names?: Record<number, string>;
  /** Profile IDs of friends who are ticked at the start. */
  to?: string[];
  say: (message: string) => void;
  onDone?: () => void;
  onClose: () => void;
}

/** Recommends one or more games to one or more friends. */
export function RecommendDialog({ library, appids = [], names = {}, to = [], say, onDone, onClose }: Props) {
  const { friends, entries, sent, actions } = library;
  const [games, setGames] = useState(() => appids.map((appid) => ({ appid, name: entries.get(appid)?.name ?? names[appid] ?? `Game ${appid}` })));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(to.length ? to : friends.length === 1 ? [friends[0]!.id] : []));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (friends.length === 0) {
    return (
      <Dialog title="Recommend to friends" onClose={onClose}>
        <p className="text-soft">There are no friends on this site yet. An invitation link adds the first one.</p>
        <Link to="/friends" className="btn btn-primary mt-5 w-full">
          Invite a friend
        </Link>
      </Dialog>
    );
  }

  const tooMany = games.length > LIMITS.gamesPerRecommendation;
  const already = (friend: string) => {
    const has = new Set(sent.filter((r) => r.to === friend).map((r) => r.appid));
    return games.filter((g) => has.has(g.appid)).length;
  };
  const choose = (id: string, on: boolean) =>
    setChosen((set) => {
      const next = new Set(set);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const all = friends.every((f) => chosen.has(f.id));

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const result = await actions.recommend(games.map((g) => g.appid), [...chosen], note);
    setBusy(false);
    if (!result) return;
    say(
      result.complete
        ? `Recommended ${plural(games.length, "game")} to ${plural(chosen.size, "friend")}.`
        : `Some games were not sent. A friend can hold up to ${LIMITS.recommendationsPerFriend} recommendations from one person.`,
    );
    onDone?.();
    onClose();
  };

  return (
    <Dialog title={appids.length === 1 ? `Recommend ${games[0]?.name ?? "a game"}` : appids.length ? `Recommend ${plural(games.length, "game")}` : "Recommend a game"} onClose={onClose}>
      <form onSubmit={send} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {appids.length === 0 && (
          <GameSearch label="Find any game on Steam" taken={games.map((g) => g.appid)} onPick={({ appid, name }) => setGames((list) => [...list, { appid, name }])} />
        )}
        {(appids.length !== 1 || games.length === 0) && games.length > 0 && (
          <ul aria-label="Games to recommend" className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {games.map((g) => (
              <li key={g.appid} className="chip max-w-full pr-0 text-ink">
                <span className="truncate">{g.name}</span>
                <button type="button" className="shrink-0 rounded-full p-2 hover:text-link touch:p-3" aria-label={`Leave out ${g.name}`} onClick={() => setGames((list) => list.filter((x) => x.appid !== g.appid))}>
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {tooMany && (
          <p role="alert" className="text-good">
            Up to {LIMITS.gamesPerRecommendation} games can be recommended at a time.
          </p>
        )}

        <fieldset className="min-w-0">
          <legend className="label">Friends</legend>
          {friends.length > 1 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 pl-2 text-soft">
              <input type="checkbox" className="size-5 accent-primary" checked={all} onChange={(e) => setChosen(new Set(e.target.checked ? friends.map((f) => f.id) : []))} />
              Select all
            </label>
          )}
          <ul className="grid grid-cols-[minmax(0,1fr)] max-h-[34dvh] gap-1 overflow-y-auto">
            {friends.map((f) => {
              const known = already(f.id);
              return (
                <li key={f.id}>
                  <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-2 py-1.5 ${chosen.has(f.id) ? "border-link bg-raised" : "border-line"}`}>
                    <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={chosen.has(f.id)} onChange={(e) => choose(f.id, e.target.checked)} />
                    <Picture person={f} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{f.name}</span>
                      {known > 0 && <span className="block text-sm text-soft">{games.length === 1 ? "Already recommended" : `${known} of ${games.length} already recommended`}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <div>
          <label className="label" htmlFor="recommend-note">
            Note (optional)
          </label>
          <textarea id="recommend-note" className="field min-h-20 py-2" maxLength={LIMITS.noteLength} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it is worth playing" />
        </div>
        <button className="btn btn-primary w-full" disabled={busy || chosen.size === 0 || games.length === 0 || tooMany}>
          <Send size={18} aria-hidden />
          {chosen.size ? `Send to ${plural(chosen.size, "friend")}` : "Choose at least one friend"}
        </button>
      </form>
    </Dialog>
  );
}
