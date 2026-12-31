// Words that come with the data, such as what a department does or why a month looks odd.
import { fail } from "./error.ts";
import { periodOf, type Increment } from "./periods.ts";
import type { Table } from "./table.ts";

/** The words behind one name, or behind one name on one date when the view shows every date. Empty when there are none. */
export type Notes = { label: string; at(name: string, date: string): string };

const NONE = -1, MIXED = -2, MOST = 20_000_000;

/** Reads a text column for a view. Words count only when every row behind a mark has the same ones, because there's no honest way to pick. Filters can't break that, so it's read once. */
export function readNotes(table: Table, column: string, by: string | undefined, eachDate: boolean, each: Increment = "day"): Notes {
  const { spec, coded, rows } = table;
  const { type, label } = Object.hasOwn(spec.columns, column) ? spec.columns[column]! : fail(Object.hasOwn(spec.rates ?? {}, column) ? `"${column}" can't be a description. Use a text or category column.` : `"${column}" isn't a column, so it can't be a description.`);
  if (type !== "text" && type !== "category") fail(`"${column}" can't be a description. Use a text or category column.`);
  const { codes, names } = coded[column]!, split = by ? coded[by]! : undefined, own = eachDate ? coded[spec.date]! : undefined, joined = own?.names.map(date => periodOf(date, each));
  const place = (all: string[] = []) => new Map([...new Set(all)].map((name, i) => [name, i])), byName = place(split?.names), byDate = place(joined), dayOf = joined?.map(name => byDate.get(name)!);
  const width = split?.names.length ?? 1, size = width * (byDate.size || 1);
  if (size > MOST) fail(`"${column}" has too many names and dates to describe. Group some of them first.`);
  const found = new Int32Array(size).fill(NONE);
  for (let i = 0; i < rows; i++) {
    const at = (own ? dayOf![own.codes[i]!]! * width : 0) + (split ? split.codes[i]! : 0), code = codes[i]!;
    if (found[at] !== code) found[at] = found[at] === NONE ? code : MIXED;
  }
  return { label, at: (name, date) => names[found[(byDate.get(date) ?? 0) * width + (split ? byName.get(name) ?? NaN : 0)] ?? NONE] ?? "" };
}
