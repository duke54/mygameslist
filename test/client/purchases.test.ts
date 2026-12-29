import { describe, expect, it } from "vitest";
import type { Purchase, PurchaseGame } from "../../src/shared/types";
import { percentOff } from "../../src/shared/money";
import { confirmedSince, savingsOf } from "../../src/client/lib/purchases";

const game = (appid: number, price: number, regular: number, state: PurchaseGame["state"] = "bought", more: Partial<PurchaseGame> = {}): PurchaseGame => ({ appid, name: `Game ${appid}`, price, regular, text: `$${(price / 100).toFixed(2)}`, state, by: "wishlist", decided: 100, wished: true, ...more });
const purchase = (id: string, games: PurchaseGame[], country = "US"): Purchase => ({ id, name: id, country, at: 1, games });

describe("savings", () => {
  it("adds up bought games only, separately for each currency", () => {
    const list = [
      purchase("a", [game(1, 1000, 4000), game(2, 500, 500), game(3, 100, 900, "missed")]),
      purchase("b", [game(4, 500, 1000), game(5, 1, 2, "waiting")]),
      purchase("c", [game(6, 100, 900, "missed")]),
      purchase("d", [game(7, 799, 1999, "bought", { text: "7,99€" })], "DE"),
    ];
    const [us, de, ...rest] = savingsOf(list);
    expect(rest).toEqual([]);
    expect(us).toMatchObject({ country: "US", purchases: 2, games: 3, paid: 2000, regular: 5500, saved: 3500 });
    expect(us!.money(us!.saved)).toBe("$35.00");
    expect(de!.money(de!.saved)).toBe("12,00€");
    expect(percentOff(us!.regular, us!.paid)).toBe(64);
    expect(percentOff(0, 0)).toBe(0);
  });

  it("announces only what Steam confirmed since the last time", () => {
    const list = [purchase("a", [game(1, 1, 2), game(2, 1, 2, "bought", { decided: 201 }), game(3, 1, 2, "bought", { decided: 300, by: "person" }), game(4, 1, 2, "waiting", { decided: null })])];
    expect(confirmedSince(list, 200).map((g) => g.appid)).toEqual([2]);
  });
});
