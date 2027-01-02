import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BellOff, BellRing } from "lucide-react";
import type { AlertConditions, AlertInfo, Group } from "../../shared/types";
import { api } from "../lib/api";
import { dateValue, oneYearAgo, startOfDay } from "../lib/dates";
import { total, type Entry } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import { PushSetup } from "./PushSetup";
import { Dialog } from "./ui";

/** Offered to begin with: a fifth below today's total, in whole currency units. */
const suggestTotal = (sum: number) => Math.max(1, Math.floor((sum * 0.8) / 100));

export function AlertDialog({ library, group, games, say, onClose }: { library: Library; group: Group; games: Entry[]; say: (message: string) => void; onClose: () => void }) {
  const { money, actions } = library;
  const { alert } = group;
  const gathered = group.id === library.collection.id;
  const sum = total(games);
  const priced = games.filter((g) => g.price && !g.isFree);
  const onSaleNow = priced.filter((g) => g.price!.discount > 0).length;

  const [useTotal, setUseTotal] = useState(alert ? alert.maxTotal !== null : true);
  const [amount, setAmount] = useState(String(alert?.maxTotal != null ? alert.maxTotal / 100 : suggestTotal(sum.final)));
  const [useSale, setUseSale] = useState(alert != null && alert.onSale !== null);
  const [count, setCount] = useState(alert?.onSale ?? 0);
  const [useLow, setUseLow] = useState(alert != null && alert.lowSince !== null);
  const [since, setSince] = useState(alert?.lowSince != null ? dateValue(new Date(alert.lowSince * 1000)) : oneYearAgo());
  const [ending, setEnding] = useState(alert?.ending ?? false);
  const [busy, setBusy] = useState(false);

  const [info, setInfo] = useState<AlertInfo | null>(null);
  const refresh = useCallback(() => void api.alerts().then(setInfo, () => {}), []);
  useEffect(refresh, [refresh]);

  const cents = Math.round(Number(amount) * 100);
  const sinceSeconds = startOfDay(since);
  const valid = (useTotal || useSale || useLow || ending) && (!useTotal || cents > 0) && (!useLow || (sinceSeconds !== null && sinceSeconds * 1000 <= Date.now()));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const change: AlertConditions = { maxTotal: useTotal ? cents : null, onSale: useSale ? count : null, lowSince: useLow ? sinceSeconds : null, ending };
    setBusy(true);
    const saved = await actions.setAlert(group.id, change);
    setBusy(false);
    if (saved) {
      say(`Alert saved for ${gathered ? "the Collection" : `"${group.name}"`}.`);
      onClose();
    }
  };
  const turnOff = async () => {
    if (await actions.setAlert(group.id, null)) {
      say(`Alert turned off for ${gathered ? "the Collection" : `"${group.name}"`}.`);
      onClose();
    }
  };

  return (
    <Dialog title={gathered ? "Sale alert for the Collection" : "Sale alert for this folder"} onClose={onClose}>
      <form onSubmit={save}>
        <p className="text-soft">A message is sent as soon as one of the chosen conditions becomes true, at most once a day.</p>
        <fieldset className="mt-4 grid gap-2">
          <legend className="sr-only">Conditions</legend>
          <Condition label="Low total" on={useTotal} onChange={setUseTotal} now={`${money(sum.final)} now`} met={cents >= sum.final && priced.length > 0}>
            <label className="label" htmlFor="alert-total">
              The {gathered ? "Collection" : "folder"} costs no more than, in {money(0).replace(/[\d.,\s]+/, "").trim() || "local currency"}
            </label>
            <input id="alert-total" type="number" inputMode="decimal" min={0.01} step={0.01} required className="field" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Condition>
          <Condition label="Games on sale" on={useSale} onChange={setUseSale} now={`${onSaleNow} of ${priced.length} now`} met={onSaleNow > 0 && onSaleNow >= (count || priced.length)}>
            <label className="label" htmlFor="alert-count">
              Number of games
            </label>
            <select id="alert-count" className="field" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={0}>Every game</option>
              {Array.from({ length: Math.max(priced.length - 1, count) }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1} or more
                </option>
              ))}
            </select>
          </Condition>
          <Condition label="Lowest price for a game" on={useLow} onChange={setUseLow}>
            <label className="label" htmlFor="alert-since">
              Lowest price recorded since
            </label>
            <input id="alert-since" type="date" required className="field" max={dateValue(new Date())} value={since} onChange={(e) => setSince(e.target.value)} />
          </Condition>
          <Condition label="Sale ending within a day" on={ending} onChange={setEnding} />
        </fieldset>
        {alert && alert.country !== library.country && (
          <p className="mt-3 text-sm text-soft">The price region has changed since this alert was saved. Check the amount, then save to use the new region.</p>
        )}
        <div className="mt-5 flex gap-2">
          <button className="btn btn-primary flex-1" disabled={busy || !valid}>
            <BellRing size={18} aria-hidden />
            Save alert
          </button>
          {alert && (
            <button type="button" className="btn" onClick={turnOff}>
              <BellOff size={18} aria-hidden />
              Turn off
            </button>
          )}
        </div>
      </form>
      <div className="mt-5 border-t border-line pt-4 text-sm">
        <PushSetup info={info} onChange={refresh} say={say} compact />
      </div>
    </Dialog>
  );
}

function Condition({ label, on, onChange, now, met = false, children }: { label: string; on: boolean; onChange: (on: boolean) => void; now?: string; /** Already true, so there is nothing to report until it changes. */ met?: boolean; children?: ReactNode }) {
  return (
    <div className={`rounded-control border px-3 ${on ? "border-link bg-raised" : "border-line"}`}>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
        <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={on} onChange={(e) => onChange(e.target.checked)} />
        <span className="flex-1 font-semibold leading-tight">{label}</span>
        {now && <span className="shrink-0 text-sm text-soft">{now}</span>}
      </label>
      {on && children && (
        <div className="pb-3 pl-8">
          {children}
          {met && <p className="mt-1.5 text-sm text-good">Already true today. The next message comes after it stops and becomes true again.</p>}
        </div>
      )}
    </div>
  );
}
