import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Inbox, Trash2, Users, X } from "lucide-react";
import { sameName } from "../../shared/names";
import { AREA_KINDS, LIMITS, type Area, type AreaKind } from "../../shared/types";
import type { Entry } from "../lib/games";
import { ANSWER_TEXT, AREA_KIND_TEXT, COLLECTION_ID, type Placed } from "../lib/intentions";
import type { Intend } from "../lib/useIntend";
import type { Library } from "../lib/useLibrary";
import { Picture } from "./Person";
import { RecommendDialog } from "./RecommendDialog";
import { Dialog, plural, type Say } from "./ui";

/** The picture of an intention. Games without one have an empty circle. */
export function AreaIcon({ kind, size = 18, className = "" }: { kind: AreaKind; size?: number; className?: string }) {
  const { Icon } = AREA_KIND_TEXT[kind];
  return <Icon size={size} className={`shrink-0 ${className}`} aria-hidden />;
}

/** Shows the intention for a game, and changes it. The control of the device itself is used, which works well on phones. */
export function IntentionPicker({ entry, areas, onIntend, className = "" }: { entry: Entry; areas: Area[]; onIntend: Intend; className?: string }) {
  const { area, collected } = entry;
  const name = area?.title ?? (collected ? "Collection" : null);
  return (
    <span data-still className={`relative inline-flex min-h-7 max-w-full min-w-0 items-center gap-1.5 rounded-control border px-2 text-sm font-semibold focus-within:outline-2 focus-within:outline-link hover:border-link touch:min-h-11 ${name ? "border-transparent bg-tint text-on-tint" : "border-dashed border-line text-soft"} ${className}`}>
      {area && <AreaIcon kind={area.kind} size={15} />}
      {collected && !area && <Inbox size={15} className="shrink-0" aria-hidden />}
      <span className="truncate" aria-hidden>
        {name ?? "Decide…"}
      </span>
      <select className="absolute inset-0 size-full cursor-pointer opacity-0" aria-label={`Intention for ${entry.name}`} title={name ? `Intention: ${name}` : "Decide what to do with this game"} value={area?.id ?? (collected ? COLLECTION_ID : "")} onChange={(e) => void onIntend([entry.appid], e.target.value || null)}>
        <option value="">No intention yet</option>
        {areas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.title}
          </option>
        ))}
        <option value={COLLECTION_ID}>Collection</option>
      </select>
    </span>
  );
}

