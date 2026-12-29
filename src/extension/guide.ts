import type { GuideGame, GuideRequest } from "../shared/guide";

export type Answer = "added" | "skipped";

/** One purchase in progress. */
export interface Guide extends GuideRequest {
  answers: Record<number, Answer>;
  /** The game whose store page is open, or null once every game has an answer. */
  current: number | null;
  /** The browser tab used for Steam's pages. */
  tab: number | null;
}

const MAX_GAMES = 1000;
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

/** Checks what a web page sent, so that nothing unexpected reaches the panel. */
export function readRequest(value: unknown): GuideRequest | null {
  const { name, games } = (value ?? {}) as Partial<Record<keyof GuideRequest, unknown>>;
  if (!isText(name, 200) || !Array.isArray(games) || games.length === 0 || games.length > MAX_GAMES) return null;
  const clean = new Map<number, GuideGame>();
  for (const game of games as (Partial<Record<keyof GuideGame, unknown>> | null)[]) {
    const { appid, name, final, text } = game ?? {};
    if (!Number.isSafeInteger(appid) || (appid as number) <= 0 || !isText(name, 500) || !isText(text, 50)) return null;
    if (final !== null && (!Number.isSafeInteger(final) || (final as number) < 0)) return null;
    clean.set(appid as number, { appid: appid as number, name, final: final as number | null, text });
  }
  return { name, games: [...clean.values()] };
}

export function begin(request: GuideRequest): Guide {
  return { ...request, answers: {}, current: request.games[0]?.appid ?? null, tab: null };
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
