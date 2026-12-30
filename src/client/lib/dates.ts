const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** In seconds. */
export const YEAR = 365 * 86_400;

export const formatDate = (seconds: number) => DATE.format(new Date(seconds * 1000));

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** As exact as the announcement: "10 Jan 2027", "March 2027", "Q2 2027" or "2027". */
export function formatExpected({ at, by }: { at: number; by: "day" | "month" | "quarter" | "year" }): string {
  const date = new Date(at * 1000);
  if (by === "day") return formatDate(at);
  // The end of a period must not slip into the next one in countries east of Steam.
  if (by === "month") return MONTH.format(date);
  return by === "quarter" ? `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}` : String(date.getUTCFullYear());
}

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
