import { useState, type FormEvent } from "react";
import { LIMITS } from "../../shared/types";
import { Dialog } from "./ui";

export function RenameDialog({ name: before, onSave, onClose }: { name: string; onSave: (name: string) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState(before);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && (await onSave(name.trim()))) onClose();
  };
  return (
    <Dialog title="Rename the group" onClose={onClose}>
      <form onSubmit={save}>
        <label className="label" htmlFor="group-name">
          Group name
        </label>
        <input id="group-name" data-focus className="field" maxLength={LIMITS.nameLength} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary mt-4 w-full" disabled={!name.trim()}>
          Save
        </button>
      </form>
    </Dialog>
  );
}
