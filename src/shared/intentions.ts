import type { AreaGame, AreaKind, Price } from "./types";

/** The areas that everyone starts with. Titles, order and number are free afterwards. */
export const FIRST_AREAS: { title: string; kind: AreaKind }[] = [
  { title: "Get first", kind: "now" },
  { title: "Get with friends", kind: "friends" },
  { title: "Wait for a lower price", kind: "price" },
  { title: "Not sure yet", kind: "open" },
];

/** True once a price is low enough: at the game's own limit, at the discount of its area, or below the price on the day of placing. */
export function isLowEnough(price: Pick<Price, "final" | "discount">, game: Pick<AreaGame, "price" | "target">, percent: number | null): boolean {
  if (game.target !== null) return price.final <= game.target;
  if (percent !== null) return price.discount >= percent;
  return game.price !== null && price.final < game.price;
}
