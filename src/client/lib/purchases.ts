import { LIMITS, type Game, type Purchase, type PurchaseGame } from "../../shared/types";
import { formatLike } from "../../shared/money";
import { api } from "./api";

/** Fired on the window when the purchase history has changed outside the savings page. */
export const PURCHASES_CHANGED = "purchases-changed";
const changed = () => window.dispatchEvent(new Event(PURCHASES_CHANGED));

/**
 * Notes the prices of games that are about to be bought. A purchase must never fail because of this,
 * and visitors of a shared group have no history, so a failure only means that nothing is recorded.
 */
export async function recordPurchase(name: string, games: Game[]): Promise<string | null> {
  try {
    const { id } = await api.startPurchase(name, games.slice(0, LIMITS.gamesPerGroup).map((g) => g.appid));
    changed();
    return id;
  } catch {
    return null;
  }
}

export const reportAdded = (id: string, appids: number[]) => api.setAdded(id, appids).then(changed, () => {});

// Savings ----------------------------------------------------------------------------------------

export interface Saving {
  games: number;
  paid: number;
  regular: number;
  saved: number;
  /** Writes an amount in the currency that was paid. */
  money: (amount: number) => string;
}

export const boughtIn = (p: Purchase) => p.games.filter((g) => g.state === "bought");

export function savingOf(games: PurchaseGame[]): Saving {
  const paid = games.reduce((sum, g) => sum + g.price, 0);
  const regular = games.reduce((sum, g) => sum + g.regular, 0);
  const sample = games[0]?.text ?? "$0.00";
  return { games: games.length, paid, regular, saved: regular - paid, money: (amount) => formatLike(sample, amount) };
}

/** Totals over all purchases, one for each currency, with the most used first. */
export function savingsOf(purchases: Purchase[]): (Saving & { country: string; purchases: number })[] {
  const countries = new Map<string, Purchase[]>();
  for (const p of purchases) if (boughtIn(p).length > 0) countries.set(p.country, [...(countries.get(p.country) ?? []), p]);
  return [...countries]
    .map(([country, list]) => ({ country, purchases: list.length, ...savingOf(list.flatMap(boughtIn)) }))
    .sort((a, b) => b.games - a.games);
}

/** Games that Steam's answers showed to be bought after the given moment. */
export const confirmedSince = (purchases: Purchase[], since: number) =>
  purchases.flatMap((p) => p.games.filter((g) => g.state === "bought" && g.by !== "person" && (g.decided ?? 0) > since));
