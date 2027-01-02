import { useEffect, useMemo, useState } from "react";
import { FolderHeart, Gift, Heart, Users } from "lucide-react";
import { Dashboard } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import type { Say } from "../components/ui";
import { api } from "../lib/api";
import { WISHLIST_ALL, WISHLIST_UNSORTED } from "../lib/folders";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

interface Props {
  library: Library;
  say: Say;
}

/** The wishlist: every game of it, or only those that lie in no group. */
export function WishlistPage({ library, unsorted = false, say }: Props & { unsorted?: boolean }) {
  const { entries, folders } = library;
  const listed = useMemo(() => [...entries.values()].filter((e) => e.wishlist && !(unsorted && folders.has(e.appid))), [entries, folders, unsorted]);
  const Icon = unsorted ? FolderHeart : Heart;
  return (
    <Folder
      library={library}
      path={unsorted ? "/unsorted" : "/"}
      current={unsorted ? null : "all"}
      listed={listed}
      say={say}
      header={(_, state) => <Dashboard library={library} name={unsorted ? WISHLIST_UNSORTED : WISHLIST_ALL} note={unsorted ? undefined : "(all games)"} icon={<Icon size={24} className="shrink-0 text-deal" aria-hidden />} games={listed} state={state} say={say} />}
      empty={
        <>
          <p className="text-lg font-semibold">{library.wishlist.length ? "Every wishlist game is in a folder" : "The Steam wishlist is empty or private"}</p>
          <p className="mt-2 text-soft">
            {library.wishlist.length
              ? `Games return here when they are dragged onto "${WISHLIST_UNSORTED}" or their folder is deleted.`
              : 'Games appear here once Steam shows them. "Game details" must be public in the Steam privacy settings.'}
          </p>
        </>
      }
    />
  );
}

/** Games recommended by friends. This is a list and not a folder, so its games can be anywhere. */
export function RecommendedPage({ library, say, onSeen }: Props & { /** Called once new recommendations have been shown. */ onSeen: () => void }) {
  const { entries, friends, loading } = library;
  const listed = useMemo(() => [...entries.values()].filter((e) => e.recs.length > 0), [entries]);
  const [markSeen] = useState(() => () => void api.markSeen().then(onSeen, () => {}));
  useEffect(() => markSeen(), [markSeen]);
  const hasFriends = friends.length > 0;
  const toFriends = () => navigate("/friends");
  return (
    <Folder
      library={library}
      path="/recommended"
      current="recommended"
      listed={listed}
      sortFirst="friendDate"
      say={say}
      header={(_, state) => (
        <Dashboard
          library={library}
          name="From friends"
          icon={<Gift size={24} className="shrink-0 text-good" aria-hidden />}
          games={listed}
          state={state}
          actions={[{ label: hasFriends ? "Friends" : "Invite a friend", Icon: Users, run: toFriends, direct: true }]}
          say={say}
        >
          Games that friends recommend. Open one to read the notes and to send an answer.
        </Dashboard>
      )}
      empty={
        loading ? null : (
          <>
            <p className="text-lg font-semibold">{hasFriends ? "Nothing has been recommended yet" : "Friends can recommend games here"}</p>
            <p className="mt-2 text-soft">{hasFriends ? "Games appear here as soon as a friend sends one." : "An invitation link adds the first friend."}</p>
            <button className={`btn mt-5 ${hasFriends ? "" : "btn-primary"}`} onClick={toFriends}>
              {hasFriends ? "Friends" : "Invite a friend"}
            </button>
          </>
        )
      }
    />
  );
}
