import { useEffect, useMemo, useState } from "react";
import type { Game } from "../../shared/types";
import { GameList } from "../components/GameList";
import { GroupSummary } from "../components/GroupSummary";
import { AdSpace, Link, Notice, plural } from "../components/ui";
import { DisplayMenu } from "../components/ViewMenu";
import { api, ApiError, explain } from "../lib/api";
import { useDisplay } from "../lib/display";
import { sortEntries, toEntries } from "../lib/games";
import { moneyFormatter } from "../lib/useLibrary";

const NO_TAGS = {};

/** What a visitor sees when they open a shared link. No sign-in is needed. */
export function SharedGroup({ slug, say }: { slug: string; say: (message: string) => void }) {
  const [data, setData] = useState<{ name: string; games: Game[] } | null>(null);
  const [display] = useDisplay();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    api.shared(slug).then(setData, setError);
  }, [slug]);
  const money = useMemo(() => moneyFormatter(data?.games ?? []), [data]);
  const entries = useMemo(() => {
    const games = data?.games ?? [];
    // Shared pages have no wishlist, so each game is given a neutral one to hide the "no longer" note.
    const items = games.map((g) => ({ appid: g.appid, priority: 0, added: 0 }));
    // The highest price first, because those games decide the sum.
    return sortEntries([...toEntries(new Map(games.map((g) => [g.appid, g])), items, {}, {}).values()], "price", true, "year");
  }, [data]);

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <Notice
        title={gone ? "This folder is not available" : "The folder could not be loaded"}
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
        Loading the folder…
      </p>
    );
  }
  return (
    <div className="page grid max-w-[1500px]! grid-cols-[minmax(0,1fr)] items-start gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] lg:gap-6 lg:py-8">
      <GroupSummary name={data.name} games={data.games} money={money} say={say} />
      <section aria-label="Games" className="panel overflow-hidden rounded-[calc(var(--radius-card)*1.6)] pb-1">
        <div className="flex items-center justify-between gap-3 py-2 pr-2 pl-4 text-sm text-soft">
          <p>{plural(entries.length, "game")}, highest price first</p>
          <DisplayMenu />
        </div>
        <GameList sections={[{ key: "", title: "", entries }]} display={display} tagNames={NO_TAGS} money={money} period={null} />
      </section>
      <div className="lg:col-span-2">
        <AdSpace place="banner" />
      </div>
    </div>
  );
}
