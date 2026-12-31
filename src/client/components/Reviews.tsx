import { useEffect, useRef, useState } from "react";
import { ExternalLink, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { REVIEW_LANGUAGES, type Review, type ReviewFilter, type ReviewLanguage, type ReviewOrder, type ReviewPage } from "../../shared/types";
import { api, explain } from "../lib/api";
import { formatDate } from "../lib/dates";
import type { Entry } from "../lib/games";
import { DISPLAY_NAMES, languageChoice, loadKept, saveKept, usedFilters, type Kept } from "../lib/reviewChoices";
import { hours, reviewParts } from "../lib/reviews";
import { ReviewBar } from "./ReviewBar";
import { Spoiler } from "./RichText";
import { plural } from "./ui";

/** Reviews longer than this are shortened until the reader asks for the rest. */
const LONG = { letters: 700, lines: 10 };
const LONG_NARROW = { letters: 220, lines: 5 };

/** What players write about a game, laid out as on Steam. Loads when the reader comes near. */
export function Reviews({ game, ready, onSteam }: { game: Entry; /** What stands above has its place, so that "near" means something. */ ready: boolean; onSteam: () => void }) {
  const [kept, setKept] = useState<Kept>(loadKept);
  const [near, setNear] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { display, filter } = kept;

  useEffect(() => {
    if (!ready || near || !root.current) return;
    const watch = new IntersectionObserver(([seen]) => seen?.isIntersecting && setNear(true), { root: root.current.closest("[role=tabpanel]"), rootMargin: "300px" });
    watch.observe(root.current);
    return () => watch.disconnect();
  }, [ready, near]);

  // The play time slider reports a moment later, when another filter may have changed as well.
  const latest = useRef(kept);
  latest.current = kept;
  const change = (part: Partial<ReviewFilter>, show?: Kept["display"]) => {
    const next = { display: show ?? latest.current.display, filter: { ...latest.current.filter, ...part } };
    latest.current = next;
    saveKept(next);
    setKept(next);
  };
  const used = usedFilters(filter);

  return (
    <div ref={root}>
      <h3 id="reviews-title" className="text-xl">
        User reviews
      </h3>
      <ReviewBar appid={game.appid} filter={filter} display={display} onChange={change} />
      <div className="mt-4 flex min-h-9 flex-wrap items-center gap-2 touch:min-h-11">
        <span id="review-filters" className="text-soft">
          Filters
        </span>
        <ul aria-labelledby="review-filters" className="contents">
          {used.map((f) => (
            <li key={f.key} className="min-w-0 max-w-full">
              <button className="flex min-h-9 max-w-full items-center gap-2 rounded-full border border-link/50 bg-tint text-on-tint py-1 pr-3 pl-4 text-left hover:border-link touch:min-h-11" onClick={() => change(f.off)} aria-label={`Remove filter: ${f.text}`} title="Remove this filter">
                <span className="truncate">{f.text}</span>
                <X size={16} className="shrink-0 text-soft" aria-hidden />
              </button>
            </li>
          ))}
          {used.length === 0 && <li className="text-soft">None</li>}
        </ul>
      </div>
      {/* At least a screen high, so that the bar above stays in its place when filters leave few reviews. */}
      <div className="min-h-dvh">
        {near && <Lists appid={game.appid} kept={kept} />}
        <button className="btn mt-4 w-full sm:w-auto" onClick={onSteam}>
          <ExternalLink size={18} aria-hidden />
          Rate or write reviews on Steam
        </button>
      </div>
    </div>
  );
}

function Lists({ appid, kept: { display, filter } }: { appid: number; kept: Kept }) {
  const first = useReviews(appid, display === "summary" ? "helpful" : display, filter);
  return (
    <>
      <Headline page={first.page} busy={first.busy} funny={display === "funny"} filtered={usedFilters(filter).length > 0} />
      {display === "summary" ? (
        <div className="mt-5 grid gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Column title="Most helpful reviews" list={first} languages={filter.languages} />
          <RecentColumn appid={appid} filter={filter} />
        </div>
      ) : (
        <div className="mt-5">
          <Column title={`${DISPLAY_NAMES[display]} reviews`} list={first} languages={filter.languages} />
        </div>
      )}
    </>
  );
}

function RecentColumn({ appid, filter }: { appid: number; filter: ReviewFilter }) {
  return <Column narrow title="Recently posted" list={useReviews(appid, "newest", filter)} languages={filter.languages} />;
}

/** Says how many reviews there are, and how good they are where Steam has a word for it. */
function Headline({ page, busy, funny, filtered }: { page: ReviewPage | null; busy: boolean; funny: boolean; filtered: boolean }) {
  return (
    <p role="status" className="mt-4 min-h-6">
      {page ? (
        <>
          Showing <strong>{page.total.toLocaleString("en")}</strong> {page.total === 1 ? "review" : "reviews"} {funny && "with funny votes "}
          {filtered ? `that ${page.total === 1 ? "matches" : "match"} the filters above` : "in English"}{" "}
          {page.label && (
            <>
              (<strong className="text-link">{page.label}</strong>)
            </>
          )}
        </>
      ) : (
        busy && <span className="text-soft">Loading reviews…</span>
      )}
    </p>
  );
}

interface ReviewLoad {
  page: ReviewPage | null;
  busy: boolean;
  error: unknown;
  /** Loads the next page, or tries again after a failure. */
  more: () => void;
}

/** Keeps the reviews of the last filters in view until those of the new ones arrive. */
function useReviews(appid: number, order: ReviewOrder, filter: ReviewFilter): ReviewLoad {
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const turn = useRef(0);

  const load = (cursor: string) => {
    const mine = ++turn.current;
    setBusy(true);
    setError(null);
    api.reviews(appid, order, filter, cursor).then(
      (next) => {
        if (mine !== turn.current) return;
        // Reviews can move between pages while someone reads, so repeats are dropped.
        setPage((old) => (cursor === "*" || !old ? next : { ...old, next: next.next, reviews: [...old.reviews, ...next.reviews.filter((r) => !old.reviews.some((x) => x.id === r.id))] }));
        setBusy(false);
      },
      (reason: unknown) => {
        if (mine !== turn.current) return;
        if (cursor === "*") setPage(null);
        setError(reason);
        setBusy(false);
      },
    );
  };

  const wanted = JSON.stringify([appid, order, filter]);
  useEffect(() => {
    load("*");
    return () => void turn.current++;
  }, [wanted]);

  return { page, busy, error, more: () => load(page?.next ?? "*") };
}

function Column({ title, list, languages, narrow = false }: { title: string; list: ReviewLoad; languages: ReviewLanguage[]; narrow?: boolean }) {
  const { page, busy, error, more } = list;
  const [adding, setAdding] = useState(false);
  const replacing = busy && !adding;
  useEffect(() => {
    if (!busy) setAdding(false);
  }, [busy]);
  return (
    <section aria-label={title} aria-busy={busy} className="min-w-0">
      <h4 className="font-display text-link">{title}</h4>
      <ul className={`mt-3 grid gap-3 transition-opacity ${replacing ? "opacity-50" : ""}`}>
        {page?.reviews.map((review) => (
          <ReviewItem key={review.id} review={review} narrow={narrow} showLanguage={languageChoice(languages) !== "english"} />
        ))}
      </ul>
      <p role="status" className="py-3 text-center text-soft empty:hidden">
        {busy && (page === null || adding) && "Loading reviews…"}
        {!busy && page?.reviews.length === 0 && "No review matches the filters."}
        {error !== null && explain(error)}
      </p>
      {!busy && (error !== null || page?.next) && (
        <button
          className="btn w-full"
          onClick={() => {
            setAdding(true);
            more();
          }}
        >
          {error !== null ? "Try again" : narrow ? "Show more" : "Show more reviews"}
        </button>
      )}
    </section>
  );
}

function ReviewItem({ review, narrow, showLanguage }: { review: Review; narrow: boolean; showLanguage: boolean }) {
  const parts = reviewParts(review.text);
  const limit = narrow ? LONG_NARROW : LONG;
  const long = review.text.length > limit.letters || review.text.split("\n").length > limit.lines;
  const [open, setOpen] = useState(!long);
  const Thumb = review.positive ? ThumbsUp : ThumbsDown;
  const notes = [
    review.helpful > 0 && `${plural(review.helpful, "person", "people")} found this helpful`,
    review.funny > 0 && `${plural(review.funny, "person", "people")} found this funny`,
    review.receivedFree && "Game received for free",
    review.earlyAccess && "Written during early access",
  ].filter(Boolean);
  const language = showLanguage && (REVIEW_LANGUAGES[review.language as ReviewLanguage] ?? null);
  const verdict = review.positive ? "Recommended" : "Not recommended";
  return (
    <li className="overflow-hidden rounded-control border border-line bg-raised/40">
      <div className="flex items-stretch bg-raised">
        <span className={`flex shrink-0 items-center justify-center ${narrow ? "w-10" : "w-13"} ${review.positive ? "bg-good/20 text-good" : "bg-negative/20 text-negative"}`}>
          <Thumb size={narrow ? 18 : 24} aria-hidden />
        </span>
        <p className={`flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 px-3 ${narrow ? "py-2 text-sm" : "py-1.5"}`}>
          <span className={narrow ? "sr-only" : "font-semibold"}>{verdict}</span>
          <span className={narrow ? "font-semibold" : "text-sm text-soft"}>{hours(review.minutes)} on record</span>
        </p>
      </div>
      <div className={narrow ? "p-3 text-sm" : "px-4 py-3"}>
        <p className="text-sm text-soft">
          Posted {formatDate(review.created)}
          {language && `, in ${language}`}
        </p>
        <p className={`mt-1.5 whitespace-pre-line [overflow-wrap:anywhere] ${open ? "" : narrow ? "line-clamp-4" : "line-clamp-8"}`}>
          {parts.map((part, i) => (part.spoiler ? <Spoiler key={i}>{part.text}</Spoiler> : part.text))}
        </p>
        {long && (
          <button className="btn btn-quiet btn-small -ml-3 px-3 text-link" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Show less" : "Read more"}
          </button>
        )}
        {notes.length > 0 && <p className="mt-2 border-t border-line pt-2 text-sm text-soft">{notes.join(". ")}.</p>}
      </div>
    </li>
  );
}
