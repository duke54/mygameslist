import { useCallback, useRef } from "react";
import { plural, type Say } from "../components/ui";
import type { Library } from "./useLibrary";

export type Intend = (appids: number[], to: string | null) => Promise<boolean>;

/** Gives games an intention, or none, and offers to take that back. Their groups and tags are not touched. */
export function useIntend({ areas, entries, actions }: Library, say: Say): Intend {
  const latest = useRef({ areas, entries });
  latest.current = { areas, entries };
  return useCallback(
    async (appids, to) => {
      const { areas, entries } = latest.current;
      const before = areas.map((area) => ({ area, games: area.games.filter((g) => appids.includes(g.appid)) })).filter((b) => b.games.length > 0);
      const known = new Set(before.flatMap((b) => b.games.map((g) => g.appid)));
      const moving = appids.filter((id) => !areas.find((a) => a.id === to)?.games.some((g) => g.appid === id) && (to !== null || known.has(id)));
      if (moving.length === 0 || !(await actions.placeInArea(moving, to))) return false;
      const name = moving.length === 1 ? (entries.get(moving[0]!)?.name ?? "1 game") : plural(moving.length, "game");
      const title = areas.find((a) => a.id === to)?.title;
      say(title ? `${name}: "${title}".` : `${name}: no intention now.`, {
        label: "Undo",
        run: async () => {
          const fresh = moving.filter((id) => !known.has(id));
          if (fresh.length && !(await actions.placeInArea(fresh, null))) return;
          for (const { area, games } of before) {
            if (!(await actions.placeInArea(games.map((g) => g.appid), area.id))) return;
            for (const g of games) if (to === null && g.target !== null) await actions.setTarget(g.appid, g.target);
          }
          say("The change was undone.");
        },
      });
      return true;
    },
    [actions, say],
  );
}
