import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDownToLine, Bell, CalendarClock, Check, FolderTree, GripVertical, Inbox, LayoutDashboard, Pencil, PiggyBank, Plus, RotateCcw, TagsIcon, TrendingDown, Users, Wallet, X, type LucideIcon } from "lucide-react";
import { keepTabs, moveTab, TAB_KEYS, type TabKey } from "../lib/headerTabs";
import { useTabDrag } from "../lib/tabDrag";
import { TILE } from "./ui";

export const TABS = {
  overview: { label: "Overview", Icon: LayoutDashboard },
  groups: { label: "Folders", Icon: FolderTree },
  unsorted: { label: "Unsorted", Icon: Inbox },
  sales: { label: "Sales", Icon: TrendingDown },
  drops: { label: "Price drops", Icon: ArrowDownToLine },
  upcoming: { label: "Upcoming", Icon: CalendarClock },
  alerts: { label: "Alerts", Icon: Bell },
  tags: { label: "My tags", Icon: TagsIcon },
  friends: { label: "Friends", Icon: Users },
  budget: { label: "Budget", Icon: Wallet },
  savings: { label: "Savings", Icon: PiggyBank },
} satisfies Record<TabKey, { label: string; Icon: LucideIcon }>;

/** What each tab is for, shown where tabs are added. */
const ABOUT: Record<TabKey, string> = {
  overview: "Totals and the best deal of this list",
  groups: "The folders on this level",
  unsorted: "Games in no folder, and ideas for folders",
  sales: "Sales that end soon, and the largest discounts",
  drops: "Games that became cheaper since the last visit",
  upcoming: "Games that are not out yet, by date",
  alerts: "How close each watched folder is to its alert",
  tags: "Own tags, to filter by and to drag onto games",
  friends: "Recommendations and answers of friends",
  budget: "The best set of games for an amount",
  savings: "Money saved so far",
};

interface Props {
  tabs: TabKey[];
  tab: TabKey;
  onTab: (key: TabKey) => void;
  onTabs: (tabs: TabKey[]) => void;
  /** The content of the open tab. */
  children: ReactNode;
}

/**
 * The tabs of the header with their content. While they are edited, the place of the content shows the disabled
 * tabs, and tabs can be dragged between the two areas. Nothing is kept until "Done".
 */
