import { describe, expect, it } from "vitest";
import type { Area, AreaGame, Ask, Friend, Price } from "../../src/shared/types";
import { ALL_AREAS, filterEntries, NO_AREA, NO_FILTERS, onScreen, toEntries, type Arrangement, type Entry } from "../../src/client/lib/games";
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

describe("placed games", () => {
  const entries = [...toEntries(new Map([entry(1), entry(2), entry(3)]), [], {}, {}, new Map(), areaOfGames([area("a", "now", [game(1)])]), new Set([2])).values()];
  const seen = (filters: Partial<typeof NO_FILTERS>, arrange: Arrangement = "none", collected = false, ofIntention = false) => onScreen(entries, { filters: { ...NO_FILTERS, ...filters }, arrange, collected }, ofIntention).map((e) => e.appid);
  it("are out of sight in lists, and back once they are taken out", () => {
    expect(seen({})).toEqual([3]);
    expect(onScreen([...toEntries(new Map([entry(1), entry(2), entry(3)]), [], {}, {}).values()], { filters: NO_FILTERS, arrange: "none", collected: false })).toHaveLength(3);
  });
  it("appear where they are asked for", () => {
    expect(seen({ area: ALL_AREAS })).toEqual([1, 3]);
    expect(seen({ area: "a" })).toEqual([1, 3]); // The filters leave only those of "a" before.
    expect(seen({}, "area")).toEqual([1, 3]);
    expect(seen({}, "none", false, true)).toEqual([1, 3]);
    expect(seen({ area: NO_AREA })).toEqual([3]);
  });
  it("in the Collection have a switch of their own", () => {
    expect(seen({}, "none", true)).toEqual([2, 3]);
    expect(seen({ area: ALL_AREAS }, "none", true)).toEqual([1, 2, 3]);
    // Gathering keeps the intention. Such a game is shown with the others of the Collection.
    const both = [...toEntries(new Map([entry(1)]), [], {}, {}, new Map(), areaOfGames([area("a", "now", [game(1)])]), new Set([1])).values()];
    const count = (collected: boolean, filters = NO_FILTERS) => onScreen(both, { filters, arrange: "none", collected }, true).length;
    expect([count(false), count(true), count(false, { ...NO_FILTERS, area: ALL_AREAS })]).toEqual([0, 1, 0]);
  });
  it("still belong to the list, which filters and counts them", () => {
    expect(filterEntries(entries, NO_FILTERS, new Map(), "year")).toHaveLength(3);
    expect(filterEntries(entries, { ...NO_FILTERS, area: ALL_AREAS }, new Map(), "year")).toHaveLength(3);
    expect(filterEntries(entries, { ...NO_FILTERS, area: "a" }, new Map(), "year").map((e) => e.appid)).toEqual([1]);
  });
});