/** What is planned for one game: its intention, and what that needs, such as a price or the answers of friends. */
export function PlanPanel({ entry, library, onIntend, say }: { entry: Entry; library: Library; onIntend: Intend; say: Say }) {
  const { areas, placed, actions } = library;
  const { area, appid } = entry;
  const plan = area && placed.get(area.id)?.find((p) => p.entry.appid === appid);
  const [asking, setAsking] = useState(false);
  return (
    <div className="grid gap-3">
      <div>
        <label className="label" htmlFor={`intention-${appid}`}>
          Intention
        </label>
        <select id={`intention-${appid}`} className="field" value={area?.id ?? (entry.collected ? COLLECTION_ID : "")} onChange={(e) => void onIntend([appid], e.target.value || null)}>
          <option value="">No intention yet</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
          <option value={COLLECTION_ID}>Collection</option>
        </select>
        {plan?.text && <p className={`mt-1.5 text-sm ${plan.ready ? "font-semibold text-good" : "text-soft"}`}>{plan.text}</p>}
      </div>
      {area?.kind === "price" && plan && !entry.isFree && <Target key={`${appid} ${plan.game.target}`} area={area} plan={plan} library={library} say={say} />}
      {area?.kind === "friends" && plan && (
        <div>
          {plan.asked.length > 0 && (
            <ul className="mb-2 grid gap-1">
              {plan.asked.map(({ friend, answer }) => (
                <li key={friend.id} className="flex items-center gap-2">
                  <Picture person={friend} size={26} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{friend.name}</span>
                  <span className={`text-sm ${answer === "yes" || answer === "owned" ? "font-semibold text-good" : "text-soft"}`}>{answer ? ANSWER_TEXT[answer] : "No answer yet"}</span>
                  <button className="btn btn-quiet btn-icon btn-small" aria-label={`Withdraw the question to ${friend.name}`} title="Withdraw the question" onClick={() => void actions.withdrawAsk(appid, friend.id)}>
                    <X size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button className="btn w-full" onClick={() => setAsking(true)}>
            <Users size={18} aria-hidden />
            {plan.asked.length ? "Ask more friends" : "Ask friends"}
          </button>
        </div>
      )}
      {asking && <RecommendDialog asking library={library} appids={[appid]} say={say} onClose={() => setAsking(false)} />}
    </div>
  );
}

function Target({ area, plan, library, say }: { area: Area; plan: Placed; library: Library; say: Say }) {
  const { money, actions } = library;
  const { appid, target } = plan.game;
  const [amount, setAmount] = useState(target === null ? "" : String(target / 100));
  const cents = Math.round(Number(amount) * 100);
  const save = async (value: number | null) => {
    if (await actions.setTarget(appid, value)) say(value === null ? "The rule of the intention counts again." : `A message follows once the price is ${money(value)} or less.`);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(cents > 0 ? cents : null);
      }}
    >
      <label className="label" htmlFor={`target-${appid}`}>
        Price to wait for, in {money(0).replace(/[\d.,\s]+/, "").trim() || "local currency"}
      </label>
      <div className="flex gap-2">
        <input id={`target-${appid}`} type="number" inputMode="decimal" min={0} step={0.01} className="field" placeholder={area.percent !== null ? `${area.percent}% off or more` : "Any lower price"} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button className="btn" disabled={(target === null && !(cents > 0)) || cents === target}>
          Set
        </button>
      </div>
    </form>
  );
}

/** The plan for a game in a window of its own, for the narrow columns of the tray. */
export function PlanDialog({ entry, library, onIntend, say, onClose }: { entry: Entry; library: Library; onIntend: Intend; say: Say; onClose: () => void }) {
  return (
    <Dialog title={entry.name} onClose={onClose}>
      <PlanPanel entry={entry} library={library} onIntend={onIntend} say={say} />
      <p className="mt-4 text-sm text-soft">The game still belongs to its folder and keeps its tags. Without an intention, it is shown in its list again.</p>
    </Dialog>
  );
}

const PERCENTS = [10, 25, 33, 50, 66, 75, 80, 90];

/** Makes an intention, or changes one: its title, and how it is carried out. */
export function AreaDialog({ library, area, appids = [], say, onDone, onClose }: { library: Library; area: Area | null; /** Games that a new one starts with. */ appids?: number[]; say: Say; onDone?: () => void; onClose: () => void }) {
  const { areas, actions } = library;
  const [title, setTitle] = useState(area?.title ?? "");
  const [kind, setKind] = useState<AreaKind>(area?.kind ?? "open");
  const [percent, setPercent] = useState(area?.percent ?? null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const taken = areas.some((a) => a.id !== area?.id && sameName(a.title, title));
  const at = areas.findIndex((a) => a.id === area?.id);
  // The window would show an intention that is gone.
  const gone = area !== null && at < 0;
  useEffect(() => {
    if (gone) onClose();
  }, [gone]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const change = { title: title.trim(), kind, percent: kind === "price" ? percent : null };
    setBusy(true);
    const saved = area ? await actions.updateArea(area.id, change) : await actions.createArea(change.title, change.kind, change.percent);
    if (saved && !area && appids.length) await actions.placeInArea(appids, saved.id);
    setBusy(false);
    if (!saved) return;
    say(area ? `"${saved.title}" saved.` : `Intention "${saved.title}" added${appids.length ? ` with ${plural(appids.length, "game")}` : ""}.`);
    onDone?.();
    onClose();
  };
  const move = (by: number) => {
    const ids = areas.map((a) => a.id);
    ids.splice(at + by, 0, ...ids.splice(at, 1));
    void actions.orderAreas(ids);
  };
  return (
    <Dialog title={area ? "Change the intention" : "New intention"} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <div>
          <label className="label" htmlFor="area-title">
            Title
          </label>
          <input id="area-title" data-focus className="field" required maxLength={LIMITS.nameLength} placeholder="Such as: Play this winter" value={title} onChange={(e) => setTitle(e.target.value)} aria-describedby="area-hint" />
          <p id="area-hint" role="status" className="mt-1 min-h-5 text-sm text-dynamic">
            {taken && "Another intention has this title already."}
          </p>
        </div>
        <fieldset className="grid min-w-0 gap-1.5">
          <legend className="label">How it is carried out</legend>
          {AREA_KINDS.map((k) => {
            const { name, about } = AREA_KIND_TEXT[k];
            return (
              <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2 ${kind === k ? "border-link bg-chosen" : "border-line"}`}>
                <input type="radio" name="kind" className="mt-1 size-4 shrink-0 accent-primary" checked={kind === k} onChange={() => setKind(k)} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{name}</span>
                  <span className="block text-sm text-soft">{about}</span>
                </span>
                <AreaIcon kind={k} className="mt-0.5 text-soft" />
              </label>
            );
          })}
        </fieldset>
        {kind === "price" && (
          <div>
            <label className="label" htmlFor="area-percent">
              Low enough for a message
            </label>
            <select id="area-percent" className="field" value={percent ?? ""} onChange={(e) => setPercent(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Any price below the one on the day of placing</option>
              {[...new Set([...PERCENTS, ...(percent ? [percent] : [])])].sort((a, b) => a - b).map((p) => (
                <option key={p} value={p}>
                  {p}% off or more
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-soft">Each game can also have a price of its own.</p>
          </div>
        )}
        <button className="btn btn-primary" disabled={busy || taken || !title.trim()}>
          <Check size={18} aria-hidden />
          {area ? "Save" : "Add"}
        </button>
      </form>
      {area && (
        <div className="mt-4 border-t border-line pt-4">
          <div className="flex gap-2 [&>*]:flex-1">
            <button className="btn px-2" disabled={at <= 0} onClick={() => move(-1)}>
              <ArrowLeft size={18} aria-hidden />
              Earlier
            </button>
            <button className="btn px-2" disabled={at >= areas.length - 1} onClick={() => move(1)}>
              Later
              <ArrowRight size={18} aria-hidden />
            </button>
            <button className="btn px-2" aria-expanded={deleting} onClick={() => setDeleting(!deleting)}>
              <Trash2 size={18} aria-hidden />
              Delete
            </button>
          </div>
          {deleting && (
            <div className="mt-3 rounded-control border border-deal p-3">
              <p>
                {area.games.length ? `${plural(area.games.length, "game")} will have no intention.` : "No game has this intention."} Folders, tags and the wishlist stay as they are.
              </p>
              <button
                className="btn mt-3 w-full border-deal"
                onClick={async () => {
                  if (await actions.deleteArea(area.id)) say(`Intention "${area.title}" deleted.`);
                }}
              >
                Delete "{area.title}"
              </button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
