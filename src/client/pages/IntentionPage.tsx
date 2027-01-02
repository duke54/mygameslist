import { useMemo, useState } from "react";
import { ArrowRight, Eraser, Settings2, Users } from "lucide-react";
import type { Area } from "../../shared/types";
import { Dashboard, type Action } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import { AreaDialog, AreaIcon } from "../components/Intentions";
import { EMPTY_TEXT } from "../components/IntentionTray";
import { RecommendDialog } from "../components/RecommendDialog";
import { Link, plural, type Say } from "../components/ui";
import { AREA_KIND_TEXT, type Placed } from "../lib/intentions";
import { navigate } from "../lib/router";
import { usePlacing } from "../lib/useIntend";
import type { Library } from "../lib/useLibrary";

/**
 * The folder of an intention. It lists its games like any other folder. Its first line also says what it is for
 * and has the tools that carry the intention out.
 */
export function IntentionPage({ library, area, say }: { library: Library; area: Area; say: Say }) {
  const [dialog, setDialog] = useState<"edit" | "ask" | null>(null);
  const { intend } = usePlacing(library, say);
  const placed = library.placed.get(area.id) ?? NONE;
  const listed = useMemo(() => placed.map((p) => p.entry), [placed]);
  const unasked = placed.filter((p) => p.asked.length === 0).map((p) => p.entry.appid);
  const ids = listed.map((e) => e.appid);
  const close = () => setDialog(null);
  const empty = listed.length === 0;

  const actions: Action[] = [
    ...(area.kind === "friends" ? [{ label: unasked.length ? `Ask about ${plural(unasked.length, "game")}` : "Ask friends", Icon: Users, run: () => setDialog("ask"), disabled: unasked.length === 0, named: true }] : []),
    { label: "Change the intention", Icon: Settings2, run: () => setDialog("edit"), direct: true },
    ...(area.kind === "friends" ? [{ label: "Answers of friends", Icon: ArrowRight, run: () => navigate("/friends") }] : []),
    { label: "Take every game out", Icon: Eraser, run: () => void intend(ids, null), disabled: empty },
  ];
  return (
    <>
      <Folder
        library={library}
        path={`/intentions/${area.id}`}
        current={`area:${area.id}`}
        intention={area}
        listed={listed}
        say={say}
        header={(_, state) => (
          <Dashboard
            library={library}
            name={area.title}
            about={shortAbout(area, placed, unasked.length)}
            icon={<AreaIcon kind={area.kind} size={24} className="text-link" />}
            games={listed}
            ready={area.kind !== "now" && area.kind !== "open" ? placed.filter((p) => p.ready).map((p) => p.entry) : undefined}
            state={state}
            buy={area.kind !== "open"}
            actions={actions}
            say={say}
          />
        )}
        empty={
          <>
            <p className="text-lg font-semibold">No games here yet</p>
            <p className="mt-2 text-soft">{EMPTY_TEXT[area.kind]}</p>
            <Link to="/" className="btn btn-primary mt-5">
              Go to the wishlist
            </Link>
          </>
        }
      />
      {dialog === "edit" && <AreaDialog library={library} area={area} say={say} onClose={close} />}
      {dialog === "ask" && <RecommendDialog asking library={library} appids={unasked} say={say} onClose={close} />}
    </>
  );
}

const NONE: Placed[] = [];
const some = (count: number, text: string) => (count > 0 ? [`${count.toLocaleString("en")} ${text}`] : []);

/** One short sentence about the intention, which stands beside its title. */
function shortAbout(area: Area, placed: Placed[], unasked: number): string {
  if (area.kind === "price") return `Sends a message once ${area.percent !== null ? `a game is ${area.percent}% off or more` : "a game costs less than when added"}.`;
  if (area.kind === "friends") {
    const ready = placed.filter((p) => p.ready).length;
    const parts = [...some(ready, "confirmed"), ...some(unasked, "not asked about yet")];
    return `A game is ready once a friend confirms.${parts.length ? ` Now: ${parts.join(", ")}.` : ""}`;
  }
  return area.kind === "now" ? AREA_KIND_TEXT.now.about : "Keeps games together until a decision is made.";
}
