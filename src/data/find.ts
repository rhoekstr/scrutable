// Finds names from what someone typed, and dates from the ways people write them.
import { MONTHS } from "./format.ts";
import { isDate } from "./table.ts";

/** A name that charts can be filtered to, and the column it's in. */
export type Found = { column: string; name: string };

/** Without capitals, accents or punctuation, and with one space before each word. Only the start of very long text, which could freeze the page. */
const plain = (text: string) => ` ${text.slice(0, 1000).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
/** Each name as `plain` reads it, so that typing doesn't read them all again. */
const read = new WeakMap<Found, string>();
const plainOf = (found: Found) => { let text = read.get(found); if (text === undefined) read.set(found, text = plain(found.name)); return text; };

/** The names that have every word someone typed, best first: ones that start with it, then ones where each word starts a word, then the rest. */
export function findNames(typed: string, all: Found[]): Found[] {
  const whole = plain(typed), words = [...new Set(whole.split(" ").filter(Boolean))];
  if (!words.length) return typed.trim() ? [] : all;
  const ranks: Found[][] = [[], [], []];
  for (const found of all) {
    const name = plainOf(found);
    if (words.every(w => name.includes(w))) ranks[name.startsWith(whole) ? 0 : words.every(w => name.includes(` ${w}`)) ? 1 : 2]!.push(found);
  }
  return ranks.flat();
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Reads "Mar 2024", "3/2024", "2024-03", "March 15, 2024", "3/15/2024", "Q1 2024" or "2024" as a date like the ones in the table. A month or a year is read as its first day, or its last one when it's an end. */
export function readTyped(text: string, isEnd: boolean, hasDays: boolean): string | undefined {
  const parts = text.toLowerCase().match(/\p{L}+|\d+/gu) ?? [], years = parts.filter(p => /^\d{4}$/.test(p));
  const words = parts.filter(p => /^\D/.test(p) && !["st", "nd", "rd", "th", "of"].includes(p)), numbers = parts.filter(p => /^\d{1,3}$/.test(p)).map(Number);
  if (years.length !== 1 || words.length > 1 || words.length + numbers.length > 2) return undefined;
  const [word] = words, month = word && word.length > 2 ? MONTHS.findIndex(m => word.startsWith(m.toLowerCase())) + 1 : 0;
  let from: number, to: number, day: number | undefined;
  if (word === "q" && numbers.length === 1) { from = numbers[0]! * 3 - 2; to = from + 2; }
  else if (word) { if (!month) return undefined; from = to = month; day = numbers[0]; }
  else if (numbers.length) { from = to = numbers[0]!; day = numbers[1]; }
  else { from = 1; to = 12; }
  const at = isEnd ? to : from;
  const date = `${years[0]}-${pad(at)}`, last = new Date(Date.UTC(Number(years[0]), at, 0)).getUTCDate(), full = `${date}-${pad(day ?? (isEnd ? last : 1))}`;
  return !isDate(full) ? undefined : hasDays ? full : date;
}

/** The day or month that's this many months or days before a date, counting the date itself. */
function back(date: string, months: number, days = 0) {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number?];
  if (day === undefined) return new Date(Date.UTC(year, month - months, 1)).toISOString().slice(0, 7);
  if (days) return new Date(Date.UTC(year, month - 1, day - days + 1)).toISOString().slice(0, 10);
  // The last day of a month goes back to the last day of another one, however long each is.
  const lastOf = (month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate(), last = lastOf(month - months);
  return new Date(Date.UTC(year, month - 1 - months, (day === lastOf(month) ? last : Math.min(day, last)) + 1)).toISOString().slice(0, 10);
}
/** The ranges worth a button of their own: up to three that are shorter than all of the dates, and have more than one. They end with the newest date in the table. */
export function rangesIn(dates: string[]) {
  const to = dates.at(-1)!, days = to.length > 7 ? [["Latest 7 days", back(to, 0, 7)], ["Latest 30 days", back(to, 0, 30)]] as const : [];
  return [...days, ["Latest 3 months", back(to, 3)] as const, ["Latest 12 months", back(to, 12)] as const, ["Latest 5 years", back(to, 60)] as const]
    .filter(([, from]) => from > dates[0]! && dates.at(-2)! >= from).slice(-3).map(([name, from]) => ({ name, from: dates.find(d => d >= from)!, to }));
}
