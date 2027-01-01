import { describe, expect, it } from "vitest";
import type { Group, Purchase } from "../../src/shared/types";
import { sameName } from "../../src/shared/names";
import { outermost } from "../../src/client/lib/groupSelection";
import { moveTab } from "../../src/client/lib/headerTabs";
import { checkGap, openPurchase } from "../../src/client/lib/refresh";
import { nextVisit, SAME_VISIT } from "../../src/client/lib/visits";

describe("the header's tabs", () => {
  it("move in front of another tab, or to the end", () => {
    expect(moveTab(["overview", "groups", "sales"], "sales", "overview")).toEqual(["sales", "overview", "groups"]);
    expect(moveTab(["overview", "groups", "sales"], "overview", null)).toEqual(["groups", "sales", "overview"]);
    // A tab that was removed comes back where it is dropped.
    expect(moveTab(["overview", "groups"], "budget", "groups")).toEqual(["overview", "budget", "groups"]);
  });
});

describe("price drops since the last visit", () => {
  it("compares with the visit before this one", () => {
    const first = nextVisit(null, "me", { 1: 500 }, 1000);
    expect(first).toMatchObject({ since: null, before: {} });
    const later = nextVisit(first, "me", { 1: 400 }, 1000 + SAME_VISIT);
    expect(later).toMatchObject({ since: null, before: {}, prices: { 1: 400 } });
    const next = nextVisit(later, "me", { 1: 300 }, later.seen + SAME_VISIT + 1);
    expect(next).toMatchObject({ since: later.seen, before: { 1: 400 }, prices: { 1: 300 } });
    // Reloading the page does not end the visit.
    expect(nextVisit(next, "me", { 1: 300 }, next.seen + 60)).toMatchObject({ since: later.seen, before: { 1: 400 } });
    expect(nextVisit(next, "someone else", { 1: 300 }, next.seen + 9999)).toMatchObject({ since: null, before: {} });
  });
});

describe("checking a purchase", () => {
  const purchase = (at: number, state: "waiting" | "missed" | "bought", by: "wishlist" | "person" | null = null) => ({ at, games: [{ state, by }] }) as unknown as Purchase;
  const NOW = 1_800_000_000;

  it("happens often at first", () => {
    expect([0, 14, 15, 119, 120, 5000].map((minutes) => checkGap(minutes * 60) / 60)).toEqual([2, 2, 10, 10, 60, 60]);
  });

  it("goes on while Steam's answers can still decide something", () => {
    expect(openPurchase([purchase(NOW - 50, "bought", "wishlist"), purchase(NOW - 90, "waiting"), purchase(NOW - 70, "missed", "wishlist")], NOW)).toBe(NOW - 70);
    expect(openPurchase([purchase(NOW - 60, "missed", "person"), purchase(NOW - 4 * 86_400, "missed", "wishlist")], NOW)).toBeNull();
  });
});

describe("groups", () => {
  it("are the same by name whatever the case", () => {
    expect(sameName(" Co-op", "CO-OP ")).toBe(true);
    expect(sameName("Co-op", "Coop")).toBe(false);
  });

  it("leave out selected folders that lie in another selected one", () => {
    const group = (id: string, parent: string | null) => ({ id, parent, name: id, appids: [], shareSlug: null, alert: null, icon: null }) as Group;
    const groups = [group("a", null), group("b", "a"), group("c", "b"), group("d", null)];
    expect(outermost(groups, new Set(["a", "c", "d"])).map((g) => g.id)).toEqual(["a", "d"]);
    expect(outermost(groups, new Set(["b", "c"])).map((g) => g.id)).toEqual(["b"]);
  });
});
