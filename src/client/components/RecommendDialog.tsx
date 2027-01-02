import { useState, type FormEvent, type ReactNode } from "react";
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
  /** Asks whether the friends would get the games too, in place of a recommendation. */
  asking?: boolean;
  /** Profile IDs of friends who are ticked at the start. */
  to?: string[];
  /** Draws a part that puts the games in a folder, which has to happen before they are sent. */
  step?: { done: boolean; draw: (appids: number[]) => ReactNode };
  say: (message: string) => void;
  /** Hears which games were sent. */
  onDone?: (appids: number[]) => void;
  onClose: () => void;
}

/** What the window says when it recommends, and when it asks. */
const WORDS = {
  recommend: { title: "Recommend", known: "Already recommended", note: "Why it is worth playing", limit: LIMITS.gamesPerRecommendation, limitText: "recommended", list: "Games to recommend" },
  ask: { title: "Ask friends about", known: "Asked already", note: "Such as: every Friday evening?", limit: LIMITS.gamesPerAsk, limitText: "asked about", list: "Games to ask about" },
};

/** Recommends one or more games to one or more friends, or asks them to get the games together. */
export function RecommendDialog({ library, appids = [], names = {}, asking = false, to = [], step, say, onDone, onClose }: Props) {
  const { friends, entries, actions } = library;
  const sent: { appid: number; to: string }[] = asking ? library.asks.sent.map((s) => ({ appid: s.appid, to: s.friend })) : library.sent;
  const words = WORDS[asking ? "ask" : "recommend"];
  const [games, setGames] = useState(() => appids.map((appid) => ({ appid, name: entries.get(appid)?.name ?? names[appid] ?? `Game ${appid}` })));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(to.length ? to : friends.length === 1 ? [friends[0]!.id] : []));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (friends.length === 0) {
    return (
      <Dialog title={asking ? "Get with friends" : "Recommend to friends"} onClose={onClose}>
        <p className="text-soft">There are no friends on this site yet. An invitation link adds the first one.</p>
        <Link to="/friends" className="btn btn-primary mt-5 w-full">
          Invite a friend
        </Link>
      </Dialog>
    );
  }

  const tooMany = games.length > words.limit;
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
    if (asking) {
      const done = await actions.ask(games.map((g) => g.appid), [...chosen], note);
      setBusy(false);
      if (!done) return;
      say(`${plural(chosen.size, "friend")} asked about ${plural(games.length, "game")}. Answers arrive as messages.`);
      onDone?.(games.map((g) => g.appid));
      onClose();
      return;
    }
    const result = await actions.recommend(games.map((g) => g.appid), [...chosen], note);
    setBusy(false);
    if (!result) return;
    say(
      result.complete
        ? `Recommended ${plural(games.length, "game")} to ${plural(chosen.size, "friend")}.`
        : `Some games were not sent. A friend can hold up to ${LIMITS.recommendationsPerFriend} recommendations from one person.`,
    );
    onDone?.(games.map((g) => g.appid));
    onClose();
  };

  return (
    <Dialog title={appids.length === 1 ? `${words.title} ${games[0]?.name ?? "a game"}` : appids.length ? `${words.title} ${plural(games.length, "game")}` : "Recommend a game"} onClose={onClose}>
      <form onSubmit={send} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {asking && <p className="text-soft">Each friend sees the games on the Friends page and can confirm there. A game is ready as soon as one friend has confirmed.</p>}
        {appids.length === 0 && (
          <GameSearch label="Find any game on Steam" taken={games.map((g) => g.appid)} onPick={({ appid, name }) => setGames((list) => [...list, { appid, name }])} />
        )}
        {(appids.length !== 1 || games.length === 0) && games.length > 0 && (
          <ul aria-label={words.list} className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {games.map((g) => (
              <li key={g.appid} className="chip max-w-full pr-0 text-ink">
                <span className="truncate">{g.name}</span>
                <button type="button" disabled={step?.done} className="shrink-0 rounded-full p-2 disabled:invisible hover:text-link touch:p-3" aria-label={`Leave out ${g.name}`} onClick={() => setGames((list) => list.filter((x) => x.appid !== g.appid))}>
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {tooMany && (
          <p role="alert" className="text-good">
            Up to {words.limit} games can be {words.limitText} at a time.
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
                      {known > 0 && <span className="block text-sm text-soft">{games.length === 1 ? words.known : `${known} of ${games.length}: ${words.known.toLowerCase()}`}</span>}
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
          <textarea id="recommend-note" className="field min-h-20 py-2" maxLength={LIMITS.noteLength} value={note} onChange={(e) => setNote(e.target.value)} placeholder={words.note} />
        </div>
        {!tooMany && step?.draw(games.map((g) => g.appid))}
        <button className="btn btn-primary w-full" disabled={busy || step?.done === false || chosen.size === 0 || games.length === 0 || tooMany}>
          <Send size={18} aria-hidden />
          {chosen.size ? `${asking ? "Ask" : "Send to"} ${plural(chosen.size, "friend")}` : "Choose at least one friend"}
        </button>
      </form>
    </Dialog>
  );
}
