import { useMemo, useState } from "react";
import { ArrowRight, Eraser, FolderPlus, Inbox, Settings2, Users } from "lucide-react";
import type { Area } from "../../shared/types";
import { Dashboard, type Action } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import { AreaDialog, AreaIcon } from "../components/Intentions";
import { COLLECTION_TEXT, EMPTY_TEXT } from "../components/IntentionTray";
import { RecommendDialog } from "../components/RecommendDialog";
import { SaveCollection } from "../components/SaveCollection";
import { Link, plural, type Say } from "../components/ui";
import { AREA_KIND_TEXT, COLLECTION_ID, type Placed } from "../lib/intentions";
import { navigate } from "../lib/router";
import { usePlacing } from "../lib/useIntend";
import type { Library } from "../lib/useLibrary";

/**
 * The folder of an intention, or the Collection with null. It lists its games like any other folder. Its
 * first line also says what it is for and has the tools that carry the intention out.
 */
export function IntentionPage({ library, area, say }: { library: Library; area: Area | null; say: Say }) {
  const { entries, collection } = library;
  const [dialog, setDialog] = useState<"edit" | "ask" | "save" | null>(null);
  const { intend, takeOut } = usePlacing(library, say);
  const placed = (area && library.placed.get(area.id)) || NONE;
  const listed = useMemo(() => (area ? placed.map((p) => p.entry) : collection.flatMap((id) => entries.get(id) ?? [])), [area, placed, collection, entries]);
  const unasked = placed.filter((p) => p.asked.length === 0).map((p) => p.entry.appid);
  const ids = listed.map((e) => e.appid);
  const close = () => setDialog(null);
  const title = area?.title ?? "Collection";
  const empty = listed.length === 0;

  const actions: Action[] = [
    ...(area?.kind === "friends" ? [{ label: unasked.length ? `Ask about ${plural(unasked.length, "game")}` : "Ask friends", Icon: Users, run: () => setDialog("ask"), disabled: unasked.length === 0, named: true }] : []),
    ...(area ? [{ label: "Change the intention", Icon: Settings2, run: () => setDialog("edit"), direct: true }] : [{ label: "Save as a folder", Icon: FolderPlus, run: () => setDialog("save"), disabled: empty, direct: true }]),
    ...(area?.kind === "friends" ? [{ label: "Answers of friends", Icon: ArrowRight, run: () => navigate("/friends") }] : []),
    { label: "Take every game out", Icon: Eraser, run: () => (area ? void intend(ids, null) : takeOut(ids)), disabled: empty },
  ];
  return (
    <>
      <Folder
        library={library}
        path={`/intentions/${area?.id ?? COLLECTION_ID}`}
        current={`area:${area?.id ?? COLLECTION_ID}`}
        intention={{ id: area?.id ?? COLLECTION_ID, title }}
        listed={listed}
        say={say}
        header={(_, state) => (
          <Dashboard
            library={library}
            name={title}
            about={shortAbout(area, placed, unasked.length)}
            icon={area ? <AreaIcon kind={area.kind} size={24} className="text-link" /> : <Inbox size={24} className="shrink-0 text-soft" aria-hidden />}
            games={listed}
            ready={area && area.kind !== "now" && area.kind !== "open" ? placed.filter((p) => p.ready).map((p) => p.entry) : undefined}
            state={state}
            buy={area?.kind !== "open"}
            actions={actions}
            say={say}
          />
        )}
        empty={
          <>
            <p className="text-lg font-semibold">No games here yet</p>
            <p className="mt-2 text-soft">{area ? EMPTY_TEXT[area.kind] : COLLECTION_TEXT}</p>
            <Link to="/" className="btn btn-primary mt-5">
              Go to the wishlist
            </Link>
          </>
        }
      />
      {dialog === "edit" && area && <AreaDialog library={library} area={area} say={say} onClose={close} />}
      {dialog === "ask" && <RecommendDialog asking library={library} appids={unasked} say={say} onClose={close} />}
      {dialog === "save" && <SaveCollection library={library} say={say} onClose={close} />}
    </>
  );
}

const NONE: Placed[] = [];
const some = (count: number, text: string) => (count > 0 ? [`${count.toLocaleString("en")} ${text}`] : []);

/** One short sentence about the intention, which stands beside its title. */
function shortAbout(area: Area | null, placed: Placed[], unasked: number): string {
  if (!area) return "For games that belong together without an intention.";
  if (area.kind === "price") return `Sends a message once ${area.percent !== null ? `a game is ${area.percent}% off or more` : "a game costs less than when added"}.`;
  if (area.kind === "friends") {
    const ready = placed.filter((p) => p.ready).length;
    const parts = [...some(ready, "confirmed"), ...some(unasked, "not asked about yet")];
    return `A game is ready once a friend confirms.${parts.length ? ` Now: ${parts.join(", ")}.` : ""}`;
  }
  return area.kind === "now" ? AREA_KIND_TEXT.now.about : "Keeps games together until a decision is made.";
}
