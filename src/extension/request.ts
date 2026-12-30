import type { GuideGame, GuideRequest } from "../shared/guide";

const MAX_GAMES = 1000;
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

/** Checks what a web page sent, so that nothing unexpected reaches the panel. */
export function readRequest(value: unknown): GuideRequest | null {
  const { name, games } = (value ?? {}) as Partial<Record<keyof GuideRequest, unknown>>;
  if (!isText(name, 200) || !Array.isArray(games) || games.length === 0 || games.length > MAX_GAMES) return null;
  const clean = new Map<number, GuideGame>();
  for (const game of games as (Partial<Record<keyof GuideGame, unknown>> | null)[]) {
    const { appid, name, final, regular = final, text } = game ?? {};
    if (!Number.isSafeInteger(appid) || (appid as number) <= 0 || !isText(name, 500) || !isText(text, 50)) return null;
    if (![final, regular].every((n) => n === null || (Number.isSafeInteger(n) && (n as number) >= 0))) return null;
    clean.set(appid as number, { appid: appid as number, name, final: final as number | null, regular: regular as number | null, text });
  }
  return { name, games: [...clean.values()] };
}
