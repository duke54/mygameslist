import { createContext, useContext, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import type { Library } from "../lib/useLibrary";
import { useGroupBox } from "../lib/drag";
import { trayHeight, useTray } from "../lib/tray";
import { Groups, useSelectingGroups } from "../lib/groupSelection";
import { GroupBar } from "./GroupBar";
import { GroupRail } from "./GroupRail";
import { Footer } from "./Header";
import { NewGroupDialog } from "./GroupDialogs";
import { IntentionTray } from "./IntentionTray";
import { AdSpace, SelectionBox, type Say } from "./ui";

const Area = createContext<RefObject<HTMLElement | null>>({ current: null });

/** The part of the page where games can be selected and dragged: the folders, the list and the space around them. */
export const useArea = () => useContext(Area);

/**
 * The frame around every list. The folders on the left stay in place, and only the middle column changes
 * when another folder is opened, as in a desktop program.
 */
export function Workspace({ library, current, say, children }: { library: Library; /** A group, "dynamic:" or "area:" with an ID, "recommended", "alerts", "budget", "savings", or null for the wishlist. */ current: string | null; say: Say; children: ReactNode }) {
  const area = useRef<HTMLElement>(null);
  const [tray] = useTray();
  const [naming, setNaming] = useState(false);
  const selecting = useSelectingGroups(library.groups);
  const box = useGroupBox(area, selecting);
  // Lists have their filters on the right, where the other pages have an advertisement space.
  const lists = !["alerts", "budget", "savings"].includes(current ?? "");
  return (
    <Area value={area}>
      <Groups value={selecting}>
      <main ref={area} style={{ "--tray": trayHeight(tray) } as CSSProperties} className="grid grid-cols-[minmax(0,1fr)] items-start lg:grid-cols-[256px_minmax(0,1fr)]">
        <div className="min-w-0 border-line bg-panel max-lg:border-b lg:sticky lg:top-(--bar) lg:h-[calc(100dvh-var(--bar)-var(--nav))] lg:border-r">
          <GroupRail library={library} say={say} current={current} onNew={() => setNaming(true)} hints={lists} />
        </div>
        {/* The height keeps a short list from pulling the page up. */}
        <div className="flex min-h-[calc(100dvh-var(--bar)-var(--nav))] min-w-0 flex-col">
          <div className={`flex-1 ${lists ? "" : "grid grid-cols-[minmax(0,1fr)] items-start gap-6 px-4 py-4 lg:px-6 3xl:grid-cols-[minmax(0,1fr)_300px]"}`}>
            {lists ? children : <div className="min-w-0">{children}</div>}
            {!lists && <AdSpace place="side" />}
          </div>
          <Footer />
          {/* The place on the left does not scroll, so the groups can be reached while the intentions are open. */}
          <div data-bottom className="sticky bottom-(--nav) z-10 [overflow-anchor:none]">
            <GroupBar library={library} current={current} say={say} />
            <IntentionTray library={library} current={current} say={say} />
          </div>
        </div>
      </main>
      <SelectionBox ref={box} />
      {naming && <NewGroupDialog library={library} parent={null} say={say} onClose={() => setNaming(false)} />}
      </Groups>
    </Area>
  );
}
