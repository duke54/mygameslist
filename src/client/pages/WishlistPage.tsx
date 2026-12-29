import { useEffect, useMemo, useState } from "react";
import { DealBanner } from "../components/DealBanner";
import { Folder } from "../components/Folder";
import { Link, plural, type Say } from "../components/ui";
import { api } from "../lib/api";
import type { Library } from "../lib/useLibrary";

interface Props {
  library: Library;
  since: string;
  onSince: (value: string) => void;
  say: Say;
}

/** The wishlist: the folder of every game that is not in a group. It cannot be renamed or deleted. */
export function WishlistPage({ library, since, onSince, say }: Props) {
  const { entries, folders, held, money } = library;
  const listed = useMemo(() => [...entries.values()].filter((e) => e.wishlist && !folders.has(e.appid)), [entries, folders]);
  return (
    <>
      <DealBanner entries={listed.filter((e) => !held.has(e.appid))} money={money} />
      <Folder
        library={library}
        path="/"
        current={null}
        listed={listed}
        since={since}
        onSince={onSince}
        say={say}
        empty={
          <>
            <p className="text-lg font-semibold">{library.wishlist.length ? "Every wishlist game is in a group" : "The Steam wishlist is empty or private"}</p>
            <p className="mt-2 text-soft">
              {library.wishlist.length
                ? "Games return here when they are dragged onto the wishlist or their group is deleted."
                : 'Games appear here once Steam shows them. "Game details" must be public in the Steam privacy settings.'}
            </p>
          </>
        }
      />
    </>
  );
}

/** Games recommended by friends. This is a list and not a folder, so its games can be anywhere. */
export function RecommendedPage({ library, since, onSince, say, onSeen }: Props & { /** Called once new recommendations have been shown. */ onSeen: () => void }) {
  const { entries, friends, loading } = library;
  const listed = useMemo(() => [...entries.values()].filter((e) => e.recs.length > 0), [entries]);
  const [markSeen] = useState(() => () => void api.markSeen().then(onSeen, () => {}));
  useEffect(() => markSeen(), [markSeen]);
  return (
    <>
      <RecommendedHead count={listed.length} hasFriends={friends.length > 0} loading={loading} />
      <Folder library={library} path="/recommended" current="recommended" listed={listed} sortFirst="friendDate" since={since} onSince={onSince} say={say} empty={null} />
    </>
  );
}

function RecommendedHead({ count, hasFriends, loading }: { count: number; hasFriends: boolean; loading: boolean }) {
  return (
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
        <div className="max-w-[640px]">
          <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">{count ? `${plural(count, "game")} from friends` : "Games from friends"}</h1>
          <p className="mt-2 text-ink/90 sm:text-lg">
            {count
              ? "Open a game to read the notes and to send an answer."
              : loading
                ? "Loading…"
                : hasFriends
                  ? "Nothing has been recommended yet. Games appear here as soon as a friend sends one."
                  : "Friends can recommend games here. An invitation link adds the first friend."}
          </p>
        </div>
        <Link to="/friends" className={`btn ${count ? "" : "btn-primary"}`}>
          {hasFriends ? "Friends" : "Invite a friend"}
        </Link>
      </div>
    </section>
  );
}
