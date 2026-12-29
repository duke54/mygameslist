import { useCallback, useMemo, useState } from "react";
import { FolderPlus, Tag, X } from "lucide-react";
import { LIMITS } from "../../shared/types";
import { DealBanner } from "../components/DealBanner";
import { DisplaySwitch } from "../components/DisplaySwitch";
import { GameList } from "../components/GameList";
import { GroupRail } from "../components/GroupRail";
import { PickDialog } from "../components/PickDialog";
import { Toolbar } from "../components/Toolbar";
import { AdSpace, plural } from "../components/ui";
import { oneYearAgo, startOfDay } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { arrange, filterEntries, sortEntries, SORTS, total, type Entry, type SortKey } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import { useView } from "../lib/view";

interface Props {
  library: Library;
  since: string;
  onSince: (value: string) => void;
  say: (message: string) => void;
}

export function WishlistPage({ library, since, onSince, say }: Props) {
  const { entries, grouped, tagNames, money, actions } = library;
  const state = useView();
  const { view } = state;
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [dialog, setDialog] = useState<{ kind: "group" | "tag"; appids: number[]; name?: string } | null>(null);

  const [display, setDisplay] = useDisplay();

  const wished = useMemo(() => [...entries.values()].filter((e) => e.wishlist), [entries]);
  const shown = useMemo(
    () => sortEntries(filterEntries(wished, view.filters, grouped), view.sort, view.reversed),
    [wished, view, grouped],
  );
  const sections = useMemo(() => arrange(shown, view.arrange, tagNames, money), [shown, view.arrange, tagNames, money]);

  const select = useCallback((appid: number, on: boolean) => {
    setSelected((set) => {
      const next = new Set(set);
      if (on) next.add(appid);
      else next.delete(appid);
      return next;
    });
  }, []);
  const removeLabel = useCallback((label: string, appid: number) => void actions.removeLabel(label, [appid]), [actions]);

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
      <DealBanner entries={wished} money={money} />
      {/* On phones the space inside the list is used instead, so that games appear sooner. */}
      <div className="py-6 max-md:hidden">
        <AdSpace place="banner" />
      </div>
      <div className="page grid grid-cols-[minmax(0,1fr)] items-start gap-4 max-md:pt-4 md:gap-6 lg:grid-cols-[230px_minmax(0,1fr)] 3xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        <div className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-120px)] lg:overflow-y-auto">
          <GroupRail library={library} current={null} onNew={() => setDialog({ kind: "group", appids: [] })} />
        </div>

        <div className="min-w-0">
          <Toolbar library={library} state={state} since={since} onSince={onSince} />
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

          {shown.length === 0 && !library.loading && (
            <div className="panel mt-3 p-8 text-center">
              <p className="text-lg font-semibold">No games match these filters</p>
              <button className="btn mt-4" onClick={state.clear}>
                Clear all filters
              </button>
            </div>
          )}
          {sections.map((section, s) => (
            <div key={section.title}>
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
          onClear={() => setSelected(new Set())}
        />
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

function SelectionBar(props: { chosen: Entry[]; money: (amount: number) => string; onGroup: () => void; onTag: () => void; onClear: () => void }) {
  const sum = total(props.chosen);
  return (
    <section aria-label="Selected games" className="sticky bottom-0 z-10 mt-6 border-t border-link bg-raised">
      <div className="page flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
        <p className="font-semibold">
          {plural(sum.games, "game")} selected, <span className="text-lg font-bold">{props.money(sum.final)}</span>
          {sum.regular > sum.final && <span className="text-soft"> (saves {props.money(sum.regular - sum.final)})</span>}
        </p>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={props.onGroup}>
            <FolderPlus size={18} aria-hidden />
            Add to group
          </button>
          <button className="btn" onClick={props.onTag}>
            <Tag size={18} aria-hidden />
            Tag
          </button>
          <button className="btn btn-quiet btn-icon" onClick={props.onClear} aria-label="Clear the selection" title="Clear the selection">
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}
