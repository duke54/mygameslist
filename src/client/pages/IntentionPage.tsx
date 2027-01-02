import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Eraser, FolderPlus, Inbox, Settings2, Users } from "lucide-react";
import type { Area } from "../../shared/types";
import { Dashboard, type Action } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import { AreaDialog, AreaIcon } from "../components/Intentions";
import { COLLECTION_TEXT, EMPTY_TEXT } from "../components/IntentionTray";
import { RecommendDialog } from "../components/RecommendDialog";
import { SaveCollection } from "../components/SaveCollection";
import { Link, plural, type Say } from "../components/ui";
import { CLASSIC } from "../lib/design";
import { isAvailable } from "../lib/games";
import { AREA_KIND_TEXT, COLLECTION_ID, type Placed } from "../lib/intentions";
import { navigate } from "../lib/router";
import { usePinned } from "../lib/stack";
import { usePlacing } from "../lib/useIntend";
import type { Library } from "../lib/useLibrary";

/**
 * The folder of an intention, or the Collection with null. It lists its games like any other folder. Below its
 * name it has the tools that carry the intention out, which no other folder has.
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
    ...(area?.kind === "friends" ? [{ label: CLASSIC && unasked.length ? `Ask about ${plural(unasked.length, "game")}` : "Ask friends", Icon: Users, run: () => setDialog("ask"), disabled: unasked.length === 0, named: CLASSIC }] : []),
    ...(area ? [{ label: "Change the intention", Icon: Settings2, run: () => setDialog("edit"), direct: true }] : [{ label: "Save as a folder", Icon: FolderPlus, run: () => setDialog("save"), disabled: empty, direct: true }]),
    ...(CLASSIC && area?.kind === "friends" ? [{ label: "Answers of friends", Icon: ArrowRight, run: () => navigate("/friends") }] : []),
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
            note={area && !CLASSIC ? "(intention)" : undefined}
            about={CLASSIC ? shortAbout(area, placed, unasked.length) : undefined}
            icon={area ? <AreaIcon kind={area.kind} size={24} className="text-link" /> : <Inbox size={24} className="shrink-0 text-soft" aria-hidden />}
            games={listed}
            ready={area && area.kind !== "now" && area.kind !== "open" ? placed.filter((p) => p.ready).map((p) => p.entry) : undefined}
            state={state}
            buy={area?.kind !== "open"}
            actions={actions}
            say={say}
            band={!CLASSIC && <Tools area={area} placed={placed} unasked={unasked.length} count={listed.length} onEdit={() => setDialog("edit")} onAsk={() => setDialog("ask")} onSave={() => setDialog("save")} />}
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

interface ToolsProps {
  area: Area | null;
  placed: Placed[];
  unasked: number;
  count: number;
  onEdit: () => void;
  onAsk: () => void;
  onSave: () => void;
}

/** One short sentence about the intention, which stands beside its title in the classic design. */
function shortAbout(area: Area | null, placed: Placed[], unasked: number): string {
  if (!area) return "For games that belong together without an intention.";
  if (area.kind === "price") return `Sends a message once ${area.percent !== null ? `a game is ${area.percent}% off or more` : "a price is lower than when the game was added"}.`;
  if (area.kind === "friends") {
    const ready = placed.filter((p) => p.ready).length;
    const parts = [...some(ready, "confirmed"), ...some(unasked, "not asked about yet")];
    return `A game is ready once a friend confirms.${parts.length ? ` Now: ${parts.join(", ")}.` : ""}`;
  }
  return area.kind === "now" ? AREA_KIND_TEXT.now.about : "Keeps games together until a decision is made.";
}

/** What the site can do for this intention, and how far it has come. Later tools for an intention belong here. */
function Tools({ area, placed, unasked, count, onEdit, onAsk, onSave }: ToolsProps) {
  const ready = placed.filter((p) => p.ready).length;
  const band = usePinned("band");
  const strip = (Icon: ReactNode, text: string, buttons: ReactNode) => (
    <div ref={band} data-top data-still role="group" aria-label="Tools of the intention" className="z-8 pinned:sticky pinned:top-(--top-band) flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-chosen px-3 py-1.5 text-sm lg:px-4">
      {Icon}
      <p className="min-w-0 flex-1 basis-56">{text}</p>
      {buttons}
    </div>
  );
  if (!area) {
    return strip(
      <Inbox size={18} className="shrink-0 text-link" aria-hidden />,
      count ? "A place for games that belong together without an intention." : "Games without an intention can wait here.",
      <button className="btn btn-small px-3" onClick={onSave} disabled={count === 0}>
        <FolderPlus size={16} aria-hidden />
        Save as a folder
      </button>,
    );
  }
  const icon = <AreaIcon kind={area.kind} className="text-link" />;
  const change = (
    <button className="btn btn-small px-3" onClick={onEdit}>
      <Settings2 size={16} aria-hidden />
      {area.kind === "price" ? "Change the price rule" : "Change"}
    </button>
  );
  if (area.kind === "friends") {
    const waiting = placed.filter((p) => !p.ready && p.asked.some((a) => a.answer === null)).length;
    const parts = [...some(ready, "confirmed"), ...some(waiting, "waiting for an answer"), ...some(unasked, "not asked about yet")];
    return strip(
      icon,
      `${AREA_KIND_TEXT.friends.about}${parts.length ? ` Now: ${parts.join(", ")}.` : ""}`,
      <>
        <button className="btn btn-primary btn-small px-3" onClick={onAsk} disabled={unasked === 0}>
          <Users size={16} aria-hidden />
          {unasked ? `Ask friends about ${plural(unasked, "game")}` : "Ask friends"}
        </button>
        <Link to="/friends" className="btn btn-small px-3">
          Answers
          <ArrowRight size={16} aria-hidden />
        </Link>
        {change}
      </>,
    );
  }
  if (area.kind === "price") {
    const rule = area.percent !== null ? `${area.percent}% off or more` : "any price below the one on the day of placing";
    return strip(icon, `Waits for ${rule}. ${placed.length ? `${ready.toLocaleString("en")} of ${plural(placed.length, "game")} ${ready === 1 ? "is" : "are"} low enough now.` : ""} A message follows as soon as a price is low enough.`, change);
  }
  if (area.kind === "now") {
    const open = placed.filter((p) => isAvailable(p.entry)).length;
    return strip(icon, `${AREA_KIND_TEXT.now.about}${placed.length > open ? ` ${plural(placed.length - open, "game")} cannot be acquired yet.` : ""}`, change);
  }
  return strip(icon, AREA_KIND_TEXT.open.about, change);
}
