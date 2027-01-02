// Days joined into weeks, months, quarters or years. Each one is text that sorts by date: "2026-12-28w", "2026-12", "2026-Q4" or "2026".
import { isDate } from "./table.ts";

/** How a dashboard's dates can be joined, shortest first. */
const JOINED = ["week", "month", "quarter", "year"] as const;
export const INCREMENTS = ["day", ...JOINED] as const;
export type Increment = typeof INCREMENTS[number];
/** Longer than the days in a table. */
export type Joined = typeof JOINED[number];
/** What a heat table's columns stand for. `date` is the same as on the rest of the dashboard. */
export const EACH = ["date", ...JOINED] as const;
export type Each = typeof EACH[number];
const DAY = 864e5, pad = (n: number) => String(n).padStart(2, "0");
/** Stops at the last day with a year of four digits, because dates are compared as text. */
export const dayAt = (time: number) => new Date(Math.min(Date.UTC(9999, 11, 31), Math.max(Date.parse("0000-01-01"), time))).toISOString().slice(0, 10);

/** What a date or a joined one is. */
export const lengthOf = (date: string): Increment => date.endsWith("w") ? "week" : date.includes("Q") ? "quarter" : date.length === 4 ? "year" : date.length === 7 ? "month" : "day";
/** The first day in it. */
export const startOf = (date: string) => {
  const kind = lengthOf(date), year = date.slice(0, 4);
  return kind === "day" ? date : kind === "week" ? date.slice(0, -1) : kind === "month" ? `${date}-01` : kind === "quarter" ? `${year}-${pad(Number(date.slice(-1)) * 3 - 2)}-01` : `${year}-01-01`;
};
export const timeOf = (date: string) => Date.parse(startOf(date));
/** The last day in it. */
export function endOf(date: string) {
  const kind = lengthOf(date), start = startOf(date);
  if (kind === "day") return date;
  if (kind === "week") return dayAt(Date.parse(start) + 6 * DAY);
  const last = new Date(start);
  last.setUTCMonth(last.getUTCMonth() + { month: 1, quarter: 3, year: 12 }[kind], 0);
  return dayAt(last.getTime());
}
/** Such as "2026-Q1", for a date in it. Weeks start on Monday, as in ISO 8601. */
export const periodOf = (date: string, each: Increment) => {
  if (each === "day") return date;
  const day = startOf(date), time = Date.parse(day);
  return each === "week" ? `${dayAt(time - (new Date(time).getUTCDay() + 6) % 7 * DAY)}w` : each === "month" ? day.slice(0, 7) : each === "quarter" ? `${day.slice(0, 4)}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}` : day.slice(0, 4);
};
/** More of these than this are hard to compare as names. */
const MOST_NAMES = 24;
/** The shortest way to join these dates that leaves few enough to compare. */
export function eachFor(dates: string[]): Increment {
  const days = [...new Set(dates)], isMonths = days.some(day => day.length === 7);
  return INCREMENTS.slice(isMonths ? 2 : 0).find(each => new Set(days.map(day => periodOf(day, each))).size <= MOST_NAMES) ?? "year";
}

/** Whether it's a real day or month, or the name of a joined date. */
export const isPeriod = (date: unknown) => isDate(date) || typeof date === "string" && isDate(startOf(date)) && periodOf(startOf(date), lengthOf(date)) === date;
