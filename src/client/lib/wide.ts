import { useSyncExternalStore } from "react";

/** A hook that tells whether the window has at least this width, which is one of those in the style sheet. */
function atLeast(width: string) {
  const query = matchMedia(`(width >= ${width})`);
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
