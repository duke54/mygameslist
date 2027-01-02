import { useCallback, useEffect, useState } from "react";
import { BellRing, ChevronRight } from "lucide-react";
import type { AlertInfo, QuietHours } from "../../shared/types";
import { PushSetup } from "../components/PushSetup";
import { Link, plural } from "../components/ui";
import { alertWords, hourLabel, joinWords } from "../lib/alerts";
import { api, explain } from "../lib/api";
import { pathName } from "../lib/folders";
import { formatMoment } from "../lib/dates";
import type { Library } from "../lib/useLibrary";

/** Everything about alerts: what was reported, which groups are watched, and how messages arrive. */
export function AlertsPage({ library, onSeen, say }: { library: Library; onSeen: () => void; say: (message: string) => void }) {
  const [info, setInfo] = useState<AlertInfo | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(() => void api.alerts().then(setInfo, (e) => setError(explain(e))), []);
  const [markSeen] = useState(() => () => void api.markNoticesSeen().then(onSeen, () => {}));
  // Reports are marked as seen only after they were loaded, so that new ones still stand out.
  useEffect(() => {
    api.alerts().then(
      (loaded) => {
        setInfo(loaded);
        markSeen();
      },
      (e) => setError(explain(e)),
    );
  }, [markSeen]);

  const folders = library.groups.filter((g) => g.alert);
  const others = library.groups.length - folders.length;
  // The Collection has no page of its own. Its box stands on the wishlist, and on every other list.
  const watched = [...folders.map((g) => ({ id: g.id, to: `/folders/${g.id}`, name: pathName(library.groups, g.id), alert: g.alert! })), ...(library.collection.alert ? [{ id: library.collection.id, to: "/", name: "Collection", alert: library.collection.alert }] : [])];
  return (
    <>
      <section className="panel">
        <div className="p-5 sm:p-7">
          <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">Alerts</h1>
          <p className="mt-2 max-w-[60ch] text-ink/90 sm:text-lg">
            {folders.length ? `${plural(folders.length, "folder")} watched. Prices are checked every hour.` : "An alert watches a whole folder and reports when it is worth getting."}{" "}
            Games that wait for a lower price, and answers of friends, are reported here as well.
          </p>
        </div>
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 py-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="reports" className="min-w-0">
          <h2 id="reports" className="text-xl">
            Reports
          </h2>
          {error && <p className="mt-3 text-soft">{error}</p>}
          {info && info.notices.length === 0 && <p className="panel mt-3 p-5 text-soft">Nothing has been reported yet. Reports stay here for 90 days.</p>}
          <ul className="mt-3 grid gap-2">
            {info?.notices.map((n) => {
              // A report leads to its page, or to its group for as long as that exists.
              const target = n.link ?? (n.groupId === library.collection.id ? "/" : library.groups.some((g) => g.id === n.groupId) ? `/folders/${n.groupId}` : null);
              const content = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 font-semibold">
                      <span className="min-w-0 break-words">{n.title}</span>
                      {n.isNew && <span className="rounded-full bg-deal px-2 text-sm font-bold text-on-deal">New</span>}
                    </span>
                    <span className="mt-0.5 block break-words">{n.body}</span>
                    <span className="mt-1 block text-sm text-soft">
                      {formatMoment(n.at)}
                      {!target && ". This folder has been deleted."}
                    </span>
                  </span>
                  {target && <ChevronRight size={20} className="shrink-0 text-link" aria-hidden />}
                </>
              );
              const look = "panel flex items-center gap-3 p-4";
              return <li key={n.id}>{target ? <Link to={target} className={`${look} hover:border-link`}>{content}</Link> : <div className={look}>{content}</div>}</li>;
            })}
          </ul>
        </section>

        <div className="grid gap-6">
          <section aria-labelledby="device" className="panel p-4">
            <h2 id="device" className="text-xl">
              This device
            </h2>
            <div className="mt-3">
              <PushSetup info={info} onChange={refresh} say={say} />
            </div>
            {info && info.devices > 0 && <p className="mt-3 text-sm text-soft">{plural(info.devices, "device")} of this account {info.devices === 1 ? "receives" : "receive"} notifications.</p>}
          </section>
          {info && <Quiet quiet={info.quiet} say={say} onSaved={refresh} />}
          <section aria-labelledby="watched" className="panel p-4">
            <h2 id="watched" className="text-xl">
              Watched folders
            </h2>
            <ul className="mt-2">
              {watched.map((g) => (
                <li key={g.id} className="border-t border-line first:border-t-0">
                  <Link to={g.to} className="flex min-h-12 items-start gap-3 py-2.5 hover:text-link">
                    <BellRing size={18} className="mt-1 shrink-0 text-good" aria-hidden />
                    <span className="min-w-0">
                      <span className="block break-words font-semibold">{g.name}</span>
                      <span className="block text-sm text-soft">Reports when {joinWords(alertWords(g.alert, library.money))}.</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {(library.groups.length === 0 || others > 0) && (
              <p className="mt-2 text-sm text-soft">
                {library.groups.length === 0
                  ? "There are no folders yet. Folders are made on the wishlist page or with the budget planner."
                  : `To watch ${folders.length ? "another" : "a"} folder, open it and choose "Set alert".`}
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Quiet({ quiet, say, onSaved }: { quiet: QuietHours; say: (message: string) => void; onSaved: () => void }) {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const save = (change: Partial<QuietHours>) =>
    api.setQuietHours({ ...quiet, ...change, timeZone: here }).then(
      () => {
        say("Quiet hours saved.");
        onSaved();
      },
      (e) => say(explain(e)),
    );
  const hours = Array.from({ length: 24 }, (_, hour) => (
    <option key={hour} value={hour}>
      {hourLabel(hour)}
    </option>
  ));
  return (
    <section aria-labelledby="quiet" className="panel p-4">
      <h2 id="quiet" className="text-xl">
        Quiet hours
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="quiet-from">
            From
          </label>
          <select id="quiet-from" className="field" value={quiet.from} onChange={(e) => save({ from: Number(e.target.value) })}>
            {hours}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="quiet-to">
            Until
          </label>
          <select id="quiet-to" className="field" value={quiet.to} onChange={(e) => save({ to: Number(e.target.value) })}>
            {hours}
          </select>
        </div>
      </div>
      <p className="mt-3 text-sm text-soft">
        {quiet.timeZone === null
          ? "Quiet hours begin to apply once they are changed or notifications are turned on."
          : quiet.from === quiet.to
            ? "No quiet hours. Choose two different hours to hold messages back."
            : `Reports from this time wait until ${hourLabel(quiet.to)} (${quiet.timeZone.replaceAll("_", " ")}).`}
      </p>
    </section>
  );
}
