import { useMemo, useState, type ReactNode } from "react";
import { BellRing, ChevronDown, ChevronRight, ChevronUp, Ellipsis, ExternalLink, FolderPlus, PanelRight, PiggyBank, Settings2, Gamepad2, Square, SquareCheckBig, Tag, type LucideIcon } from "lucide-react";
import type { Group } from "../../shared/types";
import { percentOff } from "../../shared/money";
import { inside } from "../../shared/tree";
import { alertWords, joinWords } from "../lib/alerts";
import { formatDate } from "../lib/dates";
import { CLASSIC } from "../lib/design";
import { useStatus } from "../lib/status";
import { pathName, WISHLIST_ALL, WISHLIST_UNSORTED } from "../lib/folders";
import { openGame } from "../lib/gameWindow";
import { rating, total, type Entry } from "../lib/games";
import { useGroupSelection } from "../lib/groupSelection";
import { readTabs, type TabKey } from "../lib/headerTabs";
import { savingsOf } from "../lib/purchases";
import { usePinned } from "../lib/stack";
import { useBuying } from "../lib/useBuying";
import type { Library } from "../lib/useLibrary";
import type { ViewState } from "../lib/view";
import { NewGroupDialog } from "./GroupDialogs";
import { GroupIcon } from "./GroupIcon";
import { Budget, Drops, FriendNews, GameLine, Unsorted, Upcoming } from "./HeaderTabs";
import { Menu, MENU_ITEM } from "./Menu";
import { OpenPages } from "./OpenPages";
import { PriceSum } from "./PriceSum";
import { Discount, PriceTag } from "./PriceTag";
import { TABS, TabBar } from "./TabBar";
import { TagDialog } from "./TagDialog";
import { Art, getText, Link, plural, TILE, type Say } from "./ui";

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
  /** Has a button with its name in the first line, for the main tool of an intention. */
  named?: boolean;
}

export interface DashboardProps {
  library: Library;
  name: string;
  /** A few words after the name, in the title only. */
  note?: string;
  /** What the list is for, in a few words beside the name. */
  about?: string;
  /** Stands before the name. */
  icon: ReactNode;
  /** The groups around this one, from the top level. */
  above?: Group[];
  /** Set on the page of a group. */
  group?: Group;
  /** Every game of the list, with those in groups inside this one. */
  games: Entry[];
  state: ViewState;
  /** Offers to buy the whole list. */
  buy?: boolean;
  /** The games that can be carried out now, where that is not simply every one: the button then gets only these. */
  ready?: Entry[] | undefined;
  actions?: Action[];
  /** A few words about the list, on the first tab. */
  children?: ReactNode;
  say: Say;
}

/**
 * The words about a list stand beside its name. Where the prices leave too little room for that, they stand below it,
 * which takes no height either, because the prices are three lines high. The letters of the classic design are narrower.
 */
const BESIDE = CLASSIC
  ? { box: "lg:@min-[960px]:flex lg:@min-[960px]:flex-1 lg:@min-[960px]:items-center", dash: "hidden lg:@min-[960px]:inline", about: "lg:@min-[960px]:ml-2 lg:@min-[960px]:min-w-28 lg:@min-[960px]:flex-1" }
  : { box: "lg:@min-[1040px]:flex lg:@min-[1040px]:flex-1 lg:@min-[1040px]:items-center", dash: "hidden lg:@min-[1040px]:inline", about: "lg:@min-[1040px]:ml-2 lg:@min-[1040px]:min-w-28 lg:@min-[1040px]:flex-1" };

/** Where the browser keeps whether the header is open, and its tab. */
const KEY = "header";

function readHeader(): { open: boolean; tab: TabKey } {
  const [state = "", tab = ""] = (localStorage.getItem(KEY) ?? "").split(" ");
  // The list matters most, so the header starts folded.
  return { open: state === "open", tab: Object.hasOwn(TABS, tab) ? (tab as TabKey) : "overview" };
}

/**
 * The top of every list. One line with the name, the prices and the actions is always there, also while the list
 * scrolls. The part with the tabs can be folded away, and all tabs have the same height, so that the list never jumps.
 */
