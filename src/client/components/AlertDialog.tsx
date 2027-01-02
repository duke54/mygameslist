import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BellOff, BellRing } from "lucide-react";
import type { AlertConditions, AlertInfo, Group } from "../../shared/types";
import { api } from "../lib/api";
import { AREA_KIND_TEXT } from "../lib/intentions";
import { dateValue, oneYearAgo, startOfDay } from "../lib/dates";
import { total, type Entry } from "../lib/games";
import type { Library } from "../lib/useLibrary";
import { PushSetup } from "./PushSetup";
import { Dialog, plural } from "./ui";

function useAlertInfo() {
  const [info, setInfo] = useState<AlertInfo | null>(null);
  const refresh = useCallback(() => void api.alerts().then(setInfo, () => {}), []);
  useEffect(refresh, [refresh]);
  return [info, refresh] as const;
}

/** Offered to begin with: a fifth below today's total, in whole currency units. */
const suggestTotal = (sum: number) => Math.max(1, Math.floor((sum * 0.8) / 100));

interface Props {
  library: Library;
  games: Entry[];
  say: (message: string) => void;
  onClose: () => void;
}

export function AlertDialog({ group, ...props }: Props & { group: Group }) {
  return (
    <Dialog title={group.id === props.library.collection.id ? "Sale alert for the Collection" : "Sale alert for this folder"} onClose={props.onClose}>
      <AlertForm group={group} {...props} />
    </Dialog>
  );
}

/** What an alert for several games together can wait for, in a few words for the name of a folder. */
const watchName = (total: boolean, sale: boolean) => (total ? "Watched for a Low Total" : sale ? "Watched for a Sale" : "Watched for the End of a Sale");

/** The conditions of an alert for several games together. */
export function AlertForm({ library, group, games, say, onClose, step }: Props & { /** Null while the games are not in a folder yet. */ group: Group | null; /** Draws the part that puts them in one, from the end of the name that fits the conditions. */ step?: (name: string) => ReactNode }) {
  const { money, actions } = library;
  const alert = group?.alert ?? null;
  const gathered = group?.id === library.collection.id;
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

  const [info, refresh] = useAlertInfo();

  const cents = Math.round(Number(amount) * 100);
  const sinceSeconds = startOfDay(since);
  const valid = (useTotal || useSale || useLow || ending) && (!useTotal || cents > 0) && (!useLow || (sinceSeconds !== null && sinceSeconds * 1000 <= Date.now()));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!group) return;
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
    if (group && await actions.setAlert(group.id, null)) {
      say(`Alert turned off for ${gathered ? "the Collection" : `"${group.name}"`}.`);
      onClose();
    }
  };

  return (
    <>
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
          {/* While the games are still to be put away, this one is offered for each game by itself. */}
          {!step && <Condition label="Lowest price for a game" on={useLow} onChange={setUseLow}>
            <label className="label" htmlFor="alert-since">
              Lowest price recorded since
            </label>
            <input id="alert-since" type="date" required className="field" max={dateValue(new Date())} value={since} onChange={(e) => setSince(e.target.value)} />
          </Condition>}
          <Condition label="Sale ending within a day" on={ending} onChange={setEnding} />
        </fieldset>
        {alert && alert.country !== library.country && (
          <p className="mt-3 text-sm text-soft">The price region has changed since this alert was saved. Check the amount, then save to use the new region.</p>
        )}
        {step?.(watchName(useTotal, useSale))}
        <div className="mt-5 flex gap-2">
          <button className="btn btn-primary flex-1" disabled={busy || !valid || !group}>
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
      <PushPart info={info} refresh={refresh} say={say} />
    </>
  );
}

function PushPart({ info, refresh, say }: { info: AlertInfo | null; refresh: () => void; say: (message: string) => void }) {
  return (
    <div className="mt-5 border-t border-line pt-4 text-sm">
      <PushSetup info={info} onChange={refresh} say={say} compact />
    </div>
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

/** An alert for each game by itself, which the intention for lower prices takes care of. */
export function PriceWait({ library, games, say, onWait }: { library: Library; games: Entry[]; say: (message: string) => void; /** Hears the prices to wait for. Games without one follow the rule of the intention. */ onWait: (targets: [appid: number, target: number][]) => Promise<void> }) {
  const area = library.areas.find((a) => a.kind === "price");
  const title = area?.title ?? AREA_KIND_TEXT.price.name;
  const lows = games.flatMap((g): [number, number][] => (g.lows ? [[g.appid, g.lows.ever.low]] : []));
  const [record, setRecord] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, refresh] = useAlertInfo();
  const rule = (on: boolean, pick: () => void, name: string, text: string, disabled = false) => (
    <label className={`flex min-h-12 items-start gap-3 rounded-control border px-3 py-2.5 ${on ? "border-link bg-raised" : "border-line"} ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="radio" name="price-rule" className="mt-0.5 size-5 shrink-0 accent-primary" checked={on} disabled={disabled} onChange={pick} />
      <span className="leading-tight">
        <span className="block font-semibold">{name}</span>
        <span className="mt-0.5 block text-sm text-soft">{text}</span>
      </span>
    </label>
  );
  return (
    <>
      <p className="text-soft">A message follows for each game as soon as its price is low enough. The games wait in the intention "{title}".</p>
      <div role="radiogroup" aria-label="Price to wait for" className="mt-4 grid gap-2">
        {rule(!record, () => setRecord(false), area?.percent ? `At least ${area.percent}% off` : "Any lower price", area?.percent ? "The rule that is set for this intention." : "Any price below the one of today.")}
        {rule(record, () => setRecord(true), "Lowest recorded price", lows.length ? `${lows.length === games.length ? "Every game has" : `${lows.length.toLocaleString("en")} of ${games.length.toLocaleString("en")} games ${lows.length === 1 ? "has" : "have"}`} one on record.${lows.length < games.length ? " The others follow the first rule." : ""}` : "No game has one on record yet.", lows.length === 0)}
      </div>
      <button
        type="button"
        className="btn btn-primary mt-5 w-full"
        disabled={busy || games.length === 0}
        onClick={async () => {
          setBusy(true);
          await onWait(record ? lows : []);
          setBusy(false);
        }}
      >
        <BellRing size={18} aria-hidden />
        Set alert for {plural(games.length, "game")}
      </button>
      <PushPart info={info} refresh={refresh} say={say} />
    </>
  );
}
