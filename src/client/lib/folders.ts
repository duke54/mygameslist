import type { Group } from "../../shared/types";

/** Where games are kept: the ID of a group, or null for the wishlist. A game is in one folder at a time. */
export type FolderId = string | null;

/** The group that holds each game. Games that are missing here are on the wishlist. */
export const groupOfGames = (groups: Group[]) => new Map(groups.flatMap((g) => g.appids.map((appid) => [appid, g.id] as const)));

/** The folder that each of these games is in now, which is what taking back a move needs to know. */
export function whereAre(groups: Group[], appids: number[]): Map<FolderId, number[]> {
  const holder = groupOfGames(groups);
  const places = new Map<FolderId, number[]>();
  for (const appid of appids) {
    const folder = holder.get(appid) ?? null;
    places.set(folder, [...(places.get(folder) ?? []), appid]);
  }
  return places;
}

/** The groups after a move. Groups that do not change stay the same objects. */
export function moveGames(groups: Group[], appids: number[], to: FolderId): Group[] {
  const moving = new Set(appids);
  return groups.map((g) => {
    if (g.id === to) {
      const added = [...moving].filter((id) => !g.appids.includes(id));
      return added.length ? { ...g, appids: [...g.appids, ...added] } : g;
    }
    return g.appids.some((id) => moving.has(id)) ? { ...g, appids: g.appids.filter((id) => !moving.has(id)) } : g;
  });
}

/** The name of a group made by dropping games: "New group 1", then one more than the highest number in use. */
export function newGroupName(groups: Group[]): string {
  const numbers = groups.map((g) => Number(/^new group (\d{1,6})$/i.exec(g.name)?.[1] ?? 0));
  return `New group ${Math.max(0, ...numbers) + 1}`;
}
