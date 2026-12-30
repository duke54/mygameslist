import { memo } from "react";
import { ChartLine } from "lucide-react";
import { Actions, Facts, Low, PriceButton, releaseText, Score, SelectBox, TagChips, type ItemProps } from "./GameParts";
import { RecommendedLine, RecommendedMark } from "./Recommended";
import { Art } from "./ui";

/* Sizes with an @ follow the width of the list, which depends on the columns beside it. */

const chosen = (selected: boolean) => (selected ? "border-link bg-raised" : "hover:border-link/60");
const HEADER = "aspect-[460/215]";

/** A name that opens the details window, for layouts too small to hold every button. */
function DetailsName({ entry, onDetails, className = "" }: Pick<ItemProps, "entry" | "onDetails"> & { className?: string }) {
  return (
    <h3 className="min-w-0 font-body">
      <button className={`block max-w-full truncate text-left font-semibold hover:text-link hover:underline touch:py-2 ${className}`} title={entry.name} onClick={() => onDetails(entry.appid)}>
        {entry.name}
      </button>
    </h3>
  );
}

/** Artwork of a card or tile. A click selects the game, or opens the details in lists without a selection. */
function ItemArt({ entry, onDetails, onSelect, src, className }: Pick<ItemProps, "entry" | "onDetails" | "onSelect"> & { src: string | null; className: string }) {
  if (onSelect) return <Art src={src} name={entry.name} className={`w-full ${className}`} />;
  return (
    <button className="block w-full" tabIndex={-1} aria-hidden onClick={() => onDetails(entry.appid)}>
      <Art src={src} name={entry.name} className={`w-full ${className}`} />
    </button>
  );
}

const CORNER = "absolute left-0 top-0 rounded-br-card bg-page/80";

export const RowItem = memo(function RowItem(props: ItemProps) {
  const { entry, compact, selected, onSelect } = props;
  if (compact) {
    return (
      <li data-game={entry.appid} className={`item panel flex items-center gap-3 py-1 pr-2 transition-colors [--item:54px] ${onSelect ? "" : "pl-2"} ${chosen(selected)}`}>
        <div className="flex shrink-0 items-center">
          <SelectBox {...props} />
          <div className="relative">
            <Art src={entry.header} name={entry.name} className={`${HEADER} w-[76px] rounded-control @lg:w-[92px]`} />
            {/* Phones have no room for this beside the price. */}
            <div className="absolute -bottom-1.5 -right-1 flex @lg:hidden">
              <RecommendedMark entry={entry} />
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 gap-x-4 @max-lg:flex-col @lg:items-center @lg:justify-between">
          <DetailsName {...props} />
          <div className="flex items-center gap-4 text-sm">
            <span className="text-soft @max-lg:hidden">
              <Score entry={entry} short />
            </span>
            <span className="@max-lg:hidden">
              <RecommendedMark entry={entry} />
            </span>
            <span className="@lg:hidden">
              <PriceButton {...props} short />
            </span>
            <span className="min-w-[164px] @max-lg:hidden">
              <PriceButton {...props} line />
            </span>
          </div>
        </div>
        <Actions {...props} small />
      </li>
    );
  }
  return (
    <li data-game={entry.appid} className={`item panel grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-3 transition-colors [--item:118px] @lg:grid-cols-[auto_minmax(0,1fr)_auto] ${chosen(selected)}`}>
      <div className="flex items-center gap-3 self-start @lg:self-center">
        <SelectBox {...props} className="-m-2" />
        <Art src={entry.header} name={entry.name} className={`${HEADER} w-[116px] rounded-control @lg:w-[140px] @4xl:w-[196px]`} />
      </div>
      <div className="min-w-0">
        <DetailsName {...props} className="text-lg font-bold" />
        <Facts entry={entry} />
        <TagChips {...props} className="mt-1.5 max-h-[62px] overflow-hidden touch:max-h-none" />
        <RecommendedLine {...props} className="mt-1.5 @max-lg:hidden" />
      </div>
      {/* On phones the note takes the whole width. */}
      <RecommendedLine {...props} className="col-span-2 @lg:hidden" />
      <div className="col-span-2 flex items-center justify-between gap-4 max-[359px]:flex-wrap max-[359px]:gap-y-2 @lg:col-span-1 @lg:justify-end @lg:@max-4xl:flex-col @lg:@max-4xl:items-end @lg:@max-4xl:gap-2">
        <div className="text-right @max-lg:text-left">
          <PriceButton {...props} />
          <Low {...props} />
        </div>
        <Actions {...props} />
      </div>
    </li>
  );
});

export const CardItem = memo(function CardItem(props: ItemProps) {
  const { entry, compact, selected } = props;
  return (
    <li data-game={entry.appid} className={`item panel relative flex flex-col overflow-hidden transition-colors ${compact ? "[--item:150px]" : "[--item:300px]"} ${chosen(selected)}`}>
      <ItemArt {...props} src={entry.header} className={HEADER} />
      <SelectBox {...props} className={CORNER} />
      {compact ? (
        <div className="grid gap-1 p-2.5">
          <DetailsName {...props} />
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
            <PriceButton {...props} short />
            <RecommendedMark entry={entry} />
            <span className="text-soft">
              <Score entry={entry} short />
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2 p-3">
          <DetailsName {...props} className="text-lg font-bold" />
          <Facts entry={entry} />
          <TagChips {...props} />
          <RecommendedLine {...props} />
          <div className="mt-auto pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PriceButton {...props} />
              <Actions {...props} />
            </div>
            <Low {...props} />
          </div>
        </div>
      )}
    </li>
  );
});

