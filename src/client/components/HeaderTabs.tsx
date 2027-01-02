import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { FolderInput, FolderPlus, Gift, Users, Wallet } from "lucide-react";
import { LIMITS, type Reply } from "../../shared/types";
import { GOALS, isBuyable, planBudget, readBudget, saveBudget, type BudgetSettings, type Goal } from "../lib/budget";
import { formatDate } from "../lib/dates";
import { openGame } from "../lib/gameWindow";
import { total, type Entry } from "../lib/games";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";
import type { DashboardProps } from "./Dashboard";
import { groupChoices } from "./GroupDialogs";
import { releaseText } from "./GameParts";
import { Picture } from "./Person";
import { PickDialog } from "./PickDialog";
import { Art, Link, plural, type Say } from "./ui";
import { Discount } from "./PriceTag";

/** Everything that is on the wishlist or in a group, wherever the person is on the site. */
export const useOwn = ({ entries, folders }: Library) => useMemo(() => [...entries.values()].filter((e) => e.wishlist || folders.has(e.appid)), [entries, folders]);

/** One short line for a game. A click opens its page. */
export function GameLine({ entry: e, list, children }: { entry: Entry; /** The games to leaf through. */ list: Entry[]; children?: ReactNode }) {
  return (
    <button className="flex min-h-9 w-full items-center gap-2 rounded-control px-1 text-left text-sm hover:bg-raised touch:min-h-11" onClick={() => openGame(e.appid, "overview", list.map((x) => x.appid))}>
      <Art src={e.header} name="" className="h-7 w-[60px] shrink-0 rounded-sm" />
      <span className="min-w-0 flex-1 truncate font-semibold" title={e.name}>
        {e.name}
      </span>
      {children}
    </button>
  );
}

const LINES = "grid gap-x-6 @3xl:grid-cols-2";
const HEAD = "mb-1 font-body text-sm font-semibold text-soft";

