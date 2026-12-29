import { useEffect, useMemo, useState } from "react";
import type { Game } from "../../shared/types";
import { DisplaySwitch } from "../components/DisplaySwitch";
import { GameList } from "../components/GameList";
import { GroupSummary } from "../components/GroupSummary";
import { AdSpace, Link, Notice } from "../components/ui";
import { api, ApiError, explain } from "../lib/api";
import { useDisplay } from "../lib/display";
import { toEntries } from "../lib/games";
import { moneyFormatter } from "../lib/useLibrary";

const NO_TAGS = {};

/** What a visitor sees when they open a shared link. No sign-in is needed. */
export function SharedGroup({ slug, say }: { slug: string; say: (message: string) => void }) {
  const [data, setData] = useState<{ name: string; games: Game[] } | null>(null);
  const [display, setDisplay] = useDisplay();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    api.shared(slug).then(setData, setError);
  }, [slug]);
  const money = useMemo(() => moneyFormatter(data?.games ?? []), [data]);
  const entries = useMemo(() => {
    const games = data?.games ?? [];
    // Shared pages have no wishlist, so each game is given a neutral one to hide the "no longer" note.
    const items = games.map((g) => ({ appid: g.appid, priority: 0, added: 0 }));
    return [...toEntries(new Map(games.map((g) => [g.appid, g])), items, {}, {}).values()];
  }, [data]);

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <Notice
        title={gone ? "This group is not available" : "The group could not be loaded"}
        action={
          <Link to="/" className="btn btn-primary">
            Go to the start page
          </Link>
        }
      >
        {gone ? "The link may have been turned off, or the address may be incomplete." : explain(error)}
      </Notice>
    );
  }
  if (!data) {
    return (
      <p role="status" className="page py-10 text-soft">
        Loading the group…
      </p>
    );
  }
  return (
    <>
      <GroupSummary name={data.name} games={data.games} money={money} say={say} />
      <div className="py-6">
        <AdSpace place="banner" />
      </div>
      <div className="page max-w-[1100px]!">
        <div className="mb-3">
          <DisplaySwitch display={display} onChange={setDisplay} />
        </div>
        <GameList entries={entries} display={display} tagNames={NO_TAGS} money={money} period={null} />
      </div>
    </>
  );
}
