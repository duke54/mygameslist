const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** In seconds. */
export const YEAR = 365 * 86_400;

export const formatDate = (seconds: number) => DATE.format(new Date(seconds * 1000));

const MOMENT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatMoment = (seconds: number) => MOMENT.format(new Date(seconds * 1000));

/** Turns a date field's value (YYYY-MM-DD) into the local start of that day, in Unix seconds. */
export function startOfDay(value: string): number | null {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || y < 2003 || !m || !d) return null;
  return Math.floor(new Date(y, m - 1, d).getTime() / 1000);
}

export function dateValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function oneYearAgo(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return dateValue(date);
}
