// What's in some data, for code or an AI agent to start from.
import { brief, onlyThese } from "../data/error.ts";
import type { Increment } from "../data/periods.ts";
import type { ColumnSpec } from "../data/table.ts";
import { levelsIn } from "./levels.ts";
import { cleaned, guess, isMissing, NOT_GIVEN, rawFrom, textOf, type Row } from "./read.ts";

export type DataDescription = {
  /** How many rows came in. `readRows()` leaves out the ones without the date that charts go over. */
  rows: number;
  /** The date that charts go over. `table()` takes it as it is. */
  date?: string;
  /** What `dashboard()` needs as its `each`, when there are too many days to compare, or the file has years or quarters. */
  each?: Increment;
  /** What each column seems to be. `table()` and `readRows()` take it as it is. */
  columns: Record<string, ColumnSpec>;
  /** The dates with the day before the month, for `readRows()`. */
  dayFirst?: string[];
  /** What each column has in it, whether it's in `columns` or not. */
  found: Record<string, {
    /** How many different values. */
    different: number;
    /** How many rows have nothing that can be read: it's empty, it says something like "N/A", or it's words in a column of numbers. */
    missing: number;
    /** A few of its values, as they're written. A long one is cut short. */
    examples: string[];
    /** The first date in it. */
    first?: string;
    last?: string;
    /** Something to know, such as cells that aren't numbers. */
    note?: string;
  }>;
  /** Columns inside others, from the largest to the smallest, such as ["state", "county"]. */
  levels: string[][];
  /** Columns that say the same thing twice, such as a state and its code. */
  same: [string, string][];
};
/** `data` is the text of a CSV or JSON file, or a list with an object for each row. `examples` is how many values to show from each column, and 0 keeps them out, such as when the rows are about people. */
export function describeData(data: string | Row[], spec: { examples?: number } = {}): DataDescription {
  onlyThese(spec, ["examples"], "describeData()");
  const raw = rawFrom(data), { columns, date, each, dayFirst, notes } = guess(raw), found: DataDescription["found"] = {}, names: Record<string, string[]> = Object.create(null);
  // With a length, a row without the main date stays in, so everything here is about all of them.
  const rows = cleaned(raw, date ? { ...columns, [date]: { ...columns[date]!, each: "day" } as ColumnSpec } : columns, dayFirst && { dayFirst });
  for (const name of Object.keys(raw[0]!)) {
    const all = [...new Set(raw.flatMap(row => isMissing(row[name]) ? [] : [textOf(row[name]).trim()]))], read = rows.map(row => row[name]), type = columns[name]?.type;
    const missing = (type ? read : raw.map(row => row[name])).filter(value => isMissing(value) || value === NOT_GIVEN || Array.isArray(value) && !value.length).length, days = type === "date" ? (read.filter(day => day !== null) as string[]).sort() : [];
    if (type === "category") names[name] = [...new Set(read as string[])].filter(text => text !== NOT_GIVEN);
    const many = (one: string, more: string) => `${missing.toLocaleString("en")} ${missing === 1 ? `row ${one}` : `rows ${more}`}`;
    const note = [Object.hasOwn(notes, name) ? notes[name] : "", type !== "date" || !missing ? "" : name === date ? `${many("has no date, so it's", "have no date, so they're")} left out.` : `${many("has", "have")} "No date".`].filter(Boolean).join(" ");
    found[name] = { different: all.length, missing, examples: all.slice(0, spec.examples ?? 5).map(brief), ...(days.length && { first: days[0]!, last: days.at(-1)! }), ...(note && { note }) };
  }
  const { chains, same } = levelsIn({ columns, names, placesIn: Object.create(null) }, rows);
  return { rows: raw.length, ...(date && { date }), ...(each && { each }), columns, ...(dayFirst && { dayFirst }), found, levels: chains, same };
}
