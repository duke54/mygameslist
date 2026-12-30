import type { Purchase } from "../../shared/types";
import { PURCHASE_SECOND_LOOK } from "../../shared/types";

/** Hours between two readings of the wishlist and the prices while the site is open. 0 reads them only when it is opened. */
export const REFRESH_HOURS = [1, 6, 12, 24, 0] as const;
const KEY = "refresh-hours";

export function readRefreshHours(): number {
  const hours = Number(localStorage.getItem(KEY) ?? 1);
  return REFRESH_HOURS.find((h) => h === hours) ?? 1;
}
export const keepRefreshHours = (hours: number) => localStorage.setItem(KEY, String(hours));

/** The start of the newest purchase that Steam's answers can still decide, in Unix seconds, or null. */
export function openPurchase(purchases: Purchase[], now: number): number | null {
  const open = purchases.filter((p) => p.games.some((g) => g.state === "waiting" || (g.state === "missed" && g.by === "wishlist" && p.at > now - PURCHASE_SECOND_LOOK)));
  return open.length ? Math.max(...open.map((p) => p.at)) : null;
}

const MINUTE = 60;
/** Seconds between two checks of a purchase while the site is open: often at first, when the payment is most likely. */
export function checkGap(age: number): number {
  if (age < 15 * MINUTE) return 2 * MINUTE;
  if (age < 2 * 60 * MINUTE) return 10 * MINUTE;
  return 60 * MINUTE;
}
