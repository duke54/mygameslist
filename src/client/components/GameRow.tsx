import { memo } from "react";
import { MonitorDown, ShoppingCart, ThumbsUp, X } from "lucide-react";
import { formatDate } from "../lib/dates";
import type { Entry } from "../lib/games";
import { clientUrl, storeUrl } from "../lib/links";
import { Art } from "./ui";
import { PriceTag } from "./PriceTag";

interface Props {
  entry: Entry;
  tagNames: Record<number, string>;
  money: (amount: number) => string;
  /** Unix seconds of the chosen start date, or null when none is set. */
  since: number | null;
  selected?: boolean;
  onSelect?: (appid: number, selected: boolean) => void;
  onRemoveLabel?: (label: string, appid: number) => void;
  onRemove?: (appid: number) => void;
}

export const GameRow = memo(function GameRow({
  entry,
  tagNames,
  money,
  since,
  selected = false,
  onSelect,
  onRemoveLabel,
  onRemove,
}: Props) {
  const { appid, name, reviews } = entry;
  const tags = entry.tags.flatMap((id) => tagNames[id] ?? []).slice(0, 4);
  return (
    <li
      className={`row panel grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-3 transition-colors sm:grid-cols-[auto_minmax(0,1fr)_auto] ${selected ? "border-link bg-raised" : "hover:border-link/60"}`}
    >
      <div className="flex items-center gap-3 self-start sm:self-center">
        {onSelect && (
          <label className="-m-2 flex min-h-11 min-w-9 items-center justify-center">
            <input
              type="checkbox"
              checked={selected}
              onChange={(e) => onSelect(appid, e.target.checked)}
              aria-label={`Select ${name}`}
              className="size-5 accent-primary"
            />
          </label>
        )}
        <Art src={entry.header} name={name} className="aspect-[460/215] w-[116px] rounded-control sm:w-[196px]" />
      </div>

      <div className="min-w-0">
        <h3 className="font-body text-lg font-bold leading-snug">
          <a href={storeUrl(appid)} target="_blank" rel="noopener" className="hover:text-link hover:underline">
            {name}
          </a>
        </h3>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-soft">
          {entry.isDlc && <span>Downloadable content</span>}
          {reviews && (
            <span className="inline-flex items-center gap-1" title={reviews.label}>
              <ThumbsUp size={14} aria-hidden />
              {reviews.percent}% of {reviews.count.toLocaleString("en")} reviews
            </span>
          )}
          <span>
            {entry.released ? formatDate(entry.released) : entry.comingSoon ? (entry.releaseNote ?? "Coming soon") : ""}
          </span>
          {!entry.wishlist && <span className="text-good">No longer on the wishlist</span>}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5 max-sm:hidden">
          {entry.labels.map((label) => (
            <span key={label} className="chip border-primary bg-primary text-on-primary">
              {label}
              {onRemoveLabel && (
                <button
                  onClick={() => onRemoveLabel(label, appid)}
                  aria-label={`Remove tag ${label} from ${name}`}
                  className="-mr-1.5 rounded-full p-1 hover:bg-page/40"
                >
                  <X size={13} aria-hidden />
                </button>
              )}
            </span>
          ))}
          {tags.map((tag) => (
            <span key={tag} className="chip">
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div className="col-span-2 flex items-center justify-between gap-4 sm:col-span-1 sm:justify-end">
        <div className="text-right max-sm:text-left">
          <PriceTag game={entry} />
          {since !== null && entry.since && <Low entry={entry} money={money} since={since} />}
        </div>
        <div className="flex gap-1.5">
          <a href={storeUrl(appid)} target="_blank" rel="noopener" className="btn btn-icon" title="Store page" aria-label={`Open the store page for ${name}`}>
            <ShoppingCart size={18} aria-hidden />
          </a>
          <a href={clientUrl(appid)} className="btn btn-icon" title="Open in the Steam app" aria-label={`Open ${name} in the Steam app`}>
            <MonitorDown size={18} aria-hidden />
          </a>
          {onRemove && (
            <button className="btn btn-quiet btn-icon" onClick={() => onRemove(appid)} title="Remove from group" aria-label={`Remove ${name} from the group`}>
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </li>
  );
});

function Low({ entry, money, since }: { entry: Entry; money: Props["money"]; since: number }) {
  const { low, at, knownFrom } = entry.since!;
  const atLow = entry.price !== null && entry.price.final <= low;
  // Without records back to the chosen date, the low only covers the time that is known.
  const complete = knownFrom <= since;
  if (atLow) {
    return complete ? (
      <p className="mt-0.5 text-sm text-good">At its low</p>
    ) : (
      <p className="mt-0.5 text-sm text-soft">Lowest since {formatDate(knownFrom)}</p>
    );
  }
  return (
    <p className="mt-0.5 text-sm text-soft">
      Low {money(low)}, {formatDate(at)}
      {!complete && <span className="block">Known from {formatDate(knownFrom)}</span>}
    </p>
  );
}
