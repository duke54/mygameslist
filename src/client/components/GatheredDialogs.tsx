import { useEffect, useRef, useState } from "react";
import { Layers, TrendingDown } from "lucide-react";
import type { Group } from "../../shared/types";
import type { Library } from "../lib/useLibrary";
import { AlertForm, PriceWait } from "./AlertDialog";
import { RecommendDialog } from "./RecommendDialog";
import { SaveFolder } from "./SaveFolder";
import { ShareDialog } from "./ShareDialog";
import { Dialog, plural, type Say } from "./ui";

interface Props {
  kind: "share" | "alert" | "recommend";
  library: Library;
  /** The games of the Collection at the moment the window opened. They leave it while the window is open. */
  appids: number[];
  say: Say;
  /** Puts the games in a new folder, and returns it with a way back. */
  onKeep: (name: string, appids: number[]) => Promise<{ folder: Group; undo: () => void } | null>;
  /** Gives the games the intention that waits for lower prices. Returns false if that failed. */
  onWait: (appids: number[], targets: [appid: number, target: number][]) => Promise<boolean>;
  onClose: () => void;
}

/** The actions of the Collection that need a place for its games first: a folder of their own, or an intention. */
export function GatheredDialogs({ kind, library, appids, say, onKeep, onWait, onClose }: Props) {
  const [kept, setKept] = useState<{ id: string; undo: () => void } | null>(null);
  const [each, setEach] = useState(true);
  /** What the action has to say. It is said with the way back once the window is closed, because the window covers messages. */
  const words = useRef("");
  const folder = library.groups.find((g) => g.id === kept?.id) ?? null;
  const games = appids.flatMap((id) => library.entries.get(id) ?? []);
  const step = (suggestion: string, before: string, list = appids) => (
    <SaveFolder
      library={library}
      appids={list}
      suggestion={suggestion}
      folder={folder}
      before={before}
      onLeave={onClose}
      onSave={async (name, ids) => {
        const made = await onKeep(name, ids);
        if (made) setKept({ id: made.folder.id, undo: made.undo });
      }}
    />
  );
  const later = (text: string) => void (words.current = text);

  // The message names the folder, and "Undo" puts the games back.
  const end = useRef(() => {});
  end.current = () => {
    if (folder) say(`${words.current ? `${words.current} ` : ""}"${folder.name}" holds ${plural(folder.appids.length, "game")} of the Collection.`, { label: "Undo", run: kept!.undo });
  };
  useEffect(() => () => end.current(), []);

  if (kind === "share") return <ShareDialog group={folder} title={`Share ${plural(appids.length, "game")}`} step={step("Shared with Friends", "Create a link")} library={library} say={say} onClose={onClose} />;
  if (kind === "recommend") return <RecommendDialog library={library} appids={appids} step={{ done: folder !== null, draw: (list) => step("Recommended to Friends", "Send", list) }} say={later} onClose={onClose} />;
  const choice = (on: boolean, Icon: typeof Layers, name: string, pick: () => void) => (
    <button type="button" role="radio" aria-checked={on} className={`btn min-w-0 flex-1 px-2 ${on ? "border-link bg-tint text-on-tint" : ""}`} disabled={folder !== null && !on} onClick={pick}>
      <Icon size={18} className="max-sm:hidden" aria-hidden />
      {name}
    </button>
  );
  return (
    <Dialog title={`Alert for ${plural(appids.length, "game")}`} onClose={onClose}>
      <div role="radiogroup" aria-label="What the alert watches" className="mb-4 flex gap-2">
        {choice(each, TrendingDown, "For each game", () => setEach(true))}
        {choice(!each, Layers, "For all together", () => setEach(false))}
      </div>
      {each ? (
        <PriceWait
          library={library}
          games={games}
          say={say}
          onWait={async (targets) => {
            if (await onWait(appids, targets)) onClose();
          }}
        />
      ) : (
        <AlertForm library={library} group={folder} games={games} say={later} onClose={onClose} step={(name) => step(name, "Save alert")} />
      )}
    </Dialog>
  );
}

