// What people can filter by, and what else changes an answer. Every filter is checked here before anything changes.
import { fail, isGiven, list } from "./error.ts";
import { endOf, isPeriod, startOf } from "./periods.ts";
import type { CodedColumn } from "./table.ts";

export type Filter =
  | { kind: "keep"; column: string; names: string[] }
  | { kind: "dates"; from: string; to: string }
  /** Shows one date in every chart that isn't over time. Without a date, they go back to all of them. */
  | { kind: "moment"; at?: string }
  /** Shows more names in one chart, or fewer, before the rest are added up as "Others". `question` is its place among the questions. `above` is how many more go before the ones around a chosen name. Only the buttons around bars ask for it, so it isn't checked. */
  | { kind: "most"; question: number; most: number; above?: number | undefined };
/** Only the newest filter in each place counts. */
export const placeOf = (filter: Filter) => filter.kind === "keep" ? filter.column : filter.kind === "most" ? `\0most ${filter.question}` : `\0${filter.kind}`;

/** Returns the filter with its dates moved to ones in the table, or says what's wrong with it. */
export function checkFilter(filter: Filter, { dates, coded }: { dates: string[]; coded: Record<string, CodedColumn> }): Filter {
  if (filter.kind === "dates") {
    const { from, to } = filter;
    for (const date of [from, to]) if (!isPeriod(date)) fail(`"${date}" isn't a date. Use a day, a month, a quarter or a year, such as 2026-10-31, 2026-10, 2026-Q4 or 2026.`);
    const start = startOf(from), end = endOf(to), first = dates.find(d => endOf(d) >= start), last = dates.findLast(d => startOf(d) <= end);
    return first && last && first <= last ? { kind: "dates", from: first, to: last } : fail(`There is no data from ${from} to ${to}.`);
  }
  if (filter.kind === "most") return filter;
  if (filter.kind === "moment") return filter.at === undefined || dates.includes(filter.at) ? filter : fail(`"${filter.at}" isn't one of the table's dates.`);
  const { column, names } = filter;
  if (!Object.hasOwn(coded, column)) fail(`"${column}" can't be filtered on this dashboard. These can: ${list(Object.keys(coded).filter(isGiven))}.`);
  const known = new Set([...(coded[column]!.isFlow ? [] : coded[column]!.names), ...groupsIn(coded[column]!)]);
  for (const name of names) if (!known.has(name)) fail(`"${column}" has no "${name}". It has: ${list(known)}.`);
  return { kind: "keep", column, names: [...new Set(names)] };
}

/** A map of flows can have thousands of pairs, and asks often. */
const groups = new WeakMap<string[][], string[]>();
export function groupsIn({ members }: CodedColumn) {
  if (!members) return [];
  let all = groups.get(members);
  if (!all) groups.set(members, all = [...new Set(members.flat())].sort());
  return all;
}

/** Which names a choice keeps. Choosing one group keeps every intersection that includes it. A pair of places isn't a name anyone can choose, and a place can be called "A → B" too. */
export function keeps(column: CodedColumn, chosen: ReadonlySet<string>) {
  const { names, members, isFlow } = column;
  return names.map((name, i) => !isFlow && chosen.has(name) || !!members?.[i]!.some(m => chosen.has(m)));
}
