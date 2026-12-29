import { useEffect, useState } from "react";
import { ExternalLink, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Review, ReviewKind, ReviewOrder } from "../../shared/types";
import { api, explain } from "../lib/api";
import { formatDate } from "../lib/dates";
import type { Entry } from "../lib/games";
import { reviewsUrl } from "../lib/links";
import { hours, reviewParts } from "../lib/reviews";
import { Dialog, plural } from "./ui";

const ORDERS: Record<ReviewOrder, string> = { helpful: "Most helpful", newest: "Newest", funny: "Funniest" };
const KINDS: Record<ReviewKind, string> = { all: "All reviews", positive: "Positive only", negative: "Negative only" };

/** Reviews longer than this are shortened until the reader asks for the rest. */
const LONG = { letters: 500, lines: 8 };

export function ReviewsDialog({ game, onClose }: { game: Entry; onClose: () => void }) {
  const [order, setOrder] = useState<ReviewOrder>("helpful");
  const [kind, setKind] = useState<ReviewKind>("all");
  return (
    <Dialog title={game.name} onClose={onClose} wide>
      {game.reviews && (
        <>
          <p>
            <strong>{game.reviews.label}</strong>
            <span className="text-soft">
              , {game.reviews.percent}% of {plural(game.reviews.count, "review")}
            </span>
          </p>
          <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-deal">
            <div className="h-full border-r-2 border-panel bg-good" style={{ width: `${game.reviews.percent}%` }} />
          </div>
        </>
      )}
      <div className="mt-4 grid gap-3 min-[360px]:grid-cols-2">
        <Choice id="review-order" label="Sort reviews by" value={order} options={ORDERS} onChange={setOrder} />
        <Choice id="review-kind" label="Show" value={kind} options={KINDS} onChange={setKind} />
      </div>
      <ReviewList key={`${order} ${kind}`} appid={game.appid} order={order} kind={kind} />
      <a href={reviewsUrl(game.appid)} target="_blank" rel="noopener" className="btn btn-quiet mt-2 w-full">
        <ExternalLink size={18} aria-hidden />
        All reviews on Steam
      </a>
    </Dialog>
  );
}

function ReviewList({ appid, order, kind }: { appid: number; order: ReviewOrder; kind: ReviewKind }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  /** The page being loaded, or null when none is. */
  const [loading, setLoading] = useState<string | null>("*");
  const [next, setNext] = useState<string | null>("*");
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (loading === null) return;
    let ignore = false;
    api.reviews(appid, order, kind, loading).then(
      (page) => {
        if (ignore) return;
        // Reviews can move between pages while someone reads, so repeats are dropped.
        setReviews((list) => [...list, ...page.reviews.filter((r) => !list.some((x) => x.id === r.id))]);
        setNext(page.next);
        setLoading(null);
      },
      (reason: unknown) => {
        if (ignore) return;
        setError(reason);
        setLoading(null);
      },
    );
    return () => {
      ignore = true;
    };
  }, [appid, order, kind, loading]);

  const load = () => {
    setError(null);
    setLoading(next);
  };

  return (
    <div className="mt-4" aria-busy={loading !== null}>
      <ul>
        {reviews.map((review) => (
          <ReviewItem key={review.id} review={review} />
        ))}
      </ul>
      <p role="status" className="py-3 text-center text-soft empty:hidden">
        {loading !== null && "Loading reviews\u2026"}
        {loading === null && !error && reviews.length === 0 && "No written reviews in English were found."}
        {error !== null && explain(error)}
      </p>
      {loading === null && next !== null && (
        <button className="btn w-full" onClick={load}>
          {error ? "Try again" : "Show more reviews"}
        </button>
      )}
    </div>
  );
}

function ReviewItem({ review }: { review: Review }) {
  const parts = reviewParts(review.text);
  const long = review.text.length > LONG.letters || review.text.split("\n").length > LONG.lines;
  const [open, setOpen] = useState(!long);
  const Thumb = review.positive ? ThumbsUp : ThumbsDown;
  const notes = [
    review.helpful > 0 && `${plural(review.helpful, "person", "people")} found this helpful`,
    review.funny > 0 && `${plural(review.funny, "person", "people")} found this funny`,
    review.receivedFree && "Game received for free",
    review.earlyAccess && "Written during early access",
  ].filter(Boolean);
  return (
    <li className="border-t border-line py-4">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className={`inline-flex items-center gap-1.5 font-semibold ${review.positive ? "text-good" : "text-negative"}`}>
          <Thumb size={18} aria-hidden />
          {review.positive ? "Recommended" : "Not recommended"}
        </span>
        <span className="text-sm text-soft">
          {hours(review.minutes)} played, {formatDate(review.created)}
        </span>
      </p>
      <p className={`mt-2 whitespace-pre-line [overflow-wrap:anywhere] ${open ? "" : "line-clamp-6"}`}>
        {parts.map((part, i) => (part.spoiler ? <Spoiler key={i} text={part.text} /> : part.text))}
      </p>
      {long && (
        <button className="btn btn-quiet -ml-4 text-link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show the whole review"}
        </button>
      )}
      {notes.length > 0 && <p className="mt-2 text-sm text-soft">{notes.join(". ")}.</p>}
    </li>
  );
}

function Spoiler({ text }: { text: string }) {
  const [shown, setShown] = useState(false);
  return shown ? (
    <span className="rounded bg-raised px-1">{text}</span>
  ) : (
    <button className="rounded border border-line bg-raised px-2 py-1 text-sm text-link" onClick={() => setShown(true)}>
      Show spoiler
    </button>
  );
}

function Choice<T extends string>(props: { id: string; label: string; value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  return (
    <div>
      <label className="label" htmlFor={props.id}>
        {props.label}
      </label>
      <select id={props.id} className="field" value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {(Object.entries(props.options) as [T, string][]).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
