import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { NewsItem } from "../../shared/types";
import { api } from "../lib/api";
import { formatDate } from "../lib/dates";
import { RichText } from "./RichText";
import { Failed } from "./ui";

/** Announcements and update notes, newest first. The newest one is open. */
export function NewsTab({ appid }: { appid: number }) {
  const [items, setItems] = useState<NewsItem[]>([]);
  /** Where the next page starts. Undefined once there is none. */
  const [next, setNext] = useState<number | null | undefined>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!loading || next === undefined) return;
    let current = true;
    api.news(appid, next).then(
      (page) => {
        if (!current) return;
        setItems((list) => [...list, ...page.items.filter((n) => !list.some((x) => x.id === n.id))]);
        setNext(page.next ?? undefined);
        setLoading(false);
      },
      (reason: unknown) => {
        if (!current) return;
        setError(reason);
        setLoading(false);
      },
    );
    return () => {
      current = false;
    };
  }, [appid, loading, next]);
  const load = () => {
    setError(null);
    setLoading(true);
  };

  return (
    <section aria-labelledby="news-title" aria-busy={loading}>
      <h3 id="news-title" className="text-xl">
        News and updates
      </h3>
      <ul className="mt-3 grid gap-2">
        {items.map((item, i) => (
          <Item key={item.id} item={item} appid={appid} startOpen={i === 0} />
        ))}
      </ul>
      {!!error && <Failed error={error} retry={load} />}
      <p role="status" className="py-3 text-center text-soft empty:hidden">
        {loading ? "Loading news…" : !error && items.length === 0 ? "The developer has not published any news on Steam." : ""}
      </p>
      {!loading && !error && next !== undefined && (
        <button className="btn mt-3 w-full" onClick={load}>
          Show older news
        </button>
      )}
    </section>
  );
}

function Item({ item, appid, startOpen }: { item: NewsItem; appid: number; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <li className="rounded-control border border-line bg-raised/40">
      <button className="flex min-h-12 w-full flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-left hover:text-link" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1 basis-[200px] font-semibold break-words">{item.title}</span>
        <span className="text-sm whitespace-nowrap text-soft">
          {item.update && <span className="chip mr-2 text-ink">Update</span>}
          {formatDate(item.at)}
        </span>
      </button>
      {open && (
        <div className="border-t border-line px-4 py-3">
          <RichText source={item.text} appid={appid} />
          <a href={item.url} target="_blank" rel="noopener" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link underline">
            Comments on Steam
            <ExternalLink size={14} aria-hidden />
          </a>
        </div>
      )}
    </li>
  );
}
