// What people can filter by. Every filter is checked here before anything changes.
import { fail, list } from "./error.ts";
import { isDate, type CodedColumn } from "./table.ts";

export type Filter =
  | { kind: "keep"; column: string; names: string[] }
  | { kind: "dates"; from: string; to: string };

export type Filterable = { dates: string[]; coded: Record<string, Pick<CodedColumn, "names" | "members">> };

/** Returns the filter with its dates moved to ones in the table, or says what's wrong with it. */
export function checkFilter(filter: Filter, { dates, coded }: Filterable): Filter {
  if (filter.kind === "dates") {
    const { from, to } = filter;
    for (const date of [from, to]) if (!isDate(date) || date.length !== dates[0]!.length) fail(`"${date}" isn't a date like the ones in the table, such as ${dates[0]}.`);
    const first = dates.find(d => d >= from), last = dates.findLast(d => d <= to);
    return first && last && first <= last ? { kind: "dates", from: first, to: last } : fail(`There is no data from ${from} to ${to}.`);
  }
  const { column, names } = filter;
  if (!Object.hasOwn(coded, column)) fail(`"${column}" can't be filtered on this dashboard. These can: ${list(Object.keys(coded))}.`);
  const known = new Set([...coded[column]!.names, ...groupsIn(coded[column]!)]);
  for (const name of names) if (!known.has(name)) fail(`"${column}" has no "${name}". It has: ${list(known)}.`);
  return { kind: "keep", column, names: [...new Set(names)] };
}

export const groupsIn = ({ members }: Pick<CodedColumn, "members">) => [...new Set(members?.flat())].sort();

/** Which names a choice keeps. Choosing one group keeps every intersection that includes it. */
export function keeps({ names, members }: Pick<CodedColumn, "names" | "members">, chosen: ReadonlySet<string>) {
  return names.map((name, i) => chosen.has(name) || !!members?.[i]!.some(m => chosen.has(m)));
}
