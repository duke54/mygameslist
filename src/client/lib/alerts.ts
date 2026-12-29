import type { AlertConditions } from "../../shared/types";
import { formatDate } from "./dates";

/** The conditions of an alert, in words. Any one of them is enough. */
export function alertWords(alert: AlertConditions, money: (amount: number) => string): string[] {
  const words = [];
  if (alert.maxTotal !== null) words.push(`the total is ${money(alert.maxTotal)} or less`);
  if (alert.onSale !== null) words.push(alert.onSale === 0 ? "every game is on sale" : `${alert.onSale} or more games are on sale`);
  if (alert.lowSince !== null) words.push(`a sale brings a game to its lowest price since ${formatDate(alert.lowSince)}`);
  if (alert.ending) words.push("a sale ends within a day");
  return words;
}

export function joinWords(words: string[]): string {
  return words.length < 2 ? words.join() : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
}

export const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
