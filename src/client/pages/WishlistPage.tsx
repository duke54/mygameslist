import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderPlus, Send, Tag, X } from "lucide-react";
import { LIMITS, type Reply } from "../../shared/types";
import { DealBanner } from "../components/DealBanner";
import { DisplaySwitch } from "../components/DisplaySwitch";
import { GameList } from "../components/GameList";
import { GroupRail } from "../components/GroupRail";
import { PickDialog } from "../components/PickDialog";
import { FriendFilter } from "../components/Recommended";
import { RecommendDialog } from "../components/RecommendDialog";
import { Toolbar } from "../components/Toolbar";
import { AdSpace, Link, plural } from "../components/ui";
import { api } from "../lib/api";
import { oneYearAgo, startOfDay } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { arrange, filterEntries, filterReplies, isSetAside, sortEntries, SORTS, total, type Entry, type SortKey } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import { useView } from "../lib/view";

interface Props {
  library: Library;
  since: string;
  onSince: (value: string) => void;
  say: (message: string) => void;
  /** Shows the games recommended by friends instead of the wishlist. */
  recommended?: boolean;
  /** Called once new recommendations have been shown. */
  onSeen?: () => void;
}

export function WishlistPage({ library, since, onSince, say, recommended = false, onSeen }: Props) {
  const { entries, grouped, tagNames, money, actions, friends } = library;
  const saved = useView(recommended ? "/recommended" : "/", recommended ? "friendDate" : "discount");
  // A saved view can name a friend who has been removed since.
  const state = useMemo(() => {
    const { filters } = saved.view;
    const from = filters.from.filter((id) => friends.some((f) => f.id === id));
    return from.length === filters.from.length ? saved : { ...saved, view: { ...saved.view, filters: { ...filters, from } } };
  }, [saved, friends]);
  const { view } = state;
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [dialog, setDialog] = useState<{ kind: "group" | "tag" | "recommend"; appids: number[]; name?: string } | null>(null);

  const [display, setDisplay] = useDisplay();

  const listed = useMemo(() => [...entries.values()].filter((e) => (recommended ? e.recs.length > 0 : e.wishlist)), [entries, recommended]);
  const { reply } = view.filters;
  const answered = useMemo(() => (recommended ? filterReplies(listed, reply) : listed), [listed, recommended, reply]);
  const shown = useMemo(
    () => sortEntries(filterEntries(answered, view.filters, grouped), view.sort, view.reversed),
    [answered, view, grouped],
  );
  const { from } = view.filters;
  const sections = useMemo(() => arrange(shown, view.arrange, tagNames, money, from), [shown, view.arrange, tagNames, money, from]);
  const setAside = recommended && reply === "open" ? listed.filter(isSetAside).length : 0;

  const [markSeen] = useState(() => () => void api.markSeen().then(onSeen, () => {}));
  useEffect(() => {
    if (recommended) markSeen();
  }, [recommended, markSeen]);

  const select = useCallback((appid: number, on: boolean) => {
    setSelected((set) => {
      const next = new Set(set);
      if (on) next.add(appid);
      else next.delete(appid);
      return next;
    });
  }, []);
  const removeLabel = useCallback((label: string, appid: number) => void actions.removeLabel(label, [appid]), [actions]);
  const recommend = useCallback((appid: number) => setDialog({ kind: "recommend", appids: [appid] }), []);
  const answer = useCallback(
    async (appid: number, value: Reply | null) => {
      if (await actions.reply(appid, value)) say(value ? "Answer sent to the friends who recommended it." : "Answer withdrawn.");
    },
    [actions, say],
  );

  const chosen = [...selected].flatMap((id) => entries.get(id) ?? []);
  const shownIds = shown.map((e) => e.appid);
  const allShown = shownIds.length > 0 && shownIds.every((id) => selected.has(id));
  const sinceSeconds = startOfDay(since);
  /** Sorts by a column of the grid, or turns the order around when it is already the one in use. */
  const sortBy = (sort: SortKey) => {
    if ("needsDate" in SORTS[sort] && !since) onSince(oneYearAgo());
    state.change(sort === view.sort ? { reversed: !view.reversed } : { sort, reversed: false });
  };
  const finish = (message: string) => {
    say(message);
    setSelected(new Set());
  };

  return (
    <main>
      {recommended ? <RecommendedHead count={listed.length} hasFriends={friends.length > 0} loading={library.loading} /> : <DealBanner entries={listed} money={money} />}
      {/* On phones the space inside the list is used instead, so that games appear sooner. */}
      <div className="py-6 max-md:hidden">
        <AdSpace place="banner" />
      </div>
      <div className="page grid grid-cols-[minmax(0,1fr)] items-start gap-4 max-md:pt-4 md:gap-6 lg:grid-cols-[230px_minmax(0,1fr)] 3xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        <div className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-120px)] lg:overflow-y-auto">
          <GroupRail library={library} current={recommended ? "recommended" : null} onNew={() => setDialog({ kind: "group", appids: [] })} />
        </div>

        <div className="min-w-0">
          {recommended && (
            <div className="mb-4">
              <FriendFilter library={library} entries={answered} filters={view.filters} onChange={state.filter} />
            </div>
          )}
          <Toolbar library={library} entries={listed} recommended={recommended} state={state} since={since} onSince={onSince} />
          <div className="mt-4">
            <DisplaySwitch display={display} onChange={setDisplay} />
          </div>
          <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 pl-3">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={allShown}
                disabled={shown.length === 0}
                onChange={(e) => setSelected(e.target.checked ? new Set([...selected, ...shownIds]) : new Set())}
              />
              Select all shown
            </label>
            <p role="status" className="text-soft">
              {library.loading
                ? `Loading ${entries.size.toLocaleString("en")} of ${plural(library.expected, "game")}…`
                : `${plural(shown.length, "game")}, ${money(total(shown).final)}`}
            </p>
          </div>

          {setAside > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 pl-3 text-sm text-soft">
              {plural(setAside, "game")} already owned or not wanted {setAside === 1 ? "is" : "are"} hidden.
              <button className="min-h-11 font-semibold text-link underline" onClick={() => state.filter({ reply: "all" })}>
                Show all answers
              </button>
            </p>
          )}

          {listed.length > 0 && shown.length === 0 && !library.loading && (
            <div className="panel mt-3 p-8 text-center">
              <p className="text-lg font-semibold">No games match these filters</p>
              <button className="btn mt-4" onClick={state.clear}>
                Clear all filters
              </button>
            </div>
          )}
          {sections.map((section, s) => (
            <div key={section.key}>
              {section.title && <SectionHeading section={section} money={money} onSave={(appids) => setDialog({ kind: "group", appids, name: section.title })} />}
              <div className="mt-3">
                <GameList
                  entries={section.entries}
                  display={display}
                  tagNames={tagNames}
                  money={money}
                  since={sinceSeconds}
                  selected={selected}
                  onSelect={select}
                  onRemoveLabel={removeLabel}
                  onRecommend={recommend}
                  onReply={answer}
                  sorting={{ sort: view.sort, reversed: view.reversed, onSort: sortBy }}
                  ad={s === 0}
                  reviews
                />
              </div>
            </div>
          ))}
        </div>
        <AdSpace place="side" />
      </div>

      {chosen.length > 0 && (
        <SelectionBar
          chosen={chosen}
          money={money}
          onGroup={() => setDialog({ kind: "group", appids: chosen.map((e) => e.appid) })}
          onTag={() => setDialog({ kind: "tag", appids: chosen.map((e) => e.appid) })}
          onRecommend={() => setDialog({ kind: "recommend", appids: chosen.map((e) => e.appid) })}
          onClear={() => setSelected(new Set())}
        />
      )}

      {dialog?.kind === "recommend" && (
        <RecommendDialog library={library} appids={dialog.appids} say={say} onDone={() => setSelected(new Set())} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "group" && (
        <PickDialog
          title={dialog.appids.length ? `Add ${plural(dialog.appids.length, "game")} to a group` : "Create a group"}
          newLabel="New group"
          initialName={dialog.name}
          maxLength={LIMITS.nameLength}
          choices={
            dialog.appids.length
              ? library.groups.map((g) => ({ key: g.id, name: g.name, note: plural(g.appids.length, "game") }))
              : []
          }
          onCreate={async (name) => {
            const group = await actions.createGroup(name, dialog.appids);
            if (group) finish(`Group "${group.name}" created.`);
            return group;
          }}
          onPick={async (id) => {
            const group = await actions.addToGroup(id, dialog.appids);
            if (group) finish(`Added to "${group.name}".`);
            return group;
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "tag" && (
        <PickDialog
          title={`Tag ${plural(dialog.appids.length, "game")}`}
          newLabel="New tag, such as a mechanic or art style"
          maxLength={LIMITS.labelLength}
          choices={Object.entries(library.labels).map(([label, ids]) => ({ key: label, name: label, note: plural(ids.length, "game") }))}
          onCreate={async (label) => {
            const done = await actions.addLabel(label, dialog.appids);
            if (done) finish(`Tag "${label}" added.`);
            return done;
          }}
          onPick={async (label) => {
            const done = await actions.addLabel(label, dialog.appids);
            if (done) finish(`Tag "${label}" added.`);
            return done;
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </main>
  );
}

function RecommendedHead({ count, hasFriends, loading }: { count: number; hasFriends: boolean; loading: boolean }) {
  return (
    <section className="border-b border-line bg-panel">
      <div className="page flex flex-wrap items-center justify-between gap-4 py-5 sm:py-8">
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

function SectionHeading({ section, money, onSave }: { section: { title: string; entries: Entry[] }; money: (amount: number) => string; onSave: (appids: number[]) => void }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h2 className="text-xl">{section.title}</h2>
      <div className="flex items-center gap-3">
        <span className="text-soft">
          {plural(section.entries.length, "game")}, {money(total(section.entries).final)}
        </span>
        <button className="btn" onClick={() => onSave(section.entries.map((e) => e.appid))}>
          <FolderPlus size={18} aria-hidden />
          Save as group
        </button>
      </div>
    </div>
  );
}

function SelectionBar(props: { chosen: Entry[]; money: (amount: number) => string; onGroup: () => void; onTag: () => void; onRecommend: () => void; onClear: () => void }) {
  const sum = total(props.chosen);
  return (
    <section aria-label="Selected games" className="sticky bottom-0 z-10 mt-6 border-t border-link bg-raised">
      <div className="page flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
        <p className="font-semibold">
          {plural(sum.games, "game")} selected, <span className="text-lg font-bold">{props.money(sum.final)}</span>
          {sum.regular > sum.final && <span className="text-soft"> (saves {props.money(sum.regular - sum.final)})</span>}
        </p>
        <div className="flex gap-2 max-sm:w-full max-sm:[&>.btn]:flex-1 max-sm:[&>.btn]:px-2 max-sm:[&>.btn-icon]:flex-none max-[430px]:[&_svg]:hidden max-[430px]:[&>.btn-icon>svg]:block">
          <button className="btn btn-primary" onClick={props.onGroup}>
            <FolderPlus size={18} aria-hidden />
            Add to group
          </button>
          <button className="btn" onClick={props.onTag}>
            <Tag size={18} aria-hidden />
            Tag
          </button>
          <button className="btn" onClick={props.onRecommend}>
            <Send size={18} aria-hidden />
            Recommend
          </button>
          <button className="btn btn-quiet btn-icon" onClick={props.onClear} aria-label="Clear the selection" title="Clear the selection">
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}
