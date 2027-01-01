// Keeps only what the views use: drops spare columns, sorts by date, and adds up rows that match.
import { codesFor, type CodedColumn, type Codes, type Table } from "./table.ts";

export type SmallTable = {
  rows: number;
  dates: string[];
  /** Rows for date d run from starts[d] up to starts[d + 1]. This is the date index. */
  starts: Uint32Array;
  coded: Record<string, CodedColumn>;
  numbers: Record<string, {
    /** A row whose numbers are all missing holds 0 here, and `marks` says so. */
    values: Float64Array;
    /** What went into each row: HAS_NUMBER, HAS_GAP or both. Left out when nothing is missing. */
    marks?: Uint8Array;
  }>;
  /** Numbers that are never added up. Where rows matched, it's one of them. */
  exact: Record<string, Float64Array>;
  /** Where some of the rows sent ended up, in the same order. */
  watched: Record<string, Uint32Array>;
};

export const HAS_NUMBER = 1, HAS_GAP = 2;

export function shrink(table: Table, categories: string[], numbers: string[], exact: Record<string, ArrayLike<number>> = {}, watched: Record<string, Uint32Array> = {}): SmallTable {
  const date = table.coded[table.spec.date]!, columns = categories.map(name => table.coded[name]!);
  const { rows, starts, into } = match(date, columns), small: SmallTable = { rows, dates: date.names, starts, coded: {}, numbers: {}, exact: {}, watched: {} };
  columns.forEach((column, i) => {
    const codes = codesFor(column.names.length, rows);
    for (let r = 0; r < into.length; r++) codes[into[r]!] = column.codes[r]!;
    small.coded[categories[i]!] = { ...column, codes };
  });
  for (const name of numbers) small.numbers[name] = addUp(table.numbers[name]!, into, rows);
  for (const [name, values] of Object.entries(exact)) {
    const kept = small.exact[name] = new Float64Array(rows);
    for (let r = 0; r < into.length; r++) kept[into[r]!] = values[r]!;
  }
  for (const [name, some] of Object.entries(watched)) small.watched[name] = some.map(r => into[r]!);
  return small;
}

/** The most rows to look through at once. With more, the lookup is too large for the processor's cache. */
const MOST = 65_536;
/** Splits dates with many rows, such as the only one of a table without dates, into parts. Rows that match are always in the same part. */
function inParts({ codes: days, names }: CodedColumn, columns: CodedColumn[], mixes: number): { groups: Codes; parts: number } {
  const counts = new Uint32Array(names.length);
  for (let i = 0; i < days.length; i++) counts[days[i]!]!++;
  const parts = 2 ** Math.max(0, Math.ceil(Math.log2(Math.min(mixes, counts.reduce((a, b) => Math.max(a, b))) / MOST)));
  if (parts === 1) return { groups: days, parts };
  const groups = new Uint32Array(days.length), shift = 32 - Math.log2(parts);
  for (const { codes, names } of columns) for (let i = 0; i < groups.length; i++) groups[i] = Math.imul(groups[i]!, names.length) + codes[i]!;
  for (let i = 0; i < groups.length; i++) groups[i] = days[i]! * parts + (Math.imul(groups[i]!, 0x9E3779B1) >>> shift);
  return { groups, parts };
}

/** Finds which new row each row goes into. Rows with the same date and categories share one. */
function match(date: CodedColumn, columns: CodedColumn[]) {
  const { codes: days, names } = date;
  // Each combination of categories gets one number, so rows can be matched quickly. The numbers are put in date order.
  const mixes = columns.reduce((n, c) => n * c.names.length, 1), canMatch = mixes <= Number.MAX_SAFE_INTEGER;
  const { groups, parts } = canMatch ? inParts(date, columns, mixes) : { groups: days, parts: 1 }, many = names.length * parts;
  const from = new Uint32Array(many + 1), starts = new Uint32Array(names.length + 1);
  for (let i = 0; i < groups.length; i++) from[groups[i]! + 1]!++;
  const slots = new Slots(Math.min(mixes, from.reduce((a, b) => Math.max(a, b))));
  for (let g = 0; g < many; g++) from[g + 1]! += from[g]!;
  const keys = new Float64Array(days.length), next = from.slice();
  for (let i = 0; i < days.length; i++) {
    let key = 0;
    if (canMatch) for (const c of columns) key = key * c.names.length + c.codes[i]!;
    keys[next[groups[i]!]!++] = key;
  }
  const found = new Uint32Array(days.length);
  let rows = 0;
  for (let g = 0; g < many; g++) {
    if (g % parts === 0) starts[g / parts] = rows;
    slots.clear();
    for (let at = from[g]!; at < from[g + 1]!; at++) if ((found[at] = canMatch ? slots.find(keys[at]!, rows) : rows) === rows) rows++;
  }
  starts[names.length] = rows;

  const into = new Uint32Array(days.length);
  next.set(from);
  for (let i = 0; i < days.length; i++) into[i] = found[next[groups[i]!]!++]!;
  return { rows, starts, into };
}

function addUp(values: Float32Array | Float64Array, into: Uint32Array, rows: number) {
  const sums = new Float64Array(rows);
  let start = 0;
  for (let value: number; start < values.length && (value = values[start]!) === value; start++) sums[into[start]!]! += value; // Only a missing number isn't equal to itself.
  if (start === values.length) return { values: sums };
  // Marks are only made once something is missing. Every row before that had a number.
  const marks = new Uint8Array(rows);
  for (let r = 0; r < start; r++) marks[into[r]!] = HAS_NUMBER;
  for (let r = start; r < values.length; r++) {
    const value = values[r]!, row = into[r]!;
    if (value !== value) marks[row]! |= HAS_GAP; else { sums[row]! += value; marks[row]! |= HAS_NUMBER; }
  }
  return { values: sums, marks };
}

/** A small lookup from key to row. It's reused for each date, which keeps it small and fast. */
class Slots {
  private keys: Float64Array; private rows: Uint32Array; private used: Uint32Array;
  private round = 0; private mask: number; private shift: number;
  // Random every time, so nobody can prepare a table that lands every key in the same place.
  private low = Math.random() * 2 ** 32 | 1; private high = Math.random() * 2 ** 32 | 1;
  constructor(most: number) {
    const bits = Math.max(4, Math.ceil(Math.log2(most * 2))), size = 2 ** bits;
    this.keys = new Float64Array(size); this.rows = new Uint32Array(size); this.used = new Uint32Array(size);
    this.mask = size - 1; this.shift = 32 - bits;
  }
  clear() { this.round++; }
  /** The row already holding this key, or `fresh` after saving it. */
  find(key: number, fresh: number) {
    let slot = Math.imul(key % 2 ** 32, this.low) + Math.imul(key / 2 ** 32, this.high) >>> this.shift;
    while (this.used[slot] === this.round) {
      if (this.keys[slot] === key) return this.rows[slot]!;
      slot = slot + 1 & this.mask;
    }
    this.used[slot] = this.round; this.keys[slot] = key; this.rows[slot] = fresh;
    return fresh;
  }
}
