import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FolderInput, Gamepad2, Inbox, Send, Tag, Target, X, type LucideIcon } from "lucide-react";
import type { Area } from "../../shared/types";
import { isAvailable, total, type Entry } from "../lib/games";
import { useLarge } from "../lib/wide";
import { plural } from "./ui";

/** What can be done with the selected games. */
interface Props {
  areas: Area[];
  chosen: Entry[];
  /** How many of them the filters hide. */
  hidden: number;
  money: (amount: number) => string;
  onMove: () => void;
  /** Null takes the intention away, "new" makes another one. */
  onIntend: (to: string | null | "new") => void;
  onTag: () => void;
  onCollect: () => void;
  onRecommend: () => void;
  onGet: () => void;
  onClear: () => void;
}

/** The place at the bottom of the window, above the intentions, where the actions for selected folders appear as well. */
export const BottomSlot = createContext<HTMLElement | null>(null);

export function InBottom({ children }: { children: ReactNode }) {
  const slot = useContext(BottomSlot);
  return slot && createPortal(children, slot);
}

/** Phones have six keys with the name below the picture, large windows have buttons in one line. */
const LOOK = {
  small: { box: "tool", primary: "tool-primary", icon: "" },
  // Where the line is short, the names say more than the pictures.
  large: { box: "btn btn-small px-2.5 text-sm", primary: "btn-primary", icon: "@max-[860px]:hidden" },
};

function Tool({ Icon, name, short, title, primary = false, disabled, onClick }: { Icon: LucideIcon; name: string; /** Said instead on phones. */ short?: string; title: string; primary?: boolean; disabled?: boolean; onClick: () => void }) {
  const large = useLarge();
  const look = LOOK[large ? "large" : "small"];
  return (
    <button className={`${look.box} ${primary ? look.primary : ""}`} title={title} disabled={disabled} onClick={onClick}>
      <Icon size={large ? 16 : 20} className={look.icon} aria-hidden />
      <span className={large ? "" : "max-w-full truncate tracking-tight"}>{!large && short ? short : name}</span>
    </button>
  );
}

/** A line that exists only while games are selected, like the one for selected folders. */
export function ListActions({ chosen, hidden, money, areas, onMove, onIntend, onTag, onCollect, onRecommend, onGet, onClear, top = false }: Props & { /** Stands above the column names, and not at the bottom of the window. */ top?: boolean }) {
  const large = useLarge();
  const look = LOOK[large ? "large" : "small"];
  const sum = total(chosen);
  const ready = chosen.filter(isAvailable).length;
  const saves = sum.regular > sum.final;
  return (
    <section data-still data-actions aria-label="Selected games" className={`@container border-link bg-raised ${top ? "border-y" : "border-t"}`}>
      <div className={`flex flex-wrap items-center justify-between gap-x-4 lg:flex-nowrap lg:px-4 ${top ? "lg:py-1" : "lg:py-2"}`}>
        <div className="flex min-w-0 items-center gap-1 max-lg:w-full max-lg:justify-between max-lg:pt-1 max-lg:pr-1 max-lg:pl-3">
          <p role="status" className="min-w-0 text-sm leading-tight">
            <span className="font-semibold whitespace-nowrap">
              {sum.games.toLocaleString("en")} selected, <span className="text-base font-bold">{money(sum.final)}</span>
            </span>{" "}
            {saves && <span className="font-semibold whitespace-nowrap text-good lg:@max-[1000px]:hidden">saves {money(sum.regular - sum.final)}</span>}
            {hidden > 0 && <span className="whitespace-nowrap text-soft lg:@max-[1000px]:block"> {hidden.toLocaleString("en")} hidden by filters</span>}
          </p>
          <button className="btn btn-quiet btn-icon btn-small shrink-0" onClick={onClear} aria-label="Clear the selection" title="Clear the selection">
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="flex max-lg:w-full max-lg:px-1 max-lg:pb-1.5 max-lg:[&>*]:min-w-0! max-lg:[&>*]:flex-auto lg:shrink-0 lg:gap-1.5">
          <Tool Icon={FolderInput} name="Move to" title="Move the selected games into a folder" onClick={onMove} />
          <span className={`${look.box} relative focus-within:outline-2 focus-within:outline-link ${large ? "" : "hover:bg-tint hover:text-on-tint"}`} title="Decide what to do with the selected games">
            <Target size={large ? 16 : 20} className={look.icon} aria-hidden />
            <span aria-hidden>Intention</span>
            <select className="absolute inset-0 size-full cursor-pointer opacity-0" aria-label="Intention for the selected games" value="" onChange={(e) => onIntend(e.target.value === "none" ? null : e.target.value)}>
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
          <Tool Icon={Tag} name="Tag" title="Give the selected games a tag" onClick={onTag} />
          <Tool Icon={Inbox} name="Collect" title="Put the selected games in the Collection" onClick={onCollect} />
          <Tool Icon={Send} name="Recommend" title="Recommend the selected games to friends" onClick={onRecommend} />
          <Tool Icon={Gamepad2} name={`Get ${plural(ready, "game")}`} short={`Get ${ready}`} title="Open the selected games on Steam one after the other" disabled={ready === 0} primary onClick={onGet} />
        </div>
      </div>
    </section>
  );
}
