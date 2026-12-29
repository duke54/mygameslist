import { GUIDE_MARK, GUIDE_REPLY, GUIDE_START, type GuideRequest } from "../../shared/guide";
import type { Game } from "../../shared/types";

const ANSWER_WITHIN = 5000;

/** True when the buying guide extension is installed in this browser. */
export const hasGuide = () => document.documentElement.hasAttribute(GUIDE_MARK);

/** Hands a group to the extension. Resolves to false if it could not start. */
export function startGuide(name: string, games: Game[]): Promise<boolean> {
  const request: GuideRequest = {
    name,
    games: games.map((g) => ({
      appid: g.appid,
      name: g.name,
      final: g.price?.final ?? null,
      text: g.price?.text ?? "Free",
    })),
  };
  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      window.removeEventListener("message", listen);
      resolve(ok);
    };
    const listen = (event: MessageEvent) => {
      if (event.source === window && event.data?.type === GUIDE_REPLY) finish(event.data.ok === true);
    };
    const timer = setTimeout(() => finish(false), ANSWER_WITHIN);
    window.addEventListener("message", listen);
    window.postMessage({ type: GUIDE_START, request }, location.origin);
  });
}
