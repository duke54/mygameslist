import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDownToLine, Bell, BellRing, CalendarClock, Check, ChevronDown, ChevronRight, ChevronUp, Ellipsis, ExternalLink, FolderPlus, FolderTree, GripVertical, Inbox, LayoutDashboard, PanelRight, Pencil, PiggyBank, Plus, RotateCcw, Settings2, ShoppingCart, Square, SquareCheckBig, Tag, TagsIcon, TrendingDown, Users, Wallet, X, type LucideIcon } from "lucide-react";
import type { Group } from "../../shared/types";
import { percentOff } from "../../shared/money";
import { inside } from "../../shared/tree";
import { alertWords, joinWords } from "../lib/alerts";
import { formatDate } from "../lib/dates";
import { pathName } from "../lib/folders";
import { useReorder } from "../lib/drag";
import { openGame } from "../lib/gameWindow";
import { rating, total, type Entry } from "../lib/games";
import { useGroupSelection } from "../lib/groupSelection";
import { keepTabs, moveTab, readTabs, TAB_KEYS, type TabKey } from "../lib/headerTabs";
import { savingsOf } from "../lib/purchases";
import { useBuying } from "../lib/useBuying";
import type { Library } from "../lib/useLibrary";
import type { ViewState } from "../lib/view";
import { NewGroupDialog } from "./GroupDialogs";
import { GroupIcon } from "./GroupIcon";
import { Budget, Drops, FriendNews, GameLine, Unsorted, Upcoming } from "./HeaderTabs";
import { Menu, MENU_ITEM } from "./Menu";
import { OpenPages } from "./OpenPages";
import { PriceTag } from "./PriceTag";
import { TagDialog } from "./TagDialog";
import { Art, Link, plural, type Say } from "./ui";

/** Begins the names of drop places that tag the games, and of those that make a group inside another. */
export const DROP_TAG = "tag:";
export const DROP_NEW_TAG = "new-tag";
export const DROP_NEW_IN = "new:";

export interface Action {
  label: string;
  Icon: LucideIcon;
  run: () => void;
  disabled?: boolean;
  /** Also has a button of its own where the header is wide enough. */
  direct?: boolean;
}

export interface DashboardProps {
  library: Library;
  name: string;
  /** A word after the name. */
  note?: string;
  /** Stands before the name. */
  icon: ReactNode;
  /** The groups around this one, from the top level. */
  above?: Group[];
  /** Set on the page of a group. */
  group?: Group;
  /** Tells dynamic lists apart from folders. */
  dynamic?: boolean;
  /** Every game of the list, with those in the Collection and in groups inside this one. */
  games: Entry[];
  state: ViewState;
  /** Offers to buy the whole list. */
  buy?: boolean;
  actions?: Action[];
  /** A few words about the list, on the first tab. */
  children?: ReactNode;
  say: Say;
}

const TABS = {
  overview: { label: "Overview", Icon: LayoutDashboard },
  groups: { label: "Groups", Icon: FolderTree },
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
  groups: "The groups on this level",
  unsorted: "Games in no group, and ideas for groups",
  sales: "Sales that end soon, and the largest discounts",
  drops: "Games that became cheaper since the last visit",
  upcoming: "Games that are not out yet, by date",
  alerts: "How close each watched group is to its alert",
  tags: "Own tags, to filter by and to drag onto games",
  friends: "Recommendations and answers of friends",
  budget: "The best set of games for an amount",
  savings: "Money saved so far",
};

/** Where the browser keeps whether the header is open, and its tab. */
const KEY = "header";

function readHeader(): { open: boolean; tab: TabKey } {
  const [state = "", tab = ""] = (localStorage.getItem(KEY) ?? "").split(" ");
  // Small screens need the room for the list, so there the header starts folded.
  return { open: state ? state === "open" : matchMedia("(width >= 64rem)").matches, tab: Object.hasOwn(TABS, tab) ? (tab as TabKey) : "overview" };
}

/**
 * The top of every list. One line with the name, the total and the actions is always there. The part with
 * the tabs can be folded away, and all tabs have the same height, so that the list below never jumps.
 */
