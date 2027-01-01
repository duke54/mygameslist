import { ChartLine, MessageSquareText, MonitorDown, Send, ExternalLink, ThumbsUp, X } from "lucide-react";
import type { Area, Period, Reply } from "../../shared/types";
import { formatDate, formatExpected, YEAR } from "../lib/dates";
import type { Entry } from "../lib/games";
import { clientUrl, reviewsUrl, storeUrl } from "../lib/links";
import type { Placed } from "../lib/intentions";
import type { Intend } from "../lib/useIntend";
import { IntentionPicker } from "./Intentions";
import { PriceTag, ShortPrice } from "./PriceTag";
import { plural } from "./ui";

/** What every layout receives for one game. */
export interface ItemProps {
  entry: Entry;
  compact: boolean;
  tagNames: Record<number, string>;
  money: (amount: number) => string;
  /** The time that lowest prices are shown for, or null where they are not shown. */
  period: Period | null;
  selected: boolean;
  onSelect?: (appid: number, selected: boolean) => void;
  onRemoveLabel?: (label: string, appid: number) => void;
  onRemove?: (appid: number) => void;
  /** What `onRemove` takes the game out of. */
  removeFrom?: string;
  /** Opens the written reviews. Without it, the reviews link to Steam. */
  onReviews?: (appid: number) => void;
  /** Opens the price history and the comparison with other shops. Without it, prices are plain text. */
  onPrices?: (appid: number) => void;
  /** Opens the window that recommends the game to friends. */
  onRecommend?: (appid: number) => void;
  /** Answers the friends who recommended the game. */
  onReply?: (appid: number, reply: Reply | null) => void;
  /** The intentions to choose from, and what gives the game one. Lists of other people have neither. */
  areas?: Area[];
  onIntend?: Intend;
  /** What the intention of the game needs, such as a price or an answer. */
  plan?: Placed | undefined;
  /** Opens the plan for a game with an intention. */
  onPlan?: (appid: number) => void;
  /** Opens a window with everything known about the game. */
  onDetails: (appid: number) => void;
}

export function SelectBox({ entry, selected, onSelect, className = "" }: Pick<ItemProps, "entry" | "selected" | "onSelect"> & { className?: string }) {
  if (!onSelect) return null;
  return (
    <label className={`flex min-h-11 min-w-11 cursor-pointer items-center justify-center ${className}`}>
      <input
        type="checkbox"
        checked={selected}
        onChange={(e) => onSelect(entry.appid, e.target.checked)}
        aria-label={`Select ${entry.name}`}
        className="size-5 accent-primary"
      />
    </label>
  );
}

/** The intention for the game, in lists that belong to the person. */
export function Intention({ entry, areas, onIntend, plan, onPlan, className = "" }: Pick<ItemProps, "entry" | "areas" | "onIntend" | "plan" | "onPlan"> & { className?: string }) {
  if (!areas || !onIntend) return null;
  const picker = <IntentionPicker entry={entry} areas={areas} onIntend={onIntend} className={plan?.text ? "" : className} />;
  if (!plan?.text) return picker;
  return (
    <span className={`flex max-w-full min-w-0 flex-col items-start ${className}`}>
      {picker}
      <button data-still className={`max-w-full truncate px-0.5 text-left text-xs leading-5 hover:underline touch:min-h-9 ${plan.ready ? "font-semibold text-good" : "text-soft"}`} title={`${plan.text}. Opens the plan for this game.`} onClick={() => onPlan?.(entry.appid)}>
        {plan.text}
      </button>
    </span>
  );
}

/** Shortens large counts, such as 912K, so that they fit on a phone. */
const COUNT = new Intl.NumberFormat("en", { notation: "compact" });

export function Score({ entry, short = false }: { entry: Entry; short?: boolean }) {
  const { reviews } = entry;
  if (!reviews) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${short ? "whitespace-nowrap" : ""}`} title={`${reviews.label}, ${plural(reviews.count, "review")}`}>
      <ThumbsUp size={14} aria-hidden />
      {reviews.percent}%{!short && ` of ${COUNT.format(reviews.count)} ${reviews.count === 1 ? "review" : "reviews"}`}
    </span>
  );
}

export function releaseText(entry: Entry): string {
  if (entry.released) return formatDate(entry.released);
  if (!entry.comingSoon) return "";
  return entry.expected ? formatExpected(entry.expected) : (entry.releaseNote ?? "Coming soon");
}

export function Facts({ entry }: { entry: Entry }) {
  return (
    <p className="flex flex-wrap gap-x-3 text-sm text-soft">
      {entry.isDlc && <span>Downloadable content</span>}
      <Score entry={entry} />
      <span>{releaseText(entry)}</span>
      {!entry.wishlist && (entry.recs.length ? <span>Not on the wishlist</span> : <span className="text-good">No longer on the wishlist</span>)}
    </p>
  );
}

/** Custom tags first, then Steam's tags. On phones Steam's tags are left out unless `all` is set. */
export function TagChips({ entry, tagNames, onRemoveLabel, limit = 4, all = false, className = "" }: Pick<ItemProps, "entry" | "tagNames" | "onRemoveLabel"> & { limit?: number; all?: boolean; className?: string }) {
  const tags = entry.tags.flatMap((id) => tagNames[id] ?? []).slice(0, limit);
  if (entry.labels.length + tags.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${entry.labels.length || all ? "" : "@max-lg:hidden"} ${className}`}>
      {entry.labels.map((label) => (
        <span key={label} className="chip max-w-full border-primary bg-primary text-on-primary" title={label}>
          <span className="truncate">{label}</span>
          {onRemoveLabel && (
            <button
              onClick={() => onRemoveLabel(label, entry.appid)}
              aria-label={`Remove tag ${label} from ${entry.name}`}
              className="-mr-1.5 shrink-0 rounded-full p-1 hover:bg-page/40 touch:-my-1 touch:p-2.5"
            >
              <X size={13} aria-hidden />
            </button>
          )}
        </span>
      ))}
      {tags.map((tag) => (
        <span key={tag} className={`chip ${all ? "" : "@max-lg:hidden"}`}>
          {tag}
        </span>
      ))}
    </div>
  );
}

