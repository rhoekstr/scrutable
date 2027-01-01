// Lines along a number.
import { fail } from "../data/error.ts";
import { codesFor, isDated, type CodedColumn, type NumberSpec, type Table, type TableSpec } from "../data/table.ts";
import { curve } from "../draw/curve.ts";
import { addPart } from "../draw/parts.ts";
import { INSIDES } from "../look/theme.ts";
import type { AnyView } from "../draw/view.ts";

/** The most different numbers there can be to go along. */
const MOST = 1_000;
/** Columns made here. No app can name one. */
const placesOf = (along: string) => `\0along ${along}`, eachOf = (value: string) => `\0each ${value}`, ALL = "\0all";
const has = (table: Table, name: unknown, across?: string): name is string => typeof name === "string" && Object.hasOwn(table.numbers, name) && (across === undefined || (table.spec.columns[name] as NumberSpec).across === across);

/** Gives each row's place a name, so places are counted the way the names of any category are. */
function placesIn(title: string, along: string, numbers: ArrayLike<number>): CodedColumn {
  const seen = new Map<number, number>(), found: number[] = [], codes = codesFor(MOST + 1, numbers.length);
  // A small lookup in front of the Map. With millions of rows, it's twice as fast.
  const recent = new Float64Array(4096).fill(NaN), its = new Uint16Array(4096), one = new Float64Array(1), bits = new Uint32Array(one.buffer);
  for (let row = 0; row < numbers.length; row++) {
    const n = one[0] = numbers[row]!, slot = Math.imul(bits[0]! ^ Math.imul(bits[1]!, 0x9E3779B1), 0x85EBCA6B) >>> 20;
    if (recent[slot] === n) { codes[row] = its[slot]!; continue; }
    let code = seen.get(n);
    if (code === undefined) {
      // Adding up decimals can leave two equal numbers a hair apart. Whole numbers, such as times in milliseconds, are exact.
      const near = Number.isInteger(n) ? n : Number(n.toPrecision(12));
      code = seen.get(near);
      if (code === undefined) { code = found.length; found.push(Number(n.toPrecision(15))); seen.set(near, code); }
      if (found.length > MOST + Number(seen.has(NaN))) fail(`"${title}" goes along "${along}", which has more than ${MOST.toLocaleString("en-US")} different numbers. Round them, or use a density field for a number about each row.`);
      seen.set(n, code);
    }
    codes[row] = code; recent[slot] = n; its[slot] = code;
  }
  return { codes: found.length > 256 ? codes : Uint8Array.from(codes), names: found.map(String) };
}

function derive(view: AnyView, table: Table) {
  const { title, value, along, by } = view;
  if (!has(table, along)) return { view, table };
  const { spec, rows } = table, name = placesOf(along), made = table.coded[name] ?? placesIn(title, along, table.numbers[along]!);
  const columns: TableSpec["columns"] = { ...spec.columns, [name]: { type: "category", label: spec.columns[along]!.label }, [ALL]: { type: "category", label: "All" } }, all: CodedColumn = { codes: new Uint8Array(rows), names: [""] };
  const next: Table = { ...table, spec: { ...spec, columns }, coded: { ...table.coded, [name]: made, [ALL]: all } };
  if (!has(table, value, "none")) return { view, table: next };
  const own = spec.columns[value] as NumberSpec, isLast = own.overTime === "last", lines = by === undefined ? all : Object.hasOwn(table.coded, by) ? table.coded[by] : undefined, wide = made.names.length, done = { view, table: { ...next, numbers: { ...table.numbers, [eachOf(value)]: table.numbers[value]! } } };
  columns[eachOf(value)] = { ...own, across: "sum", overTime: isLast ? "last" : "sum" };
  // A `by` that isn't there, or has too many names, is refused in `check`.
  if (!lines || lines.names.length > INSIDES.length) return done;
  // One that can't be added up is fine when there's only one of it at each point, or on each date when only the latest counts.
  const dates = isLast ? table.coded[spec.date]! : undefined, size = lines.names.length * wide, counts = new Uint32Array(size * (dates?.names.length ?? 1));
  for (let row = 0; row < rows; row++) counts[(dates?.codes[row] ?? 0) * size + lines.codes[row]! * wide + made.codes[row]!]!++;
  const twice = counts.findIndex((n, at) => n > 1 && made.names[at % wide] !== "NaN");
  if (twice >= 0) fail(`"${title}" has ${counts[twice]} rows${by === undefined ? "" : ` for ${lines.names[Math.floor(twice % size / wide)]}`} where "${along}" is ${made.names[twice % wide]}, and "${value}" can't be added up. Send one row for each point${by === undefined ? ", or use by for a line for each name" : ""}. For an average, send its two halves, and divide them in rates.${!isLast && isDated(spec) ? ` To use only the latest date, give "${value}" overTime: "last".` : ""}`);
  return done;
}

addPart("curve", {
  styles: [], make: curve, derive,
  check({ title, value, along, by, alongScale }, table) {
    if (typeof along !== "string" || !along) return fail(`"${title}" needs along: "...", the number column to go across.`);
    if (along === value) fail(`"${title}" has "${value}" both ways. Use two different numbers.`);
    if (!has(table, along)) fail(Object.hasOwn(table.spec.columns, along) || Object.hasOwn(table.spec.rates ?? {}, along) ? `"${title}" goes along "${along}", which isn't a number column. Use one with type "number"${along === table.spec.date ? ", or a trend for dates" : ""}.` : `"${title}" goes along "${along}", and there's no column with that name.`);
    const names = by !== undefined && Object.hasOwn(table.coded, by) ? table.coded[by]!.names : [], places = table.coded[placesOf(along)]!.names;
    if (names.length > INSIDES.length) fail(`"${title}" would have ${names.length} lines, and people can follow up to ${INSIDES.length}. Split it by something with fewer names, or send only the ones to compare.`);
    const order = places.filter(name => name !== "NaN").sort((a, b) => Number(a) - Number(b));
    if (!order.length) fail(`"${title}" goes along "${along}", and every row is missing it.`);
    if (alongScale?.log && Number(order[0]) <= 0 && alongScale.from === undefined) fail(`"${title}" has a logarithmic alongScale, which can't show ${order[0]}. Leave out log, or start it above zero with from.`);
    return { by: by ?? ALL, across: placesOf(along), grid: { order }, ...(has(table, value, "none") && { value: eachOf(value) }) };
  },
});
