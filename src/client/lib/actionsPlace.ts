import { stored } from "./stored";

/** Where the actions for selected games appear on large screens. Phones always have them at the bottom. */
export const ACTION_PLACES = { bottom: "Bar at the bottom", top: "Line above the column names" } as const;
export type ActionsPlace = keyof typeof ACTION_PLACES;

const place = stored<ActionsPlace>("list-actions", (saved) => (saved === "top" ? "top" : "bottom"), (value) => value);
export const useActionsPlace = () => [place.use(), place.set] as const;