export function TabBar({ tabs: kept, tab, onTab, onTabs, children }: Props) {
  /** The tabs as they are edited, or null. */
  const [draft, setDraft] = useState<TabKey[] | null>(null);
  const editing = draft !== null;
  const tabs = draft ?? kept;
  const change = (next: TabKey[]) => {
    if (editing) return setDraft(next);
    // Outside of the editing, tabs can still be dragged into another order.
    keepTabs(next);
    onTabs(next);
  };
  const root = useRef<HTMLDivElement>(null);
  const { drag, ghost } = useTabDrag(root, { tabs, editing, onTabs: change });
  const finish = (save: boolean) => {
    if (save && draft) {
      keepTabs(draft);
      onTabs(draft);
    }
    setDraft(null);
  };

  useEffect(() => {
    if (!editing) return;
    // Before the list hears the key, where it would clear the selected games.
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setDraft(null);
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, [editing]);

  // The button that was pressed makes way for another one, which takes the keyboard over.
  const edit = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const was = useRef(editing);
  useEffect(() => {
    if (was.current !== editing) (editing ? done : edit).current?.focus({ preventScroll: true });
    was.current = editing;
  }, [editing]);

  const shift = (e: KeyboardEvent, key: TabKey) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    const to = tabs.indexOf(key) + step;
    if (to < 0 || to >= tabs.length) return;
    e.preventDefault();
    if (e.altKey) change(moveTab(tabs, key, tabs[step < 0 ? to : to + 1] ?? null));
    else {
      if (!editing) onTab(tabs[to]!);
      document.getElementById(`header-${tabs[to]}`)?.focus();
    }
  };
  const disabled = TAB_KEYS.filter((key) => !tabs.includes(key));

  return (
    <div ref={root}>
      <div data-tab-row className="flex items-center border-y border-line pr-1">
        <div role="tablist" aria-label="Header" data-scroll data-row className="flex min-w-0 flex-1 overflow-x-auto px-1 sm:px-2 [scrollbar-width:none]">
          {tabs.map((key) => {
            const { label, Icon } = TABS[key];
            const on = tab === key && !editing;
            return (
              <div key={key} data-tab={key} className={`flex shrink-0 items-center ${editing ? "mx-0.5 my-1 rounded-control border border-line bg-raised/60" : ""}`}>
                <button
                  role="tab"
                  id={`header-${key}`}
                  aria-selected={on}
                  aria-controls="header-panel"
                  tabIndex={tab === key || editing ? 0 : -1}
                  className={`flex items-center gap-1.5 px-2.5 text-sm font-semibold whitespace-nowrap touch:min-h-11 ${on ? "border-link text-ink" : "border-transparent text-soft hover:text-ink"} ${editing ? "min-h-8 cursor-grab pr-1" : "min-h-10 border-b-2"}`}
                  onClick={() => !editing && onTab(key)}
                  onKeyDown={(e) => shift(e, key)}
                >
                  {editing ? <GripVertical size={14} aria-hidden /> : <Icon size={16} className="@max-6xl:hidden" aria-hidden />}
                  {label}
                </button>
                {editing && (
                  <button className="flex size-8 items-center justify-center rounded-control text-soft hover:text-ink disabled:opacity-40 touch:size-11" disabled={tabs.length === 1} aria-label={`Disable the tab ${label}`} title={tabs.length === 1 ? "One tab always stays" : "Disable this tab"} onClick={() => change(tabs.filter((t) => t !== key))}>
                    <X size={14} aria-hidden />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {!editing && (
          <button ref={edit} className="btn btn-small btn-quiet shrink-0 px-2.5 text-soft" onClick={() => setDraft(kept)} title="Add, remove and arrange the tabs">
            <Pencil size={16} aria-hidden />
            Edit
          </button>
        )}
      </div>
      {editing ? (
        <div id="header-panel" role="group" aria-label="Edit the tabs" className="flex h-[184px] flex-col gap-2 p-2 sm:h-[168px] sm:px-3">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm leading-tight text-soft">
              <strong className="text-ink">Disabled tabs</strong>
              <span className="max-sm:hidden"> Drag tabs between the two areas.</span>
            </p>
            <div className="flex shrink-0 gap-1.5">
              <button className="btn btn-quiet btn-small px-2.5" onClick={() => setDraft([...TAB_KEYS])} title="Every tab, in the first order">
                <RotateCcw size={14} aria-hidden />
                Reset
              </button>
              <button className="btn btn-small px-3" onClick={() => finish(false)} title="Keep the tabs as they were (Esc)">
                Cancel
              </button>
              <button ref={done} className="btn btn-primary btn-small px-3" onClick={() => finish(true)} title="Keep these tabs">
                <Check size={16} aria-hidden />
                Done
              </button>
            </div>
          </div>
          <div data-tab-pool data-scroll className={`min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-control border-2 border-dashed p-1.5 [scrollbar-width:thin] ${drag?.over === "pool" ? "border-link bg-tint text-on-tint" : "border-line"}`}>
            {disabled.length === 0 && <p className="flex h-full items-center justify-center text-center text-sm text-soft">Every tab is in use. A tab that is dragged here is disabled.</p>}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-1.5">
              {disabled.map((key) => {
                const { label, Icon } = TABS[key];
                return (
                  <button key={key} data-tab={key} className={`${TILE} min-h-11! cursor-grab border-dashed`} onClick={() => change([...tabs, key])} aria-label={`Add the tab ${label}`} title="Drag it into the row above, or click to add it at the end">
                    <Icon size={18} className="shrink-0 text-soft" aria-hidden />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-semibold">{label}</span>
                      <span className="block truncate leading-tight text-soft">{ABOUT[key]}</span>
                    </span>
                    <Plus size={18} className="shrink-0 text-good" aria-hidden />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div id="header-panel" role="tabpanel" aria-labelledby={`header-${tab}`} data-scroll data-blank className="h-[184px] overflow-y-auto overscroll-contain p-3 sm:h-[168px] sm:px-4 [scrollbar-width:thin]">
          {children}
        </div>
      )}
      {drag && (
        <div ref={ghost} aria-hidden className="pointer-events-none fixed left-0 top-0 z-50" style={{ transform: "translate(-999px, 0)" }}>
          <span className={`absolute flex min-h-8 w-max items-center rounded-control border border-link bg-primary px-3 text-sm font-semibold text-on-primary shadow-lg ${drag.touch ? "bottom-8 left-0 -translate-x-1/2" : "left-4 top-4"}`}>{TABS[drag.key].label}</span>
        </div>
      )}
    </div>
  );
}
