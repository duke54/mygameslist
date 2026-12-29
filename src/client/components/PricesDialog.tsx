import { useEffect, useMemo, useState } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { PriceHistory, ShopPrices } from "../../shared/types";
import { percentOff } from "../../shared/money";
import { api, explain } from "../lib/api";
import { formatDate, YEAR } from "../lib/dates";
import type { Entry } from "../lib/games";
import { between, summarize } from "../lib/history";
import { storeUrl } from "../lib/links";
import { byPrice, readHidden, saveHidden, shopPrices, STEAM, writeMoney } from "../lib/shops";
import { PriceChart, type Series } from "./PriceChart";
import { PriceTag } from "./PriceTag";
import { Dialog, plural } from "./ui";

const RANGES = { quarter: ["3 months", YEAR / 4], year: ["1 year", YEAR], all: ["All", Infinity] } as const;
type Range = keyof typeof RANGES;

/** The colour belongs to the shop, so it stays the same whichever shops are shown. */
const COLORS: [name: RegExp, color: string][] = [
  [/^epic/i, "var(--color-shop-2)"],
  [/^gog/i, "var(--color-shop-3)"],
  [/^humble/i, "var(--color-shop-4)"],
];

/** How the price of a game has changed, and what it costs in other shops today. */
export function PricesDialog({ game, money, onClose }: { game: Entry; money: (amount: number) => string; onClose: () => void }) {
  return (
    <Dialog title={game.name} onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-soft">Steam price today</span>
        <PriceTag game={game} line />
      </div>
      <History game={game} money={money} />
      <Shops game={game} />
    </Dialog>
  );
}

