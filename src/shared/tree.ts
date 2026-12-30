import { LIMITS } from "./types";

/** A group's place among the others. `parent` is null at the top level. */
export interface Node {
  id: string;
  parent: string | null;
}

/** The groups directly inside a group, or at the top level for null, in their order. */
export const inside = <T extends Node>(groups: T[], parent: string | null) => groups.filter((g) => g.parent === parent);

/** The groups that lead to this one, from the top level to the group itself. */
export function pathTo<T extends Node>(groups: T[], id: string | null): T[] {
  const path: T[] = [];
  for (let at = id; at !== null; ) {
    const group = groups.find((g) => g.id === at);
    if (!group || path.includes(group)) break;
    path.unshift(group);
    at = group.parent;
  }
  return path;
}

/** The group and everything inside it, in the order of an open tree. */
export function branch<T extends Node>(groups: T[], id: string): T[] {
  const root = groups.find((g) => g.id === id);
  return root ? [root, ...inside(groups, id).flatMap((g) => branch(groups, g.id))] : [];
}

/** Every group in the order of an open tree, with its level from 0. */
export const tree = <T extends Node>(groups: T[], parent: string | null = null, level = 0): { group: T; level: number }[] =>
  inside(groups, parent).flatMap((group) => [{ group, level }, ...tree(groups, group.id, level + 1)]);

/** How many levels a group and its contents take. */
const height = (groups: Node[], id: string): number => 1 + Math.max(0, ...inside(groups, id).map((g) => height(groups, g.id)));

/** False when the group would lie inside itself, or too deep. */
export function canLieIn(groups: Node[], id: string, parent: string | null): boolean {
  if (parent === null) return true;
  const path = pathTo(groups, parent);
  return path.length > 0 && !path.some((g) => g.id === id) && path.length + height(groups, id) <= LIMITS.groupLevels;
}

/** True when a new group fits into this one. */
export const hasRoom = (groups: Node[], parent: string | null) => parent === null || pathTo(groups, parent).length < LIMITS.groupLevels;