export function Dashboard(props: DashboardProps) {
  const { library, name, note, about, icon, above = [], games, buy = false, actions = [], ready, say } = props;
  const { money } = library;
  const [{ open, tab: last }, setHeader] = useState(readHeader);
  const [tabs, setTabs] = useState(readTabs);
  // A tab that was removed since makes way for the first one.
  const tab = tabs.includes(last) ? last : tabs[0]!;
  const buying = useBuying(name, ready ?? games, say);
  const sum = total(games);
  const head = usePinned("head");
  useStatus(name);
  const turn = (next: { open: boolean; tab: TabKey }) => {
    localStorage.setItem(KEY, `${next.open ? "open" : "folded"} ${next.tab}`);
    setHeader(next);
  };
  const named = actions.filter((a) => a.named);
  const more: Action[] = [
    ...actions,
    ...(buy && buying.openAll ? [{ label: "Open all store pages", Icon: ExternalLink, run: buying.openAll }] : []),
    ...(buy && buying.withExtension ? [{ label: "Get games with the extension", Icon: PanelRight, run: () => void buying.withExtension!(), disabled: buying.count === 0 }] : []),
  ];
  const Content = CONTENT[tab];
  return (
    <>
      <div ref={head} data-top data-still data-blank role="region" aria-label={name} className="@container z-9 border-b border-line bg-page pinned:sticky pinned:top-(--top-head)">
        <div data-blank data-address className="flex min-h-17 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-1 @min-xl:flex-nowrap lg:px-4">
          {/* The prices follow the name directly, and the buttons stand at the far end. */}
          <div className="flex min-w-0 flex-1 basis-40 items-center gap-2.5 @min-xl:flex-initial @min-xl:basis-auto">
            {icon}
            <div className={`min-w-0 ${about ? BESIDE.box : ""}`}>
              {above.length > 0 && (
                <nav aria-label="Folders around this one" className="flex min-w-0 items-center text-sm text-soft">
                  {above.map((g) => (
                    <span key={g.id} className="flex min-w-6 items-center">
                      <Link to={`/folders/${g.id}`} className="truncate hover:text-link hover:underline" data-drop={g.id} data-name={g.name}>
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
                {about && <span aria-hidden className={BESIDE.dash}> -</span>}
              </h1>
              {about && (
                <p data-about title={about} className={`line-clamp-3 text-[13px]/4 text-soft lg:line-clamp-2 ${BESIDE.about}`}>
                  {about}
                </p>
              )}
              <p data-sum className={`truncate text-sm text-soft ${about ? "lg:hidden" : ""}`}>
                {plural(sum.games, "game")}
                {sum.unpriced > 0 && `, ${sum.unpriced.toLocaleString("en")} without a price`}
              </p>
            </div>
          </div>
          <span aria-hidden className="notch my-2 self-stretch @max-xl:hidden" />
          <div className="flex items-center justify-between gap-x-5 gap-y-2 @max-[820px]:gap-x-2.5 @max-xl:order-1 @max-xl:w-full @max-xl:flex-wrap @min-xl:flex-1">
            <PriceSum small label={["Standard price", "Price now", "Save"]} regular={sum.regular} price={sum.final} money={money} />
            {(buy || named.length > 0) && (
              <div className={`flex items-center justify-between gap-5 ${named.length > 0 ? "@max-xl:grow" : ""}`}>
                {named.map(({ label, Icon, run, disabled }) => (
                  <button key={label} className="btn lg:@max-[820px]:hidden" onClick={run} disabled={disabled} title={label}>
                    <Icon size={18} aria-hidden />
                    <span className="@min-xl:@max-[1100px]:sr-only">{label}</span>
                  </button>
                ))}
                {buy && (
                  <button className="btn btn-primary" disabled={buying.count === 0} onClick={buying.start}>
                    <Gamepad2 size={18} aria-hidden />
                    {ready ? `Get ${buying.count.toLocaleString("en")} ready` : getText(buying.count)}
                  </button>
                )}
              </div>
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
      </div>
      {/* The tabs scroll away under the line above, so that they do not take the room of the list. */}
      {open && (
        <div data-still data-blank className="@container border-b border-line">
          <TabBar tabs={tabs} tab={tab} onTab={(key) => turn({ open, tab: key })} onTabs={setTabs}>
            <Content {...props} />
          </TabBar>
        </div>
      )}
      <OpenPages buying={buying} />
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
  const { money, groups, branches } = library;
  const deal = bestDeal(games);
  const sum = total(games);
  const saved = sum.regular - sum.final;
  const onSale = games.filter((e) => (e.price?.discount ?? 0) > 0).length;
  const waiting = games.filter((e) => e.area !== null).length;
  const gathered = games.filter((e) => e.collected).length;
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
                {plural(inner.length, "folder")} inside, with {plural(innerGames, "game")}
              </li>
            )}
            {waiting > 0 && <li>{waiting.toLocaleString("en")} with an intention</li>}
            {gathered > 0 && <li>{gathered.toLocaleString("en")} in the Collection</li>}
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
          <Link to={group.parent ? `/folders/${group.parent}` : "/"} className={`${TILE} text-soft`} data-drop={group.parent ?? "wishlist"} data-name={group.parent ? pathName(groups, group.parent) : WISHLIST_UNSORTED}>
            <ChevronUp size={18} className="shrink-0" aria-hidden />
            <span className="min-w-0 truncate font-semibold">{group.parent ? `Up to "${groups.find((g) => g.id === group.parent)?.name}"` : `Up to "${WISHLIST_ALL}"`}</span>
          </Link>
        )}
        {list.map((g) => (
          <GroupTile key={g.id} library={library} group={g} />
        ))}
        <button className={`${TILE} border-dashed text-soft hover:text-ink`} onClick={() => setNaming(true)} data-drop={level === null ? "new" : `${DROP_NEW_IN}${level}`} data-name={level === null ? "New folder" : `New folder in ${group!.name}`}>
          <FolderPlus size={18} className="shrink-0" aria-hidden />
          <span className="font-semibold">{group ? "New folder here" : "New folder"}</span>
        </button>
      </div>
      {list.length === 0 && <p className="mt-3 text-sm text-soft">{group ? "No folder lies inside this one yet. Drag another folder onto it in the left column, or make a new one here." : "Folders can hold other folders. Drag games onto one to move them."}</p>}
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
    <div data-tile={group.id} className="relative flex min-w-0" onClickCapture={(e) => !(e.target as Element).closest("button") && selecting.click(e, group.id)}>
    {listed && (
      <button className={`absolute inset-y-0 left-0 z-1 flex w-12 items-center justify-center ${marked ? "text-link" : "text-soft hover:text-ink"}`} role="checkbox" aria-checked={marked} aria-label={`Select ${group.name}`} onClick={() => selecting.toggle(group.id)}>
        <Box size={20} aria-hidden />
      </button>
    )}
    <Link to={`/folders/${group.id}`} className={look} data-drop={group.id} data-name={pathName(groups, group.id)}>
      {selecting.on && !listed ? <Box size={18} className={`shrink-0 ${marked ? "text-link" : "text-soft"}`} aria-label={marked ? "Selected" : "Not selected"} /> : <GroupIcon icon={group.icon} size={wide ? 28 : 20} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="truncate">{group.name}</span>
          {group.alert && <BellRing size={14} className="shrink-0 text-good" aria-label="Alert set" />}
        </span>
        <span className="block truncate text-sm text-soft">
          {plural(games.length, "game")}
          {inner > 0 && `, ${plural(inner, "folder")}`}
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
              <Discount className="shrink-0 text-xs" percent={e.price!.discount} />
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
  if (watched.length === 0) return <p className="max-w-[60ch] text-soft">No folder is watched yet. "Set alert" in the menu of a folder reports when the folder is worth getting.</p>;
  return (
    <ul className="grid gap-2 @2xl:grid-cols-2">
      {watched.map(({ group, near, text }) => (
        <li key={group.id} className="min-w-0">
          <Link to={`/folders/${group.id}`} className={TILE}>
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
                  className={`${chip} ${on ? "border-link bg-tint text-on-tint" : "border-line bg-raised/60 hover:border-link"}`}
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
          <p className="mt-1">No game has been acquired with the guide yet. Each one adds its saving here.</p>
        </div>
      )}
      {savings.map((s) => figure(s.country, "Saved so far", s.money(s.saved), `${plural(s.games, "game")} acquired, ${percentOff(s.regular, s.paid)}% below the standard price`))}
      {sum.regular > sum.final && figure("now", "Possible today with this list", library.money(sum.regular - sum.final), `${percentOff(sum.regular, sum.final)}% below the standard price`)}
      <Link to="/savings" className="btn">
        <PiggyBank size={18} aria-hidden />
        All savings
      </Link>
    </div>
  );
}
