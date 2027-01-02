// Which columns are inside others, such as counties in states, worked out from the rows.
import type { Input } from "../data/table.ts";
import { NOT_GIVEN, valuesIn, type Row } from "./read.ts";
import type { Known } from "./charts.ts";

export type Levels = {
  /** From the largest to the smallest, such as ["state", "county"]: each name in one column is always with the same name in the one before it. */
  chains: string[][];
  /** Columns that say the same thing twice, such as a state and its code. */
  same: [string, string][];
};
/** A file often has one row for each place, and those are still levels. */
const PLACE = /\b(country|countries|region|state|province|county|counties|city|town|district)\b/i;
/** Comparing more columns than this takes too long after each change. */
const MOST = 12, MOST_CHAINS = 6;

/** Whether each name is always with the same one in the other column, in most of the rows. With blanks in only one of them, they don't say the same thing. */
function isIn(inner: Uint32Array, outer: Uint32Array, isSame: boolean) {
  const home = new Uint32Array(inner.length + 1); let both = 0, found = 0;
  for (let i = 0; i < inner.length; i++) {
    const a = inner[i]!, b = outer[i]!;
    if (!a || !b) { if (isSame && a !== b) return false; continue; }
    const was = home[a]!; both++;
    if (!was) { home[a] = b; found++; } else if (was !== b) return false;
  }
  return found > 1 && both > inner.length / 2;
}
/** Each name as a number, which is much faster to compare. One that's missing is 0. */
function codesOf(values: unknown[]) {
  const codes = new Map<unknown, number>([[NOT_GIVEN, 0]]);
  return Uint32Array.from(values, value => { let code = codes.get(value); if (code === undefined) codes.set(value, code = codes.size); return code; });
}
/** Finds them. A name that only has one row is in everything, so a column of IDs isn't a level. One with places is, and only other places are over it. */
export function levelsIn({ columns, names, placesIn, waiting }: Pick<Known, "columns" | "names" | "placesIn" | "waiting">, data: Row[] | Input): Levels {
  if (waiting) return { chains: [], same: [] };
  const rows = valuesIn(data, Object.keys(columns)[0]!).length, sizeOf = (name: string) => names[name]!.filter(n => n !== NOT_GIVEN).length, isPlace = (name: string) => !!placesIn[name] || PLACE.test(columns[name]!.label), isRare = (name: string) => sizeOf(name) > rows / 2;
  const all = Object.keys(columns).filter(name => { const c = columns[name]!; return c.type === "category" && !c.each && sizeOf(name) > 1 && (isPlace(name) || !isRare(name)); }).slice(0, MOST).sort((a, b) => sizeOf(a) - sizeOf(b));
  const read = new Map(all.map(name => [name, codesOf(valuesIn(data, name))])), same: Levels["same"] = [], over = new Map<string, string[]>();
  for (const inner of all) {
    const found = [...over.keys()].filter(outer => (isPlace(outer) || !isRare(inner)) && isIn(read.get(inner)!, read.get(outer)!, false)), twin = found.find(outer => sizeOf(outer) === sizeOf(inner) && isIn(read.get(outer)!, read.get(inner)!, true));
    if (twin) same.push([twin, inner]); else over.set(inner, found);
  }
  // The nearest ones over it: not the region over a county's state.
  const up = (name: string): string[][] => { const found = over.get(name)!, near = found.filter(outer => !found.some(other => over.get(other)!.includes(outer))); return near.length ? near.flatMap(outer => up(outer).map(chain => [...chain, name])) : [[name]]; };
  const isOver = new Set([...over.values()].flat());
  return { same, chains: [...over.keys()].filter(name => !isOver.has(name)).flatMap(up).filter(chain => chain.length > 1).slice(0, MOST_CHAINS) };
}
