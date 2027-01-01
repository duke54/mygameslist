import { describe, expect, it } from "vitest";
import type { Game } from "../../src/shared/types";
import { addedGames, answer, begin, goTo, sumOf, toRequest, type Guide } from "../../src/client/lib/guide";

const game = (appid: number, final: number | null = 1000) =>
  ({ appid, name: `Game ${appid}`, isFree: final === null, price: final === null ? null : { final, regular: 2500, text: "$10.00" } }) as Game;
const start = (...ids: number[]) => begin(toRequest("Co-op", ids.map((id) => game(id))));

const added = (guide: Guide) => sumOf(addedGames(guide));

describe("buying a folder one game at a time", () => {
  it("goes from game to game and ends after the last answer", () => {
    let guide = start(1, 2, 3);
    guide = answer(guide, "added");
    expect(guide.current).toBe(2);
    guide = answer(guide, "skipped");
    guide = answer(guide, "added");
    expect(guide.current).toBeNull();
    expect(added(guide)).toEqual({ count: 2, cost: 2000, regular: 5000 });
    expect(answer(guide, "added")).toBe(guide);
  });

  it("returns to games that were passed over", () => {
    const guide = answer(goTo(start(1, 2, 3), 3), "added");
    expect(guide.current).toBe(1);
  });

  it("asks again about a game that is reopened", () => {
    const guide = goTo(answer(answer(start(1, 2), "added"), "added"), 1);
    expect(added(guide).count).toBe(1);
    expect(answer(guide, "skipped").current).toBeNull();
  });

  it("counts a free game as costing nothing", () => {
    const guide = answer(begin(toRequest("Free", [game(1, null)])), "added");
    expect(guide.games[0]!.text).toBe("Free");
    expect(added(guide)).toEqual({ count: 1, cost: 0, regular: 0 });
  });
});
