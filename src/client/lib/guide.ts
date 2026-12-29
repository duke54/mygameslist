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
  /** The entry in the purchase history, once the server has made it. */
  purchase?: string | null;
}

export const toRequest = (name: string, games: Game[]): GuideRequest => ({
  name,
  games: games.map((g): GuideGame => ({ appid: g.appid, name: g.name, final: g.price?.final ?? null, regular: g.price ? Math.max(g.price.regular, g.price.final) : null, text: g.price?.text ?? "Free" })),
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

export interface Sum {
  count: number;
  cost: number;
  /** What the same games cost without a discount. */
  regular: number;
}

export const sumOf = (games: GuideGame[]): Sum => ({
  count: games.length,
  cost: games.reduce((sum, g) => sum + (g.final ?? 0), 0),
  regular: games.reduce((sum, g) => sum + standard(g), 0),
});

/** A guide that was started before an update has no standard prices. */
export const standard = (g: GuideGame) => g.regular ?? g.final ?? 0;

export const addedGames = (guide: Guide) => guide.games.filter((g) => guide.answers[g.appid] === "added");
