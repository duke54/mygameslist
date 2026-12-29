/** What the buying guide needs, and how the site hands it to the browser extension in src/extension. */

export interface GuideGame {
  appid: number;
  name: string;
  /** In cents, or null for a free game. */
  final: number | null;
  /** The standard price in cents, which is higher than `final` during a sale. */
  regular: number | null;
  /** The price as Steam writes it, such as "34,99€". */
  text: string;
}

export interface GuideRequest {
  name: string;
  games: GuideGame[];
}

/** Attribute on the page's root element that shows the extension is present. */
export const GUIDE_MARK = "data-buying-guide";
export const GUIDE_START = "buying-guide:start";
export const GUIDE_REPLY = "buying-guide:reply";
