import { designOf } from "../site";

/** True on a site that looks and works like a desktop program of the nineties. Set when the site is built. */
export const CLASSIC = designOf(import.meta.env.MODE) === "classic";
