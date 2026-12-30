export const storeUrl = (appid: number) => `https://store.steampowered.com/app/${appid}/`;
export const clientUrl = (appid: number) => `steam://store/${appid}`;
export const reviewsUrl = (appid: number) => `https://steamcommunity.com/app/${appid}/reviews/`;
export const PRIVACY_SETTINGS_URL = "https://steamcommunity.com/my/edit/settings";

/** True on phones and tablets, where browsers allow only one new tab for each tap. */
export const isTouchDevice = () => matchMedia("(hover: none) and (pointer: coarse)").matches;

/**
 * Opens store pages in tabs of their own. Returns how many the browser allowed. Unless the person allows pop-ups
 * for this site, that is one for each click.
 */
export function openStorePages(appids: number[]): number {
  for (const [i, appid] of appids.entries()) {
    const tab = window.open(storeUrl(appid), "_blank");
    if (!tab) return i;
    tab.opener = null;
  }
  return appids.length;
}