/** Games that cost less than at the end of the last visit. */
export function Drops({ library }: DashboardProps) {
  const { visit, money, loading } = library;
  const own = useOwn(library);
  const drops = useMemo(() => {
    if (!visit) return [];
    return own
      .flatMap((entry) => {
        const before = visit.before[entry.appid];
        const now = entry.price?.final;
        return before && now !== undefined && now < before ? [{ entry, before, less: before - now }] : [];
      })
      .sort((a, b) => b.less / b.before - a.less / a.before);
  }, [own, visit]);
  if (!visit || loading) return <p className="text-soft">Comparing the prices…</p>;
  if (visit.since === null) return <p className="max-w-[60ch] text-soft">This is the first visit with this browser. From the next one on, every game that has become cheaper in the meantime is listed here.</p>;
  if (drops.length === 0) return <p className="text-soft">No price has fallen since the last visit on {formatDate(visit.since)}.</p>;
  return (
    <section>
      <h2 className={HEAD}>
        {plural(drops.length, "game")} cheaper than on {formatDate(visit.since)}, <span className="text-good">{money(drops.reduce((sum, d) => sum + d.less, 0))} less in total</span>
      </h2>
      <ul className={LINES}>
        {drops.map(({ entry, before }) => (
          <li key={entry.appid} className="min-w-0">
            <GameLine entry={entry} list={drops.map((d) => d.entry)}>
              <s className="shrink-0 text-soft">{money(before)}</s>
              <span className="w-16 shrink-0 text-right font-bold text-good">{entry.price!.text}</span>
            </GameLine>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Games that are not out yet, the nearest date first. */
export function Upcoming({ library }: DashboardProps) {
  const own = useOwn(library);
  const games = useMemo(() => own.filter((e) => e.comingSoon).sort((a, b) => (a.expected?.at ?? Infinity) - (b.expected?.at ?? Infinity) || a.name.localeCompare(b.name)), [own]);
  if (games.length === 0) return <p className="text-soft">Every game on the wishlist and in the folders is out already.</p>;
  const now = Date.now() / 1000;
  return (
    <section>
      <h2 className={HEAD}>{plural(games.length, "game")} still to come</h2>
      <ul className={LINES}>
        {games.map((e) => {
          const days = e.expected?.by === "day" ? Math.ceil((e.expected.at - now) / 86_400) : null;
          return (
            <li key={e.appid} className="min-w-0">
              <GameLine entry={e} list={games}>
                {days !== null && days >= 0 && days <= 60 && <span className="chip shrink-0">{days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`}</span>}
                <span className="shrink-0 text-soft">{releaseText(e)}</span>
              </GameLine>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const ANSWERS: Record<Reply, string> = { interested: "is interested in", owned: "already owns", declined: "does not want" };
const NEWS_SHOWN = 20;

/** Recommendations from friends, their answers, and new friends. */
export function FriendNews({ library }: DashboardProps) {
  const { friends, received, sent, entries } = library;
  const news = useMemo(() => {
    const known = new Map(friends.map((f) => [f.id, f]));
    return [
      ...received.map((r) => ({ key: `r${r.from}${r.appid}`, at: r.at, friend: known.get(r.from), text: "recommends", appid: r.appid, note: r.note, isNew: r.isNew })),
      ...sent.flatMap((s) => (s.reply ? [{ key: `s${s.to}${s.appid}`, at: s.at, friend: known.get(s.to), text: ANSWERS[s.reply], appid: s.appid, note: "", isNew: false }] : [])),
      ...friends.map((f) => ({ key: `f${f.id}`, at: f.since, friend: f, text: "became a friend", appid: null, note: "", isNew: false })),
    ]
      .filter((n) => n.friend)
      .sort((a, b) => b.at - a.at)
      .slice(0, NEWS_SHOWN);
  }, [friends, received, sent]);
  if (friends.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <p className="max-w-[50ch] text-soft">Recommendations and answers of friends appear here. An invitation link adds the first friend.</p>
        <Link to="/friends" className="btn">
          <Users size={18} aria-hidden />
          Invite a friend
        </Link>
      </div>
    );
  }
  return (
    <ul className="grid gap-x-6 gap-y-1 @3xl:grid-cols-2">
      {news.map(({ key, at, friend, text, appid, note, isNew }) => (
        <li key={key} className="flex min-w-0 items-center gap-2 text-sm">
          <Picture person={friend!} size={26} />
          <span className="min-w-0 flex-1 py-1">
            <span className="line-clamp-2 [overflow-wrap:anywhere]">
              <Link to={`/friends/${friend!.id}`} className="font-semibold hover:text-link">
                {friend!.name}
              </Link>{" "}
              {text}{" "}
              {appid !== null && (
                <button className="font-semibold text-link hover:underline touch:min-h-8" onClick={() => openGame(appid)}>
                  {entries.get(appid)?.name ?? "a game"}
                </button>
              )}
            </span>
            {note && <span className="block truncate text-soft" title={note}>"{note}"</span>}
          </span>
          {isNew && <span className="chip shrink-0">New</span>}
          <span className="shrink-0 text-soft">{formatDate(at).replace(/ \d{4}$/, "")}</span>
        </li>
      ))}
      {received.length > 0 && (
        <li>
          <Link to="/recommended" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-link hover:underline">
            <Gift size={16} aria-hidden />
            All recommendations
          </Link>
        </li>
      )}
    </ul>
  );
}

/** A small form of the budget planner. Both keep the same amount and goal. */
export function Budget({ library }: DashboardProps) {
  const { money } = library;
  const own = useOwn(library);
  const [settings, setSettings] = useState(readBudget);
  const { amount, goal, onSale } = useDeferredValue(settings);
  const change = (part: Partial<BudgetSettings>) => {
    const next = { ...settings, ...part };
    saveBudget(next);
    setSettings(next);
  };
  const plan = useMemo(() => planBudget(own.filter((e) => isBuyable(e) && (!onSale || e.price!.discount > 0)), Math.round(amount * 100), goal), [own, amount, goal, onSale]);
  const sum = total(plan.games);
  return (
    <div className="grid gap-x-6 gap-y-3 @2xl:grid-cols-[250px_minmax(0,1fr)]">
      <div className="grid content-start gap-2">
        <div className="flex items-center gap-2">
          <input type="number" inputMode="decimal" min={1} step={1} aria-label="Budget" className="field w-20 shrink-0 font-bold" value={settings.amount || ""} onChange={(e) => change({ amount: Math.max(0, Number(e.target.value)) })} />
          <select aria-label="Choose games by" className="field min-w-0" value={settings.goal} onChange={(e) => change({ goal: e.target.value as Goal })}>
            {Object.entries(GOALS).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={settings.onSale} onChange={(e) => change({ onSale: e.target.checked })} />
          Only games on sale
        </label>
        <Link to="/budget" className="btn btn-small">
          <Wallet size={16} aria-hidden />
          Open the budget planner
        </Link>
      </div>
      <section className="min-w-0">
        <h2 className={HEAD}>
          {plural(plan.games.length, "game")} for {money(plan.spent)}
          {sum.regular > sum.final && <span className="text-good">, saves {money(sum.regular - sum.final)}</span>}
        </h2>
        <ul className="grid gap-x-6 @4xl:grid-cols-2">
          {plan.games.map((e) => (
            <li key={e.appid} className="min-w-0">
              <GameLine entry={e} list={plan.games}>
                {e.price!.discount > 0 && <Discount className="shrink-0 text-xs" percent={e.price!.discount} />}
                <span className="w-16 shrink-0 text-right font-bold">{e.price!.text}</span>
              </GameLine>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** A tag suggests a group when it fits this many unsorted games, but not nearly all of them. */
const FEW = 3;
const SUGGESTED = 10;

/** Games that lie in no group yet, with groups that could take them in. */
export function Unsorted({ library, say }: DashboardProps) {
  const { entries, folders, tagNames, groups, actions } = library;
  const [moving, setMoving] = useState<{ appids: number[]; name: string } | null>(null);
  const games = useMemo(() => [...entries.values()].filter((e) => e.wishlist && !folders.has(e.appid)).sort((a, b) => b.wishlist!.added - a.wishlist!.added), [entries, folders]);
  const ideas = useMemo(() => {
    const tags = new Map<number, number[]>();
    for (const e of games) for (const t of e.tags.slice(0, 5)) tags.set(t, [...(tags.get(t) ?? []), e.appid]);
    return [...tags]
      .filter(([t, ids]) => tagNames[t] && ids.length >= FEW && ids.length <= Math.max(FEW, games.length * 0.6))
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, SUGGESTED);
  }, [games, tagNames]);
  if (games.length === 0) return <p className="text-soft">Every game of the wishlist is in a folder.</p>;
  return (
    <div className="grid gap-x-6 gap-y-3 @2xl:grid-cols-2">
      <section className="min-w-0">
        <h2 className={HEAD}>{plural(games.length, "game")} in no folder, the newest first</h2>
        <ul>
          {games.slice(0, 30).map((e) => (
            <li key={e.appid} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <GameLine entry={e} list={games}>
                  <span className="shrink-0 text-soft">{e.wishlist!.added > 0 && formatDate(e.wishlist!.added).replace(/ \d{4}$/, "")}</span>
                </GameLine>
              </div>
              <button className="btn btn-quiet btn-icon min-h-9 min-w-9 shrink-0 touch:min-h-11 touch:min-w-11" onClick={() => setMoving({ appids: [e.appid], name: "" })} aria-label={`Move ${e.name} into a folder`} title="Move into a folder">
                <FolderInput size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {games.length > 30 && (
          <button className="min-h-9 text-sm font-semibold text-link hover:underline" onClick={() => navigate("/unsorted")}>
            Show all of them
          </button>
        )}
      </section>
      {ideas.length > 0 && (
        <section className="min-w-0 @max-2xl:order-first">
          <h2 className={HEAD}>Ideas for folders, from their Steam tags</h2>
          <div className="flex flex-wrap gap-1.5">
            {ideas.map(([t, appids]) => (
              <button key={t} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-dashed border-line bg-raised/60 px-3 text-sm font-semibold hover:border-link touch:min-h-11" title={`Save these ${appids.length} games as a folder`} onClick={() => setMoving({ appids, name: tagNames[t]! })}>
                <FolderPlus size={14} className="text-soft" aria-hidden />
                {tagNames[t]}
                <span className="font-medium text-soft">{appids.length}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {moving && <SaveUnsorted library={library} {...moving} groupNames={groups.map((g) => g.name)} say={say} actions={actions} onClose={() => setMoving(null)} />}
    </div>
  );
}

function SaveUnsorted({ library, appids, name, groupNames, say, actions, onClose }: { library: Library; appids: number[]; name: string; groupNames: string[]; say: Say; actions: Library["actions"]; onClose: () => void }) {
  const what = appids.length === 1 ? (library.entries.get(appids[0]!)?.name ?? "1 game") : plural(appids.length, "game");
  const gathered = appids.filter((id) => library.held.has(id));
  const undo = { label: "Undo", run: async () => void ((await actions.moveGames(appids, null)) && gathered.length && (await actions.collect(gathered))) };
  return (
    <PickDialog
      title={`Move ${what} into a folder`}
      newLabel="New folder"
      initialName={name}
      maxLength={LIMITS.nameLength}
      choices={groupChoices(library, { wishlist: false })}
      taken={groupNames}
      onCreate={async (title) => {
        const made = await actions.createGroup(title, appids);
        if (made) say(`"${made.name}" created with ${what}.`, undo);
        return made;
      }}
      onPick={async (key) => {
        const done = await actions.moveGames(appids, key);
        if (done) say(`${what} moved to "${library.groups.find((g) => g.id === key)?.name}".`, undo);
        return done;
      }}
      onClose={onClose}
    />
  );
}
