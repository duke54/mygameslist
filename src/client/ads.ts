import { isTestSite } from "./site";

/**
 * Advertisement spaces. Each keeps a fixed size, so the page does not shift when an ad loads.
 * Set SHOW_AD_SPACES to false to remove them everywhere. A test site never shows them.
 */
export const SHOW_AD_SPACES = !isTestSite(import.meta.env.MODE);

export const AD_SPACES = {
  /** Below the list: 970x90 on wide screens, 320x100 on phones. */
  banner: "mx-auto h-[100px] w-[320px] md:h-[90px] md:w-[728px] xl:w-[970px]",
  /** Between list rows. */
  inline: "mx-auto h-[100px] w-[320px] md:h-[90px] md:w-[728px]",
  /** Below the filter column beside the list: 250x250. */
  filters: "mx-auto mt-3 h-[250px] w-[250px]",
  /** Beside pages without filters, on wide screens only. */
  side: "sticky top-24 hidden h-[600px] w-[300px] 3xl:flex",
} as const;
