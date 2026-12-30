// Keeps only what the views use: drops spare columns, sorts by date, and adds up rows that match.
import { codesFor, type Codes, type CodedColumn, type Table } from "./table.ts";

export type SmallTable = {
  rows: number;
  dates: string[];
  /** Rows for date d run from starts[d] up to starts[d + 1]. This is the date index. */
  starts: Uint32Array;
  coded: Record<string, CodedColumn>;
  numbers: Record<string, {
    values: Float64Array;
    /** 1 where a missing number went into a row. Left out when nothing is missing. */
    gaps?: Uint8Array;
  }>;
};

export function shrink(table: Table, categories: string[], numbers: string[]): SmallTable {
  const date = table.coded[table.spec.date]!, order = sortByDate(date);
  const columns = categories.map(name => table.coded[name]!);
  const inputs = numbers.map(name => table.numbers[name]!);
  const firstRow = new Uint32Array(table.rows), starts = new Uint32Array(date.names.length + 1);
  const sums = inputs.map(() => new Float64Array(table.rows));
  const gaps = inputs.map(values => values.some(Number.isNaN) ? new Uint8Array(table.rows) : undefined);

  // Each combination of categories gets one number, so rows can be matched quickly.
  const combinations = columns.reduce((n, c) => n * c.names.length, 1);
  const canMatch = combinations <= Number.MAX_SAFE_INTEGER;
  const slots = new Slots(largestDate(order.starts));
  let rows = 0;
  for (let d = 0; d < date.names.length; d++) {
    starts[d] = rows;
    slots.clear();
    for (let at = order.starts[d]!; at < order.starts[d + 1]!; at++) {
      const row = order.rows[at]!;
      let target = rows;
      if (canMatch) {
        let key = 0;
        for (const c of columns) key = key * c.names.length + c.codes[row]!;
        target = slots.find(key, rows);
      }
      const isNew = target === rows;
      if (isNew) { firstRow[rows] = row; rows++; }
      for (let n = 0; n < inputs.length; n++) {
        const value = inputs[n]![row]!, sum = sums[n]!;
        if (Number.isNaN(value)) { gaps[n]![target] = 1; if (isNew) sum[target] = NaN; }
        else sum[target] = isNew || Number.isNaN(sum[target]!) ? value : sum[target]! + value;
      }
    }
  }
  starts[date.names.length] = rows;

  const small: SmallTable = { rows, dates: date.names, starts, coded: {}, numbers: {} };
  columns.forEach((column, i) => {
    const codes: Codes = codesFor(column.names.length, rows);
    for (let r = 0; r < rows; r++) codes[r] = column.codes[firstRow[r]!]!;
    small.coded[categories[i]!] = { ...column, codes };
  });
  numbers.forEach((name, n) => {
    small.numbers[name] = { values: sums[n]!.slice(0, rows), ...(gaps[n] && { gaps: gaps[n]!.slice(0, rows) }) };
  });
  return small;
}

function sortByDate({ codes, names }: CodedColumn) {
  const starts = new Uint32Array(names.length + 1), rows = new Uint32Array(codes.length);
  for (let i = 0; i < codes.length; i++) starts[codes[i]! + 1]!++;
  for (let d = 0; d < names.length; d++) starts[d + 1]! += starts[d]!;
  const next = starts.slice();
  for (let i = 0; i < codes.length; i++) rows[next[codes[i]!]!++] = i;
  return { starts, rows };
}

function largestDate(starts: Uint32Array) {
  let most = 0;
  for (let d = 1; d < starts.length; d++) most = Math.max(most, starts[d]! - starts[d - 1]!);
  return most;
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
