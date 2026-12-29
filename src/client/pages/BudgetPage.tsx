import { useDeferredValue, useMemo, useState } from "react";
import { ExternalLink, FolderPlus, Pin, X } from "lucide-react";
import { LIMITS } from "../../shared/types";
import { GroupRail } from "../components/GroupRail";
import { PickDialog } from "../components/PickDialog";
import { PriceTag } from "../components/PriceTag";
import { AdSpace, Art, Link, plural } from "../components/ui";
import { GOALS, isBuyable, planBudget, type Goal } from "../lib/budget";
import { total, type Entry } from "../lib/games";
import { storeUrl } from "../lib/links";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

const SAVED = "budget";

interface Settings {
  /** In whole currency units. */
  amount: number;
  goal: Goal;
  onSale: boolean;
}

function readSettings(): Settings {
  try {
    const { amount, goal, onSale } = JSON.parse(localStorage.getItem(SAVED) ?? "{}") as Partial<Settings>;
    return { amount: amount && amount > 0 ? amount : 40, goal: goal && Object.hasOwn(GOALS, goal) ? goal : "wanted", onSale: onSale ?? true };
  } catch {
    return { amount: 40, goal: "wanted", onSale: true };
  }
}

/** Suggests the set of games that makes the most of an amount of money. */
export function BudgetPage({ library, say }: { library: Library; say: (message: string) => void }) {
  const { entries, groups, money, actions } = library;
  const [settings, setSettings] = useState(readSettings);
  const [source, setSource] = useState("");
  const [pinned, setPinned] = useState<ReadonlySet<number>>(new Set());
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const { amount, goal, onSale } = settings;

  const change = (part: Partial<Settings>) => {
    const next = { ...settings, ...part };
    localStorage.setItem(SAVED, JSON.stringify(next));
    setSettings(next);
  };
  const toggle = (set: ReadonlySet<number>, appid: number, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(appid);
    else next.delete(appid);
    return next;
  };

  const pool = useMemo(() => {
    const group = groups.find((g) => g.id === source);
    const list = group ? group.appids.flatMap((id) => entries.get(id) ?? []) : [...entries.values()].filter((e) => e.wishlist);
    return list.filter(isBuyable);
  }, [entries, groups, source]);
  const candidates = useMemo(
    () => pool.filter((e) => !skipped.has(e.appid) && (!onSale || e.price!.discount > 0 || pinned.has(e.appid))),
    [pool, skipped, onSale, pinned],
  );
  // The slider stays smooth on long wishlists, because the plan may follow a moment later.
  const wanted = useDeferredValue(amount);
  const plan = useMemo(() => planBudget(candidates, Math.round(wanted * 100), goal, pinned), [candidates, wanted, goal, pinned]);

  const sum = total(plan.games);
  const limit = Math.round(wanted * 100);
  const saved = sum.regular - sum.final;
  const skippedHere = pool.filter((e) => skipped.has(e.appid)).length;
  const top = Math.max(100, Math.ceil(amount / 50) * 50);

  return (
    <main>
      <section className="border-b border-line bg-panel">
        <div className="page py-5 sm:py-8">
          <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">Budget planner</h1>
          <p className="mt-2 max-w-[60ch] text-ink/90 sm:text-lg">Set an amount to see the best set of games it can buy today.</p>
        </div>
      </section>
      <div className="page grid grid-cols-[minmax(0,1fr)] items-start gap-4 py-4 md:gap-6 md:py-6 lg:grid-cols-[230px_minmax(0,1fr)] 3xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        <GroupRail library={library} current="budget" />
        <div className="min-w-0">
          <div className="panel grid grid-cols-2 gap-x-3 gap-y-3 p-4 sm:gap-x-6">
            <div className="col-span-2">
              <label className="label" htmlFor="budget-amount">
                Budget
              </label>
              <div className="flex items-center gap-4">
                <input id="budget-amount" type="number" inputMode="decimal" min={1} step={1} className="field max-w-[120px] text-lg font-bold" value={amount || ""} onChange={(e) => change({ amount: Math.max(0, Number(e.target.value)) })} />
                <input type="range" aria-label="Budget slider" min={5} max={top} step={5} className="h-11 min-w-0 flex-1 accent-primary" value={amount} onChange={(e) => change({ amount: Number(e.target.value) })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="budget-goal">
                Choose games by
              </label>
              <select id="budget-goal" className="field" value={goal} onChange={(e) => change({ goal: e.target.value as Goal })}>
                {Object.entries(GOALS).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="budget-source">
                Choose from
              </label>
              <select id="budget-source" className="field" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Whole wishlist</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm text-soft max-sm:col-span-2">{GOALS[goal].text}</p>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 max-sm:col-span-2 sm:-mt-2">
              <input type="checkbox" className="size-5 accent-primary" checked={onSale} onChange={(e) => change({ onSale: e.target.checked })} />
              Only games on sale
            </label>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div role="status">
              {library.loading ? (
                <p className="text-soft">Loading games…</p>
              ) : (
                <>
                  <p className="text-lg">
                    {plural(sum.games, "game")} for <strong className="text-2xl">{money(sum.final)}</strong>
                    {saved > 0 && <span className="text-soft">, saves {money(saved)}</span>}
                  </p>
                  <p className="text-soft">
                    {plan.over ? `The kept games cost ${money(sum.final - limit)} more than the budget.` : `${money(limit - sum.final)} left over, from ${plural(candidates.length, "possible game")}`}
                  </p>
                </>
              )}
            </div>
            <button className="btn btn-primary max-sm:w-full" disabled={plan.games.length === 0} onClick={() => setSaving(true)}>
              <FolderPlus size={18} aria-hidden />
              Save as group
            </button>
          </div>

          <ul className="mt-4 grid gap-2">
            {plan.games.map((e) => (
              <PlanRow
                key={e.appid}
                entry={e}
                pinned={pinned.has(e.appid)}
                onPin={(on) => setPinned(toggle(pinned, e.appid, on))}
                onSkip={() => {
                  setPinned(toggle(pinned, e.appid, false));
                  setSkipped(toggle(skipped, e.appid, true));
                }}
              />
            ))}
          </ul>
          {!library.loading && plan.games.length === 0 && (
            <div className="panel p-8 text-center">
              <p className="text-lg font-semibold">No game fits yet</p>
              <p className="mt-2 text-soft">
                {candidates.length > 0
                  ? "A higher budget would help. The least expensive game costs " + money(Math.min(...candidates.map((e) => e.price!.final))) + "."
                  : onSale
                    ? 'None of these games is on sale. Turning off "Only games on sale" shows the others.'
                    : "None of these games can be bought at the moment."}
              </p>
            </div>
          )}
          {skippedHere > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-soft">
              {plural(skippedHere, "game")} skipped.
              <button className="min-h-11 font-semibold text-link underline" onClick={() => setSkipped(new Set())}>
                Bring back
              </button>
            </p>
          )}
          {plan.games.length > 0 && (
            <p className="mt-4 text-sm text-soft">
              Kept games stay in the plan while the rest is chosen around them. A saved group can carry a sale alert.{" "}
              {groups.length > 0 && (
                <Link to="/alerts" className="font-semibold text-link underline">
                  See all alerts
                </Link>
              )}
            </p>
          )}
        </div>
        <AdSpace place="side" />
      </div>

      {saving && (
        <PickDialog
          title={`Save ${plural(plan.games.length, "game")} as a group`}
          newLabel="New group"
          initialName={`Plan for ${money(limit)}`}
          maxLength={LIMITS.nameLength}
          choices={[]}
          onCreate={async (name) => {
            const group = await actions.createGroup(name, plan.games.map((e) => e.appid));
            if (group) {
              say(`Group "${group.name}" created.`);
              navigate(`/groups/${group.id}`);
            }
            return group;
          }}
          onPick={async () => null}
          onClose={() => setSaving(false)}
        />
      )}
    </main>
  );
}

function PlanRow({ entry: e, pinned, onPin, onSkip }: { entry: Entry; pinned: boolean; onPin: (on: boolean) => void; onSkip: () => void }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border bg-panel p-2.5 ${pinned ? "border-link" : "border-line"}`}>
      <Art src={e.header} name="" className="aspect-[460/215] w-[92px] shrink-0 rounded-control sm:w-[138px]" />
      <div className="min-w-0 flex-1 basis-[140px]">
        <a href={storeUrl(e.appid)} target="_blank" rel="noopener" className="inline-flex max-w-full items-center gap-1.5 font-semibold hover:text-link">
          <span className="line-clamp-2 break-words">{e.name}</span>
          <ExternalLink size={14} className="shrink-0 text-soft" aria-label="Opens Steam" />
        </a>
        <p className="text-sm text-soft">
          {[e.wishlist?.priority ? `Steam rank ${e.wishlist.priority}` : null, e.reviews ? `${e.reviews.percent}% positive` : null].filter(Boolean).join(", ")}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 max-sm:w-full">
        <PriceTag game={e} />
        <span className="flex gap-1">
          <button className={`btn px-3 ${pinned ? "border-link text-link" : ""}`} aria-pressed={pinned} aria-label={`Keep ${e.name}`} onClick={() => onPin(!pinned)}>
            <Pin size={16} aria-hidden fill={pinned ? "currentColor" : "none"} />
            {pinned ? "Kept" : "Keep"}
          </button>
          <button className="btn px-3" aria-label={`Skip ${e.name}`} onClick={onSkip}>
            <X size={16} aria-hidden />
            Skip
          </button>
        </span>
      </div>
    </li>
  );
}
