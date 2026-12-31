import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Display, Layout } from "../lib/display";
import type { GameTab } from "../lib/gameWindow";
import { SORTS, type Entry, type SortKey } from "../lib/games";
import { GameDialog } from "./GameDialog";
import { CardItem, ChipItem, GridItem, RowItem, TileItem } from "./GameItems";
import type { ItemProps } from "./GameParts";
import { AdSpace } from "./ui";

interface Props extends Pick<ItemProps, "tagNames" | "areas" | "onIntend" | "money" | "period" | "onSelect" | "onRemoveLabel" | "onRemove" | "onRecommend" | "onReply"> {
  entries: Entry[];
  display: Display;
  selected?: ReadonlySet<number>;
  /** Adds an advertisement space among the games. */
  ad?: boolean;
  /** Opens the game window. Without it, for visitors who are not signed in, a small window shows what the list knows. */
  onOpen?: (appid: number, tab: GameTab, at?: "reviews") => void;
  /** Lets the grid's column titles sort the list. */
  sorting?: Sorting;
}

interface Sorting {
  sort: SortKey;
  reversed: boolean;
  onSort: (sort: SortKey) => void;
}

const ITEMS = { rows: RowItem, cards: CardItem, tiles: TileItem, chips: ChipItem, grid: GridItem };

/** Column sizes: [full, compact]. "dense" lets later games fill the space left before an advertisement. */
const BOXES: Record<Exclude<Layout, "grid">, [string, string]> = {
  rows: ["grid grid-cols-[minmax(0,1fr)] gap-2.5 px-3 lg:px-4", "grid grid-cols-[minmax(0,1fr)] border-t border-faint"],
  cards: [
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-3 px-3 lg:px-4",
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 px-3 lg:px-4",
  ],
  tiles: [
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(138px,1fr))] gap-x-3 gap-y-4 px-3 pt-1 lg:px-4",
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-x-2.5 gap-y-3 px-3 pt-1 lg:px-4",
  ],
  chips: ["flex flex-wrap gap-2 px-3 lg:px-4", "flex flex-wrap gap-1.5 px-3 lg:px-4"],
};

/** Games shown before the advertisement space: [full, compact]. */
const BEFORE_AD: Record<Layout, [number, number]> = { rows: [8, 14], cards: [8, 12], tiles: [12, 24], grid: [12, 20], chips: [30, 40] };

export function GameList({ entries, display, selected, ad = false, onOpen, sorting, ...shared }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const { onDetails, onReviews, onPrices } = useMemo(
    () => ({
      onDetails: (appid: number) => (onOpen ? onOpen(appid, "overview") : setOpen(appid)),
      onReviews: onOpen && ((appid: number) => onOpen(appid, "overview", "reviews")),
      onPrices: onOpen && ((appid: number) => onOpen(appid, "prices")),
    }),
    [onOpen],
  );
  if (entries.length === 0) return null;
  const { layout, compact } = display;
  const size = compact ? 1 : 0;
  const Item = ITEMS[layout];

  const items: ReactNode[] = entries.map((entry) => (
    <Item key={entry.appid} {...shared} entry={entry} compact={compact} selected={selected?.has(entry.appid) ?? false} onReviews={onReviews} onPrices={onPrices} onDetails={onDetails} />
  ));
  // A short list ends before this space, right above the one at the end of the page.
  if (ad && items.length > BEFORE_AD[layout][size]) {
    const space = <AdSpace place="inline" />;
    items.splice(
      BEFORE_AD[layout][size],
      0,
      layout === "grid" ? (
        <tr key="ad" className="border-t border-line">
          <td colSpan={11} className="max-w-0 py-3">
            {space}
          </td>
        </tr>
      ) : (
        <li key="ad" className="col-span-full w-full py-2">
          {space}
        </li>
      ),
    );
  }

  const game = open !== null && entries.find((e) => e.appid === open);
  return (
    <div className="@container">
      {layout === "grid" ? (
        <table className="w-full border-collapse text-sm">
          <GridHead select={shared.onSelect !== undefined} own={shared.onIntend !== undefined} low={shared.period !== null} sorting={sorting} />
          <tbody>{items}</tbody>
        </table>
      ) : (
        <ul className={BOXES[layout][size]}>{items}</ul>
      )}
      {game && <GameDialog {...shared} entry={game} onClose={() => setOpen(null)} />}
    </div>
  );
}

function GridHead({ select, own, low, sorting }: { select: boolean; /** The person's own games have intentions and tags. */ own: boolean; low: boolean; sorting?: Sorting }) {
  const column = (sort: SortKey, title: string, className: string) => {
    const active = sorting?.sort === sort;
    const ascending = (SORTS[sort].first === "asc") !== sorting?.reversed;
    const Arrow = ascending ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={active ? (ascending ? "ascending" : "descending") : undefined} className={`px-2 font-semibold ${className}`}>
        {sorting ? (
          <button className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap touch:min-h-11 hover:text-ink ${active ? "text-ink" : ""}`} onClick={() => sorting.onSort(sort)}>
            {title}
            {active && <Arrow size={14} aria-hidden />}
          </button>
        ) : (
          <span className="inline-flex min-h-9 items-center">{title}</span>
        )}
      </th>
    );
  };
  const plain = (title: string, className: string) => (
    <th scope="col" className={`px-2 text-left font-semibold ${className}`}>
      {title}
    </th>
  );
  return (
    <thead className="border-b border-line text-soft">
      <tr>
        {select && (
          <th scope="col">
            <span className="sr-only">Select</span>
          </th>
        )}
        {column("name", "Name", "text-left")}
        {own && plain("Intention", "@max-lg:hidden")}
        {own && plain("My tags", "@max-[1180px]:hidden")}
        {column("reviews", "Reviews", "text-right @max-xl:hidden")}
        {column("released", "Released", "text-right @max-[1300px]:hidden")}
        {column("discount", "Sale", "text-right @max-lg:hidden")}
        {plain("Standard", "text-right! @max-[840px]:hidden")}
        {column("price", "Now", "text-right")}
        {low && column("low", "Lowest", "text-right @max-[1240px]:hidden")}
        <th scope="col" className="@max-[1040px]:hidden">
          <span className="sr-only">Actions</span>
        </th>
      </tr>
    </thead>
  );
}