export const TileItem = memo(function TileItem(props: ItemProps) {
  const { entry, compact, selected } = props;
  return (
    <li data-game={entry.appid} className={`item panel relative overflow-hidden transition-colors ${compact ? "[--item:180px]" : "[--item:330px]"} ${chosen(selected)}`}>
      <ItemArt {...props} src={entry.capsule} className="aspect-[2/3]" />
      <SelectBox {...props} className={CORNER} />
      {compact ? (
        <>
          <div className="absolute inset-x-0 bottom-0 bg-page/85 px-1.5 py-1 text-center text-sm">
            <DetailsName {...props} className="text-center text-xs" />
            <PriceButton {...props} short plain />
          </div>
          {entry.recs.length > 0 && (
            <div className="pointer-events-none absolute right-1.5 top-1.5">
              <RecommendedMark entry={entry} />
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-1 p-2.5">
          <DetailsName {...props} />
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
            <PriceButton {...props} short />
            <RecommendedMark entry={entry} />
            <span className="text-soft">
              <Score entry={entry} short />
            </span>
          </div>
        </div>
      )}
    </li>
  );
});

export const ChipItem = memo(function ChipItem(props: ItemProps) {
  const { entry, compact, selected, onSelect } = props;
  return (
    <li data-game={entry.appid} className={`flex max-w-full items-center rounded-full border border-line bg-panel pr-3 text-sm transition-colors ${onSelect ? "" : "pl-3"} ${chosen(selected)}`}>
      <SelectBox {...props} className={compact ? "min-h-9! touch:min-h-11!" : ""} />
      {!compact && <Art src={entry.header} name="" className={`mr-2.5 ${HEADER} w-16 shrink-0 rounded-control`} />}
      <DetailsName {...props} className={compact ? "min-h-9 touch:min-h-11" : "min-h-11"} />
      <span className="ml-2.5 flex shrink-0 items-center gap-2.5">
        <RecommendedMark entry={entry} />
        <PriceButton {...props} short />
      </span>
    </li>
  );
});

/** The price alone, because the discount has its own column. */
function PriceText({ entry, onPrices }: Pick<ItemProps, "entry" | "onPrices">) {
  return (
    <button className="inline-flex items-center gap-1.5 hover:text-link touch:min-h-11" onClick={() => onPrices!(entry.appid)} title="Price history and other shops">
      {entry.price!.text}
      <ChartLine size={14} className="text-soft" aria-hidden />
      <span className="sr-only">, price history of {entry.name} and prices in other shops</span>
    </button>
  );
}

/** One line of the grid. Its columns match those named in GameList. */
export const GridItem = memo(function GridItem(props: ItemProps) {
  const { entry, compact, selected, onSelect, period } = props;
  const cell = compact ? "px-2 py-0.5" : "px-2 py-2";
  return (
    <tr data-game={entry.appid} className={`border-t border-line ${selected ? "bg-raised" : "hover:bg-raised/50"}`}>
      {onSelect && (
        <td className="w-11">
          <SelectBox {...props} className={compact ? "min-h-9! touch:min-h-11!" : ""} />
        </td>
      )}
      <td className={`${cell} w-full max-w-0`}>
        <div className="flex items-center gap-3">
          {!compact && <Art src={entry.header} name="" className={`${HEADER} w-[92px] shrink-0 rounded-control @max-xl:hidden`} />}
          <div className="min-w-0 flex-1">
            <DetailsName {...props} />
            {!compact && (
              <>
                <RecommendedLine {...props} className="mt-1 @max-lg:[&>.chip]:hidden" />
                <TagChips {...props} limit={2} className="mt-1 @max-lg:hidden" />
                <span className="text-soft @xl:hidden">
                  <Score entry={entry} />
                </span>
              </>
            )}
          </div>
          {compact && <RecommendedMark entry={entry} />}
        </div>
      </td>
      <td className={`${cell} whitespace-nowrap text-right @max-xl:hidden`}>
        <Score entry={entry} short={compact} />
      </td>
      <td className={`${cell} whitespace-nowrap text-right text-soft @max-5xl:hidden`}>{releaseText(entry)}</td>
      <td className={`${cell} text-right @max-lg:hidden`}>{entry.price && entry.price.discount > 0 && <span className="discount">-{entry.price.discount}%</span>}</td>
      <td className={`${cell} whitespace-nowrap text-right font-bold`}>
        {/* Phones have no discount column, so the full size shows the discount here. */}
        {!compact && (
          <span className="@lg:hidden">
            <PriceButton {...props} short />
          </span>
        )}
        <span className={compact ? "" : "@max-lg:hidden"}>
          {entry.price && props.onPrices ? <PriceText {...props} /> : entry.price?.text ?? <span className="font-medium text-soft">{entry.isFree ? "Free" : "None"}</span>}
        </span>
      </td>
      {period !== null && <td className={`${cell} whitespace-nowrap text-right text-soft @max-3xl:hidden`}>{entry.lows?.[period] && props.money(entry.lows[period].low)}</td>}
      <td className={`${cell} @max-3xl:hidden`}>
        <Actions {...props} small={compact} />
      </td>
    </tr>
  );
});
