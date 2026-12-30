import { useSyncExternalStore } from "react";

const query = matchMedia("(width >= 80rem)");
const listen = (changed: () => void) => {
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/** True where the filter column fits beside the list. */
export const useWide = () => useSyncExternalStore(listen, () => query.matches);