function useLoaded<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setState({});
    load().then(
      (data) => current && setState({ data }),
      (error: unknown) => current && setState({ error }),
    );
    return () => {
      current = false;
    };
    // The game stays the same for as long as the window is open.
  }, [attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line p-3">
      <p>{explain(error)}</p>
      <button className="btn" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

// History ------------------------------------------------------------------------------------------

function History({ game, money }: { game: Entry; money: (amount: number) => string }) {
  const { data, error, retry } = useLoaded<PriceHistory>(() => api.priceHistory(game.appid));
  const [picked, setRange] = useState<Range | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [now] = useState(() => Math.floor(Date.now() / 1000));

  const all = useMemo((): Series[] => {
    if (!data || data.points.length === 0) return [];
    const others = data.shops.flatMap((s) => {
      const color = COLORS.find(([name]) => name.test(s.name))?.[1];
      return color ? { name: s.name, color, points: s.points } : [];
    });
    return [{ name: STEAM, color: "var(--color-shop-1)", points: data.points }, ...others];
  }, [data]);

  if (error) return <Failed error={error} retry={retry} />;
  const first = all[0]?.points[0]?.at;
  const range = picked ?? (first !== undefined && now - first > YEAR ? "year" : "all");
  // A price recorded a moment ago still needs a line that can be seen.
  const from = Math.min(now - 86_400, Math.max(now - RANGES[range][1], first ?? 0));
  const shown = all.filter((s) => !hidden.has(s.name)).map((s) => ({ ...s, points: between(s.points, from, now) }));
  const steam = first === undefined ? [] : between(all[0]!.points, from, now);
  const summary = summarize(steam, now);

  return (
    <section className="mt-5" aria-labelledby="history-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="history-title" className="text-lg">
          Price history
        </h3>
        <div role="group" aria-label="Time shown" className="flex gap-1 rounded-control border border-line p-1">
          {(Object.keys(RANGES) as Range[]).map((key) => (
            <button
              key={key}
              aria-pressed={range === key}
              className={`min-h-9 rounded-control px-3 text-sm font-semibold touch:min-h-11 ${range === key ? "bg-primary text-on-primary" : "text-soft hover:text-ink"}`}
              onClick={() => setRange(key)}
            >
              {RANGES[key][0]}
            </button>
          ))}
        </div>
      </div>
      {/* The size is the same before and after loading, so that nothing moves. */}
      <div className="mt-3 min-h-[220px]" aria-busy={!data}>
        {!data ? (
          <p role="status" className="text-soft">
            Loading prices…
          </p>
        ) : shown.length === 0 && all.length > 0 ? (
          <p className="text-soft">Every shop is turned off.</p>
        ) : all.length === 0 ? (
          <p className="text-soft">No price has been recorded for this game yet.</p>
        ) : (
          <PriceChart series={shown} from={from} to={now} money={money} />
        )}
      </div>
      {all.length > 0 && (
        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {all.map((s) => (
            <li key={s.name}>
              {all.length > 1 ? (
                <label className="flex min-h-9 cursor-pointer items-center gap-2 touch:min-h-11">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={!hidden.has(s.name)}
                    onChange={() => setHidden((set) => (set.has(s.name) ? new Set([...set].filter((n) => n !== s.name)) : new Set([...set, s.name])))}
                  />
                  <span aria-hidden className="h-0.5 w-5 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </label>
              ) : (
                <span className="flex items-center gap-2">
                  <span aria-hidden className="h-0.5 w-5 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </span>
              )}
            </li>
          ))}
          <li className="flex items-center gap-2 text-soft">
            <span aria-hidden className="w-5 border-t-2 border-dotted border-soft" />
            Standard price on Steam
          </li>
        </ul>
      )}
      {summary && (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Fact name="Lowest on Steam" value={money(summary.low.price)} note={`from ${formatDate(summary.low.at)}`} />
          <Fact name="Sales" value={String(summary.sales)} note={summary.sales === 0 ? "none in this time" : `on sale ${Math.max(1, Math.round(summary.onSale * 100))}% of the time`} />
          <Fact name="Recorded from" value={formatDate(first!)} note={now - first! < YEAR ? "earlier prices are not known" : "first known price"} />
        </dl>
      )}
      {steam.length > 0 && (
        <details className="group mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-link">
            <ChevronRight size={18} className="group-open:rotate-90" aria-hidden />
            Show as a table
          </summary>
          <div className="max-h-[260px] overflow-auto rounded-control border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-raised text-left">
                <tr>
                  <th className="px-3 py-2">From</th>
                  <th className="px-3 py-2">Shop</th>
                  <th className="px-3 py-2 text-right">Price</th>
                  <th className="px-3 py-2 text-right">Saved</th>
                </tr>
              </thead>
              <tbody>
                {shown
                  .flatMap((s) => s.points.map((p) => ({ ...p, name: s.name })))
                  .sort((a, b) => b.at - a.at)
                  .map((p) => (
                    <tr key={`${p.name} ${p.at}`} className="border-t border-line">
                      <td className="px-3 py-1.5 whitespace-nowrap">{formatDate(p.at)}</td>
                      <td className="px-3 py-1.5">{p.name}</td>
                      <td className="px-3 py-1.5 text-right">{p.price === null ? "Not sold" : money(p.price)}</td>
                      <td className="px-3 py-1.5 text-right text-soft">{p.price !== null && p.regular !== null && p.regular > p.price ? `${percentOff(p.regular, p.price)}%` : ""}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <a href={`https://steamdb.info/app/${game.appid}/`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link underline">
        Longer history on SteamDB
        <ExternalLink size={14} aria-hidden />
      </a>
    </section>
  );
}

function Fact({ name, value, note }: { name: string; value: string; note: string }) {
  return (
    <div className="rounded-control border border-line bg-raised/50 px-3 py-2">
      <dt className="text-sm text-soft">{name}</dt>
      <dd className="font-bold">
        {value}
        <span className="block text-sm font-medium text-soft">{note}</span>
      </dd>
    </div>
  );
}

// Other shops --------------------------------------------------------------------------------------

function Shops({ game }: { game: Entry }) {
  const { data, error, retry } = useLoaded<ShopPrices>(() => shopPrices(game.appid));
  const [hidden, setHidden] = useState(readHidden);
  const toggle = (shop: string) => {
    const next = hidden.includes(shop) ? hidden.filter((s) => s !== shop) : [...hidden, shop];
    saveHidden(next);
    setHidden(next);
  };

  return (
    <section className="mt-5 border-t border-line pt-4" aria-labelledby="shops-title">
      <h3 id="shops-title" className="text-lg">
        Other shops today
      </h3>
      {error ? (
        <Failed error={error} retry={retry} />
      ) : !data ? (
        <p role="status" className="mt-2 min-h-[160px] text-soft">
          Asking other shops…
        </p>
      ) : (
        <Offers game={game} data={data} hidden={hidden} toggle={toggle} />
      )}
    </section>
  );
}

function Offers({ game, data, hidden, toggle }: { game: Entry; data: ShopPrices; hidden: string[]; toggle: (shop: string) => void }) {
  const offers = byPrice(data.offers.filter((o) => o.shop === STEAM || !hidden.includes(o.shop)));
  const steam = offers.find((o) => o.shop === STEAM);
  const best = offers[0];
  const others = offers.filter((o) => o.shop !== STEAM);
  const names = [...new Set([...(data.shops ?? data.offers.map((o) => o.shop)), ...hidden])].filter((s) => s !== STEAM).sort();
  const without = (data.shops ?? []).filter((s) => !hidden.includes(s) && !offers.some((o) => o.shop === s));

  return (
    <>
      <p className="mt-1">
        {others.length === 0
          ? "No price was found in another shop."
          : !steam || !best
            ? "Steam's price is not known to this service."
            : best.shop === STEAM
              ? "Steam has the lowest price found."
              : best.currency === steam.currency && (
                  <>
                    <strong>{best.shop}</strong> is <strong className="text-good">{writeMoney(steam.price - best.price, best.currency)}</strong> cheaper than Steam.
                  </>
                )}
      </p>
      {offers.length > 0 && (
        <ul className="mt-3 grid gap-1.5">
          {offers.map((o) => (
            <li key={`${o.shop} ${o.url}`}>
              <a
                href={o.shop === STEAM ? storeUrl(game.appid) : o.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-12 items-center gap-3 rounded-control border px-3 py-1.5 hover:border-link ${o.shop === STEAM ? "border-primary bg-primary/20" : "border-line bg-raised/50"}`}
              >
                <span className="min-w-0 flex-1 font-semibold break-words">
                  {o.shop}
                  {o === best && offers.length > 1 && <span className="ml-2 text-sm font-semibold text-good">Lowest price</span>}
                </span>
                {o.regular > o.price && <span className="discount">-{percentOff(o.regular, o.price)}%</span>}
                <span className="text-right leading-tight">
                  {o.regular > o.price && (
                    <s className="block text-sm text-soft">
                      <span className="sr-only">Standard price </span>
                      {writeMoney(o.regular, o.currency)}
                    </s>
                  )}
                  <strong>{writeMoney(o.price, o.currency)}</strong>
                </span>
                <ExternalLink size={16} className="shrink-0 text-soft" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
      {data.low && (
        <p className="mt-3">
          Lowest price ever seen in any shop: <strong>{writeMoney(data.low.price, data.low.currency)}</strong>
          {data.low.at && <span className="text-soft">, {formatDate(data.low.at)}</span>}
        </p>
      )}
      {without.length > 0 && <p className="mt-2 text-sm text-soft">No price found at {new Intl.ListFormat("en").format(without)}. The game may still be sold there.</p>}
      <p className="mt-2 text-sm text-soft">
        {data.source === "CheapShark" && "All prices here are for the United States, in US dollars. "}
        Other shops may supply a Steam key, or a game for another library such as Epic's. The shop's page says which. Prices come from{" "}
        <a className="text-link underline" href={data.source === "CheapShark" ? "https://www.cheapshark.com" : "https://isthereanydeal.com"} target="_blank" rel="noopener">
          {data.source}
        </a>{" "}
        and can be about an hour old.
      </p>
      {names.length > 0 && (
        <details className="group mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-link">
            <ChevronRight size={18} className="group-open:rotate-90" aria-hidden />
            Choose shops{names.some((n) => hidden.includes(n)) && ` (${plural(names.filter((n) => hidden.includes(n)).length, "shop")} turned off)`}
          </summary>
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
            {names.map((shop) => (
              <label key={shop} className="flex min-h-11 cursor-pointer items-center gap-2.5">
                <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={!hidden.includes(shop)} onChange={() => toggle(shop)} />
                <span className="min-w-0 break-words">{shop}</span>
              </label>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
