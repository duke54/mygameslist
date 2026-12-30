import { useState, type FormEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Dialog } from "./ui";

interface Props {
  title: string;
  /** Something to know before choosing. */
  note?: ReactNode;
  /** Existing groups or tags to choose from. */
  choices: { key: string; name: string; note: string }[];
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
export function PickDialog({ title, note, choices, newLabel, initialName = "", maxLength, onPick, onCreate, onClose }: Props) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const run = async (work: Promise<unknown>) => {
    setBusy(true);
    const done = await work;
    setBusy(false);
    if (done) onClose();
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    if (onCreate && name.trim()) void run(onCreate(name.trim()));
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
            <input id="pick-new" data-focus className="field" maxLength={maxLength} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-primary" disabled={busy || !name.trim()}>
              <Plus size={18} aria-hidden />
              Create
            </button>
          </div>
        </form>
      )}
      {choices.length > 0 && (
        <ul className="mt-5 grid first:mt-0 max-h-[45vh] gap-2 overflow-y-auto">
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
