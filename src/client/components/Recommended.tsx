import { Check, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Reply } from "../../shared/types";
import { formatDate } from "../lib/dates";
import { replyOf, type Entry, type Filters } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import { nameList, Picture } from "./Person";
import { plural } from "./ui";

export const REPLY_TEXT: Record<Reply, string> = {
  interested: "Interested",
  owned: "Owned",
  declined: "Not for me",
};
const REPLY_ICON = { interested: ThumbsUp, owned: Check, declined: ThumbsDown };

/** Overlapping pictures of the friends who recommended a game. */
function Pictures({ entry, size }: { entry: Entry; size: number }) {
  return (
    <span className="flex shrink-0 -space-x-1.5">
      {entry.recs.slice(0, 3).map(({ friend }) => (
        <Picture key={friend.id} person={friend} size={size} className="ring-2 ring-panel" />
      ))}
    </span>
  );
}

const namesOf = (entry: Entry) => entry.recs.map((r) => r.friend.name);

/** For the smallest layouts: pictures only, with the names for screen readers and on hover. */
export function RecommendedMark({ entry }: { entry: Entry }) {
  if (entry.recs.length === 0) return null;
  const text = `Recommended by ${nameList(namesOf(entry))}`;
  return (
    <span className="inline-flex items-center gap-1" title={text}>
      <Pictures entry={entry} size={20} />
      {entry.recs.length > 3 && <span aria-hidden className="text-xs text-soft">+{entry.recs.length - 3}</span>}
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** Who recommended a game, with a note. Opens the details, where every note can be read and answered. */
export function RecommendedLine({ entry, onDetails, className = "" }: { entry: Entry; onDetails: (appid: number) => void; className?: string }) {
  if (entry.recs.length === 0) return null;
  const notes = entry.recs.flatMap((r) => r.note || []);
  // With several friends, one note after all their names would seem to come from each of them.
  const note = entry.recs.length === 1 ? notes[0] : notes.length > 0 && plural(notes.length, "note");
  const reply = replyOf(entry);
  return (
    <button
      className={`flex w-full items-center gap-2 rounded-control text-left text-sm hover:text-link touch:min-h-11 ${className}`}
      onClick={() => onDetails(entry.appid)}
      aria-label={`Recommended by ${nameList(namesOf(entry))}. Read and answer.`}
    >
      <Pictures entry={entry} size={24} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words">
          <strong>{nameList(namesOf(entry))}</strong>
          {note && <span className="text-soft">: {note}</span>}
        </span>
      </span>
      {reply ? <span className="chip">{REPLY_TEXT[reply]}</span> : entry.recs.some((r) => r.isNew) && <span className="chip border-good text-good">New</span>}
    </button>
  );
}

/** Every recommendation of one game, with the buttons that answer them. */
export function RecommendationPanel({ entry, onReply }: { entry: Entry; onReply?: (appid: number, reply: Reply | null) => void }) {
  if (entry.recs.length === 0) return null;
  const reply = replyOf(entry);
  return (
    <section aria-label="Recommended by friends" className="rounded-card border border-line bg-raised p-3">
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {entry.recs.map(({ friend, note, at }) => (
          <li key={friend.id} className="flex gap-2.5">
            <Picture person={friend} size={32} />
            <div className="min-w-0 break-words">
              <p>
                <strong>{friend.name}</strong> <span className="text-sm text-soft">{formatDate(at)}</span>
              </p>
              <p className={note ? "" : "text-sm text-soft"}>{note || "Recommended without a note"}</p>
            </div>
          </li>
        ))}
      </ul>
      {onReply && (
        <div role="group" aria-label="Answer" className="mt-3 grid gap-2 min-[400px]:grid-cols-3">
          {(Object.keys(REPLY_TEXT) as Reply[]).map((key) => {
            const Icon = REPLY_ICON[key];
            const on = reply === key;
            return (
              <button key={key} className={`btn px-2 text-sm ${on ? "border-primary bg-primary/40" : "bg-panel"}`} aria-pressed={on} onClick={() => onReply(entry.appid, on ? null : key)}>
                <Icon size={16} aria-hidden />
                {REPLY_TEXT[key]}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Chooses whose recommendations to show. Several friends can be chosen at once. */
export function FriendFilter({ library, entries, filters, onChange }: { library: Library; entries: Entry[]; filters: Filters; onChange: (part: Partial<Filters>) => void }) {
  const counts = new Map<string, number>();
  for (const entry of entries) for (const { friend } of entry.recs) counts.set(friend.id, (counts.get(friend.id) ?? 0) + 1);
  const people = library.friends.filter((f) => counts.has(f.id) || filters.from.includes(f.id));
  if (people.length === 0) return null;
  // "relative" keeps the words for screen readers inside the strip, which would otherwise widen the page.
  const look = (on: boolean) => `relative flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1 pr-4 font-semibold transition-colors ${on ? "border-link bg-primary/35" : "border-line bg-panel hover:border-link/60"}`;
  const toggle = (id: string) => {
    const from = filters.from.includes(id) ? filters.from.filter((f) => f !== id) : [...filters.from, id];
    onChange(from.length > 1 ? { from } : { from, fromAll: false });
  };
  return (
    <fieldset className="min-w-0">
      <legend className="label">Recommended by</legend>
      <div className="flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-1 sm:flex-wrap">
        <button className={`${look(filters.from.length === 0)} pl-4`} aria-pressed={filters.from.length === 0} onClick={() => onChange({ from: [], fromAll: false })}>
          Anyone
        </button>
        {people.map((friend) => (
          <button key={friend.id} className={`${look(filters.from.includes(friend.id))} max-w-[220px] pl-1.5`} aria-pressed={filters.from.includes(friend.id)} onClick={() => toggle(friend.id)}>
            <Picture person={friend} size={32} />
            <span className="truncate">{friend.name}</span>
            <span className="text-sm text-soft">
              {counts.get(friend.id) ?? 0}
              <span className="sr-only"> {plural(counts.get(friend.id) ?? 0, "game").replace(/^\S+ /, "")}</span>
            </span>
          </button>
        ))}
      </div>
      {filters.from.length > 1 && (
        <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 accent-primary" checked={filters.fromAll} onChange={(e) => onChange({ fromAll: e.target.checked })} />
          Only games recommended by {filters.from.length === 2 ? "both" : `all ${filters.from.length}`}
        </label>
      )}
    </fieldset>
  );
}
