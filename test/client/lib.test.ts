import { describe, expect, it } from "vitest";
import { startOfDay } from "../../src/client/lib/dates";
import { LAYOUTS, readDisplay, writeDisplay, type Layout } from "../../src/client/lib/display";
import type { Area, Friend, Received } from "../../src/shared/types";
import { arrange, byGame, countFacets, dynamicPool, filterEntries, filterReplies, isFiltered, NO_FILTERS, sortEntries, total, type Entry } from "../../src/client/lib/games";
import { planBudget, worth, type Goal } from "../../src/client/lib/budget";
import { formatLike } from "../../src/shared/money";
import { priceStops, TRAIT_NAMES } from "../../src/client/lib/facets";
import { LANGUAGE_NAMES } from "../../src/shared/languages";
import { readView, writeCriteria, writeView } from "../../src/client/lib/view";
import { describe as inWords, suggestName } from "../../src/client/lib/criteria";
import { hours, reviewParts } from "../../src/client/lib/reviews";

function entry(appid: number, over: Partial<Entry> & { cents?: number; off?: number } = {}): Entry {
  const { cents, off = 0, ...rest } = over;
  return {
    appid,
    name: `Game ${appid}`,
    isDlc: false,
    kind: "game",
    traits: [],
    systems: [],
    deck: null,
    languages: [],
    isFree: false,
    comingSoon: false,
    released: null,
    releaseNote: null,
    expected: null,
    header: null,
    hero: null,
    capsule: null,
    tags: [],
    reviews: null,
    price:
      cents === undefined
        ? null
        : { final: cents, regular: Math.round(cents / (1 - off / 100)), discount: off, text: "", regularText: "", discountEnds: null },
    wishlist: { appid, priority: 0, added: 0 },
    labels: [],
    lows: null,
    recs: [],
    area: null,
    collected: false,
    ...rest,
  };
}
const lows = (year: number, sale: number | null): Entry["lows"] => ({ knownFrom: 0, sale: sale === null ? null : { low: sale, at: 0 }, year: { low: year, at: 0 }, ever: { low: Math.min(year, sale ?? year), at: 0 } });
const ids = (list: Entry[]) => list.map((e) => e.appid);

describe("formatLike", () => {
  it.each([
    ["$34.99", 123456, "$1,234.56"],
    ["34,99€", 123456, "1.234,56€"],
    ["¥ 3,999", 1234500, "¥ 12,345"],
    ["¥ 980", 1234500, "¥ 12,345"],
    ["1 234,56 zł", 987654, "9 876,54 zł"],
    ["CHF 12.90", 500, "CHF 5.00"],
    ["R$ 59,90", 0, "R$ 0,00"],
    ["1.299 TL", 100000000, "1.000.000 TL"],
    ["$5.00", -250, "-$2.50"],
  ])("follows %s", (sample, amount, expected) => {
    expect(formatLike(sample, amount)).toBe(expected);
  });
});

describe("sortEntries", () => {
  it("puts games without a value last in both directions", () => {
    const list = [entry(1), entry(2, { cents: 900 }), entry(3, { cents: 100 })];
    expect(ids(sortEntries(list, "price", false))).toEqual([3, 2, 1]);
    expect(ids(sortEntries(list, "price", true))).toEqual([2, 3, 1]);
  });
  it("treats an unranked game as last, not first", () => {
    const ranked = (id: number, priority: number) => entry(id, { wishlist: { appid: id, priority, added: 0 } });
    expect(ids(sortEntries([ranked(1, 0), ranked(2, 5), ranked(3, 1)], "rank", false))).toEqual([3, 2, 1]);
  });
  it("orders by how close the price is to its low", () => {
    const list = [entry(1, { cents: 1000, lows: lows(500, 1000) }), entry(2, { cents: 550, lows: lows(500, 100) }), entry(3, { cents: 5000, lows: lows(5000, null) })];
    expect(ids(sortEntries(list, "aboveLow", false))).toEqual([3, 2, 1]);
    // Another period has other lows. A game without a known sale goes last.
    expect(ids(sortEntries(list, "aboveLow", false, "sale"))).toEqual([1, 2, 3]);
  });
});

