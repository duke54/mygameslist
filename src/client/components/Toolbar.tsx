import type { ReactNode } from "react";
import { Bell, FolderInput, FolderPlus, Inbox, Gamepad2, Send, SlidersHorizontal, Tag, Target, Wallet, X, type LucideIcon } from "lucide-react";
import type { Area } from "../../shared/types";
import { CLASSIC } from "../lib/design";
import { navigate } from "../lib/router";
import { usePinned } from "../lib/stack";
import { isAvailable, total, type Entry } from "../lib/games";
import { DROP_NEW } from "./GroupRail";
import { plural } from "./ui";

/** What can be done with the selected games. */
export interface SelectionActions {
  onMove: () => void;
  /** Null takes the intention away, "new" makes another one. */
  onIntend: (to: string | null | "new") => void;
  onTag: () => void;
  onCollect: () => void;
  onRecommend: () => void;
  onGet: () => void;
  onClear: () => void;
}

interface Selected extends SelectionActions {
  areas: Area[];
  chosen: Entry[];
  /** How many of them the filters hide. */
  hidden: number;
  money: (amount: number) => string;
}

function Tool({ Icon, name, short, title, primary = false, pressed, disabled, onClick, ...rest }: { Icon: LucideIcon; name: string; /** Said instead on phones. */ short?: string; title?: string; primary?: boolean; pressed?: boolean; disabled?: boolean; onClick: () => void; "data-drop"?: string; "data-name"?: string }) {
  return (
    <button className={`tool ${primary ? "tool-primary" : ""}`} title={title} aria-pressed={pressed} disabled={disabled} onClick={onClick} {...rest}>
      <Icon size={20} aria-hidden />
      <span className={`max-w-full truncate max-lg:tracking-tight ${short ? "max-lg:hidden" : ""}`}>{name}</span>
      {short && <span className="lg:hidden">{short}</span>}
    </button>
  );
}

/** The same six actions on every screen: in the toolbar, and on phones at the bottom once games are selected. */
function SelectionTools({ chosen, areas, onMove, onIntend, onTag, onCollect, onRecommend, onGet }: Selected) {
  const none = chosen.length === 0;
  const ready = chosen.filter(isAvailable).length;
  const hint = (text: string) => (none ? `${text}. Select games first.` : text);
  return (
    <>
      <Tool Icon={FolderInput} name="Move to" title={hint("Move the selected games into a folder")} disabled={none} onClick={onMove} />
      <span className={`tool relative ${none ? "opacity-45" : "hover:bg-tint hover:text-on-tint focus-within:outline-2 focus-within:outline-link"}`} title={hint("Decide what to do with the selected games")}>
        <Target size={20} aria-hidden />
        <span aria-hidden>Intention</span>
        <select className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default" aria-label="Intention for the selected games" disabled={none} value="" onChange={(e) => onIntend(e.target.value === "none" ? null : e.target.value)}>
          <option value="" disabled>
            Intention for {plural(chosen.length, "game")}
          </option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
          <option value="new">New intention…</option>
          <option value="none">No intention</option>
        </select>
      </span>
      <Tool Icon={Tag} name="Tag" title={hint("Give the selected games a tag")} disabled={none} onClick={onTag} />
      <Tool Icon={Inbox} name="Collect" title={hint("Put the selected games in the Collection")} disabled={none} onClick={onCollect} />
      <Tool Icon={Send} name="Recommend" title={hint("Recommend the selected games to friends")} disabled={none} onClick={onRecommend} />
      <Tool Icon={Gamepad2} name={none ? "Get games" : `Get ${plural(ready, "game")}`} short={`Get ${ready}`} title={hint("Open the selected games on Steam one after the other")} disabled={ready === 0} primary={!none} onClick={onGet} />
    </>
  );
}

function Sum({ chosen, hidden, money, onClear }: Selected) {
  const sum = total(chosen);
  return (
    <>
      <p className="min-w-0 text-sm leading-tight lg:text-right">
        <span className="font-semibold whitespace-nowrap">
          {sum.games.toLocaleString("en")} selected, <span className="text-base font-bold">{money(sum.final)}</span>
        </span>{" "}
        {(sum.regular > sum.final || hidden > 0) && (
          <span className="whitespace-nowrap text-soft lg:block">
            {sum.regular > sum.final && <span className="font-semibold text-good">saves {money(sum.regular - sum.final)}</span>}
            {sum.regular > sum.final && hidden > 0 && ", "}
            {hidden > 0 && `${hidden} hidden by filters`}
          </span>
        )}
      </p>
      <button className="btn btn-quiet btn-icon btn-small shrink-0" onClick={onClear} aria-label="Clear the selection" title="Clear the selection">
        <X size={18} aria-hidden />
      </button>
    </>
  );
}

/** The labelled buttons above every list on wide screens. They stay in view while the list scrolls. */
export function Toolbar({ filters, filtering, onFilters, onNewGroup, children, ...selected }: Selected & { /** How many filters are in use. */ filters: number; filtering: boolean; onFilters: () => void; onNewGroup: () => void; children?: ReactNode }) {
  return (
    <div ref={usePinned("tools")} data-top data-still role="toolbar" aria-label="Actions" className="sticky top-(--bar) z-10 col-span-full flex h-16 items-center gap-0.5 border-b border-line bg-panel px-2.5 max-lg:hidden">
      <Tool Icon={FolderPlus} name="New folder" title="Make a folder, or drop games here" onClick={onNewGroup} data-drop={DROP_NEW} data-name="New folder" />
      <Line />
      <SelectionTools {...selected} />
      <Line />
      <Tool Icon={SlidersHorizontal} name={filters ? `Filters (${filters})` : "Filters"} title="Show or hide the filters" pressed={filtering} onClick={onFilters} />
      {/* A desktop program of that time had everything important in its toolbar. */}
      {CLASSIC && (
        <span className="contents max-[1180px]:hidden">
          <Line />
          <Tool Icon={Bell} name="Alerts" title="Shows the alerts that arrived" onClick={() => navigate("/alerts")} />
          <Tool Icon={Wallet} name="Budget" title="Finds the best set of games for an amount" onClick={() => navigate("/budget")} />
        </span>
      )}
      {children}
      {selected.chosen.length > 0 && (
        <div className="ml-auto flex min-w-0 items-center gap-1 overflow-hidden pl-2">
          <Sum {...selected} />
        </div>
      )}
    </div>
  );
}

const Line = () => <span aria-hidden className="mx-1.5 h-9 w-px shrink-0 bg-line" />;

/** The actions for selected games on small screens, above the buttons at the bottom. */
export function SelectionBar(props: Selected) {
  return (
    <section data-still aria-label="Selected games" className="sticky bottom-(--nav) z-10 border-t border-link bg-raised lg:hidden">
      <div className="flex items-center justify-between gap-3 pt-1 pr-1 pl-3">
        <Sum {...props} />
      </div>
      <div className="flex px-1 pb-1.5 [&>*]:min-w-0! [&>*]:flex-auto">
        <SelectionTools {...props} />
      </div>
    </section>
  );
}
