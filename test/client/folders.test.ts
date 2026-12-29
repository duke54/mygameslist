import { describe, expect, it } from "vitest";
import type { Group } from "../../src/shared/types";
import { groupOfGames, moveGames, newGroupName, whereAre } from "../../src/client/lib/folders";

const group = (id: string, appids: number[]): Group => ({ id, name: id, appids, shareSlug: null, alert: null });
const contents = (groups: Group[]) => Object.fromEntries(groups.map((g) => [g.id, g.appids]));

describe("folders", () => {
  const groups = [group("a", [1, 2]), group("b", [3]), group("c", [])];

  it("moves games out of the folder they were in", () => {
    const after = moveGames(groups, [2, 3, 9], "c");
    expect(contents(after)).toEqual({ a: [1], b: [], c: [2, 3, 9] });
    expect(contents(moveGames(groups, [1, 3], null))).toEqual({ a: [2], b: [], c: [] });
    expect(groupOfGames(after).get(2)).toBe("c");
  });

  it("leaves other groups untouched and adds nothing twice", () => {
    const after = moveGames(groups, [1, 1], "a");
    expect(after.every((g, i) => g === groups[i])).toBe(true);
    expect(contents(moveGames(groups, [9, 9], "b")).b).toEqual([3, 9]);
  });

  it("numbers groups that are made by dropping games", () => {
    const named = (...names: string[]) => newGroupName(names.map((name) => ({ ...group(name, []), name })));
    expect(named()).toBe("New group 1");
    expect(named("Weekend", "New group", "New groups 7")).toBe("New group 1");
    expect(named("New group 1", "new group 3")).toBe("New group 4");
  });

  it("remembers every place, so that a move can be undone", () => {
    const places = whereAre(groups, [1, 3, 9]);
    expect([...places]).toEqual([["a", [1]], ["b", [3]], [null, [9]]]);
    let after = moveGames(groups, [1, 3, 9], "c");
    for (const [folder, appids] of places) after = moveGames(after, appids, folder);
    expect(groupOfGames(after)).toEqual(new Map([[2, "a"], [1, "a"], [3, "b"]]));
  });
});
