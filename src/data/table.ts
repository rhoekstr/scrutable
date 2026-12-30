// The table an app hands over: plain columns, plus what each one means.

export type NumberSpec = {
  type: "number"; label: string; format: string;
  /** How rows combine on one date. */
  across: "sum";
  /** How dates combine. "last" is for things you count at a moment, such as employees. */
  overTime: "sum" | "last";
};
export type ColumnSpec =
  | { type: "date"; label: string }
  | { type: "category"; label: string }
  /** Overlapping categories. Each row is one intersection, such as ["Safety", "Training"]. */
  | { type: "groups"; label: string }
  | NumberSpec;

/** A rate, always one total divided by another. */
export type RateSpec = { label: string; format: string; divide: [string, string] };

export type TableSpec = {
  source: string;
  /** The date the data describes, as YYYY-MM-DD. */
  asOf: string;
  /** The name of the date column. */
  date: string;
  columns: Record<string, ColumnSpec>;
  rates?: Record<string, RateSpec>;
};

/** A column already stored as numbers that point into a list of names. */
export type Coded<Name = string> = { codes: ArrayLike<number>; names: Name[] };
export type Input = Record<string, ArrayLike<unknown> | Coded<string | string[]>>;

export type Codes = Uint8Array | Uint16Array | Uint32Array;
export type CodedColumn = {
  codes: Codes; names: string[];
  /** For groups only: which groups each name stands for. */
  members?: string[][];
};
export type Table = {
  spec: TableSpec;
  rows: number;
  coded: Record<string, CodedColumn>;
  /** NaN means missing. */
  numbers: Record<string, Float32Array | Float64Array>;
};

/** A problem the person building the page can fix. The message says how. */
export class TableError extends Error { override name = "TableError"; }
const fail = (message: string): never => { throw new TableError(message); };

const list = (names: string[]) => names.length ? names.join(", ") : "none";
export const groupName = (members: string[]) => members.length ? members.join(" and ") : "None of these";

export function codesFor(names: number, rows: number): Codes {
  return names <= 256 ? new Uint8Array(rows) : names <= 65536 ? new Uint16Array(rows) : new Uint32Array(rows);
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;

export function table(spec: TableSpec, input: Input): Table {
  if (!spec.source) fail(`Say where the data comes from. Add source: "...".`);
  if (!DATE.test(spec.asOf ?? "")) fail(`Say what date the data describes. Add asOf: "2026-10-31".`);
  if (spec.columns[spec.date]?.type !== "date")
    fail(`date: "${spec.date}" must name a column with type "date".`);

  const out: Table = { spec, rows: -1, coded: {}, numbers: {} };
  for (const [name, column] of Object.entries(spec.columns)) {
    if (!column.label) fail(`Column "${name}" needs a label that people will read.`);
    if (column.type === "date" && name !== spec.date) fail(`Only one date column is supported, and "${name}" is a second one.`);
    const data = input[name] ?? fail(`Column "${name}" is described, but no data came with it. Data came for: ${list(Object.keys(input))}.`);
    const rows = "codes" in data ? data.codes.length : data.length;
    if (out.rows === -1) out.rows = rows;
    if (rows !== out.rows) fail(`Column "${name}" has ${rows} rows, and the columns before it have ${out.rows}. They must match.`);
    if (column.type === "number") out.numbers[name] = readNumbers(name, column, data);
    else out.coded[name] = readNames(name, column.type, data);
  }
  if (out.rows < 1) fail("The table has no rows.");

  for (const [name, rate] of Object.entries(spec.rates ?? {})) {
    if (spec.columns[name]) fail(`"${name}" is both a column and a rate. Rename one.`);
    if (!rate.label) fail(`Rate "${name}" needs a label that people will read.`);
    for (const part of rate.divide)
      if (spec.columns[part]?.type !== "number") fail(`Rate "${name}" divides by or from "${part}", which isn't a number column.`);
  }
  return out;
}

function readNumbers(name: string, column: NumberSpec, data: ArrayLike<unknown> | Coded<unknown>) {
  if (column.across !== "sum" || !["sum", "last"].includes(column.overTime))
    fail(`Say how "${name}" adds up: across: "sum", and overTime: "sum" for things that happen or "last" for things you count at a moment.`);
  if ("codes" in data) return fail(`"${name}" is a number, so send plain numbers instead of codes.`);
  if (data instanceof Float64Array || data instanceof Float32Array) {
    if (data.some(v => v === Infinity || v === -Infinity)) fail(`"${name}" holds an infinite number.`);
    return data;
  }
  return Float64Array.from(data, (v, row) => {
    if (v === null || v === undefined || (typeof v === "number" && Number.isNaN(v))) return NaN;
    if (typeof v !== "number" || !Number.isFinite(v)) return fail(`"${name}" has ${JSON.stringify(v)} in row ${row + 1}. Send a number, or null if it's missing.`);
    return v;
  });
}

function readNames(name: string, type: "date" | "category" | "groups", data: ArrayLike<unknown> | Coded<unknown>): CodedColumn {
  // Give every different value a number, unless the app already did.
  let raw: unknown[], codes: ArrayLike<number>;
  if ("codes" in data) {
    raw = data.names; codes = data.codes;
    for (let i = 0; i < codes.length; i++)
      if (!(codes[i]! < raw.length) || codes[i]! < 0) fail(`"${name}" has code ${codes[i]} in row ${i + 1}, but only ${raw.length} names.`);
  } else {
    raw = [];
    const seen = new Map<string, number>(), found = new Uint32Array(data.length);
    for (let i = 0; i < data.length; i++) {
      const value = data[i], key = Array.isArray(value) ? JSON.stringify([...value].sort()) : value as string;
      let code = seen.get(key);
      if (code === undefined) { seen.set(key, code = raw.length); raw.push(value); }
      found[i] = code;
    }
    codes = found;
  }

  const names = raw.map(value => {
    if (type === "groups") {
      if (!Array.isArray(value) || value.some(v => typeof v !== "string" || !v)) return fail(`"${name}" holds groups, so each value must be a list of names, such as ["Safety", "Training"].`);
      return groupName([...new Set(value as string[])].sort());
    }
    if (typeof value !== "string" || !value.trim()) return fail(`"${name}" has an empty or unreadable value (${JSON.stringify(value)}). Send text, such as "Not stated".`);
    if (type === "date" && !DATE.test(value)) return fail(`"${name}" has "${value}". Write dates as 2026-10 or 2026-10-31.`);
    return value;
  });

  // Put names in order, so a later date always has a higher code.
  const sorted = [...new Set(names)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  if (type === "date" && new Set(sorted.map(d => d.length)).size > 1) fail(`"${name}" mixes months and days. Use one of them throughout.`);
  const place = new Map(sorted.map((n, i) => [n, i])), move = names.map(n => place.get(n)!);
  const final = codesFor(sorted.length, codes.length);
  for (let i = 0; i < final.length; i++) final[i] = move[codes[i]!]!;
  const column: CodedColumn = { codes: final, names: sorted };
  if (type === "groups") {
    column.members = [];
    raw.forEach((value, i) => { column.members![move[i]!] = [...new Set(value as string[])].sort(); });
  }
  return column;
}
