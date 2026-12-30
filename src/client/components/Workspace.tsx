import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Library } from "../lib/useLibrary";
import { useGroupBox } from "../lib/drag";
import { Groups, useSelectingGroups } from "../lib/groupSelection";
import { GroupBar } from "./GroupBar";
import { GroupRail } from "./GroupRail";
import { Footer } from "./Header";
import { NewGroupDialog } from "./GroupDialogs";
import { AdSpace, SelectionBox, type Say } from "./ui";

const Area = createContext<RefObject<HTMLElement | null>>({ current: null });

/** The part of the page where games can be selected and dragged: the folders, the list and the space around them. */
export const useArea = () => useContext(Area);

/**
 * The frame around every list. The folders on the left stay in place, and only the middle column changes
 * when another folder is opened, as in a desktop program.
 */
export function Workspace({ library, current, say, children }: { library: Library; /** A group, "dynamic" with or without an ID, "recommended", "budget", "savings", or null for the wishlist. */ current: string | null; say: Say; children: ReactNode }) {
  const area = useRef<HTMLElement>(null);
  const [naming, setNaming] = useState(false);
  const selecting = useSelectingGroups(library.groups);
  const box = useGroupBox(area, selecting);
  // Lists have their filters on the right, where the other pages have an advertisement space.
  const lists = current !== "budget" && current !== "savings";
  return (
    <Area value={area}>
      <Groups value={selecting}>
      <main ref={area}>
        <div className={`page grid grid-cols-[minmax(0,1fr)] items-start gap-4 pt-4 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-6 lg:pt-6 ${lists ? "" : "3xl:grid-cols-[230px_minmax(0,1fr)_300px]"}`}>
          {/* The distance to the top is the same before and after scrolling, so the folders never move. */}
          <div className="lg:sticky lg:top-[89px]">
            <GroupRail library={library} current={current} onNew={() => setNaming(true)} hints={lists} />
          </div>
          {/* The height keeps a short list from pulling the page up. */}
          <div className="flex min-h-[calc(100dvh-89px)] min-w-0 flex-col justify-between">
            <div>
              {children}
              <GroupBar library={library} current={current} say={say} />
            </div>
            <Footer />
          </div>
          {!lists && <AdSpace place="side" />}
        </div>
      </main>
      <SelectionBox ref={box} />
      {naming && <NewGroupDialog library={library} parent={null} say={say} onClose={() => setNaming(false)} />}
      </Groups>
    </Area>
  );
}
