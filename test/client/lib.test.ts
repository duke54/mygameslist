import { describe, expect, it } from "vitest";
import { startOfDay } from "../../src/client/lib/dates";
import { arrange, countFilters, filterEntries, NO_FILTERS, sortEntries, total, type Entry } from "../../src/client/lib/games";
import { formatLike } from "../../src/client/lib/money";

function entry(appid: number, over: Partial<Entry> & { cents?: number; off?: number } = {}): Entry {
  const { cents, off = 0, ...rest } = over;
  return {
    appid,
    name: `Game ${appid}`,
    isDlc: false,
    isFree: false,
    comingSoon: false,
    released: null,
    releaseNote: null,
    header: null,
    hero: null,
    tags: [],
    reviews: null,
    price:
      cents === undefined
        ? null
        : { final: cents, regular: Math.round(cents / (1 - off / 100)), discount: off, text: "", regularText: "", discountEnds: null },
    wishlist: { appid, priority: 0, added: 0 },
    labels: [],
    since: null,
    ...rest,
  };
}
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
    const since = (low: number) => ({ low, at: 0, knownFrom: 0 });
    const list = [entry(1, { cents: 1000, since: since(500) }), entry(2, { cents: 550, since: since(500) }), entry(3, { cents: 5000, since: since(5000) })];
    expect(ids(sortEntries(list, "aboveLow", false))).toEqual([3, 2, 1]);
  });
});

describe("filterEntries", () => {
  const list = [
    entry(1, { name: "Deep Rock", cents: 989, off: 67, tags: [5], labels: ["Co-op"] }),
    entry(2, { name: "Rock Star", cents: 2000 }),
    entry(3, { name: "Free Rock", isFree: true }),
    entry(4, { name: "Future", comingSoon: true }),
  ];
  const run = (f: Partial<typeof NO_FILTERS>) => ids(filterEntries(list, { ...NO_FILTERS, ...f }, new Set([2])));
  it("combines conditions", () => {
    expect(run({})).toEqual([1, 2, 3, 4]);
    expect(run({ text: "rock DEEP" })).toEqual([1]);
    expect(run({ maxPrice: 10 })).toEqual([1, 3]);
    expect(run({ onSale: true })).toEqual([1]);
    expect(run({ minDiscount: 70 })).toEqual([]);
    expect(run({ tag: 5, label: "Co-op" })).toEqual([1]);
    expect(run({ status: "upcoming" })).toEqual([4]);
    expect(run({ ungrouped: true })).toEqual([1, 3, 4]);
  });
  it("counts active filters without the name search", () => {
    expect(countFilters({ ...NO_FILTERS, text: "a", onSale: true, maxPrice: 0 })).toBe(2);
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