export function Dashboard(props: DashboardProps) {
  const { library, name, note, icon, above = [], dynamic = false, games, buy = false, actions = [], say } = props;
  const { money } = library;
  const [{ open, tab: last }, setHeader] = useState(readHeader);
  const [tabs, setTabs] = useState(readTabs);
  const [editing, setEditing] = useState(false);
  // A tab that was removed since makes way for the first one.
  const tab = tabs.includes(last) ? last : tabs[0]!;
  const buying = useBuying(name, games, say);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const turn = (next: { open: boolean; tab: TabKey }) => {
    localStorage.setItem(KEY, `${next.open ? "open" : "folded"} ${next.tab}`);
    setHeader(next);
  };
  const arrange = (next: TabKey[]) => {
    keepTabs(next);
    setTabs(next);
  };
  const more: Action[] = [
    ...actions,
    ...(buy && buying.openAll ? [{ label: "Open all store pages", Icon: ExternalLink, run: buying.openAll }] : []),
    ...(buy && buying.withExtension ? [{ label: "Buy with the extension", Icon: PanelRight, run: () => void buying.withExtension!(), disabled: buying.count === 0 }] : []),
  ];
  const Content = CONTENT[tab];
  return (
    <section data-still data-blank aria-label={name} className={`panel @container ${dynamic ? "border-l-4 border-l-dynamic" : ""}`}>
      <div data-blank className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-1 basis-40 items-center gap-2.5">
          {icon}
          <div className="min-w-0">
            {above.length > 0 && (
              <nav aria-label="Groups around this one" className="flex min-w-0 items-center text-sm text-soft">
                {above.map((g) => (
                  <span key={g.id} className="flex min-w-6 items-center">
                    <Link to={`/groups/${g.id}`} className="truncate hover:text-link hover:underline" data-drop={g.id} data-name={g.name}>
                      {g.name}
                    </Link>
                    <ChevronRight size={14} className="shrink-0" aria-hidden />
                  </span>
                ))}
              </nav>
            )}
            <h1 className="truncate text-xl" title={name}>
              {name}
              {note && <span className="font-body text-base font-semibold text-soft"> {note}</span>}
            </h1>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 @max-xl:order-1 @max-xl:w-full">
          <p className="leading-tight @xl:text-right">
            <span className="block whitespace-nowrap">
              <span className="text-sm text-soft">{plural(sum.games, "game")} </span>
              <strong className="text-lg">{money(sum.final)}</strong>
            </span>
            <span className="block text-sm whitespace-nowrap">
              {saved > 0 ? (
                <>
                  <span className="discount text-xs">-{percentOff(sum.regular, sum.final)}%</span> <strong className="text-good">saves {money(saved)}</strong>
                </>
              ) : (
                <span className="text-soft">nothing on sale</span>
              )}
            </span>
          </p>
          {buy && (
            <button className="btn btn-primary" disabled={buying.count === 0} onClick={buying.start}>
              <ShoppingCart size={18} aria-hidden />
              Start buying
            </button>
          )}
        </div>
        <div className="flex shrink-0 gap-1.5">
          {actions.filter((a) => a.direct).map(({ label, Icon, run, disabled }) => (
            <button key={label} className="btn btn-icon hidden @min-[820px]:inline-flex" onClick={run} disabled={disabled} aria-label={label} title={label}>
              <Icon size={18} aria-hidden />
            </button>
          ))}
          {more.length > 0 && (
            <Menu name="More actions" className="btn btn-icon" label={<Ellipsis size={18} aria-hidden />} closes>
              <div className="grid min-w-52">
                {more.map(({ label, Icon, run, disabled }) => (
                  <button key={label} className={MENU_ITEM} onClick={run} disabled={disabled}>
                    <Icon size={18} className="shrink-0 text-soft" aria-hidden />
                    {label}
                  </button>
                ))}
              </div>
            </Menu>
          )}
          <button className="btn btn-quiet btn-icon" aria-expanded={open} aria-label={open ? "Fold the header" : "Open the header"} title={open ? "Fold the header" : "Open the header"} onClick={() => turn({ open: !open, tab })}>
            {open ? <ChevronUp size={20} aria-hidden /> : <ChevronDown size={20} aria-hidden />}
          </button>
        </div>
      </div>
      {open && (
        <>
          <div className="flex items-center border-y border-line pr-1">
            <TabRow tabs={tabs} tab={tab} editing={editing} onTab={(key) => turn({ open, tab: key })} onTabs={arrange} />
            <button className={`btn btn-small shrink-0 px-2.5 ${editing ? "btn-primary" : "btn-quiet text-soft"}`} aria-pressed={editing} onClick={() => setEditing(!editing)} title={editing ? "Finish" : "Add, remove and arrange the tabs"}>
              {editing ? <Check size={16} aria-hidden /> : <Pencil size={16} aria-hidden />}
              {editing ? "Done" : "Edit"}
            </button>
          </div>
          <div id="header-panel" role="tabpanel" aria-labelledby={`header-${tab}`} data-scroll data-blank className="h-[184px] overflow-y-auto overscroll-contain p-3 sm:h-[168px] sm:px-4 [scrollbar-width:thin]">
            {editing ? <EditTabs tabs={tabs} onTabs={arrange} /> : <Content {...props} />}
          </div>
        </>
      )}
      <OpenPages buying={buying} />
    </section>
  );
}

