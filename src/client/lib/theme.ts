import { CLASSIC } from "./design";
import { stored } from "./stored";

export const THEMES = { system: "Same as the browser", light: "Light", dark: "Dark", inventory: "Inventory" } as const;
export type Theme = keyof typeof THEMES;

export const readTheme = (saved: string | null): Theme => (saved && Object.hasOwn(THEMES, saved) ? (saved as Theme) : "system");

/** The colour of the browser's own bars on phones, which is that of the bar at the top of the page. */
const BARS = CLASSIC ? { light: "#000082", dark: "#16237a", inventory: "#16237a" } : { light: "#f3f3f1", dark: "#202226", inventory: "#121512" };

const theme = stored("theme", readTheme, (value) => value);
/**
 * What the browser asks for: its own light or dark setting where it has one that is set, and that of the device otherwise.
 * The browser settles this order itself, and reports only the result.
 */
const darkBrowser = () => matchMedia("(prefers-color-scheme: dark)");

/** The looks to choose from. The classic design has no Inventory. */
export const CHOICES = (Object.keys(THEMES) as Theme[]).filter((t) => !CLASSIC || t !== "inventory");

/** The look that a choice leads to in this browser. */
export const lookOf = (choice: Theme, dark: boolean) => (choice === "system" || !CHOICES.includes(choice) ? (dark ? "dark" : "light") : choice);

function show() {
  const look = lookOf(theme.get(), darkBrowser().matches);
  document.documentElement.dataset.theme = look;
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", BARS[look]);
}

/** public/theme.js has set the look already, before the page was drawn. This keeps it up to date. */
export function startTheme() {
  show();
  darkBrowser().addEventListener("change", show);
}

export function changeTheme(value: Theme) {
  theme.set(value);
  show();
}

export const useTheme = theme.use;
