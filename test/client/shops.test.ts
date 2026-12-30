import { afterEach, describe, expect, it, vi } from "vitest";
import { byPrice, fromCheapShark, writeMoney } from "../../src/client/lib/shops";

const stores = [
  { storeID: "1", storeName: "Steam", isActive: 1 },
  { storeID: "25", storeName: "Epic Games Store", isActive: 1 },
  { storeID: "4", storeName: "Amazon", isActive: 0 },
];
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const stub = (games: unknown, game: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async (url: string) => answer(url.endsWith("/stores") ? stores : url.includes("steamAppID=") ? games : game)));

afterEach(() => void vi.unstubAllGlobals());

describe("prices from CheapShark", () => {
  it("reports a busy service, then asks again", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({}, 429)));
    await expect(fromCheapShark(7)).rejects.toMatchObject({ code: "shops_busy" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    await expect(fromCheapShark(7)).rejects.toMatchObject({ code: "shops_unavailable" });
  });

  it("lists active shops with links through the service", async () => {
    stub([{ gameID: "9", steamAppID: "77" }, { gameID: "5", steamAppID: "7" }], {
      cheapestPriceEver: { price: "3.99", date: 1543028665 },
      deals: [
        { storeID: "1", dealID: "abc%2Fd%3D", price: "19.99", retailPrice: "39.99" },
        { storeID: "25", dealID: "e", price: "17.09", retailPrice: "39.99" },
        { storeID: "4", dealID: "f", price: "1.00", retailPrice: "1.00" },
        { storeID: "25", dealID: 'x"><script>', price: "1.00", retailPrice: "1.00" },
      ],
    });
    const found = await fromCheapShark(7);
    expect(found).toMatchObject({ source: "CheapShark", shops: ["Steam", "Epic Games Store"], low: { price: 399, currency: "USD", at: 1543028665 } });
    expect(found.offers).toHaveLength(2);
    expect(found.offers[0]).toEqual({ shop: "Steam", price: 1999, regular: 3999, currency: "USD", url: "https://www.cheapshark.com/redirect?dealID=abc%2Fd%3D" });
    expect(byPrice(found.offers).map((o) => o.shop)).toEqual(["Epic Games Store", "Steam"]);
  });

  it("finds nothing for an unknown game", async () => {
    stub([{ gameID: "9", steamAppID: "77" }], null);
    expect(await fromCheapShark(7)).toMatchObject({ offers: [], low: null });
  });

  it("puts Steam first among equal prices, and writes currencies", () => {
    const offer = (shop: string) => ({ shop, price: 100, regular: 100, currency: "USD", url: "" });
    expect(byPrice([offer("GOG"), offer("Steam")])[0]!.shop).toBe("Steam");
    expect(writeMoney(399900, "JPY")).toBe("¥3,999");
    expect(writeMoney(1999, "USD")).toBe("$19.99");
  });
});
