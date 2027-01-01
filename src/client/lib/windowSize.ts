import { stored } from "./stored";

/** Whether the window of the classic design fills the screen. Its style sheet reads this from the page. */
const full = stored("window", (saved) => saved === "full", (on) => (on ? "full" : "normal"));

const apply = () => document.documentElement.toggleAttribute("data-full", full.get());
export const startWindow = apply;

export function turnWindow() {
  full.set(!full.get());
  apply();
}
export const useFull = full.use;
