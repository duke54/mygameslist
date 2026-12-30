import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Plus } from "lucide-react";
import { sameName } from "../../shared/names";
import { Dialog } from "./ui";

interface Props {
  title: string;
  /** Something to know before choosing. */
  note?: ReactNode;
  /** Existing groups or tags to choose from. `label` is the name by itself, where `name` says more. */
  choices: { key: string; name: string; note: string; label?: string }[];
  /** Names in use that are no choice here, such as that of the group the games are in. */
  taken?: string[];
  /** What the field for a new one is called. Needed with `onCreate`. */
  newLabel?: string;
  initialName?: string;
  maxLength?: number;
  onPick: (key: string) => Promise<unknown>;
  /** Without it, only the choices are offered. */
  onCreate?: (name: string) => Promise<unknown>;
  onClose: () => void;
}

/** Puts the selected games into an existing group or tag, or into a new one. */
export function PickDialog({ title, note, choices, newLabel, initialName = "", maxLength, taken = [], onPick, onCreate, onClose }: Props) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const run = async (work: Promise<unknown>) => {
    setBusy(true);
    const done = await work;
    setBusy(false);
    if (done) onClose();
  };
  /** The choice that has the typed name already. A second one of that name is not made. */
  const same = choices.find((c) => sameName(c.label ?? c.name, name));
  const used = !same && taken.some((t) => sameName(t, name));
  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!onCreate || !name.trim() || used) return;
    void run(same ? onPick(same.key) : onCreate(name.trim()));
  };
  return (
    <Dialog title={title} onClose={onClose}>
      {note && <p className="mb-3 text-soft">{note}</p>}
      {onCreate && (
        <form onSubmit={create}>
          <label className="label" htmlFor="pick-new">
            {newLabel}
          </label>
          <div className="flex gap-2">
            <input id="pick-new" data-focus className="field" maxLength={maxLength} value={name} onChange={(e) => setName(e.target.value)} aria-describedby="pick-hint" />
            <button className="btn btn-primary" disabled={busy || used || !name.trim()}>
              {same ? <Check size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
              {same ? "Use it" : "Create"}
            </button>
          </div>
          {/* The line is always there, so that typing does not move the choices. */}
          <p id="pick-hint" role="status" className="mt-1.5 min-h-6 text-sm text-dynamic">
            {same && `"${same.label ?? same.name}" exists already. "Use it" adds to it.`}
            {used && `"${name.trim()}" is in use already. Another name is needed.`}
          </p>
        </form>
      )}
      {choices.length > 0 && (
        <ul aria-label="Existing ones to choose from" className={`grid max-h-[45vh] gap-2 overflow-y-auto ${onCreate ? "mt-2" : ""}`}>
          {choices.map((c) => (
            <li key={c.key}>
              <button className="btn w-full justify-between" disabled={busy} onClick={() => run(onPick(c.key))}>
                <span className="truncate">{c.name}</span>
                <span className="text-sm text-soft">{c.note}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
