import { useState, type FormEvent } from "react";
import { LIMITS } from "../../shared/types";
import { sameName } from "../../shared/names";
import { Dialog } from "./ui";

export function RenameDialog({ name: before, what = "folder", taken = [], onSave, onClose }: { name: string; what?: string; /** Names that are in use already. */ taken?: string[]; onSave: (name: string) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState(before);
  const used = taken.some((t) => sameName(t, name));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && !used && (await onSave(name.trim()))) onClose();
  };
  return (
    <Dialog title={`Rename the ${what}`} onClose={onClose}>
      <form onSubmit={save}>
        <label className="label" htmlFor="group-name">
          New name
        </label>
        <input id="group-name" data-focus className="field" maxLength={LIMITS.nameLength} value={name} onChange={(e) => setName(e.target.value)} />
        <p role="status" className="mt-1.5 min-h-6 text-sm text-dynamic">
          {used && `Another ${what} has this name already.`}
        </p>
        <button className="btn btn-primary mt-2 w-full" disabled={used || !name.trim()}>
          Save
        </button>
      </form>
    </Dialog>
  );
}
