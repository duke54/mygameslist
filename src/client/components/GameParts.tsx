import { MessageSquareText, MonitorDown, Send, ShoppingCart, ThumbsUp, X } from "lucide-react";
import type { Reply } from "../../shared/types";
import { formatDate } from "../lib/dates";
import type { Entry } from "../lib/games";
import { clientUrl, reviewsUrl, storeUrl } from "../lib/links";
import { plural } from "./ui";

/** What every layout receives for one game. */
export interface ItemProps {
  entry: Entry;
  compact: boolean;
  tagNames: Record<number, string>;
  money: (amount: number) => string;
  /** Unix seconds of the chosen start date, or null when none is set. */
  since: number | null;
  selected: boolean;
  onSelect?: (appid: number, selected: boolean) => void;
  onRemoveLabel?: (label: string, appid: number) => void;
  onRemove?: (appid: number) => void;
  /** Opens the written reviews. Without it, the reviews link to Steam. */
  onReviews?: (appid: number) => void;
  /** Opens the window that recommends the game to friends. */
  onRecommend?: (appid: number) => void;
  /** Answers the friends who recommended the game. */
  onReply?: (appid: number, reply: Reply | null) => void;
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

export function StoreName({ entry, className = "" }: { entry: Entry; className?: string }) {
  return (
    <h3 className={`font-body font-bold leading-snug ${className}`}>
      <a href={storeUrl(entry.appid)} target="_blank" rel="noopener" className="hover:text-link hover:underline">
        {entry.name}
      </a>
    </h3>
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
  return entry.comingSoon ? (entry.releaseNote ?? "Coming soon") : "";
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
    <div className={`flex flex-wrap gap-1.5 ${entry.labels.length || all ? "" : "max-sm:hidden"} ${className}`}>
      {entry.labels.map((label) => (
        <span key={label} className="chip border-primary bg-primary text-on-primary">
          {label}
          {onRemoveLabel && (
            <button
              onClick={() => onRemoveLabel(label, entry.appid)}
              aria-label={`Remove tag ${label} from ${entry.name}`}
              className="-mr-1.5 rounded-full p-1 hover:bg-page/40 touch:-my-1 touch:p-2.5"
            >
              <X size={13} aria-hidden />
            </button>
          )}
        </span>
      ))}
      {tags.map((tag) => (
        <span key={tag} className={`chip ${all ? "" : "max-sm:hidden"}`}>
          {tag}
        </span>
      ))}
    </div>
  );
}

/** Buttons for one game. `words` shows their names beside the icons. */
export function Actions({ entry, onReviews, onRecommend, onRemove, small = false, words = false }: Pick<ItemProps, "entry" | "onReviews" | "onRecommend" | "onRemove"> & { small?: boolean; words?: boolean }) {
  const { appid, name } = entry;
  const button = words ? "btn w-full" : `btn btn-icon ${small ? "btn-small" : ""}`;
  const text = (label: string) => words && <span>{label}</span>;
  return (
    <div className={words ? "grid gap-2 sm:grid-cols-2" : "flex shrink-0 gap-1.5"}>
      {entry.reviews &&
        (onReviews ? (
          <button className={button} onClick={() => onReviews(appid)} title="Read user reviews" aria-label={`Read user reviews of ${name}`}>
            <MessageSquareText size={18} aria-hidden />
            {text("User reviews")}
          </button>
        ) : (
          <a href={reviewsUrl(appid)} target="_blank" rel="noopener" className={button} title="User reviews on Steam" aria-label={`Open the user reviews of ${name} on Steam`}>
            <MessageSquareText size={18} aria-hidden />
            {text("User reviews")}
          </a>
        ))}
      <a href={storeUrl(appid)} target="_blank" rel="noopener" className={`${button} ${words ? "btn-primary" : ""}`} title="Store page" aria-label={`Open the store page for ${name}`}>
        <ShoppingCart size={18} aria-hidden />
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
        <button className={`${button} ${words ? "" : "btn-quiet"}`} onClick={() => onRemove(appid)} title="Remove from group" aria-label={`Remove ${name} from the group`}>
          <X size={18} aria-hidden />
          {text("Remove from group")}
        </button>
      )}
    </div>
  );
}

export function Low({ entry, money, since }: Pick<ItemProps, "entry" | "money" | "since">) {
  if (since === null || !entry.since) return null;
  const { low, at, knownFrom } = entry.since;
  const atLow = entry.price !== null && entry.price.final <= low;
  // Without records back to the chosen date, the low only covers the time that is known.
  const complete = knownFrom <= since;
  if (atLow) {
    return complete ? (
      <p className="text-sm text-good">At its low</p>
    ) : (
      <p className="text-sm text-soft">Lowest since {formatDate(knownFrom)}</p>
    );
  }
  return (
    <p className="text-sm text-soft">
      Low {money(low)}, {formatDate(at)}
      {!complete && <span className="block">Known from {formatDate(knownFrom)}</span>}
    </p>
  );
}
