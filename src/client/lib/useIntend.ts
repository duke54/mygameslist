import { useMemo, useRef } from "react";
import type { Area } from "../../shared/types";
import { plural, type Say } from "../components/ui";
import type { Library } from "./useLibrary";

/** Gives games an intention, or none with null. `first` is said before the report. */
export type Intend = (appids: number[], to: string | null, first?: string) => Promise<boolean>;

/** Where games lie among the intentions. */
const placesIn = (areas: Area[], appids: number[]) => areas.map((area) => ({ area, games: area.games.filter((g) => appids.includes(g.appid)) })).filter((p) => p.games.length > 0);

/**
 * Gives games an intention, or gathers them in the Collection, and offers to undo that. Groups and tags are not touched.
 * Gathering decides nothing, so a game keeps its group and its intention. A decision ends the gathering:
 * a game that gets an intention or a group leaves the Collection.
 */
export function usePlacing(library: Library, say: Say) {
  const latest = useRef(library);
  latest.current = library;
  const talk = useRef(say);
  talk.current = say;
  return useMemo(() => {
    const nameOf = (appids: number[]) => (appids.length === 1 ? (latest.current.entries.get(appids[0]!)?.name ?? "1 game") : plural(appids.length, "game"));
    /** Puts games back where they were: in their intentions with their own prices, and in the Collection. */
    const restore = async (moved: number[], before: ReturnType<typeof placesIn>, collected: number[], targets: boolean) => {
      const { actions } = latest.current;
      const known = new Set(before.flatMap((b) => b.games.map((g) => g.appid)));
      const placed = new Set(latest.current.areas.flatMap((a) => a.games.map((g) => g.appid)));
      const fresh = moved.filter((id) => !known.has(id) && placed.has(id));
      if (fresh.length && !(await actions.placeInArea(fresh, null))) return;
      for (const { area, games } of before) {
        if (!(await actions.placeInArea(games.map((g) => g.appid), area.id))) return;
        for (const g of games) if (targets && g.target !== null) await actions.setTarget(g.appid, g.target);
      }
      if (collected.length && !(await actions.collect(collected))) return;
      talk.current("The change was undone.");
    };

    const intend: Intend = async (appids, to, first = "") => {
      const { areas, actions, held } = latest.current;
      const before = placesIn(areas, appids);
      const known = new Set(before.flatMap((b) => b.games.map((g) => g.appid)));
      const moving = appids.filter((id) => (to === null ? known.has(id) : !areas.find((a) => a.id === to)?.games.some((g) => g.appid === id)));
      const changed = appids.filter((id) => moving.includes(id) || (to !== null && held.has(id)));
      if (changed.length === 0) return false;
      const collected = to === null ? [] : appids.filter((id) => held.has(id));
      if (moving.length > 0 && !(await actions.placeInArea(moving, to))) return false;
      // Those that had this intention already have not been moved.
      const rest = collected.filter((id) => !moving.includes(id));
      if (rest.length > 0) await actions.takeOut(rest);
      const title = areas.find((a) => a.id === to)?.title;
      const from = before.map((b) => ({ ...b, games: b.games.filter((g) => moving.includes(g.appid)) })).filter((b) => b.games.length > 0);
      talk.current(title ? `${first}${nameOf(changed)}: "${title}".` : `${nameOf(changed)}: no intention now.`, { label: "Undo", run: () => void restore(moving, from, collected, to === null) });
      return true;
    };

    const collect = async (appids: number[]): Promise<boolean> => {
      const { actions, held } = latest.current;
      const added = appids.filter((id) => !held.has(id));
      if (added.length === 0) {
        talk.current(appids.length === 1 ? "This game is in the Collection already." : "These games are in the Collection already.");
        return false;
      }
      if (!(await actions.collect(added))) return false;
      talk.current(`${nameOf(added)} added to the Collection.`, { label: "Undo", run: () => void actions.takeOut(added) });
      return true;
    };

    const takeOut = async (appids: number[]) => {
      const gone = appids.filter((id) => latest.current.held.has(id));
      if (gone.length && (await latest.current.actions.takeOut(gone))) talk.current(`${nameOf(gone)} taken out of the Collection.`, { label: "Undo", run: () => void latest.current.actions.collect(gone) });
    };

    return { intend, /** Puts games in the Collection. */ collect, /** Takes games out of the Collection. */ takeOut };
  }, []);
}
