import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Display, Layout } from "../lib/display";
import { SORTS, type Entry, type SortKey } from "../lib/games";
import { GameDialog } from "./GameDialog";
import { CardItem, ChipItem, GridItem, RowItem, TileItem } from "./GameItems";
import type { ItemProps } from "./GameParts";
import { PricesDialog } from "./PricesDialog";
import { ReviewsDialog } from "./ReviewsDialog";
import { AdSpace } from "./ui";

interface Props extends Pick<ItemProps, "tagNames" | "money" | "period" | "onSelect" | "onRemoveLabel" | "onRemove" | "onRecommend" | "onReply"> {
  entries: Entry[];
  display: Display;
  selected?: ReadonlySet<number>;
  /** Adds an advertisement space among the games. */
  ad?: boolean;
  /** Shows written reviews and price histories on this site. Needs a signed-in visitor. */
  reviews?: boolean;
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
  rows: ["grid grid-cols-[minmax(0,1fr)] gap-2.5", "grid grid-cols-[minmax(0,1fr)] gap-1.5"],
  cards: [
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-3",
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5",
  ],
  tiles: [
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3",
    "grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-2",
  ],
  chips: ["flex flex-wrap gap-2", "flex flex-wrap gap-1.5"],
};

/** Games shown before the advertisement space: [full, compact]. */
const BEFORE_AD: Record<Layout, [number, number]> = { rows: [8, 14], cards: [8, 12], tiles: [12, 24], grid: [12, 20], chips: [30, 40] };

export function GameList({ entries, display, selected, ad = false, reviews = false, sorting, ...shared }: Props) {
  const [open, setOpen] = useState<{ appid: number; show: "details" | "reviews" | "prices" } | null>(null);
  const [showDetails] = useState(() => (appid: number) => setOpen({ appid, show: "details" }));
  const [showReviews] = useState(() => (appid: number) => setOpen({ appid, show: "reviews" }));
  const [showPrices] = useState(() => (appid: number) => setOpen({ appid, show: "prices" }));
  if (entries.length === 0) return null;
  const { layout, compact } = display;
  const size = compact ? 1 : 0;
  const Item = ITEMS[layout];
  const onReviews = reviews ? showReviews : undefined;
  const onPrices = reviews ? showPrices : undefined;

  const items: ReactNode[] = entries.map((entry) => (
    <Item key={entry.appid} {...shared} entry={entry} compact={compact} selected={selected?.has(entry.appid) ?? false} onReviews={onReviews} onPrices={onPrices} onDetails={showDetails} />
  ));
  if (ad && items.length > 0) {
    const space = <AdSpace place="inline" />;
    items.splice(
      BEFORE_AD[layout][size],
      0,
      layout === "grid" ? (
        <tr key="ad" className="border-t border-line">
          <td colSpan={9} className="max-w-0 py-3">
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

  const game = open && entries.find((e) => e.appid === open.appid);
  const close = () => setOpen(null);
  // One window at a time: the details make way for the recommendation.
  const recommend = (appid: number) => {
    close();
    shared.onRecommend?.(appid);
  };
  return (
    <>
      {layout === "grid" ? (
        <div className="panel overflow-hidden">
          <table className="w-full border-collapse text-sm">
            <GridHead select={shared.onSelect !== undefined} low={shared.period !== null} sorting={sorting} />
            <tbody data-loose>{items}</tbody>
          </table>
        </div>
      ) : (
        <ul data-loose={layout === "rows" || undefined} className={BOXES[layout][size]}>{items}</ul>
      )}
      {game && open.show === "reviews" && <ReviewsDialog game={game} onClose={close} />}
      {game && open.show === "prices" && <PricesDialog game={game} money={shared.money} onClose={close} />}
      {game && open.show === "details" && <GameDialog {...shared} onRecommend={shared.onRecommend && recommend} entry={game} onReviews={onReviews} onPrices={onPrices} onClose={close} />}
    </>
  );
}

function GridHead({ select, low, sorting }: { select: boolean; low: boolean; sorting?: Sorting }) {
  const column = (sort: SortKey, title: string, className: string) => {
    const active = sorting?.sort === sort;
    const ascending = (SORTS[sort].first === "asc") !== sorting?.reversed;
    const Arrow = ascending ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={active ? (ascending ? "ascending" : "descending") : undefined} className={`px-2 font-semibold ${className}`}>
        {sorting ? (
          <button className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap hover:text-ink ${active ? "text-ink" : ""}`} onClick={() => sorting.onSort(sort)}>
            {title}
            {active && <Arrow size={14} aria-hidden />}
          </button>
        ) : (
          <span className="inline-flex min-h-11 items-center">{title}</span>
        )}
      </th>
    );
  };
  return (
    <thead className="bg-raised text-soft">
      <tr>
        {select && (
          <th scope="col">
            <span className="sr-only">Select</span>
          </th>
        )}
        {column("name", "Name", "text-left")}
        {column("reviews", "User reviews", "text-right max-md:hidden")}
        {column("released", "Released", "text-right max-xl:hidden")}
        {column("discount", "Discount", "text-right max-sm:hidden")}
        {column("price", "Price", "text-right")}
        {low && column("low", "Lowest", "text-right max-lg:hidden")}
        <th scope="col" className="max-sm:hidden">
          <span className="sr-only">Actions</span>
        </th>
      </tr>
    </thead>
  );
}