describe("user reviews", () => {
  it("ranks a proven score above a perfect score from few reviews", () => {
    const reviewed = (id: number, percent: number, count: number) => entry(id, { reviews: { percent, count, label: "" } });
    const list = [reviewed(1, 100, 10), entry(2), reviewed(3, 98, 394_119), reviewed(4, 40, 5_000), reviewed(5, 97, 80_000)];
    expect(ids(sortEntries(list, "reviews", false))).toEqual([3, 5, 1, 4, 2]);
    expect(ids(sortEntries(list, "reviewCount", false))).toEqual([3, 5, 4, 1, 2]);
  });
  it("turns Steam's formatting into plain text and keeps other brackets", () => {
    const parts = reviewParts("[h1]Good[/h1]\r\n[list]\n[*]Fast[/*]\n[*] [b]Fun[/b]\n[/list][url=https://a.test]link[/url] [10/10] [spoiler]The [i]end[/i][/spoiler] [ ] Bad [x] Great");
    expect(parts).toEqual([
      { text: "Good\n\n\u2022 Fast\n\n\u2022 Fun\nlink [10/10] ", spoiler: false },
      { text: "The end", spoiler: true },
      { text: " [ ] Bad [x] Great", spoiler: false },
    ]);
  });
  it("words play time as Steam does", () => {
    expect([0, 60, 753, 90_000].map(hours)).toEqual(["0 hours", "1 hour", "12.6 hours", "1,500 hours"]);
  });
});

