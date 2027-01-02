import { useState, type ReactNode } from "react";
import { Check, ChevronRight, CircleHelp, PiggyBank, RefreshCw, Trash2, X } from "lucide-react";
import { PURCHASE_WAITS, type Purchase, type PurchaseGame } from "../../shared/types";
import { percentOff } from "../../shared/money";
import { Art, Dialog, Link, plural, type Say } from "../components/ui";
import { formatDate, formatMoment } from "../lib/dates";
import { openGame } from "../lib/gameWindow";
import { REFRESH_HOURS } from "../lib/refresh";
import { boughtIn, savingOf, savingsOf, type Saving } from "../lib/purchases";
import type { Library } from "../lib/useLibrary";

/** What was bought with this site, and how much less it cost than at the standard prices. */
export function SavingsPage({ library, say }: { library: Library; say: Say }) {
  const { purchases, entries, canSeeLibrary, actions, purchaseWait, readAt } = library;
  const [checking, setChecking] = useState(false);
  const [removing, setRemoving] = useState<Purchase | null>(null);
  const totals = savingsOf(purchases);
  const waiting = purchases.filter((p) => p.games.some((g) => g.state === "waiting"));
  const bought = purchases.filter((p) => boughtIn(p).length > 0);
  const missed = purchases.filter((p) => p.games.every((g) => g.state === "missed"));
  const art = (g: PurchaseGame) => entries.get(g.appid)?.header ?? null;
  const count = waiting.reduce((sum, p) => sum + p.games.filter((g) => g.state === "waiting").length, 0);

  const check = async () => {
    setChecking(true);
    if (await actions.checkPurchases()) say("Steam was asked again.");
    setChecking(false);
  };

  return (
    <>
      <section className="panel p-5 sm:p-7">
        <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">Savings</h1>
        {totals.length === 0 ? (
          <p className="mt-2 max-w-[60ch] text-ink/90 sm:text-lg">Every folder of games that this site helped to get appears here, with the money saved on each game, on each folder and in total.</p>
        ) : (
          totals.map((t) => (
            <div key={t.country} className="mt-4">
              <p className="font-display text-[clamp(2.4rem,8vw,4.5rem)] leading-none break-words text-good">{t.money(t.saved)}</p>
              <p className="mt-2 text-lg">
                saved on {plural(t.games, "game")} in {plural(t.purchases, "round")}, <strong>{percentOff(t.regular, t.paid)}% off</strong> the standard prices
              </p>
              <Compare of={t} />
            </div>
          ))
        )}
      </section>

      {waiting.length > 0 && (
        <section className="panel mt-4 border-link/60 p-4 sm:p-5" aria-label="Waiting for confirmation">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-[260px]">
              <h2 className="text-xl">{plural(count, "game")} waiting for confirmation</h2>
              <p className="mt-1 max-w-[65ch] text-soft">
                {canSeeLibrary
                  ? "A game counts as acquired as soon as it is in the Steam library or, where Steam does not show the library, as soon as it has left the wishlist."
                  : "A game counts as acquired as soon as it has left the Steam wishlist."}{" "}
                Steam is asked every two minutes at first, and at every return to this page. A game that is still on the wishlist after {hoursText(purchaseWait)} counts as not acquired. It changes to acquired if it leaves the wishlist within three days.
              </p>
              <p role="status" className="mt-1 text-sm text-soft">
                {readAt > 0 && `Last checked: ${formatMoment(readAt)}`}
              </p>
            </div>
            <button className="btn max-sm:w-full" disabled={checking} onClick={() => void check()}>
              <RefreshCw size={18} className={checking ? "animate-spin" : ""} aria-hidden />
              Check now
            </button>
          </div>
          {waiting.map((p) => {
            const games = p.games.filter((g) => g.state === "waiting");
            return (
              <div key={p.id} className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="min-w-0 font-body font-semibold break-words">
                    {p.name} <span className="font-medium text-soft">{formatDate(p.at)}</span>
                  </h3>
                  {games.length > 1 && (
                    <button className="btn btn-small" onClick={() => void actions.decidePurchase(p.id, games.map((g) => g.appid), true)}>
                      <Check size={16} aria-hidden />
                      All acquired
                    </button>
                  )}
                </div>
                <ul className="mt-2 grid gap-2">
                  {games.map((g) => (
                    <GameLine key={g.appid} game={g} art={art(g)}>
                      <button className="btn btn-small" aria-label={`${g.name} was acquired`} onClick={() => void actions.decidePurchase(p.id, [g.appid], true)}>
                        <Check size={16} aria-hidden />
                        Acquired
                      </button>
                      <button className="btn btn-quiet btn-small" aria-label={`${g.name} was not acquired`} onClick={() => void actions.decidePurchase(p.id, [g.appid], false)}>
                        <X size={16} aria-hidden />
                        Not acquired
                      </button>
                    </GameLine>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      {bought.map((p) => {
        const games = boughtIn(p);
        const sum = savingOf(games);
        const others = p.games.filter((g) => g.state === "missed");
        return (
          <section key={p.id} className="panel mt-4 p-4 sm:p-5" aria-label={p.name}>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <div className="min-w-0">
                <h2 className="text-xl break-words">{p.name}</h2>
                <p className="text-soft">
                  {formatDate(p.at)}, {plural(games.length, "game")}
                </p>
              </div>
              <p className="text-right max-sm:text-left">
                <strong className="text-2xl text-good">{sum.money(sum.saved)} saved</strong>
                <span className="block text-soft">{percentOff(sum.regular, sum.paid)}% off</span>
              </p>
            </div>
            <Compare of={sum} />
            <ul className="mt-3 grid gap-2">
              {games.map((g) => (
                <GameLine key={g.appid} game={g} art={art(g)}>
                  <button className="btn btn-quiet btn-small" aria-label={`${g.name} was not acquired`} title="For a game that was removed or refunded" onClick={() => void actions.decidePurchase(p.id, [g.appid], false)}>
                    Mark as not acquired
                  </button>
                </GameLine>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
              {others.length > 0 ? <Missed purchase={p} games={others} library={library} title={`${plural(others.length, "game")} not acquired`} /> : null}
              <button className="btn btn-quiet btn-small ml-auto" onClick={() => setRemoving(p)}>
                <Trash2 size={16} aria-hidden />
                Delete from history
              </button>
            </div>
          </section>
        );
      })}

      {missed.length > 0 && (
        <details className="group mt-4">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-soft hover:text-ink"><ChevronRight size={18} className="group-open:rotate-90" aria-hidden />{plural(missed.length, "round")} not completed</summary>
          {missed.map((p) => (
            <div key={p.id} className="panel mt-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 font-semibold break-words">
                  {p.name} <span className="font-medium text-soft">{formatDate(p.at)}</span>
                </p>
                <button className="btn btn-quiet btn-small" aria-label={`Delete ${p.name} from the history`} onClick={() => setRemoving(p)}>
                  <Trash2 size={16} aria-hidden />
                  Delete
                </button>
              </div>
              <Missed purchase={p} games={p.games} library={library} />
            </div>
          ))}
        </details>
      )}

      {purchases.length === 0 && (
        <div className="panel mt-4 p-8 text-center">
          <PiggyBank size={40} className="mx-auto text-good" aria-hidden />
          <p className="mt-3 text-lg font-semibold">No games acquired yet</p>
          <p className="mx-auto mt-2 max-w-[55ch] text-soft">Open a folder and choose the button with the number of its games, such as "Get 12 games". The prices of that day are kept, and the savings appear once Steam shows that the games were acquired.</p>
          <Link to="/" className="btn btn-primary mt-5">
            Go to the wishlist
          </Link>
        </div>
      )}

      <Updates library={library} say={say} />

      <p className="mt-5 flex gap-2 text-sm text-soft">
        <CircleHelp size={18} className="mt-0.5 shrink-0" aria-hidden />
        <span>
          Amounts are Steam's prices on the day when the guide was started. The final amount can differ, for example with a coupon or bundle. Steam does not share its account history with other sites, so games acquired elsewhere or before joining are not included. The{" "}
          <a className="font-semibold text-link underline" href="https://store.steampowered.com/account/history/" target="_blank" rel="noopener">
            account history on Steam
          </a>{" "}
          shows them.
        </span>
      </p>

      {removing && (
        <Dialog title={`Delete "${removing.name}" from the history?`} onClose={() => setRemoving(null)}>
          <p className="text-soft">Its savings are no longer counted. This cannot be undone. The games on Steam are not affected.</p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.deletePurchase(removing.id)) say("Entry deleted from the history.");
              setRemoving(null);
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete from history
          </button>
        </Dialog>
      )}
    </>
  );
}

const hoursText = (hours: number) => (hours === 72 ? "3 days" : hours === 24 ? "1 day" : plural(hours, "hour"));

/** How often Steam is asked, and when a game counts as not bought. */
function Updates({ library, say }: { library: Library; say: Say }) {
  const { refreshHours, purchaseWait, readAt, actions } = library;
  return (
    <section className="panel mt-4 p-4 sm:p-5" aria-label="Updates from Steam">
      <h2 className="text-xl">Updates from Steam</h2>
      <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="refresh-hours">
            Read the wishlist and the prices again
          </label>
          <select id="refresh-hours" className="field" value={refreshHours} onChange={(e) => actions.setRefreshHours(Number(e.target.value))}>
            {REFRESH_HOURS.map((h) => (
              <option key={h} value={h}>
                {h === 0 ? "Only when the site is opened" : h === 1 ? "Every hour" : `Every ${h} hours`}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-sm text-soft">Applies while the site is open in this browser. Opening the site always reads both.{readAt > 0 && ` Last read: ${formatMoment(readAt)}.`}</p>
        </div>
        <div>
          <label className="label" htmlFor="purchase-wait">
            A game still on the wishlist counts as not acquired after
          </label>
          <select
            id="purchase-wait"
            className="field"
            value={purchaseWait}
            onChange={async (e) => {
              const hours = Number(e.target.value);
              if (await actions.setPurchaseWait(hours)) say(`Games count as not acquired after ${hoursText(hours)}.`);
            }}
          >
            {PURCHASE_WAITS.map((h) => (
              <option key={h} value={h}>
                {hoursText(h)}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-sm text-soft">A longer time suits games that are finished on Steam later. An acquired game is recognised at the next check in any case.</p>
        </div>
      </div>
    </section>
  );
}

/** The standard price as a bar, split into the part that was paid and the part that was saved. */
function Compare({ of }: { of: Saving }) {
  return (
    <>
      <div aria-hidden className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        <div className="bg-primary" style={{ width: `${of.regular ? (of.paid / of.regular) * 100 : 100}%` }} />
        <div className="flex-1 bg-good" />
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-5 text-soft">
        <span>
          Price that day <strong className="text-ink">{of.money(of.paid)}</strong>
        </span>
        <span>
          Standard price <strong className="text-ink">{of.money(of.regular)}</strong>
        </span>
      </p>
    </>
  );
}

function GameLine({ game: g, art, children }: { game: PurchaseGame; art: string | null; children: ReactNode }) {
  const { money, saved } = savingOf([g]);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line bg-raised/50 p-2">
      <Art src={art} name="" className="aspect-[460/215] w-[92px] shrink-0 rounded-control" />
      <div className="min-w-0 flex-1 basis-[150px]">
        <button className="max-w-full text-left font-semibold hover:text-link touch:min-h-11" onClick={() => openGame(g.appid)}>
          <span className="line-clamp-2 break-words">{g.name}</span>
        </button>
        <p className="text-sm text-soft">
          {saved > 0 && (
            <s className="mr-1.5">
              <span className="sr-only">Standard price </span>
              {money(g.regular)}
            </s>
          )}
          <span className="text-ink">{g.text}</span>
          {saved > 0 ? (
            <strong className="ml-2 text-good">
              {money(saved)} saved ({percentOff(g.regular, g.price)}%)
            </strong>
          ) : (
            <span className="ml-2">standard price</span>
          )}
        </p>
      </div>
      <div className="flex gap-1.5">{children}</div>
    </li>
  );
}

function Missed({ purchase, games, library, title }: { purchase: Purchase; games: PurchaseGame[]; library: Library; /** Without a title the games are always shown. */ title?: string }) {
  const list = (
    <ul className="mt-2 grid gap-2">
      {games.map((g) => (
        <GameLine key={g.appid} game={g} art={library.entries.get(g.appid)?.header ?? null}>
          <button className="btn btn-small" aria-label={`${g.name} was acquired`} onClick={() => void library.actions.decidePurchase(purchase.id, [g.appid], true)}>
            <Check size={16} aria-hidden />
            Mark as acquired
          </button>
        </GameLine>
      ))}
    </ul>
  );
  if (!title) return list;
  return (
    <details className="group min-w-0 flex-1 basis-full">
      <summary className="flex min-h-11 cursor-pointer items-center gap-1 text-soft hover:text-ink"><ChevronRight size={18} className="group-open:rotate-90" aria-hidden />{title}</summary>
      {list}
    </details>
  );
}
