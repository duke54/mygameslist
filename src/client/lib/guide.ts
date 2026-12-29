import type { GuideGame, GuideRequest } from "../../shared/guide";
import type { Game } from "../../shared/types";

export type Answer = "added" | "skipped";

/** One purchase in progress: a group's games, visited on Steam one at a time. */
export interface Guide extends GuideRequest {
  answers: Record<number, Answer>;
  /** The game whose store page is open, or null once every game has an answer. */
  current: number | null;
  /** False until the first store page has been opened. */
  started: boolean;
}

export const toRequest = (name: string, games: Game[]): GuideRequest => ({
  name,
  games: games.map((g): GuideGame => ({ appid: g.appid, name: g.name, final: g.price?.final ?? null, text: g.price?.text ?? "Free" })),
});

export function begin(request: GuideRequest): Guide {
  return { ...request, answers: {}, current: request.games[0]?.appid ?? null, started: false };
}

/** Records an answer for the current game and moves to the next one without an answer. */
export function answer(guide: Guide, choice: Answer): Guide {
  if (guide.current === null) return guide;
  const answers = { ...guide.answers, [guide.current]: choice };
  const at = guide.games.findIndex((g) => g.appid === guide.current);
  const order = [...guide.games.slice(at + 1), ...guide.games.slice(0, at)];
  return { ...guide, answers, current: order.find((g) => !answers[g.appid])?.appid ?? null };
}

/** Returns to a game, which then needs a new answer. */
export function goTo(guide: Guide, appid: number): Guide {
  const { [appid]: _, ...answers } = guide.answers;
  return { ...guide, answers, current: appid };
}

/** The games marked as added, and what they should cost together. */
export function added(guide: Guide): { count: number; cost: number } {
  const games = guide.games.filter((g) => guide.answers[g.appid] === "added");
  return { count: games.length, cost: games.reduce((sum, g) => sum + (g.final ?? 0), 0) };
}