describe("filterEntries", () => {
  const list = [
    entry(1, { name: "Deep Rock", cents: 989, off: 67, tags: [5], labels: ["Co-op"] }),
    entry(2, { name: "Rock Star", cents: 2000 }),
    entry(3, { name: "Free Rock", isFree: true }),
    entry(4, { name: "Future", comingSoon: true }),
  ];
  const run = (f: Partial<typeof NO_FILTERS>) => ids(filterEntries(list, { ...NO_FILTERS, ...f }, new Map([[2, ["genres", "rpg"]]])));
  it("combines conditions", () => {
    expect(run({})).toEqual([1, 2, 3, 4]);
    expect(run({ text: "rock DEEP" })).toEqual([1]);
    expect(run({ maxPrice: 10 })).toEqual([1, 3]);
    expect(run({ onSale: true })).toEqual([1]);
    expect(run({ minDiscount: 70 })).toEqual([]);
    expect(run({ tags: [5], labels: ["Co-op"] })).toEqual([1]);
    expect(run({ notTags: [5] })).not.toContain(1);
    expect(run({ notLabels: ["Co-op"] })).not.toContain(1);
    expect(run({ folder: "genres" })).toEqual([2]);
    expect(run({ status: "upcoming" })).toEqual([4]);
    expect(run({ folder: "wishlist" })).toEqual([1, 3, 4]);
    expect(run({ folder: "rpg" })).toEqual([2]);
    expect(run({ folder: "deleted" })).toEqual([]);
  });
  it("finds sales that match the lowest price of a period", () => {
    const games = [
      entry(1, { cents: 500, off: 50, lows: lows(500, 400) }),
      entry(2, { cents: 300, off: 70, lows: lows(500, 400) }),
      entry(3, { cents: 500, lows: lows(500, 500) }), // At its low, but not on sale.
      entry(4, { cents: 500, off: 50 }), // No earlier price is known.
      entry(5, { cents: 500, off: 50, lows: lows(500, null) }),
    ];
    const at = (period: "sale" | "year" | "ever") => ids(filterEntries(games, { ...NO_FILTERS, atLow: true }, new Map(), period));
    expect(at("year")).toEqual([1, 2, 5]);
    expect(at("sale")).toEqual([2]);
    expect(at("ever")).toEqual([2, 5]);
  });
  const facets = [
    entry(1, { kind: "game", traits: [2, 1, 38, 28], systems: ["windows", "linux"], deck: "verified", languages: [0, 1], tags: [5], cents: 0, isFree: true }),
    entry(2, { kind: "dlc", traits: [2, 54], systems: ["windows"], deck: "playable", languages: [0], tags: [5, 6], labels: ["Cozy"] }),
    entry(3, { kind: "software", traits: [1, 53], systems: ["mac"], languages: [4] }),
  ];
  const choose = (f: Partial<typeof NO_FILTERS>) => ids(filterEntries(facets, { ...NO_FILTERS, ...f }, new Map()));
  it("combines choices as Steam's search does", () => {
    // Every tag and feature must match, one kind, system or language is enough.
    expect(choose({ traits: [2] })).toEqual([1, 2]);
    expect(choose({ traits: [2, 1] })).toEqual([1]);
    expect(choose({ tags: [5, 6] })).toEqual([2]);
    expect(choose({ kinds: ["dlc", "software"] })).toEqual([2, 3]);
    expect(choose({ systems: ["linux", "mac"] })).toEqual([1, 3]);
    expect(choose({ deck: ["verified", "playable"] })).toEqual([1, 2]);
    expect(choose({ languages: [1, 4] })).toEqual([1, 3]);
    expect(choose({ hideFree: true })).toEqual([2, 3]);
  });
  it("counts games for VR only among those that support VR", () => {
    expect(choose({ traits: [53] })).toEqual([2, 3]);
    expect(choose({ traits: [54] })).toEqual([2]);
    expect(choose({ traits: [54, 53] })).toEqual([2, 3]);
    expect(choose({ traits: [53], notTraits: [54] })).toEqual([3]);
  });
  it("counts what each choice would leave", () => {
    const counts = countFacets(facets, { ...NO_FILTERS, tags: [5], kinds: ["dlc"] }, new Map(), "year");
    expect(counts.tags).toEqual(new Map([[5, 1], [6, 1]]));
    expect(counts.labels.get("Cozy")).toBe(1);
    // Another kind can be added to the present one, so its count does not depend on it.
    expect(counts.kinds).toEqual(new Map([["game", 1], ["dlc", 1]]));
    expect(counts.traits(53)).toBe(1);
  });
  it("knows whether a list is limited", () => {
    expect(isFiltered(NO_FILTERS)).toBe(false);
    expect(isFiltered({ ...NO_FILTERS, deep: true, text: " " })).toBe(false);
    for (const part of [{ text: "a" }, { maxPrice: 0 }, { notTags: [5] }, { onSale: true }]) expect(isFiltered({ ...NO_FILTERS, ...part })).toBe(true);
  });
  it.each([[100, 1], [5999, 5], [7999, 5], [999900, 1000]])("offers sensible prices up to %i", (highest, step) => {
    const stops = priceStops(highest);
    expect(stops.slice(0, 2)).toEqual([0, step]);
    expect(stops.at(-1)! * 100).toBeGreaterThanOrEqual(highest);
    expect(stops.length).toBeLessThan(25);
  });
});

