import { describe, expect, it } from "vitest";
import type { Area, AreaGame, Ask, Friend, Price } from "../../src/shared/types";
import { toEntries, type Entry } from "../../src/client/lib/games";
import { areaOfGames, areaSum, placedGames, placeInArea } from "../../src/client/lib/intentions";
import { readTheme, lookOf } from "../../src/client/lib/theme";
import { readTray, writeTray } from "../../src/client/lib/tray";

const game = (appid: number, over: Partial<AreaGame> = {}): AreaGame => ({ appid, at: 0, price: 1000, target: null, ...over });
const area = (id: string, kind: Area["kind"], games: AreaGame[], percent: number | null = null): Area => ({ id, title: id, kind, percent, games });
const price = (final: number, discount: number): Price => ({ final, regular: 2000, discount, text: "", regularText: "", discountEnds: null });
const entry = (appid: number, over: Partial<Entry> = {}) => [appid, { appid, name: `Game ${appid}`, price: price(1000, 50), isFree: false, comingSoon: false, ...over } as Entry] as const;
const money = (n: number) => `$${n / 100}`;
const friend = (id: string) => ({ id, name: id }) as Friend;
const ask = (appid: number, to: string, answer: Ask["answer"]): Ask => ({ appid, friend: to, note: "", at: 0, answer });

describe("placing games", () => {
  const areas = [area("a", "now", [game(1), game(2, { target: 300 })]), area("b", "price", [game(3)])];
  it("keeps a game in one area, with the price of the day and its own limit", () => {
    const [a, b] = placeInArea(areas, [2, 3, 4], "b", 9, () => 700);
    expect(a!.games.map((g) => g.appid)).toEqual([1]);
    expect(b!.games).toEqual([game(3), { appid: 2, at: 9, price: 700, target: 300 }, { appid: 4, at: 9, price: 700, target: null }]);
  });
  it("takes games out, and leaves other areas the same objects", () => {
    const next = placeInArea(areas, [3], null, 9, () => null);
    expect(next[0]).toBe(areas[0]);
    expect(next[1]!.games).toEqual([]);
    expect([...areaOfGames(areas).keys()]).toEqual([1, 2, 3]);
  });
});

describe("carrying out", () => {
  const known = { sent: [ask(1, "Kim", "yes"), ask(1, "Robin", null), ask(2, "Kim", null), ask(3, "Kim", "no"), ask(5, "Kim", "owned")], friends: [friend("Kim"), friend("Robin")], money };
  const look = (a: Area, entries: (readonly [number, Entry])[]) => placedGames(a, { ...known, entries: new Map(entries) }).map((p) => [p.ready, p.text]);
  it("needs one friend who confirms", () => {
    const ids = [1, 2, 3, 4, 5];
    expect(look(area("f", "friends", ids.map((id) => game(id))), ids.map((id) => entry(id)))).toEqual([
      [true, "Kim confirmed"],
      [false, "Waiting for Kim"],
      [false, "Kim: declined"],
      [false, "No friend asked yet"],
      [true, "Kim has it already"],
    ]);
  });
  it("waits for a price: the game's own, then the discount of the area, then any lower one", () => {
    const at = (g: AreaGame, percent: number | null) => look(area("p", "price", [g], percent), [entry(1)])[0];
    expect(at(game(1, { target: 1000 }), 90)).toEqual([true, "Reached: $10 or less"]);
    expect(at(game(1, { target: 999 }), 10)).toEqual([false, "Waits for $9.99 or less"]);
    expect(at(game(1), 50)).toEqual([true, "Reached: 50% off or more"]);
    expect(at(game(1), null)).toEqual([false, "Waits for less than $10"]);
    expect(at(game(1, { price: 1500 }), null)).toEqual([true, "Reached: less than $15"]);
  });
  it("offers only games that Steam sells", () => {
    const placed = placedGames(area("n", "now", [game(1), game(2), game(9)]), { ...known, entries: new Map([entry(1), entry(2, { comingSoon: true, price: null })]) });
    expect(placed.map((p) => p.ready)).toEqual([true, false]);
    expect(areaSum(placed)).toMatchObject({ games: 2, ready: 1 });
  });
});

describe("settings of the browser", () => {
  it("survive saving, and nonsense falls back", () => {
    for (const tray of [{ open: false, tall: true, place: "left" }, { open: true, tall: false, place: "bottom" }] as const) expect(readTray(writeTray(tray))).toEqual(tray);
    expect(readTray(null)).toEqual({ open: false, tall: false, place: "bottom" });
    expect(readTheme("toString")).toBe("system");
    expect([lookOf("system", true), lookOf("system", false), lookOf("inventory", false)]).toEqual(["dark", "light", "inventory"]);
  });
});

describe("levels of order", () => {
  it("keeps every game in the list, with its intention and the Collection as marks only", () => {
    const games = new Map([entry(1), entry(2)]);
    const entries = toEntries(games, [], {}, {}, new Map(), areaOfGames([area("a", "now", [game(1)])]), new Set([1]));
    expect([...entries.values()].map((e) => [e.appid, e.area?.id ?? null, e.collected])).toEqual([[1, "a", true], [2, null, false]]);
  });
});
