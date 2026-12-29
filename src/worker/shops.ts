import type { PriceHistory, PricePoint, ShopPrices } from "../shared/types";
import { FIRST_PRICES, ITAD, ITAD_STEAM_SHOP, itadHeaders, itadIds, toCents, type ItadMoney } from "./prices";

/** Shops whose past prices are drawn beside Steam's: Epic Games Store, GOG and Humble Store. */
const HISTORY_SHOPS = [16, 35, 37];

interface Entry {
  timestamp: string;
  shop: { id: number; name: string };
  deal: { price: ItadMoney; regular: ItadMoney } | null;
}
interface PricesAnswer {
  historyLow?: { all?: ItadMoney | null };
  deals?: { shop: { name: string }; price: ItadMoney; regular: ItadMoney; url: string }[];
}

async function ask<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`IsThereAnyDeal answered ${res.status}`);
  return (await res.json()) as T;
}

/** Past prices of a game in other shops, where they use the same currency as Steam does in this country. */
export async function shopHistories(key: string, appid: number, country: string): Promise<PriceHistory["shops"]> {
  const id = (await itadIds(key, [appid]))[`app/${appid}`];
  if (!id) return [];
  const query = new URLSearchParams({ id, country, shops: [ITAD_STEAM_SHOP, ...HISTORY_SHOPS].join(), since: FIRST_PRICES });
  const entries = await ask<Entry[]>(`${ITAD}/games/history/v2?${query}`, { headers: itadHeaders(key) });
  const currency = entries.find((e) => e.shop.id === ITAD_STEAM_SHOP && e.deal)?.deal!.price.currency;
  return HISTORY_SHOPS.flatMap((shop) => {
    const mine = entries.filter((e) => e.shop.id === shop && (!e.deal || e.deal.price.currency === currency));
    if (!mine.some((e) => e.deal)) return [];
    const points = mine.map((e): PricePoint => ({ at: Math.floor(Date.parse(e.timestamp) / 1000), price: e.deal && toCents(e.deal.price), regular: e.deal && toCents(e.deal.regular) }));
    return { name: mine[0]!.shop.name, points: points.sort((a, b) => a.at - b.at) };
  });
}

/** Today's price of a game in every shop that IsThereAnyDeal follows in this country. */
export async function shopPrices(key: string, appid: number, country: string): Promise<ShopPrices> {
  const none: ShopPrices = { source: "IsThereAnyDeal", offers: [], shops: null, low: null };
  const id = (await itadIds(key, [appid]))[`app/${appid}`];
  if (!id) return none;
  const [game] = await ask<PricesAnswer[]>(`${ITAD}/games/prices/v3?${new URLSearchParams({ country, vouchers: "false" })}`, {
    method: "POST",
    headers: itadHeaders(key),
    body: JSON.stringify([id]),
  });
  const low = game?.historyLow?.all;
  return {
    ...none,
    offers: (game?.deals ?? [])
      .filter((d) => /^https:\/\//.test(d.url))
      .map((d) => ({ shop: d.shop.name, price: toCents(d.price), regular: toCents(d.regular), currency: d.price.currency, url: d.url })),
    low: low ? { price: toCents(low), currency: low.currency, at: null } : null,
  };
}