describe("dynamic lists", () => {
  const friend = { id: "a", name: "Alex", about: "", picture: "cat", image: null, color: "teal", favorites: [], since: 0 } satisfies Friend;
  const rec = { friend, note: "", at: 0, isNew: false, reply: null };
  const area: Area = { id: "first", title: "Get first", kind: "now", percent: null, games: [] };
  const games = [
    entry(1),
    entry(2, { wishlist: null }), // In a group only.
    entry(3, { wishlist: null, recs: [rec] }),
    entry(4, { wishlist: null, recs: [{ ...rec, reply: "declined" }] }),
    entry(5, { wishlist: null }), // A friend's favourite, which belongs to no list.
  ];
  const pool = (f: Partial<typeof NO_FILTERS>) => ids(dynamicPool(games, { ...NO_FILTERS, ...f }, new Map([[2, ["genres", "rpg"]]])));
  it("choose from the wishlist and all folders, and from friends' games only when asked", () => {
    expect(pool({ onSale: true })).toEqual([1, 2]);
    expect(pool({ recommended: true })).toEqual([1, 2, 3]);
    expect(pool({ from: ["a"], reply: "declined" })).toEqual([4]);
  });

  const lists = { money: (n: number) => `$${n / 100}`, tagNames: { 5: "RPG" }, friends: [friend], areas: [area], groups: [{ id: "rpg", name: "Role play", parent: "genres", shareSlug: null, appids: [], alert: null, icon: null }, { id: "genres", name: "Genres", parent: null, shareSlug: null, appids: [], alert: null, icon: null }] };
  it("put their criteria into words", () => {
    const f: typeof NO_FILTERS = { ...NO_FILTERS, onSale: true, atLow: true, maxPrice: 10, tags: [5], folder: "rpg", from: ["a", "gone"] };
    const list = inWords(f, "sale", lists);
    expect(list.map((c) => c.text)).toEqual(["$10 or less", "On sale", "Lowest price since the last sale", "RPG", 'In "Genres / Role play"', "Recommended by Alex or a former friend"]);
    expect(list.reduce((rest, c) => ({ ...rest, ...c.off }), f)).toEqual(NO_FILTERS);
    expect(suggestName(list, 30)).toBe("$10 or less, On sale");
    expect(inWords({ ...NO_FILTERS, folder: "gone" }, "year", lists)[0]!.text).toBe("In a deleted folder");
  });
  it("have every filter in words", () => {
    const all: typeof NO_FILTERS = {
      text: "a", onSale: true, hideFree: true, atLow: true, maxPrice: 1, minDiscount: 1, minReviews: 1, tags: [5], notTags: [6], labels: ["x, y", "z"], notLabels: ["w"],
      kinds: ["game", "dlc"], traits: [2, 28], notTraits: [54], deck: ["verified"], systems: ["mac"], languages: [0, 1], status: "released", folder: "wishlist", area: "first", deep: false,
      recommended: true, from: ["a"], fromAll: true, reply: "all",
    };
    // Taking the criteria away one after another ends without any.
    let rest = all;
    for (let [next] = inWords(all, "ever", lists); next; [next] = inWords(rest, "ever", lists)) rest = { ...rest, ...next.off };
    expect(rest).toEqual(NO_FILTERS);
    expect(readView(writeView({ ...readView(""), period: "ever", filters: all }))).toMatchObject({ period: "ever", filters: all });
  });
  it("are defined by filters, not by sorting", () => {
    const view = readView("sort=name&reversed=1&by=genre&sale=1&low=ever&tag=5");
    expect(writeCriteria(view)).toBe("sale=1&tag=5");
    // The time counts only where the lowest price is a filter.
    expect(writeCriteria(readView("lowest=1&low=ever&sort=low"))).toBe("low=ever&lowest=1");
  });
  it("still understand addresses that were saved earlier", () => {
    expect(readView("tag=5&label=Co-op").filters).toMatchObject({ tags: [5], labels: ["Co-op"] });
    expect(readView("kind=game,nonsense&os=beos&deck=toString&with=x,2").filters).toMatchObject({ kinds: ["game"], systems: [], deck: [], traits: [2] });
    expect(readView("ungrouped=1").filters.folder).toBe("wishlist");
    expect(readView("all").filters).toEqual(NO_FILTERS);
  });
});

