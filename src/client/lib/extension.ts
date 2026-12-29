import { GUIDE_MARK, GUIDE_REPLY, GUIDE_START } from "../../shared/guide";
import type { Game } from "../../shared/types";
import { toRequest } from "./guide";

const ANSWER_WITHIN = 5000;

/** True when the browser extension is installed in this browser and allowed on this address. */
export const hasExtension = () => document.documentElement.hasAttribute(GUIDE_MARK);

/** Hands a group to the extension. Resolves to false if it could not start. */
export function startExtension(name: string, games: Game[]): Promise<boolean> {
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
    window.postMessage({ type: GUIDE_START, request: toRequest(name, games) }, location.origin);
  });
}
