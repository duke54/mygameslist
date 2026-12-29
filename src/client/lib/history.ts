import type { PricePoint } from "../../shared/types";

/** The price in effect at a moment, or null before the first known one. */
export function priceAt(points: PricePoint[], time: number): PricePoint | null {
  return points.findLast((p) => p.at <= time) ?? null;
}

/** The prices in effect between two moments. A price that began earlier starts at the first of them. */
export function between(points: PricePoint[], from: number, to: number): PricePoint[] {
  const first = priceAt(points, from);
  return [...(first ? [{ ...first, at: from }] : []), ...points.filter((p) => p.at > from && p.at <= to)];
}

export interface Summary {
  low: PricePoint & { price: number };
  /** How many times the price went down for a sale. */
  sales: number;
  /** The part of the time with a reduced price, from 0 to 1. */
  onSale: number;
}

const isSale = (p: PricePoint) => p.price !== null && p.regular !== null && p.price < p.regular;

export function summarize(points: PricePoint[], to: number): Summary | null {
  const priced = points.filter((p): p is PricePoint & { price: number } => p.price !== null);
  if (priced.length === 0) return null;
  const low = priced.reduce((best, p) => (p.price < best.price ? p : best));
  const sales = points.filter((p, i) => isSale(p) && !(i > 0 && isSale(points[i - 1]!))).length;
  const during = points.reduce((sum, p, i) => sum + (isSale(p) ? (points[i + 1]?.at ?? to) - p.at : 0), 0);
  return { low, sales, onSale: during / Math.max(1, to - points[0]!.at) };
}

/** Round values for the price axis, from zero up to at least the highest price. */
export function priceTicks(highest: number): number[] {
  const rough = Math.max(highest, 100) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  return Array.from({ length: Math.ceil(highest / step - 1e-9) + 1 }, (_, i) => i * step);
}