describe("recommendations", () => {
  const friend = (id: string, name: string): Friend => ({ id, name, about: "", picture: "cat", image: null, color: "teal", favorites: [], since: 0 });
  const friends = [friend("a", "Alex"), friend("k", "Kim"), friend("s", "Sam")];
  const rec = (appid: number, from: string, at: number, reply: Received["reply"] = null): Received => ({ appid, from, at, reply, note: "", isNew: false });
  const received = [rec(1, "s", 30), rec(1, "a", 10), rec(2, "k", 40), rec(3, "s", 20, "declined"), rec(4, "gone", 5)];
  const recs = byGame(received, friends);
  const list = [1, 2, 3, 4].map((id) => entry(id, { recs: recs.get(id) ?? [] }));
  const run = (from: string[], fromAll = false) => ids(filterEntries(list, { ...NO_FILTERS, from, fromAll }, new Map()));

  it("filters by any friend", () => {
    expect(ids(filterEntries(list, { ...NO_FILTERS, recommended: true }, new Map()))).toEqual([1, 2, 3]);
    expect(readView(writeView({ ...readView(""), filters: { ...NO_FILTERS, recommended: true } })).filters.recommended).toBe(true);
  });

  it("lists friends by name and leaves out people who are no longer friends", () => {
    expect(list.map((e) => e.recs.map((r) => r.friend.name))).toEqual([["Alex", "Sam"], ["Kim"], ["Sam"], []]);
  });
  it("filters by one friend, any of several, or all of several", () => {
    expect(run([])).toEqual([1, 2, 3, 4]);
    expect(run(["s"])).toEqual([1, 3]);
    expect(run(["a", "k"])).toEqual([1, 2]);
    expect(run(["a", "s"], true)).toEqual([1]);
  });
  it("sorts by friend, number of friends and date", () => {
    expect(ids(sortEntries(list, "friend", false))).toEqual([1, 2, 3, 4]);
    expect(ids(sortEntries(list, "friend", true))).toEqual([3, 2, 1, 4]);
    expect(ids(sortEntries(list, "friendCount", false))).toEqual([1, 2, 3, 4]);
    expect(ids(sortEntries(list, "friendDate", false))).toEqual([2, 1, 3, 4]);
  });
  it("sets answered games aside", () => {
    expect(ids(filterReplies(list, "open"))).toEqual([1, 2, 4]);
    expect(ids(filterReplies(list, "declined"))).toEqual([3]);
    expect(ids(filterReplies(list, "all"))).toEqual([1, 2, 3, 4]);
  });
  it("splits by friend, limited to the chosen ones", () => {
    const titles = (from: string[]) => arrange(list.slice(0, 3), "friend", {}, String, from).map((s) => [s.title, ids(s.entries)]);
    expect(titles([])).toEqual([["From Sam", [1, 3]], ["From Alex", [1]], ["From Kim", [2]]]);
    expect(titles(["a"])).toEqual([["From Alex", [1]], ["Not recommended by a friend", [2, 3]]]);
  });
  it("keeps friends with the same name in separate sections", () => {
    const twins = [friend("1", "Alex"), friend("2", "Alex")];
    const both = byGame([rec(1, "1", 0), rec(1, "2", 0)], twins);
    expect(arrange([entry(1, { recs: both.get(1)! })], "friend", {}, String).map((s) => s.key)).toEqual(["1", "2"]);
  });
  it("keeps the choice of friends in the address", () => {
    const query = "sort=friend&by=friend&from=a%2Cs&everyone=1&answer=all";
    const view = readView(query, "friendDate");
    expect(view).toMatchObject({ sort: "friend", arrange: "friend", filters: { from: ["a", "s"], fromAll: true, reply: "all" } });
    expect(writeView(view, "friendDate")).toBe(query);
    expect(readView("answer=toString").filters.reply).toBe("open");
  });
});

describe("arrange", () => {
  const money = (n: number) => `$${n / 100}`;
  it("keeps price ranges in order with unpriced games last", () => {
    const list = [entry(1), entry(2, { cents: 9900 }), entry(3, { cents: 500 }), entry(4, { cents: 501 })];
    const sections = arrange(list, "price", {}, money);
    expect(sections.map((s) => [s.title, ids(s.entries)])).toEqual([
      ["$5 or less", [3]],
      ["$10 or less", [4]],
      ["Over $40", [2]],
      ["No price yet", [1]],
    ]);
  });
  it("lists a game under each of its custom tags", () => {
    const list = [entry(1, { labels: ["A", "B"] }), entry(2, { labels: ["B"] }), entry(3)];
    expect(arrange(list, "label", {}, money).map((s) => [s.title, ids(s.entries)])).toEqual([
      ["B", [1, 2]],
      ["A", [1]],
      ["No custom tag", [3]],
    ]);
  });
});

it("totals prices and counts games that have none", () => {
  expect(total([entry(1, { cents: 500, off: 50 }), entry(2), entry(3, { isFree: true })])).toEqual({
    games: 3,
    final: 500,
    regular: 1000,
    unpriced: 1,
  });
});

