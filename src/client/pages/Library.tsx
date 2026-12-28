import { useState } from "react";
import type { Me } from "../../shared/types";
import { Link, Notice } from "../components/ui";
import { PRIVACY_SETTINGS_URL } from "../lib/links";
import { useLibrary } from "../lib/useLibrary";
import { GroupPage } from "./GroupPage";
import { WishlistPage } from "./WishlistPage";

const SINCE_KEY = "since-date";

/** Holds the loaded wishlist and groups, so moving between pages does not load them again. */
export function Library({ me, path, say }: { me: Me; path: string; say: (message: string) => void }) {
  const [since, setSince] = useState(() => localStorage.getItem(SINCE_KEY) ?? "");
  const library = useLibrary(me, since, say);
  const changeSince = (value: string) => {
    localStorage.setItem(SINCE_KEY, value);
    setSince(value);
  };

  if (library.status === "loading") {
    return (
      <main className="page py-10" aria-busy="true">
        <p role="status" className="text-soft">
          Loading the wishlist from Steam…
        </p>
        <div className="mt-6 grid gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="panel h-[118px] animate-pulse" />
          ))}
        </div>
      </main>
    );
  }
  if (library.status === "failed") {
    return (
      <main>
        <Notice
          title="The wishlist could not be loaded"
          action={
            <button className="btn btn-primary" onClick={library.retry}>
              Try again
            </button>
          }
        >
          {library.error}
        </Notice>
      </main>
    );
  }

  const groupId = /^\/groups\/([\w-]+)$/.exec(path)?.[1];
  const group = library.groups.find((g) => g.id === groupId);
  if (group) return <GroupPage key={group.id} library={library} group={group} since={since} say={say} />;
  if (path !== "/") {
    return (
      <main>
        <Notice
          title="This page does not exist"
          action={
            <Link to="/" className="btn btn-primary">
              Go to the wishlist
            </Link>
          }
        >
          The group may have been deleted, or the address may be incomplete.
        </Notice>
      </main>
    );
  }
  if (library.wishlist.length === 0) {
    return (
      <main>
        <Notice
          title="No wishlist games were found"
          action={
            <>
              <a className="btn btn-primary" href={PRIVACY_SETTINGS_URL} target="_blank" rel="noopener">
                Open Steam privacy settings
              </a>
              <button className="btn" onClick={library.retry}>
                Check again
              </button>
            </>
          }
        >
          <p>
            The wishlist is either empty or private. Steam gives the same answer in both cases. To make it visible, set
            "Game details" to "Public" in the Steam privacy settings.
          </p>
        </Notice>
      </main>
    );
  }
  return <WishlistPage library={library} since={since} onSince={changeSince} say={say} />;
}
