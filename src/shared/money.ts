/** How much lower a price is, in percent. */
export const percentOff = (regular: number, final: number) => (regular > final ? Math.round((1 - final / regular) * 100) : 0);

/**
 * Writes an amount in the same style as a price supplied by Steam, such as "34,99€" or "¥ 3,999".
 * Steam supplies formatted text but no currency code, so the sample is the only guide.
 */
export function formatLike(sample: string, amount: number): string {
  const number = /\d(?:[\d.,\s\u00a0\u202f']*\d)?/.exec(sample);
  if (!number) return String(amount / 100);
  const decimals = /([.,])\d{2}$/.exec(number[0])?.[1];
  const whole = decimals ? number[0].slice(0, -3) : number[0];
  const thousands = /\d([.,\s\u00a0\u202f'])\d{3}/.exec(whole)?.[1] ?? (decimals === "," ? "." : ",");

  const value = Math.abs(amount) / 100;
  const [units = "0", cents = "00"] = value.toFixed(decimals ? 2 : 0).split(".");
  const grouped = units.replace(/\B(?=(\d{3})+$)/g, thousands);
  const text = decimals ? grouped + decimals + cents : grouped;
  return (
    (amount < 0 ? "-" : "") +
    sample.slice(0, number.index) +
    text +
    sample.slice(number.index + number[0].length)
  );
}
