import { stored } from "./stored";

const filters = stored(
  "filter-column",
  (saved) => saved !== "hidden",
  (shown) => (shown ? "shown" : "hidden"),
);
/** Whether the filters stand beside the list, on screens that have room for them. */
export const useFilterColumn = () => [filters.use(), filters.set] as const;