it("reads a date field as local time and refuses unfinished dates", () => {
  expect(startOfDay("2026-06-25")).toBe(new Date(2026, 5, 25).getTime() / 1000);
  expect(startOfDay("")).toBeNull();
  expect(startOfDay("0002-06-25")).toBeNull();
});

describe("display choice", () => {
  it("remembers every layout in both sizes", () => {
    for (const layout of Object.keys(LAYOUTS) as Layout[]) {
      for (const compact of [true, false]) expect(readDisplay(writeDisplay({ layout, compact }))).toEqual({ layout, compact });
    }
  });
  it("falls back to full rows when nothing usable is saved", () => {
    for (const saved of [null, "", "toString compact".slice(0, 8), "mosaic full"]) expect(readDisplay(saved)).toEqual({ layout: "rows", compact: true });
  });
});

describe("planBudget", () => {
  const spent = (list: Entry[]) => list.reduce((sum, e) => sum + e.price!.final, 0);
  const score = (list: Entry[], goal: Goal) => list.reduce((sum, e) => sum + worth(e, goal), 0);

  it("finds the best set, compared with trying every set", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 40; round++) {
      const list = Array.from({ length: 9 }, (_, i) =>
        entry(i + 1, {
          cents: 100 + random(2000),
          off: random(80),
          wishlist: { appid: i + 1, priority: random(30), added: 0 },
          reviews: { percent: 50 + random(50), count: 1000, label: "" },
        }),
      );
      const budget = 500 + random(5000);
      for (const goal of ["wanted", "reviews", "savings", "count"] as const) {
        const plan = planBudget(list, budget, goal);
        let best = 0;
        for (let mask = 0; mask < 512; mask++) {
          const set = list.filter((_, i) => mask & (1 << i));
          if (spent(set) <= budget) best = Math.max(best, score(set, goal));
        }
        expect(plan.spent).toBe(spent(plan.games));
        expect(plan.spent).toBeLessThanOrEqual(budget);
        expect(score(plan.games, goal)).toBeCloseTo(best, 6);
      }
    }
  });

  it("builds around the games that must be included", () => {
    const list = [entry(1, { cents: 3000 }), entry(2, { cents: 1000 }), entry(3, { cents: 1000 }), entry(4, { cents: 900 })];
    expect(ids(planBudget(list, 4000, "count").games).sort()).toEqual([2, 3, 4]);
    expect(ids(planBudget(list, 4000, "count", new Set([1])).games)).toContain(1);
    expect(planBudget(list, 4000, "count", new Set([1])).games).toHaveLength(2);
    expect(planBudget(list, 2000, "count", new Set([1]))).toMatchObject({ over: true, spent: 3000 });
  });

  it("leaves out games that cannot be bought or are not wanted, and never exceeds a very large budget", () => {
    const friend = { id: "f" } as Friend;
    const list = [
      entry(1),
      entry(2, { cents: 0, isFree: true }),
      entry(3, { cents: 500, comingSoon: true }),
      entry(4, { cents: 500, recs: [{ friend, note: "", at: 0, isNew: false, reply: "owned" }] }),
      entry(5, { cents: 123_457 }),
      entry(6, { cents: 987_653 }),
    ];
    expect(ids(planBudget(list, 1_111_110, "count").games).sort()).toEqual([5, 6]);
    expect(ids(planBudget(list, 1_111_109, "count").games)).toHaveLength(1);
    expect(planBudget([], 4000, "count")).toEqual({ games: [], spent: 0, over: false });
  });

  it("stays quick with a very large wishlist", () => {
    const list = Array.from({ length: 3000 }, (_, i) => entry(i + 1, { cents: 199 + (i % 60) * 100, off: 50 }));
    const start = performance.now();
    planBudget(list, 100_000, "savings");
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

it("names every feature and language of the filter column", () => {
  expect(Object.values(TRAIT_NAMES).every(Boolean)).toBe(true);
  expect(new Set(Object.values(TRAIT_NAMES)).size).toBe(Object.keys(TRAIT_NAMES).length);
  expect(LANGUAGE_NAMES[0]).toBe("English");
});
