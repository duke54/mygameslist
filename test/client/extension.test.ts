import { describe, expect, it } from "vitest";
import { readRequest } from "../../src/extension/request";

const game = (appid: number, final: number | null = 1000) => ({ appid, name: `Game ${appid}`, final, regular: final && 2500, text: final === null ? "Free" : "$10.00" });

describe("what the extension accepts from a page", () => {
  it("keeps the expected fields only, and each game once", () => {
    const sent = { name: "Co-op", extra: 1, games: [{ ...game(1), url: "https://example.com" }, game(1), game(2, null)] };
    expect(readRequest(sent)).toEqual({ name: "Co-op", games: [game(1), game(2, null)] });
  });

  it("accepts a game without a standard price", () => {
    const { regular: _, ...old } = game(1);
    expect(readRequest({ name: "A", games: [old] })!.games[0]!.regular).toBe(1000);
  });

  it.each([
    ["nothing", null],
    ["no games", { name: "A", games: [] }],
    ["a missing game", { name: "A", games: [null] }],
    ["an address instead of an ID", { name: "A", games: [{ ...game(1), appid: "1/../../login" }] }],
    ["a broken price", { name: "A", games: [{ ...game(1), final: -5 }] }],
    ["a broken standard price", { name: "A", games: [{ ...game(1), regular: "25" }] }],
    ["a very long name", { name: "A".repeat(201), games: [game(1)] }],
  ])("refuses %s", (_, sent) => {
    expect(readRequest(sent)).toBeNull();
  });
});
