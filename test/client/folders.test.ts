import { describe, expect, it } from "vitest";
import type { Group } from "../../src/shared/types";
import { besides, dropGroup, freeName, groupOfGames, leavingText, moveGames, newGroupName, pathName, placeGroup, placesOf, whereAre } from "../../src/client/lib/folders";
import { branch, canLieIn, hasRoom, tree } from "../../src/shared/tree";

const group = (id: string, appids: number[], parent: string | null = null): Group => ({ id, name: id, parent, appids, shareSlug: null, alert: null, icon: null });
const contents = (groups: Group[]) => Object.fromEntries(groups.map((g) => [g.id, g.appids]));

describe("folders", () => {
  const groups = [group("a", [1, 2]), group("b", [3]), group("c", [])];

  it("moves games out of the folder they were in", () => {
    const after = moveGames(groups, [2, 3, 9], "c");
    expect(contents(after)).toEqual({ a: [1], b: [], c: [2, 3, 9] });
    expect(contents(moveGames(groups, [1, 3], null))).toEqual({ a: [2], b: [], c: [] });
    expect(groupOfGames(after).get(2)).toBe("c");
  });

  it("leaves other folders untouched and adds nothing twice", () => {
    const after = moveGames(groups, [1, 1], "a");
    expect(after.every((g, i) => g === groups[i])).toBe(true);
    expect(contents(moveGames(groups, [9, 9], "b")).b).toEqual([3, 9]);
  });

  it("numbers folders that are made by dropping games", () => {
    const named = (...names: string[]) => newGroupName(names.map((name) => ({ ...group(name, []), name })));
    expect(named()).toBe("New folder 1");
    expect(named("Weekend", "New folder", "New folders 7")).toBe("New folder 1");
    expect(named("New folder 1", "new folder 3")).toBe("New folder 4");
  });

  it("adds a number to a name that is in use", () => {
    const named = (wanted: string, ...names: string[]) => freeName(names.map((name) => ({ ...group(name, []), name })), wanted);
    expect(named("5 Shared with Friends", "Weekend")).toBe("5 Shared with Friends");
    expect(named("5 Shared with Friends", "5 shared with friends", "5 Shared with Friends 2")).toBe("5 Shared with Friends 3");
  });

  it("names the folders that lose games", () => {
    expect(leavingText(groups, [9])).toBe("");
    expect(leavingText(groups, [1, 2, 9])).toBe('"a" (2)');
    expect(leavingText(groups, [1, 3])).toBe('"a" (1) and "b" (1)');
    expect(leavingText(["d", "e", "f", "g"].map((id, i) => group(id, [i])), [0, 1, 2, 3])).toBe("4 other folders");
  });

  it("remembers every place, so that a move can be undone", () => {
    const places = whereAre(groups, [1, 3, 9]);
    expect([...places]).toEqual([["a", [1]], ["b", [3]], [null, [9]]]);
    let after = moveGames(groups, [1, 3, 9], "c");
    for (const [folder, appids] of places) after = moveGames(after, appids, folder);
    expect(groupOfGames(after)).toEqual(new Map([[2, "a"], [1, "a"], [3, "b"]]));
  });
});

describe("folders inside folders", () => {
  // a holds b, which holds c. d is beside a.
  const groups = [group("a", [1]), group("c", [3], "b"), group("b", [2], "a"), group("d", [4])];
  const drawn = (list: Group[]) => tree(list).map(({ group, level }) => "-".repeat(level) + group.id).join(" ");

  it("lists the tree, the branch and the way to a folder", () => {
    expect(drawn(groups)).toBe("a -b --c d");
    expect(branch(groups, "a").map((g) => g.id)).toEqual(["a", "b", "c"]);
    expect(pathName(groups, "c")).toBe("a / b / c");
    expect(placesOf(groups).get(3)).toEqual(["a", "b", "c"]);
  });

  it("puts a folder elsewhere, with everything in it", () => {
    expect(drawn(placeGroup(groups, "b", "d", null))).toBe("a d -b --c");
    expect(drawn(placeGroup(groups, "b", null, "a"))).toBe("b -c a d");
    expect(drawn(placeGroup(groups, "d", "a", "b"))).toBe("a -d -b --c");
    expect(besides(groups, "d").map((g) => g?.id)).toEqual(["a", undefined]);
  });

  it("never lets a folder lie inside itself, or deeper than the limit", () => {
    expect(["a", "b", "c", "d", null].map((to) => canLieIn(groups, "a", to))).toEqual([false, false, false, true, true]);
    const deep = ["1", "2", "3", "4", "5"].map((id, i, all) => group(id, [], all[i - 1] ?? null));
    expect([hasRoom(deep, "4"), hasRoom(deep, "5"), hasRoom(deep, null)]).toEqual([true, false, true]);
    expect(canLieIn([...deep, ...groups], "a", "2")).toBe(true);
    expect(canLieIn([...deep, ...groups], "a", "3")).toBe(false);
    expect(canLieIn(groups, "a", "gone")).toBe(false);
  });

  it("moves the contents of a deleted folder up one level", () => {
    const after = dropGroup(groups, "b");
    expect(drawn(after)).toBe("a -c d");
    expect(contents(after)).toEqual({ a: [1, 2], c: [3], d: [4] });
    expect(drawn(dropGroup(groups, "a"))).toBe("b -c d");
  });

  it("survives a circle in damaged data", () => {
    expect(pathName([group("x", [], "y"), group("y", [], "x")], "x")).toBe("y / x");
  });
});
