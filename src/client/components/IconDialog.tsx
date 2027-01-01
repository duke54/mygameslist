import { lazy, Suspense, useState } from "react";
import { Check, FolderIcon } from "lucide-react";
import { GroupIcon, ICON_COLORS, iconParts, type IconColor } from "./GroupIcon";
import { Dialog } from "./ui";

const Choices = lazy(() => import("./IconChoices"));

/** Chooses an icon and its colour for one or more groups. */
export function IconDialog({ title, icon, onSave, onClose }: { title: string; /** The icon in use. */ icon: string | null; onSave: (icon: string | null) => Promise<unknown>; onClose: () => void }) {
  const [first, firstColor] = iconParts(icon ?? "");
  const [name, setName] = useState(first);
  const [color, setColor] = useState<IconColor | null>(firstColor);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = name ? (color ? `${name}.${color}` : name) : null;
  const save = async () => {
    setBusy(true);
    const done = await onSave(chosen);
    setBusy(false);
    if (done) onClose();
  };
  return (
    <Dialog title={title} onClose={onClose} size="wide">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-48">
          <label className="label" htmlFor="icon-search">
            Find an icon
          </label>
          <input id="icon-search" data-focus type="search" className="field" placeholder="cat, sword, 7, cozy" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <fieldset>
          <legend className="label">Colour</legend>
          <div className="flex min-h-11 flex-wrap items-center gap-1">
            {[null, ...(Object.keys(ICON_COLORS) as IconColor[])].map((c) => (
              <label key={c ?? "violet"} className="relative flex size-8 cursor-pointer items-center justify-center rounded-full has-checked:outline-2 has-checked:outline-ink has-focus-visible:outline-2 has-focus-visible:outline-link touch:size-10" title={c ?? "violet"}>
                <input type="radio" name="icon-color" className="sr-only" checked={color === c} onChange={() => setColor(c)} aria-label={c ?? "violet"} />
                <span className="size-6 rounded-full bg-link" style={c ? { background: ICON_COLORS[c] } : undefined} />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="mt-3 h-[min(46vh,430px)] overflow-y-auto overscroll-contain rounded-control border border-line p-2 [scrollbar-width:thin]" tabIndex={-1}>
        <Suspense fallback={<p className="p-3 text-soft">Loading the icons…</p>}>
          <Choices text={text} chosen={name} color={color} onChoose={setName} />
        </Suspense>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <span className="mr-auto flex items-center gap-2 text-soft">
          <GroupIcon icon={chosen} size={34} />
          <span className="text-sm">{chosen ? "Chosen icon" : "Folder"}</span>
        </span>
        <button className="btn" disabled={name === ""} onClick={() => setName("")}>
          <FolderIcon size={18} aria-hidden />
          Use the folder
        </button>
        <button className="btn btn-primary" disabled={busy || chosen === icon} onClick={() => void save()}>
          <Check size={18} aria-hidden />
          Save
        </button>
      </div>
    </Dialog>
  );
}
