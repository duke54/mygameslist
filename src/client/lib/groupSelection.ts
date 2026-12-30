import { createContext, useContext, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Group } from "../../shared/types";
import { pathTo, tree } from "../../shared/tree";
import { endsDrag } from "./pointer";

/** Several groups chosen at once. Every page with the column of groups shares one selection. */
export interface GroupSelection {
  ids: ReadonlySet<string>;
  /** True while a click on a group selects it instead of opening it. */
  on: boolean;
  setOn: (on: boolean) => void;
  toggle: (id: string) => void;
  /** Selects exactly these. */
  set: (ids: ReadonlySet<string>) => void;
  clear: () => void;
  /** Takes clicks that select, before the link sees them: every click in this mode, and those with Ctrl or Shift. */
  click: (e: MouseEvent, id: string) => void;
}

const NONE: GroupSelection = { ids: new Set(), on: false, setOn: () => {}, toggle: () => {}, set: () => {}, clear: () => {}, click: () => {} };
export const Groups = createContext<GroupSelection>(NONE);
export const useGroupSelection = () => useContext(Groups);

export function useSelectingGroups(groups: Group[]): GroupSelection {
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const [on, setMode] = useState(false);
  /** The group that a Shift-click extends the selection from. */
  const anchor = useRef<string | null>(null);
  return useMemo(() => {
    const order = tree(groups).map(({ group }) => group.id);
    // Deleted groups are no longer selected.
    const ids = new Set(order.filter((id) => marked.has(id)));
    const toggle = (id: string) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      anchor.current = id;
      setMarked(next);
    };
    const clear = () => setMarked(new Set());
    return {
      ids,
      on: on || ids.size > 0,
      setOn: (value) => {
        setMode(value);
        if (!value) clear();
      },
      toggle,
      set: setMarked,
      clear,
      click: (e, id) => {
        if (endsDrag() || !(on || ids.size > 0 || e.ctrlKey || e.metaKey || e.shiftKey)) return;
        e.preventDefault();
        e.stopPropagation();
        const from = e.shiftKey && anchor.current ? order.indexOf(anchor.current) : -1;
        if (from < 0) return toggle(id);
        const to = order.indexOf(id);
        setMarked(new Set([...ids, ...order.slice(Math.min(from, to), Math.max(from, to) + 1)]));
      },
    };
  }, [groups, marked, on]);
}

/** The selected groups without those that lie inside another selected one. */
export const outermost = (groups: Group[], ids: ReadonlySet<string>) => groups.filter((g) => ids.has(g.id) && !pathTo(groups, g.parent).some((p) => ids.has(p.id)));
