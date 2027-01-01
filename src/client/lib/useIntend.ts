import { useMemo, useRef } from "react";
import type { Area } from "../../shared/types";
import { plural, type Say } from "../components/ui";
import { COLLECTION_ID } from "./intentions";
import type { Library } from "./useLibrary";

/** Gives games an intention, or none with null. The ID of the Collection puts them there. */
export type Intend = (appids: number[], to: string | null) => Promise<boolean>;

/** Where games lie among the intentions. */
const placesIn = (areas: Area[], appids: number[]) => areas.map((area) => ({ area, games: area.games.filter((g) => appids.includes(g.appid)) })).filter((p) => p.games.length > 0);

/**
 * Places games in an intention or in the Collection, or takes them out, and offers to undo that.
 * A game lies in one of these places at a time, so that taking it out always brings it back into its list.
 * Groups and tags are not touched.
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
      actions.setCollection([...latest.current.collection.filter((id) => !moved.includes(id)), ...collected]);
      talk.current("The change was undone.");
    };

    const intend: Intend = async (appids, to) => {
      if (to === COLLECTION_ID) return collect(appids);
      const { areas, actions, collection } = latest.current;
      const before = placesIn(areas, appids);
      const known = new Set(before.flatMap((b) => b.games.map((g) => g.appid)));
      // Without an intention, only games that lie somewhere have to move.
      const moving = appids.filter((id) => (to === null ? known.has(id) || collection.includes(id) : !areas.find((a) => a.id === to)?.games.some((g) => g.appid === id)));
      if (moving.length === 0) return false;
      const changing = to === null ? moving.filter((id) => known.has(id)) : moving;
      if (changing.length > 0 && !(await actions.placeInArea(changing, to))) return false;
      const collected = collection.filter((id) => moving.includes(id));
      if (collected.length) actions.setCollection(collection.filter((id) => !collected.includes(id)));
      const title = areas.find((a) => a.id === to)?.title;
      const from = before.map((b) => ({ ...b, games: b.games.filter((g) => moving.includes(g.appid)) })).filter((b) => b.games.length > 0);
      talk.current(title ? `${nameOf(moving)}: "${title}".` : `${nameOf(moving)}: no intention now.`, { label: "Undo", run: () => void restore(moving, from, collected, to === null) });
      return true;
    };

    const collect = async (appids: number[]): Promise<boolean> => {
      const { areas, actions, collection } = latest.current;
      const added = appids.filter((id) => !collection.includes(id));
      if (added.length === 0) {
        talk.current(appids.length === 1 ? "This game is in the Collection already." : "These games are in the Collection already.");
        return false;
      }
      const before = placesIn(areas, added);
      if (before.length && !(await actions.placeInArea(before.flatMap((b) => b.games.map((g) => g.appid)), null))) return false;
      actions.setCollection([...latest.current.collection, ...added]);
      talk.current(`${nameOf(added)} added to the Collection.`, { label: "Undo", run: () => void restore(added, before, [], true) });
      return true;
    };

    const takeOut = (appids: number[]) => {
      const { actions, collection } = latest.current;
      const gone = collection.filter((id) => appids.includes(id));
      if (gone.length === 0) return;
      actions.setCollection(collection.filter((id) => !gone.includes(id)));
      talk.current(`${nameOf(gone)} taken out of the Collection.`, { label: "Undo", run: () => actions.setCollection([...latest.current.collection, ...gone]) });
    };

    return { intend, /** Puts games in the Collection. */ collect, /** Takes games out of the Collection. */ takeOut };
  }, []);
}
