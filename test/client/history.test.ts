import { describe, expect, it } from "vitest";
import { between, priceAt, priceTicks, summarize } from "../../src/client/lib/history";

const p = (at: number, price: number | null, regular: number | null = 1000) => ({ at, price, regular });
const points = [p(100, 1000), p(200, 500), p(300, 400), p(400, 1000), p(500, null, null), p(600, 700)];

describe("price history", () => {
  it("knows the price at any moment", () => {
    expect(priceAt(points, 99)).toBeNull();
    expect(priceAt(points, 250)?.price).toBe(500);
    expect(priceAt(points, 500)?.price).toBeNull();
  });

  it("starts a range with the price that was already in effect", () => {
    expect(between(points, 250, 450).map((x) => [x.at, x.price])).toEqual([[250, 500], [300, 400], [400, 1000]]);
    expect(between(points, 50, 150).map((x) => x.at)).toEqual([100]);
  });

  it("counts a sale once, whatever number of steps it has", () => {
    const { low, sales, onSale } = summarize(points, 700)!;
    expect([low.price, low.at, sales]).toEqual([400, 300, 2]);
    expect(onSale).toBeCloseTo(0.5);
    expect(summarize([p(1, null, null)], 5)).toBeNull();
  });

  it("gives the axis round values that reach the highest price", () => {
    expect(priceTicks(5999)).toEqual([0, 2000, 4000, 6000]);
    expect(priceTicks(999)).toEqual([0, 250, 500, 750, 1000]);
    expect(priceTicks(399900).at(-1)).toBe(400000);
    expect(priceTicks(0)).toEqual([0]);
  });
});
