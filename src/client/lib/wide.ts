import { useSyncExternalStore } from "react";

/** A hook that tells whether the window has at least this width, which is one of those in the style sheet, and this height. */
function atLeast(width: string, height = "0px") {
  const query = matchMedia(`(width >= ${width}) and (height >= ${height})`);
  const listen = (changed: () => void) => {
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  };
  return () => useSyncExternalStore(listen, () => query.matches);
}

/** True where the filter column fits beside the list. */
export const useWide = atLeast("80rem");
/** True where the left column fits beside the list. */
export const useLarge = atLeast("64rem");
/** True where the whole header of a list stays in place, as `pinned:` in the style sheet. */
export const useRoomy = atLeast("64rem", "36rem");