/** The tabs in one line. They can be dragged into another order, or moved with Alt and the arrow keys. */
function TabRow({ tabs, tab, editing, onTab, onTabs }: { tabs: TabKey[]; tab: TabKey; editing: boolean; onTab: (key: TabKey) => void; onTabs: (tabs: TabKey[]) => void }) {
  const row = useRef<HTMLDivElement>(null);
  /** The tab that would follow, undefined where nothing would change. */
  const follower = (id: string, target: string | null, side: string) => {
    const at = tabs.indexOf(id as TabKey);
    const to = target === null ? tabs.length : tabs.indexOf(target as TabKey) + (side === "after" ? 1 : 0);
    return at < 0 || to === at || to === at + 1 ? undefined : (tabs[to] ?? null);
  };
  useReorder(row, {
    canPlace: (id, { target, side }) => follower(id, target, side) !== undefined,
    onPlace: (id, { target, side }) => onTabs(moveTab(tabs, id as TabKey, follower(id, target, side) ?? null)),
  });
  const shift = (e: KeyboardEvent, key: TabKey) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    const to = tabs.indexOf(key) + step;
    if (to < 0 || to >= tabs.length) return;
    e.preventDefault();
    if (e.altKey) onTabs(moveTab(tabs, key, tabs[step < 0 ? to : to + 1] ?? null));
    else {
      onTab(tabs[to]!);
      document.getElementById(`header-${tabs[to]}`)?.focus();
    }
  };
  return (
    <div ref={row} role="tablist" aria-label="Header" data-scroll data-row className="flex min-w-0 flex-1 overflow-x-auto px-1 sm:px-2 [scrollbar-width:none]">
      {tabs.map((key) => {
        const { label, Icon } = TABS[key];
        const on = tab === key && !editing;
        return (
          <div key={key} data-sort={key} className={`flex shrink-0 items-center ${editing ? "mx-0.5 my-1 rounded-control border border-line bg-raised/60" : ""}`}>
            <button
              role="tab"
              id={`header-${key}`}
              aria-selected={on}
              aria-controls="header-panel"
              tabIndex={tab === key || editing ? 0 : -1}
              className={`flex min-h-10 items-center gap-1.5 border-b-2 px-2.5 text-sm font-semibold whitespace-nowrap touch:min-h-11 ${on ? "border-link text-ink" : "border-transparent text-soft hover:text-ink"} ${editing ? "min-h-8 cursor-grab border-b-0 pr-1" : ""}`}
              onClick={() => !editing && onTab(key)}
              onKeyDown={(e) => shift(e, key)}
            >
              {editing ? <GripVertical size={14} aria-hidden /> : <Icon size={16} className="@max-6xl:hidden" aria-hidden />}
              {label}
            </button>
            {editing && (
              <button className="flex size-8 items-center justify-center rounded-control text-soft hover:text-ink disabled:opacity-40 touch:size-11" disabled={tabs.length === 1} aria-label={`Remove the tab ${label}`} title="Remove this tab" onClick={() => onTabs(tabs.filter((t) => t !== key))}>
                <X size={14} aria-hidden />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Takes the place of the tab's content while the tabs are arranged. */
function EditTabs({ tabs, onTabs }: { tabs: TabKey[]; onTabs: (tabs: TabKey[]) => void }) {
  const hidden = TAB_KEYS.filter((key) => !tabs.includes(key));
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-soft">
        <p>Drag the tabs above into another order, or remove them with the cross. {hidden.length ? "These can be added:" : "Every tab is in use."}</p>
        <button className="btn btn-quiet btn-small" onClick={() => onTabs([...TAB_KEYS])}>
          <RotateCcw size={14} aria-hidden />
          Reset
        </button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-2">
        {hidden.map((key) => {
          const { label, Icon } = TABS[key];
          return (
            <button key={key} className={`${TILE} border-dashed`} onClick={() => onTabs([...tabs, key])} aria-label={`Add the tab ${label}`}>
              <Icon size={18} className="shrink-0 text-soft" aria-hidden />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold">{label}</span>
                <span className="block leading-tight text-soft">{ABOUT[key]}</span>
              </span>
              <Plus size={18} className="shrink-0 text-good" aria-hidden />
            </button>
          );
        })}
      </div>
    </>
  );
}

const CONTENT: Record<TabKey, (props: DashboardProps) => ReactNode> = { overview: Overview, groups: Groups, unsorted: Unsorted, sales: Sales, drops: Drops, upcoming: Upcoming, alerts: Alerts, tags: MyTags, friends: FriendNews, budget: Budget, savings: Savings };

/** The strongest sale of a list: a large discount on a well-reviewed game. */
export function bestDeal(entries: Entry[]): Entry | null {
  const score = (e: Entry) => (e.price?.discount ?? 0) * ((e.reviews?.percent ?? 50) / 100);
  return entries.reduce<Entry | null>((best, e) => (score(e) > (best ? score(best) : 0) ? e : best), null);
}

function Overview({ library, games, group, children }: DashboardProps) {
  const { money, held, groups, branches } = library;
  const deal = bestDeal(games);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const onSale = games.filter((e) => (e.price?.discount ?? 0) > 0).length;
  const waiting = games.filter((e) => held.has(e.appid)).length;
  const inner = group ? inside(groups, group.id) : [];
  const innerGames = inner.reduce((n, g) => n + (branches.get(g.id)?.length ?? 0), 0);
  const ends = deal?.price?.discountEnds;
  const line = (label: string, amount: number, look = "") => (
    <>
      <dt className="text-soft">{label}</dt>
      <dd className={`text-right font-semibold ${look}`}>{money(amount)}</dd>
    </>
  );
  return (
    <div className="flex min-h-full gap-x-8 gap-y-3 max-sm:flex-col">
      <div className="min-w-0 flex-1">
        {children && <div className="mb-2 text-sm text-ink/90">{children}</div>}
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          <dl className="grid h-fit grid-cols-[auto_auto] gap-x-4">
            {line("Standard price", sum.regular)}
            {line("Price now", sum.final)}
            {line(saved > 0 ? `Saves ${percentOff(sum.regular, sum.final)}%` : "Saves", saved, saved > 0 ? "text-good" : "")}
          </dl>
          <ul className="text-sm text-soft [&>li]:leading-6">
            <li>
              <strong className="text-ink">{onSale.toLocaleString("en")}</strong> of {plural(sum.games, "game")} on sale
            </li>
            {inner.length > 0 && (
              <li>
                {plural(inner.length, "group")} inside, with {plural(innerGames, "game")}
              </li>
            )}
            {waiting > 0 && <li>{waiting.toLocaleString("en")} held in the Collection</li>}
            {sum.unpriced > 0 && <li>{sum.unpriced.toLocaleString("en")} without a price, not counted</li>}
          </ul>
        </div>
        {group?.alert && (
          <p className="mt-2 flex items-start gap-2 text-sm">
            <BellRing size={16} className="mt-0.5 shrink-0 text-good" aria-hidden />
            <span>An alert reports when {joinWords(alertWords(group.alert, money))}.</span>
          </p>
        )}
      </div>
      {deal && (
        <button className="relative isolate flex min-h-32 w-full shrink-0 flex-col justify-end overflow-hidden rounded-card border border-line p-3 text-left hover:border-link sm:w-[270px]" onClick={() => openGame(deal.appid)}>
          <Art src={deal.hero ?? deal.header} name="" className="absolute inset-0 -z-10 size-full" />
          <span className="absolute inset-0 -z-10 bg-linear-to-t from-page via-page/75 to-page/20" />
          <span className="text-sm text-ink/90">Best deal today{ends ? `, until ${formatDate(ends)}` : ""}</span>
          <strong className="line-clamp-2 leading-tight">{deal.name}</strong>
          <span className="mt-1 self-start">
            <PriceTag game={deal} line />
          </span>
        </button>
      )}
    </div>
  );
}

const TILE = "flex min-h-14 min-w-0 items-center gap-2.5 rounded-control border border-line bg-raised/50 px-3 py-1.5 text-left hover:border-link";
const TILES = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-2";

/** The groups on this level of the hierarchy. Games can be dropped on them. */
function Groups({ library, group, say }: DashboardProps) {
  const { groups } = library;
  const [naming, setNaming] = useState(false);
  const level = group?.id ?? null;
  const list = inside(groups, level);
  return (
    <>
      <div className={TILES}>
        {group && (
          <Link to={group.parent ? `/groups/${group.parent}` : "/"} className={`${TILE} text-soft`} data-drop={group.parent ?? "wishlist"} data-name={group.parent ? pathName(groups, group.parent) : "Wishlist"}>
            <ChevronUp size={18} className="shrink-0" aria-hidden />
            <span className="min-w-0 truncate font-semibold">{group.parent ? `Up to "${groups.find((g) => g.id === group.parent)?.name}"` : "Up to the wishlist"}</span>
          </Link>
        )}
        {list.map((g) => (
          <GroupTile key={g.id} library={library} group={g} />
        ))}
        <button className={`${TILE} border-dashed text-soft hover:text-ink`} onClick={() => setNaming(true)} data-drop={level === null ? "new" : `${DROP_NEW_IN}${level}`} data-name={level === null ? "New group" : `New group in ${group!.name}`}>
          <FolderPlus size={18} className="shrink-0" aria-hidden />
          <span className="font-semibold">{group ? "New group here" : "New group"}</span>
        </button>
      </div>
      {list.length === 0 && <p className="mt-3 text-sm text-soft">{group ? "No group lies inside this one yet. Drag another group onto it in the left column, or make a new one here." : "Groups work like folders, and can hold other groups. Drag games onto one to move them."}</p>}
      {naming && <NewGroupDialog library={library} parent={level} say={say} onClose={() => setNaming(false)} />}
    </>
  );
}

/** One group as an item that opens it, and takes games in. */
export function GroupTile({ library, group, wide = false, listed = false }: { library: Library; group: Group; /** Shows artwork and more figures. */ wide?: boolean; /** Among the games of a list, with a box to select it. */ listed?: boolean }) {
  const { branches, groups, money } = library;
  const games = branches.get(group.id) ?? [];
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const inner = inside(groups, group.id).length;
  const selecting = useGroupSelection();
  const marked = selecting.ids.has(group.id);
  const Box = marked ? SquareCheckBig : Square;
  const look = `${wide ? "flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-card border bg-panel py-2 pr-3 hover:border-link" : `${TILE.replace("border-line", "")} flex-1`} ${listed ? "pl-12" : wide ? "pl-3" : ""} ${marked ? "border-link" : "border-line"}`;
  return (
    <div className="relative flex min-w-0" onClickCapture={(e) => !(e.target as Element).closest("button") && selecting.click(e, group.id)}>
    {listed && (
      <button className={`absolute inset-y-0 left-0 z-1 flex w-12 items-center justify-center ${marked ? "text-link" : "text-soft hover:text-ink"}`} role="checkbox" aria-checked={marked} aria-label={`Select ${group.name}`} onClick={() => selecting.toggle(group.id)}>
        <Box size={20} aria-hidden />
      </button>
    )}
    <Link to={`/groups/${group.id}`} className={look} data-drop={group.id} data-name={pathName(groups, group.id)}>
      {selecting.on && !listed ? <Box size={18} className={`shrink-0 ${marked ? "text-link" : "text-soft"}`} aria-label={marked ? "Selected" : "Not selected"} /> : <GroupIcon icon={group.icon} size={wide ? 28 : 20} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="truncate">{group.name}</span>
          {group.alert && <BellRing size={14} className="shrink-0 text-good" aria-label="Alert set" />}
        </span>
        <span className="block truncate text-sm text-soft">
          {plural(games.length, "game")}
          {inner > 0 && `, ${plural(inner, "group")}`}
          {!wide && `, ${money(sum.final)}`}
        </span>
      </span>
      {wide && (
        <>
          <span aria-hidden className="flex shrink-0 gap-1 max-md:hidden">
            {games.slice(0, 4).map((g) => (
              <Art key={g.appid} src={g.header} name="" className="h-9 w-[77px] rounded-sm" />
            ))}
          </span>
          <span className="shrink-0 text-right leading-tight">
            <strong className="block text-lg">{money(sum.final)}</strong>
            {saved > 0 && <span className="block text-sm font-semibold text-good">saves {money(saved)}</span>}
          </span>
        </>
      )}
    </Link>
    </div>
  );
}

const SHOWN = 8;

function Sales({ games }: DashboardProps) {
  const [ending, largest] = useMemo(() => {
    const onSale = games.filter((e) => (e.price?.discount ?? 0) > 0);
    return [
      onSale.filter((e) => e.price!.discountEnds).sort((a, b) => a.price!.discountEnds! - b.price!.discountEnds!).slice(0, SHOWN),
      [...onSale].sort((a, b) => b.price!.discount - a.price!.discount || (rating(b) ?? 0) - (rating(a) ?? 0)).slice(0, SHOWN),
    ];
  }, [games]);
  if (largest.length === 0) return <p className="text-soft">No game of this list is on sale today.</p>;
  const list = (title: string, entries: Entry[], dates: boolean) => (
    <section className="min-w-0">
      <h2 className="mb-1 font-body text-sm font-semibold text-soft">{title}</h2>
      {entries.length === 0 && <p className="text-sm text-soft">Steam names no end for these sales.</p>}
      <ul>
        {entries.map((e) => (
          <li key={e.appid}>
            <GameLine entry={e} list={entries}>
              {dates && <span className="shrink-0 text-soft">{formatDate(e.price!.discountEnds!).replace(/ \d{4}$/, "")}</span>}
              <span className="discount shrink-0 text-xs">-{e.price!.discount}%</span>
              <span className="w-16 shrink-0 text-right font-bold">{e.price!.text}</span>
            </GameLine>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {list("Ending soonest", ending, true)}
      {list("Largest discounts", largest, false)}
    </div>
  );
}

/** Every watched group, and how far it is from its report. */
function Alerts({ library }: DashboardProps) {
  const { groups, branches, money } = library;
  const watched = groups
    .filter((g) => g.alert)
    .map((group) => {
      const alert = group.alert!;
      const games = branches.get(group.id) ?? [];
      const { final } = total(games);
      const priced = games.filter((g) => g.price && !g.isFree);
      const onSale = priced.filter((g) => g.price!.discount > 0).length;
      const wanted = alert.onSale || priced.length;
      const steps = [
        ...(alert.maxTotal !== null ? [{ near: final > 0 ? Math.min(1, alert.maxTotal / final) : 0, text: final <= alert.maxTotal ? `${money(final)}, which is ${money(alert.maxTotal)} or less` : `${money(final - alert.maxTotal)} above ${money(alert.maxTotal)}` }] : []),
        ...(alert.onSale !== null ? [{ near: wanted ? Math.min(1, onSale / wanted) : 0, text: `${onSale} of ${wanted} on sale` }] : []),
      ].sort((a, b) => b.near - a.near);
      return { group, near: steps[0]?.near ?? null, text: steps[0]?.text ?? `Reports when ${joinWords(alertWords(alert, money))}` };
    })
    .sort((a, b) => (b.near ?? -1) - (a.near ?? -1));
  if (watched.length === 0) return <p className="max-w-[60ch] text-soft">No group is watched yet. "Set alert" in the menu of a group reports when the group is worth buying.</p>;
  return (
    <ul className="grid gap-2 @2xl:grid-cols-2">
      {watched.map(({ group, near, text }) => (
        <li key={group.id} className="min-w-0">
          <Link to={`/groups/${group.id}`} className={TILE}>
            <BellRing size={18} className={`shrink-0 ${near === 1 ? "text-good" : "text-soft"}`} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{pathName(groups, group.id)}</span>
              <span className={`block truncate text-sm ${near === 1 ? "text-good" : "text-soft"}`} title={text}>
                {text}
              </span>
              {near !== null && (
                <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-page">
                  <span className={`block h-full rounded-full ${near === 1 ? "bg-good" : "bg-primary"}`} style={{ width: `${near * 100}%` }} />
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Splits "Mechanic: stealth" into its heading and the rest. */
export function tagParts(label: string): [heading: string, name: string] {
  const [, heading, name] = /^([^:]{1,30}):\s*(\S.*)$/.exec(label) ?? [];
  return heading && name ? [heading.trim(), name] : ["", label];
}

/** The person's own tags. A click filters the list, and games that are dropped on one get it. */
function MyTags({ library, state, say }: DashboardProps) {
  const { labels } = library;
  const { filters: f } = state.view;
  const [managing, setManaging] = useState(false);
  const headings = new Map<string, string[]>();
  for (const label of Object.keys(labels).sort((a, b) => a.localeCompare(b))) {
    const [heading] = tagParts(label);
    // Upper and lower case make no difference.
    const known = [...headings.keys()].find((h) => h.toLowerCase() === heading.toLowerCase()) ?? heading;
    headings.set(known, [...(headings.get(known) ?? []), label]);
  }
  const chip = "inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm font-semibold touch:min-h-11";
  return (
    <>
      <div className="grid gap-2">
        {[...headings].sort(([a], [b]) => a.localeCompare(b)).map(([heading, list]) => (
          <div key={heading} role={heading ? "group" : undefined} aria-label={heading || undefined} className="flex flex-wrap items-center gap-1.5">
            {heading && <span className="mr-1 text-sm text-soft">{heading}</span>}
            {list.map((label) => {
              const on = f.labels.includes(label);
              return (
                <button
                  key={label}
                  data-tag={label}
                  data-drop={`${DROP_TAG}${label}`}
                  data-says={`Tag as "${label}"`}
                  aria-pressed={on}
                  title={on ? "Show games without this tag again" : "Click to show only games with this tag, or drag it onto a game"}
                  className={`${chip} ${on ? "border-link bg-primary/40" : "border-line bg-raised/60 hover:border-link"}`}
                  onClick={() => state.filter({ labels: on ? f.labels.filter((l) => l !== label) : [...f.labels, label], notLabels: f.notLabels.filter((l) => l !== label) })}
                >
                  <Tag size={14} className="shrink-0 text-soft" aria-hidden />
                  <span className="truncate">{tagParts(label)[1]}</span>
                  <span className="font-medium text-soft">{labels[label]!.length}</span>
                </button>
              );
            })}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-1.5">
          <span data-drop={DROP_NEW_TAG} data-says="Tag with a new name" className={`${chip} border-dashed border-line text-soft`}>
            <Tag size={14} aria-hidden />
            Drop games here for a new tag
          </span>
          <button className={`${chip} border-transparent text-soft hover:text-ink`} onClick={() => setManaging(true)}>
            <Settings2 size={14} aria-hidden />
            New tag, manage tags
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm text-soft">Drag a tag onto a game, or games onto a tag. A tag that is dropped on a selected game goes to every selected one.</p>
      {managing && <TagDialog library={library} say={say} onClose={() => setManaging(false)} />}
    </>
  );
}

function Savings({ library, games }: DashboardProps) {
  const savings = savingsOf(library.purchases);
  const sum = total(games);
  const figure = (key: string, title: string, amount: string, text: string) => (
    <div key={key}>
      <p className="text-sm text-soft">{title}</p>
      <p className="font-display text-3xl text-good">{amount}</p>
      <p className="text-sm">{text}</p>
    </div>
  );
  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
      {savings.length === 0 && (
        <div className="max-w-[36ch]">
          <p className="text-sm text-soft">Saved so far</p>
          <p className="mt-1">Nothing has been bought with the guide yet. Every purchase adds its saving here.</p>
        </div>
      )}
      {savings.map((s) => figure(s.country, "Saved so far", s.money(s.saved), `${plural(s.games, "game")} bought, ${percentOff(s.regular, s.paid)}% below the standard price`))}
      {sum.regular > sum.final && figure("now", "Possible today with this list", library.money(sum.regular - sum.final), `${percentOff(sum.regular, sum.final)}% below the standard price`)}
      <Link to="/savings" className="btn">
        <PiggyBank size={18} aria-hidden />
        All purchases
      </Link>
    </div>
  );
}