/** The price, which opens its history. */
export function PriceButton({ entry, onPrices, short = false, line, plain = false }: Pick<ItemProps, "entry" | "onPrices"> & { short?: boolean; line?: boolean; /** Leaves out the chart icon, for the narrowest layout. */ plain?: boolean }) {
  const tag = short ? <ShortPrice game={entry} /> : <PriceTag game={entry} line={line} />;
  if (!onPrices || !entry.price) return tag;
  return (
    <button className="group/price inline-flex items-center gap-1.5 rounded-control hover:text-link touch:min-h-11" onClick={() => onPrices(entry.appid)} title="Price history and other shops">
      {tag}
      {!plain && <ChartLine size={short ? 14 : 16} className="shrink-0 text-soft group-hover/price:text-link max-[379px]:hidden" aria-hidden />}
      <span className="sr-only">, price history of {entry.name} and prices in other shops</span>
    </button>
  );
}

/** Buttons for one game. `words` shows their names beside the icons. */
export function Actions({ entry, onReviews, onPrices, onRecommend, onRemove, removeFrom = "the folder", small = false, words = false }: Pick<ItemProps, "entry" | "onReviews" | "onPrices" | "onRecommend" | "onRemove" | "removeFrom"> & { small?: boolean; words?: boolean }) {
  const { appid, name } = entry;
  const button = words ? "btn w-full" : `btn btn-icon ${small ? "btn-small" : ""}`;
  /** On phones a compact row in a group has room for two buttons beside the price. The game's window has the reviews as well. */
  const reviews = `${button} ${small && onRemove ? "@max-lg:hidden" : ""}`;
  const text = (label: string) => words && <span>{label}</span>;
  return (
    <div data-still className={words ? "grid gap-2 sm:grid-cols-2" : "flex shrink-0 gap-1.5"}>
      {/* In lists the price itself opens this. */}
      {words && onPrices && (
        <button className={button} onClick={() => onPrices(appid)}>
          <ChartLine size={18} aria-hidden />
          Price history
        </button>
      )}
      {entry.reviews &&
        (onReviews ? (
          <button className={reviews} onClick={() => onReviews(appid)} title="Read user reviews" aria-label={`Read user reviews of ${name}`}>
            <MessageSquareText size={18} aria-hidden />
            {text("User reviews")}
          </button>
        ) : (
          <a href={reviewsUrl(appid)} target="_blank" rel="noopener" className={reviews} title="User reviews on Steam" aria-label={`Open the user reviews of ${name} on Steam`}>
            <MessageSquareText size={18} aria-hidden />
            {text("User reviews")}
          </a>
        ))}
      <a href={storeUrl(appid)} target="_blank" rel="noopener" className={`${button} ${words ? "btn-primary" : ""}`} title="Store page" aria-label={`Open the store page for ${name}`}>
        <ExternalLink size={18} aria-hidden />
        {text("Store page")}
      </a>
      <a href={clientUrl(appid)} className={`${button} touch:hidden`} title="Open in the Steam app" aria-label={`Open ${name} in the Steam app`}>
        <MonitorDown size={18} aria-hidden />
        {text("Steam app")}
      </a>
      {/* The smallest buttons leave no room for this one, which the details window has as well. */}
      {onRecommend && !small && (
        <button className={button} onClick={() => onRecommend(appid)} title="Recommend to friends" aria-label={`Recommend ${name} to friends`}>
          <Send size={18} aria-hidden />
          {text("Recommend")}
        </button>
      )}
      {onRemove && (
        <button className={`${button} ${words ? "" : "btn-quiet"}`} onClick={() => onRemove(appid)} title={`Take out of ${removeFrom}`} aria-label={`Take ${name} out of ${removeFrom}`}>
          <X size={18} aria-hidden />
          {text(`Take out of ${removeFrom}`)}
        </button>
      )}
    </div>
  );
}

export function Low({ entry, money, period }: Pick<ItemProps, "entry" | "money" | "period">) {
  const found = period && entry.lows?.[period];
  if (!found) return null;
  const { knownFrom } = entry.lows!;
  const { low, at } = found;
  const atLow = entry.price !== null && entry.price.final <= low;
  if (period === "sale") {
    return atLow ? <p className="text-sm text-good">No more than in the last sale</p> : <p className="text-sm text-soft">Last sale {money(low)}, {formatDate(at)}</p>;
  }
  // Without records for the whole year, the low only covers the time that is known.
  const complete = period === "year" && knownFrom <= Date.now() / 1000 - YEAR;
  if (atLow) return <p className={`text-sm ${complete ? "text-good" : "text-soft"}`}>Lowest {complete ? "in a year" : `since ${formatDate(knownFrom)}`}</p>;
  return (
    <p className="text-sm text-soft">
      Low {money(low)}, {formatDate(at)}
      {!complete && <span className="block">Known from {formatDate(knownFrom)}</span>}
    </p>
  );
}
