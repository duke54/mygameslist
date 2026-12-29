import type { ShopOffer, ShopPrices } from "../../shared/types";
import { api, ApiError } from "./api";

/**
 * Prices in other shops. With an IsThereAnyDeal key the server supplies them for the visitor's country.
 * Without one, the browser asks CheapShark, a free service with prices in US dollars. Its rules: requests come from
 * the visitor's own browser, only when somebody looks at a game, and shops are opened through its own links.
 */
const SHARK = "https://www.cheapshark.com";
const KEEP = 30 * 60_000;
const kept = new Map<number, { at: number; prices: Promise<ShopPrices> }>();
let sharkShops: Promise<Map<string, string>> | null = null;
/** Set once the server has said that it has no key. */
let noKey = false;

export function shopPrices(appid: number): Promise<ShopPrices> {
  const known = kept.get(appid);
  if (known && Date.now() - known.at < KEEP) return known.prices;
  const prices = load(appid);
  kept.set(appid, { at: Date.now(), prices });
  prices.catch(() => kept.delete(appid));
  return prices;
}

async function load(appid: number): Promise<ShopPrices> {
  const found = noKey ? null : await api.shopPrices(appid);
  if (found) return found;
  noKey = true;
  return fromCheapShark(appid);
}

async function shark<T>(path: string): Promise<T> {
  const res = await fetch(`${SHARK}/api/1.0/${path}`, { credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => null);
  if (!res?.ok) throw new ApiError(res?.status ?? 0, res?.status === 429 ? "shops_busy" : "shops_unavailable");
  return (await res.json()) as T;
}

interface SharkGame {
  cheapestPriceEver?: { price: string; date: number };
  deals: { storeID: string; dealID: string; price: string; retailPrice: string }[];
}

const cents = (price: string) => Math.round(Number(price) * 100);

export async function fromCheapShark(appid: number): Promise<ShopPrices> {
  sharkShops ??= shark<{ storeID: string; storeName: string; isActive: number }[]>("stores").then((list) => new Map(list.filter((s) => s.isActive).map((s) => [s.storeID, s.storeName])));
  sharkShops.catch(() => (sharkShops = null));
  const [names, found] = await Promise.all([sharkShops, shark<{ gameID: string; steamAppID: string | null }[]>(`games?steamAppID=${appid}`)]);
  const id = found.find((g) => g.steamAppID === String(appid))?.gameID;
  const game = id ? await shark<SharkGame>(`games?id=${encodeURIComponent(id)}`) : null;
  const ever = game?.cheapestPriceEver;
  return {
    source: "CheapShark",
    shops: [...names.values()],
    offers: (game?.deals ?? []).flatMap((d): ShopOffer[] => {
      const shop = names.get(d.storeID);
      // The IDs arrive ready for use in an address.
      if (!shop || !/^[\w%.~-]+$/.test(d.dealID)) return [];
      return [{ shop, price: cents(d.price), regular: cents(d.retailPrice), currency: "USD", url: `${SHARK}/redirect?dealID=${d.dealID}` }];
    }),
    low: ever ? { price: cents(ever.price), currency: "USD", at: ever.date } : null,
  };
}

// Comparing ----------------------------------------------------------------------------------------

export const STEAM = "Steam";

export function writeMoney(amount: number, currency: string): string {
  const format = new Intl.NumberFormat("en", { style: "currency", currency });
  return format.format(amount / 100);
}

/** Lowest first. Steam goes before others that ask the same. */
export const byPrice = (offers: ShopOffer[]) => [...offers].sort((a, b) => a.price - b.price || Number(b.shop === STEAM) - Number(a.shop === STEAM));

const HIDDEN = "hidden-shops";

/** Shops that the visitor does not want to see. Kept in the browser. */
export function readHidden(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? "[]");
    return Array.isArray(list) ? list.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
}

export const saveHidden = (list: string[]) => localStorage.setItem(HIDDEN, JSON.stringify(list));
