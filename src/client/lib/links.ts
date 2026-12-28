export const storeUrl = (appid: number) => `https://store.steampowered.com/app/${appid}/`;
export const clientUrl = (appid: number) => `steam://store/${appid}`;
export const PRIVACY_SETTINGS_URL = "https://steamcommunity.com/my/edit/settings";

/** Opens every store page in its own tab. Returns how many the browser blocked. */
export function openStorePages(appids: number[]): number {
  let blocked = 0;
  for (const appid of appids) {
    const tab = window.open(storeUrl(appid), "_blank");
    if (tab) tab.opener = null;
    else blocked += 1;
  }
  return blocked;
}
