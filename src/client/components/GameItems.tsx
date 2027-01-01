import { memo, type CSSProperties } from "react";
import { ChartLine, Inbox } from "lucide-react";
import { Actions, Facts, Intention, Low, PriceButton, releaseText, Score, SelectBox, TagChips, type ItemProps } from "./GameParts";
import { RecommendedLine, RecommendedMark } from "./Recommended";
import { Art, plural } from "./ui";
import { discountStep } from "../lib/games";
import { Discount } from "./PriceTag";

/* Sizes with an @ follow the width of the list, which depends on the columns beside it. */

const chosen = (selected: boolean) => (selected ? "border-link bg-chosen" : "hover:border-link/60");
const HEADER = "aspect-[460/215]";

/** A name that opens the details window, for layouts too small to hold every button. */
function DetailsName({ entry, onDetails, className = "" }: Pick<ItemProps, "entry" | "onDetails"> & { className?: string }) {
  return (
    <h3 className="flex min-w-0 items-center gap-1.5 font-body">
      <button className={`block min-w-0 truncate text-left font-semibold hover:text-link hover:underline touch:py-2 ${className}`} title={entry.name} onClick={() => onDetails(entry.appid)}>
        {entry.name}
      </button>
      {entry.collected && (
        <span className="shrink-0 text-link" title="Also in the Collection">
          <Inbox size={15} aria-hidden />
          <span className="sr-only">Also in the Collection</span>
        </span>
      )}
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

const CORNER = "absolute left-0 top-0 rounded-br-card bg-raised/90";

export const RowItem = memo(function RowItem(props: ItemProps) {
  const { entry, compact, selected, onSelect } = props;
  if (compact) {
    return (
      <li data-game={entry.appid} className={`item flex min-h-[66px] items-center gap-3 border-b border-faint py-1 pr-3 [--item:66px] lg:min-h-[52px] lg:pr-4 lg:[--item:52px] ${onSelect ? "" : "pl-3 lg:pl-4"} ${selected ? "bg-chosen" : "hover:bg-panel"}`}>
        <div className="flex shrink-0 items-center">
          <SelectBox {...props} />
          <div className="relative">
            <Art src={entry.header} name={entry.name} className={`${HEADER} w-[92px] rounded-control`} />
            {/* Phones have no room for this beside the price. */}
            <div className="absolute -right-1 -bottom-1.5 flex @lg:hidden">
              <RecommendedMark entry={entry} />
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 gap-x-4 @max-lg:flex-col @lg:items-center @lg:justify-between">
          <DetailsName {...props} />
          <div className="flex min-w-0 items-center gap-4 text-sm @max-lg:justify-between @max-lg:gap-2">
            <Intention {...props} className="@max-lg:order-1" />
            <span className="text-soft @max-xl:hidden">
              <Score entry={entry} short />
            </span>
            <span className="@max-lg:hidden">
              <RecommendedMark entry={entry} />
            </span>
            <span className="shrink-0 @lg:hidden">
              <PriceButton {...props} short plain />
            </span>
            <span className="min-w-[164px] @max-lg:hidden">
              <PriceButton {...props} line />
            </span>
          </div>
        </div>
        <span className="@max-lg:hidden">
          <Actions {...props} small />
        </span>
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
        <Intention {...props} className="mt-2" />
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
          <Intention {...props} className="self-start" />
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

/** A cover, as on a shelf: the discount and the price lie on the picture, and the name stands below it. */
export const TileItem = memo(function TileItem(props: ItemProps) {
  const { entry, compact, selected, onPrices } = props;
  const { price } = entry;
  const step = discountStep(price?.discount ?? 0);
  return (
    <li data-game={entry.appid} className={`item relative ${compact ? "[--item:176px]" : "[--item:272px]"}`}>
      <div className={`relative overflow-hidden rounded-card bg-faint ${selected ? "outline-3 outline-offset-2 outline-link" : "hover:outline-2 hover:outline-offset-1 hover:outline-link/50"}`}>
        <div className="cover rounded-card" style={{ "--rarity": `var(--color-on-step-${step})` } as CSSProperties}>
          <ItemArt {...props} src={entry.capsule} className="aspect-[2/3]" />
        </div>
        {price && price.discount > 0 && <Discount percent={price.discount} className={`pointer-events-none absolute top-1.5 left-1.5 shadow-sm ${compact ? "text-xs" : "text-sm"}`} />}
        <SelectBox {...props} className={`absolute top-0 right-0 min-h-9! min-w-9! touch:min-h-11! touch:min-w-11! ${selected ? "" : "opacity-85"}`} />
        <button className={`absolute right-1.5 bottom-1.5 rounded-[calc(var(--radius-control)*0.8)] bg-raised px-2 py-0.5 font-bold text-ink shadow-sm enabled:hover:text-link touch:min-h-9 ${compact ? "text-xs" : "text-sm"}`} disabled={!onPrices || !price} onClick={() => onPrices?.(entry.appid)}>
          {price?.text ?? (entry.isFree ? "Free" : entry.comingSoon ? "Not out" : "No price")}
          {onPrices && price && <span className="sr-only">, price history of {entry.name}</span>}
        </button>
        {entry.recs.length > 0 && (
          <div className="pointer-events-none absolute bottom-1.5 left-1.5">
            <RecommendedMark entry={entry} />
          </div>
        )}
      </div>
      <DetailsName {...props} className={compact ? "mt-1 text-xs" : "mt-1.5 text-sm"} />
      {!compact && <Intention {...props} className="mt-1 text-xs!" />}
    </li>
  );
});

export const ChipItem = memo(function ChipItem(props: ItemProps) {
  const { entry, compact, selected, onSelect } = props;
  return (
    <li data-game={entry.appid} className={`flex max-w-full items-center rounded-full border border-line bg-raised pr-3 text-sm transition-colors ${onSelect ? "" : "pl-3"} ${chosen(selected)}`}>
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

/** One line of the list. Its columns match those named in GameList. */
export const GridItem = memo(function GridItem(props: ItemProps) {
  const { entry, compact, selected, onSelect, onIntend, period } = props;
  const { price } = entry;
  const cell = compact ? "px-2 py-0.5" : "px-2 py-2";
  const low = period && entry.lows?.[period];
  return (
    <tr data-game={entry.appid} className={`border-b border-faint ${selected ? "bg-chosen" : "hover:bg-panel"}`}>
      {onSelect && (
        <td className="w-11 lg:pl-1.5">
          <SelectBox {...props} />
        </td>
      )}
      <td className={`${cell} w-full max-w-0`}>
        <div className="flex items-center gap-3">
          <Art src={entry.header} name="" className={`${HEADER} w-[92px] shrink-0 rounded-control @max-lg:hidden`} />
          <div className="min-w-0 flex-1">
            <DetailsName {...props} className="text-base" />
            {!compact && (
              <>
                <RecommendedLine {...props} className="mt-1 @max-lg:[&>.chip]:hidden" />
                <TagChips {...props} limit={3} className="mt-1 @max-lg:hidden" />
                <span className="text-soft @xl:hidden">
                  <Score entry={entry} />
                </span>
              </>
            )}
          </div>
          {compact && <RecommendedMark entry={entry} />}
        </div>
      </td>
      {onIntend && (
        <td className={`${cell} max-w-[190px] min-w-[132px] @max-lg:hidden`}>
          <Intention {...props} />
        </td>
      )}
      {onIntend && (
        <td className={`${cell} max-w-[180px] @max-[1180px]:hidden`}>
          <span className="flex gap-1 overflow-hidden">
            {entry.labels.slice(0, 2).map((label) => (
              <span key={label} className="truncate rounded-control border border-line px-1.5 py-0.5 text-soft" title={label}>
                {label}
              </span>
            ))}
            {entry.labels.length > 2 && <span className="py-0.5 text-soft">+{entry.labels.length - 2}</span>}
          </span>
        </td>
      )}
      <td className={`${cell} text-right whitespace-nowrap @max-xl:hidden`} title={entry.reviews ? `${entry.reviews.label}, ${plural(entry.reviews.count, "review")}` : undefined}>
        {compact ? entry.reviews && `${entry.reviews.percent}%` : <Score entry={entry} />}
      </td>
      <td className={`${cell} text-right whitespace-nowrap text-soft @max-[1300px]:hidden`}>{releaseText(entry)}</td>
      <td className={`${cell} text-right @max-lg:hidden`}>{price && price.discount > 0 && <Discount percent={price.discount} />}</td>
      <td className={`${cell} text-right whitespace-nowrap text-soft @max-[840px]:hidden`}>{price && price.discount > 0 && <s>{price.regularText}</s>}</td>
      <td className={`${cell} text-right leading-tight whitespace-nowrap max-lg:pr-3`}>
        {/* Phones have no discount column, so the full size shows the discount here. */}
        {!compact && (
          <span className="@lg:hidden">
            <PriceButton {...props} short />
          </span>
        )}
        <span className={`text-base font-bold ${compact ? "" : "@max-lg:hidden"}`}>
          {price && props.onPrices ? <PriceText {...props} /> : price?.text ?? <span className="text-sm font-medium text-soft">{entry.isFree ? "Free" : "None"}</span>}
        </span>
        {price && low && price.final <= low.low && <span className="block text-xs font-semibold text-good">lowest</span>}
      </td>
      {period !== null && <td className={`${cell} text-right whitespace-nowrap text-soft @max-[1240px]:hidden`}>{low && props.money(low.low)}</td>}
      <td className={`${cell} lg:pr-4 @max-[1040px]:hidden`}>
        <Actions {...props} small={compact} />
      </td>
    </tr>
  );
});
