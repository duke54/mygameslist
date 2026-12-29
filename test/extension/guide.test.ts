import { describe, expect, it } from "vitest";
import { added, answer, begin, goTo, readRequest } from "../../src/extension/guide";

const game = (appid: number, final: number | null = 1000) => ({ appid, name: `Game ${appid}`, final, text: final === null ? "Free" : "$10.00" });
const start = (...ids: number[]) => begin({ name: "Co-op", games: ids.map((id) => game(id)) });

describe("what the extension accepts from a page", () => {
  it("keeps the expected fields only, and each game once", () => {
    const sent = { name: "Co-op", extra: 1, games: [{ ...game(1), url: "https://example.com" }, game(1), game(2, null)] };
    expect(readRequest(sent)).toEqual({ name: "Co-op", games: [game(1), game(2, null)] });
  });

  it.each([
    ["nothing", null],
    ["no games", { name: "A", games: [] }],
    ["a missing game", { name: "A", games: [null] }],
    ["an address instead of an ID", { name: "A", games: [{ ...game(1), appid: "1/../../login" }] }],
    ["a broken price", { name: "A", games: [{ ...game(1), final: -5 }] }],
    ["a very long name", { name: "A".repeat(201), games: [game(1)] }],
  ])("refuses %s", (_, sent) => {
    expect(readRequest(sent)).toBeNull();
  });
});

describe("moving through a group", () => {
  it("goes from game to game and ends after the last answer", () => {
    let guide = start(1, 2, 3);
    guide = answer(guide, "added");
    expect(guide.current).toBe(2);
    guide = answer(guide, "skipped");
    guide = answer(guide, "added");
    expect(guide.current).toBeNull();
    expect(added(guide)).toEqual({ count: 2, cost: 2000 });
    expect(answer(guide, "added")).toBe(guide);
  });

  it("returns to games that were passed over", () => {
    let guide = goTo(start(1, 2, 3), 3);
    guide = answer(guide, "added");
    expect(guide.current).toBe(1);
  });

  it("asks again about a game that is reopened", () => {
    let guide = answer(answer(start(1, 2), "added"), "added");
    guide = goTo(guide, 1);
    expect(added(guide).count).toBe(1);
    expect(answer(guide, "skipped").current).toBeNull();
  });
});
