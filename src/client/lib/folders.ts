import type { Group } from "../../shared/types";
import { sameName } from "../../shared/names";
import { inside, pathTo } from "../../shared/tree";

/** The top of the tree, which lists every game of the Steam wishlist. All groups lie below it. */
export const WISHLIST_ALL = "Wishlist";
/** The first entry below it: the games in no group. Both are fixed: they cannot be moved, renamed or deleted. */
export const WISHLIST_UNSORTED = "Unsorted games";

/** Where games are kept: the ID of a group, or null for the wishlist. A game is in one folder at a time. */
export type FolderId = string | null;

/** The group that holds each game. Games that are missing here are on the wishlist. */
export const groupOfGames = (groups: Group[]) => new Map(groups.flatMap((g) => g.appids.map((appid) => [appid, g.id] as const)));

/** For each game in a group, the IDs of its group and of the groups around that. */
export function placesOf(groups: Group[]): Map<number, string[]> {
  return new Map(
    groups.flatMap((g) => {
      const path = pathTo(groups, g.id).map((p) => p.id);
      return g.appids.map((appid) => [appid, path] as const);
    }),
  );
}

/** The names on the way to a group, such as "Role play / Japan". */
export const pathName = (groups: Group[], id: string) => pathTo(groups, id).map((g) => g.name).join(" / ");

/** The groups after one was put inside another, in front of `before` or at the end. */
export function placeGroup(groups: Group[], id: string, parent: string | null, before: string | null): Group[] {
  const moved = groups.find((g) => g.id === id);
  if (!moved) return groups;
  const rest = groups.filter((g) => g.id !== id);
  const at = before === null ? -1 : rest.findIndex((g) => g.id === before);
  rest.splice(at < 0 ? rest.length : at, 0, moved.parent === parent ? moved : { ...moved, parent });
  return rest;
}

/** The groups after one was deleted. What it held moves up one level. */
export function dropGroup(groups: Group[], id: string): Group[] {
  const gone = groups.find((g) => g.id === id);
  if (!gone) return groups;
  return groups
    .filter((g) => g !== gone)
    .map((g) => (g.id === gone.parent ? { ...g, appids: [...g.appids, ...gone.appids] } : g.parent === id ? { ...g, parent: gone.parent } : g));
}

/** The neighbours of a group on its level: the one before it and the one after it. */
export function besides(groups: Group[], id: string): [Group | null, Group | null] {
  const level = inside(groups, groups.find((g) => g.id === id)?.parent ?? null);
  const at = level.findIndex((g) => g.id === id);
  return [level[at - 1] ?? null, level[at + 1] ?? null];
}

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

/** More names than this are only counted. */
const NAMED = 3;

/** Names the folders that lose games in a move, such as: "Winter" (2) and "Role play" (1). Empty when none does. */
export function leavingText(groups: Group[], appids: number[]): string {
  const from = [...whereAre(groups, appids)].flatMap(([id, ids]) => (id === null ? [] : [`"${groups.find((g) => g.id === id)!.name}" (${ids.length})`]));
  return from.length > NAMED ? `${from.length} other folders` : from.join(", ").replace(/, ([^,]*)$/, " and $1");
}

/** The name, with a number after it when a folder has it already. */
export function freeName(groups: Group[], name: string): string {
  const taken = (wanted: string) => groups.some((g) => sameName(g.name, wanted));
  if (!taken(name)) return name;
  let n = 2;
  while (taken(`${name} ${n}`)) n += 1;
  return `${name} ${n}`;
}

/** The name of a group made by dropping games: "New folder 1", then one more than the highest number in use. */
export function newGroupName(groups: Group[]): string {
  const numbers = groups.map((g) => Number(/^new folder (\d{1,6})$/i.exec(g.name)?.[1] ?? 0));
  return `New folder ${Math.max(0, ...numbers) + 1}`;
}
