import { useEffect, useState } from "react";
import { Gift, Send, UserMinus } from "lucide-react";
import type { Friend } from "../../shared/types";
import { ProfileHead } from "../components/ProfileHead";
import { RecommendDialog } from "../components/RecommendDialog";
import { AdSpace, Art, Dialog, Link, plural } from "../components/ui";
import { formatDate } from "../lib/dates";
import { openGame } from "../lib/gameWindow";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";
import { SentList } from "./FriendsPage";

/** A friend's profile. */
export function FriendPage({ library, friend, say }: { library: Library; friend: Friend; say: (message: string) => void }) {
  const { entries, received, load, actions } = library;
  const [dialog, setDialog] = useState<"recommend" | "remove" | null>(null);
  useEffect(() => load(friend.favorites), [load, friend.favorites]);
  const count = received.filter((r) => r.from === friend.id).length;
  const close = () => setDialog(null);
  return (
    <main>
      <ProfileHead profile={friend} library={library}>
        <p className="mt-2 text-sm text-soft">Friends here since {formatDate(friend.since)}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setDialog("recommend")}>
            <Send size={18} aria-hidden />
            Recommend games
          </button>
          {count > 0 && (
            <Link to={`/recommended?from=${friend.id}`} className="btn">
              <Gift size={18} aria-hidden />
              See {plural(count, "recommended game")}
            </Link>
          )}
          <button className="btn" onClick={() => setDialog("remove")}>
            <UserMinus size={18} aria-hidden />
            Remove friend
          </button>
        </div>
      </ProfileHead>
      <div className="page max-w-[1100px]! py-8">
        <h2 className="mb-3 text-xl">Favourite games</h2>
        {friend.favorites.length === 0 ? (
          <p className="panel p-6 text-center text-soft">No favourite games have been chosen yet.</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {friend.favorites.map((id) => {
              const game = entries.get(id);
              return (
                <li key={id}>
                  <button className="panel block w-full overflow-hidden text-left hover:border-link" onClick={() => openGame(id, "overview", friend.favorites)}>
                    <Art src={game?.header ?? null} name="" className="aspect-[460/215] w-full" />
                    <span className="block truncate p-2.5 font-semibold">{game?.name ?? `Game ${id}`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="py-8">
          <AdSpace place="banner" />
        </div>
        <h2 className="mb-3 text-xl">Recommended to {friend.name}</h2>
        <SentList library={library} to={friend.id} />
      </div>
      {dialog === "recommend" && <RecommendDialog library={library} to={[friend.id]} say={say} onClose={close} />}
      {dialog === "remove" && (
        <Dialog title={`Remove ${friend.name}?`} onClose={close}>
          <p className="text-soft">
            Recommendations sent in both directions will be deleted. The invitation link is also replaced, so that {friend.name} cannot return with
            the old one.
          </p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.removeFriend(friend.id)) {
                navigate("/friends");
                say("Friend removed.");
              }
            }}
          >
            <UserMinus size={18} aria-hidden />
            Remove friend
          </button>
        </Dialog>
      )}
    </main>
  );
}
