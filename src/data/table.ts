// The table an app hands over: plain columns, plus what each one means.
import { brief, fail, list, onlyThese } from "./error.ts";
import { format, readDate } from "./format.ts";
import { INCREMENTS, periodOf, type Increment } from "./periods.ts";

/** An amount that adds up, such as sales. Send `null` for one that's missing, because `Number("")` is 0. Send a percent or an average as two amounts, and divide them in `rates`. */
export type NumberSpec = {
  type: "number";
  /** What people read, such as "Employees". */
  label: string;
  /** How it reads everywhere: `,.0f` is 1,234, `$,.2f` is $1,234.50, `$,.1f millions` is $4.2M, and `.1%` is 12.4%. The digit is how many decimal places. A `+` first shows the sign of a change. */
  format: string;
  /** How rows combine on one date. It's "sum" without this. "none" is for a number about one thing, such as an age or a latitude, that means nothing when it's added up. */
  across?: "sum" | "none";
  /** How dates combine. A table with dates needs it, and one without them doesn't. "last" is for things you count at a moment, such as employees. With across: "none", use "all" for things that happen, so every date counts. A distribution or a density field uses only the latest date when any of its columns is "last". "running" adds up everything from the first date in the table, whatever dates are showing, so with 1 for each arrival and -1 for each departure, it's how many are there. */
  overTime?: "sum" | "last" | "all" | "running";
  /** For the bottom of a rate with `once`: the columns whose names are counted once. @internal */
  once?: string[];
  /** For a column that a rate made from another: that other one. @internal */
  of?: string;
};
export type ColumnSpec =
  /** Text without a time: `2026-10` or `2026-10-31`, the same kind throughout. For years, send `2026-12`. */
  | { type: "date"; label: string;
      /** For a date that isn't the table's `date`, such as when a case closed: what it's grouped by. Charts can then split and filter by it, like a category, with its dates in order. It can be empty. */
      each?: Increment }
  /** Text to split and filter by. It can't be empty or a number, so send an ID as text, such as "01001". */
  | { type: "category"; label: string;
      /** It was a second date, and its names are in order by time. @internal */
      each?: Increment }
  /** Words to show with a number, such as why a month looks odd. It can be empty, and nothing can be split or filtered by it. */
  | { type: "text"; label: string }
  /** Overlapping categories. Each row is one intersection, such as ["Safety", "Training"]. */
  | { type: "groups"; label: string }
  | YesNoSpec
  | NumberSpec;

/** True or false, or null when nobody knows, such as whether something passed. Charts that take a rate show it as the share of the known ones that are true. */
export type YesNoSpec = {
  type: "yesno"; label: string;
  /** What true and false are called, such as "Pass" and "Fail". Without these, they're "Yes" and "No". */
  yes?: string; no?: string;
  /** How dates combine. "last" uses only the latest date showing, as a check does, and "sum" counts every date. Without it, it's "last". */
  overTime?: "sum" | "last";
};

/** A percent or an average: always one total divided by another. For "per 1,000 people", send the people in thousands. */
export type RateSpec = { label: string; format: string;
      /** Two number columns: the top, then the bottom. A row that's missing one of them isn't in the rate, and charts say how many rows that is. */
      divide: [string, string];
      /** Category columns, such as ["item", "phase"]. The bottom number then counts each item once in each phase, however many of its rows have one. */
      once?: string[];
      /** For a yes or no column: its words, and the column that counts the ones nobody knows. @internal */
      answer?: { yes: string; no: string; unknown: string };
      /** How many rows it leaves out because a number is missing, and how many there are. Rows after `asOf` aren't counted. @internal */
      leftOut?: { rows: number; of: number } };

export type TableSpec = {
  /** Where the data comes from, such as "HR system". Every chart says it. */
  source: string;
  /** The date the data describes, as YYYY-MM-DD. With a projection, it's the last day with real numbers. */
  asOf: string;
  /** The name of the date column, and every row then needs a date. Leave it out when the data has no dates. Charts over time and comparisons with an earlier period are refused then. */
  date?: string;
  /** What each column in the data means, by its name: a `date`, `category`, `groups`, `number`, `yesno` or `text`. */
  columns: Record<string, ColumnSpec>;
  /** Percents and averages. Each divides the total of one column by the total of another, so it's right for any filter. */
  rates?: Record<string, RateSpec>;
  /** Hides every number that comes from fewer than this many. `count` is the number column that says how many. Without it, each row sent is one. Counts add up over dates, unless the column's overTime is "last". */
  hide?: { below: number; count?: string };
};

/** A column already stored as numbers that point into a list of names. */
export type Coded<Name = string> = { codes: ArrayLike<number>; names: Name[] };
export type Input = Record<string, ArrayLike<unknown> | Coded<string | string[]>>;

export type Codes = Uint8Array | Uint16Array | Uint32Array;
export type CodedColumn = {
  codes: Codes; names: string[];
  /** For groups only: which groups each name stands for. */
  members?: string[][];
  /** @internal For a pair of places in each name: people choose a place, and never a pair. */
  isFlow?: true;
};
/** The names in each column, as numbers. */
export type CodedColumns = Record<string, CodedColumn>;
export type Table = {
  spec: TableSpec & { date: string };
  rows: number;
  /** @internal */
  coded: CodedColumns;
  /** NaN means missing.
   * @internal */
  numbers: Record<string, Float32Array | Float64Array>;
};

export function codesFor(names: number, rows: number): Codes {
  return names <= 256 ? new Uint8Array(rows) : names <= 65536 ? new Uint16Array(rows) : new Uint32Array(rows);
}
/** Puts names in order, so a later date always has a higher code. Two that are the same become one. `move` is the new code for each old one. */
export function inOrder(all: string[], old: Codes) {
  const names = [...new Set(all)].sort(), place = new Map(names.map((n, i) => [n, i])), move = all.map(n => place.get(n)!), codes = codesFor(names.length, old.length);
  for (let i = 0; i < codes.length; i++) codes[i] = move[old[i]!]!;
  return { names, place, move, codes };
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
/** February 31 looks right, but JavaScript reads it as March 3. */
export const isDate = (value: unknown): value is string => typeof value === "string" && DATE.test(value)
  && (value.length === 7 || new Date(value).toISOString().startsWith(value));

/** Most numbers add up, so `across` is "sum" without it. Percents don't. Without dates, there's only one way to combine them, so nobody has to say it. */
function withSums(spec: TableSpec): TableSpec {
  return !spec?.columns ? spec : { ...spec, columns: Object.fromEntries(Object.entries(spec.columns).map(([name, c]) => {
    if (c?.type !== "number") return [name, c];
    const { across = "sum" } = c;
    if (c.across === undefined && String(c.format).includes("%")) fail(`"${name}" is a percent, and percents can't be added up. Send its two halves as number columns, and divide them in rates. Or add across: "none".`);
    return [name, { ...c, across, ...(spec.date === undefined && { overTime: across === "none" ? "all" : "sum" }) }];
  })) };
}
/** Stands in for the date column of a table without one, where every row has the same date. No chart says it. */
const NO_DATES = "\0date";
export const isDated = ({ date }: TableSpec) => date !== NO_DATES;
/** One object for each row, with the same names as the columns. */
export type Rows = readonly object[];
function byColumn(rows: Rows, { columns }: TableSpec): Input {
  return Object.fromEntries(Object.keys(columns).map(name => {
    if (rows.length && !rows.some(row => name in row)) fail(`Column "${name}" is described, and no row has it. The first row has: ${list(Object.keys(rows[0]!))}.${Object.keys(rows[0]!).some(key => key.trim() === name) ? " That one has a hidden character, such as a line ending. Trim the names." : ""}`);
    return [name, rows.map(row => (row as Record<string, unknown>)[name])];
  }));
}

/** Whether it's a date that splits and filters, and not the one charts go over. Inside a table, that's a category with the same `each`. */
export const isSecond = (column: ColumnSpec | undefined) => !!column && "each" in column && !!column.each;
/** A second date as the charts use it. */
export const asCategory = ({ label, each }: ColumnSpec & { each?: Increment }): ColumnSpec => ({ type: "category", label, each: each! });

/** Describes the data, for `dashboard()`. `data` is a list for each column, or an object for each row. */
export function table(given: TableSpec, data: Input | Rows): Table {
  given = withSums(given);
  checkSpec(given);
  const sent = Array.isArray(data) ? byColumn(data, given) : data as Input;
  given = { ...given, columns: Object.fromEntries(Object.entries(given.columns).map(([name, c]) => [name, isSecond(c) ? asCategory(c) : c])) };
  const { spec, input } = countAnswers(given, sent), out: Table = { spec, rows: -1, coded: {}, numbers: {} };
  for (const [name, column] of Object.entries(spec.columns)) {
    if (!Object.hasOwn(input, name)) fail(`Column "${name}" is described, but no data came with it. Data came for: ${list(Object.keys(sent))}.`);
    const data = input[name]!, coded = isCoded(data), values = coded ? data.codes : data;
    if (!isList(values) || coded && !Array.isArray(data.names)) fail(`Column "${name}" must be a list of values, or { codes, names }.`);
    if (out.rows === -1) out.rows = values.length;
    if (values.length !== out.rows) fail(`Column "${name.replace(/^\0\w+ /, "")}" has ${values.length} rows, and the columns before it have ${out.rows}. They must match.`);
    if (column.type === "category" && column.each) out.coded[name] = readPeriods(name, data, column.each);
    else if (column.type !== "number") out.coded[name] = readNames(name, column.type as Kind, data);
    else if (coded) fail(`"${name}" is a number, so send plain numbers instead of codes.`);
    else out.numbers[name] = readNumbers(name, data);
  }
  if (out.rows < 1) fail("The table has no rows.");
  if (!isDated(spec)) { spec.columns[NO_DATES] = { type: "date", label: "Date" }; out.coded[NO_DATES] = { codes: new Uint8Array(out.rows), names: [spec.asOf] }; }
  leaveOut(out);
  countOnce(out);
  return out;
}

/** Turns each yes or no column into a rate, from counts of the true ones, the known ones and the others. So everything that adds up numbers works for these too. The names of the counts start with a null, which no column of an app's can. */
function countAnswers(spec: TableSpec, input: Input) {
  const columns = { ...spec.columns }, rates = { ...spec.rates }, more: Input = { ...input };
  for (const [name, column] of Object.entries(spec.columns)) {
    if (column.type !== "yesno") continue;
    const { label, yes = "Yes", no = "No", overTime = "last" } = column, data: unknown = Object.hasOwn(input, name) ? input[name] : fail(`Column "${name}" is described, but no data came with it.`);
    if (!isList(data)) return fail(`Column "${name}" must be a list of true, false or null.`);
    const count = (what: string, words: string) => { const key = `\0${what} ${name}`, all = new Float32Array(data.length); columns[key] = { type: "number", label: `${label}: ${words}`, format: ",.0f", across: "sum", overTime }; more[key] = all; return [key, all] as const; };
    const [top, isYes] = count("yes", yes), [bottom, isKnown] = count("known", "known"), [unknown, isUnknown] = count("unknown", "not known");
    for (let row = 0; row < data.length; row++) {
      const value = data[row];
      if (value === null || value === undefined || Number.isNaN(value)) { isUnknown[row] = 1; isYes[row] = NaN; } // So a share of these says some are missing.
      else if (typeof value !== "boolean") fail(`"${name}" has ${show(value)} in row ${row + 1}. Send true or false, or null when it isn't known.`);
      else { isKnown[row] = 1; isYes[row] = Number(value); }
    }
    delete columns[name]; delete more[name];
    rates[name] = { label, format: ".0%", divide: [top, bottom], answer: { yes, no, unknown } };
  }
  return { spec: { ...spec, date: spec.date ?? NO_DATES, columns, ...(Object.keys(rates).length > 0 && { rates }) }, input: more };
}

/** Takes the rows with only one of a rate's two numbers out of it, because the other one would count against nothing. The columns themselves keep every number. */
function leaveOut({ spec: { asOf, date, columns, rates = {} }, rows, numbers, coded }: Table) {
  const { codes, names } = coded[date!]!, isReal = names.map(day => day <= asOf.slice(0, day.length)), overTime = (name: string) => (columns[name] as NumberSpec).overTime;
  for (const [name, rate] of Object.entries(rates)) {
    const [top, bottom] = rate.divide, a = numbers[top]!, b = numbers[bottom]!;
    // Two numbers that count different dates, such as a year's visits and the people at its end, can be in different rows.
    if (rate.answer || date !== NO_DATES && (overTime(top) !== overTime(bottom) || overTime(top) === "running")) continue;
    let both = 0, one = 0, missing = 0, all = 0;
    for (let r = 0; r < rows; r++) {
      const gaps = Number(Number.isNaN(a[r])) + Number(Number.isNaN(b[r]));
      if (!gaps) both++; else if (gaps === 1) one++;
      if (isReal[codes[r]!]) { all++; if (gaps) missing++; }
    }
    if (!both) continue; // Each number has rows of its own.
    const divide = !one ? rate.divide : rate.divide.map((part, i) => {
      const key = `\0both ${JSON.stringify([part, rate.divide[1 - i]])}`, [own, other] = i ? [b, a] : [a, b];
      // When only the other one is missing anywhere, this one is the same without a copy.
      if (!numbers[key]) { let r = 0; while (r < rows && (Number.isNaN(own[r]) || !Number.isNaN(other[r]))) r++; if (r === rows) return part; const copy = numbers[key] = own.slice(); for (; r < rows; r++) if (Number.isNaN(other[r])) copy[r] = NaN; columns[key] = { ...columns[part] as NumberSpec, of: part }; }
      return key;
    }) as [string, string];
    rates[name] = { ...rate, divide, ...(missing && { leftOut: { rows: missing, of: all } }) };
  }
}

/** Gives each rate with `once` a bottom of its own. It has the same numbers in it, and only how they're counted is different. */
function countOnce({ spec: { columns, rates = {} }, numbers }: Table) {
  for (const [name, { once, ...rate }] of Object.entries(rates)) if (once) {
    const [top, bottom] = rate.divide, key = `\0once ${JSON.stringify([bottom, ...once])}`, [first, ...rest] = once.map(name => columns[name]!.label.toLowerCase());
    columns[key] = { ...columns[bottom] as NumberSpec, label: `${columns[bottom]!.label}, counting each ${first} once${rest.length ? ` in each ${rest.join(" and ")}` : ""}`, once, of: (columns[bottom] as NumberSpec).of ?? bottom };
    numbers[key] = numbers[bottom]!; rates[name] = { ...rate, divide: [top, key] };
  }
}

const isList = (data: unknown): data is ArrayLike<unknown> => Array.isArray(data) || ArrayBuffer.isView(data) && !(data instanceof DataView);
const isCoded = (data: unknown): data is Coded<unknown> => typeof data === "object" && data !== null && Object.hasOwn(data, "codes");

export function checkSpec(spec: TableSpec) {
  onlyThese(spec, ["source", "asOf", "date", "columns", "rates", "hide"], "The table");
  if (!spec.source) fail(`Say where the data comes from. Add source: "...".`);
  if (!isDate(spec.asOf)) fail(`Say what date the data describes. Add asOf: "2026-10-31".`);
  if (typeof spec.columns !== "object" || !spec.columns) fail(`Describe the table's columns. Add columns: { ... }.`);
  const { columns, rates = {} } = spec, column = (name: string) => Object.hasOwn(columns, name) ? columns[name] : undefined;
  const dates = Object.entries(columns).find(([, c]) => c?.type === "date" && c.each === undefined)?.[0];
  if (spec.date === undefined) { if (dates !== undefined) fail(`"${dates}" is a date column. Add date: "${dates}" to the table, or each: "month" to the column to group by it like a category.`); }
  else if (column(spec.date)?.type !== "date") fail(`date: "${spec.date}" must name a column with type "date".${dates === undefined ? " If the data has no dates, leave date out." : ""}`);

  const label = (where: string, value: string) => { if (typeof value !== "string" || !value.trim()) fail(`${where} needs a label that people will read.`); };
  const number = (where: string, code: string) => { try { format(code); } catch (error) { fail(`${where}: ${(error as Error).message}`); } };
  for (const name of [...Object.keys(columns), ...Object.keys(rates)]) {
    if (name === "__proto__") fail(`A column can't be named "__proto__".`);
    if (name.startsWith("\0")) fail("A column's name can't start with a null character.");
  }

  for (const [name, c] of Object.entries(columns)) {
    const where = `Column "${name}"`;
    if (!["date", "category", "groups", "text", "yesno", "number"].includes(c?.type)) fail(`${where} has type "${c?.type}". Use date, category, groups, text, yesno or number.`);
    onlyThese(c, c.type === "number" ? ["type", "label", "format", "across", "overTime"] : c.type === "yesno" ? ["type", "label", "yes", "no", "overTime"] : c.type === "date" ? ["type", "label", "each"] : ["type", "label"], where);
    label(where, c.label);
    if (c.type === "yesno") {
      const { yes = "Yes", no = "No", overTime = "last" } = c;
      if ([yes, no].some(word => typeof word !== "string" || !word.trim()) || yes.trim() === no.trim()) fail(`${where} needs two different words, such as yes: "Pass" and no: "Fail".`);
      if (!["sum", "last"].includes(overTime)) fail(`Say which dates count for "${name}": overTime: "last" for the latest one, or "sum" for all of them.`);
    }
    if (c.type === "date" && name === spec.date && c.each !== undefined) fail(`${where} is the table's date, so each goes in the dashboard instead: dashboard(element, { each: "${c.each}", ... }).`);
    if (c.type === "date" && c.each !== undefined && !INCREMENTS.includes(c.each)) fail(`${where} has each: ${JSON.stringify(c.each)}. Use ${list(INCREMENTS)}.`);
    if (c.type === "date" && name !== spec.date && !c.each) fail(`${spec.date === undefined ? `The table has no date for charts to go over, and "${name}" is one` : `The table's date is "${spec.date}", and "${name}" is another one`}. Say what to group it by, such as each: "month". It can be ${list(INCREMENTS)}.`);
    if (c.type !== "number") continue;
    number(where, c.format);
    if (c.across === "none" && !["all", "last"].includes(c.overTime!)) fail(`"${name}" isn't added up, so say which dates count: overTime: "all" for things that happen, or "last" for things you count at a moment.`);
    if (c.across !== "none" && (c.across !== "sum" || !["sum", "last", "running"].includes(c.overTime!)))
      fail(`Say how "${name}" adds up: across: "sum", and overTime: "sum" for things that happen, "last" for things you count at a moment, or "running" for arrivals and departures.`);
  }
  for (const [name, rate] of Object.entries(rates)) {
    const where = `Rate "${name}"`;
    onlyThese(rate, ["label", "format", "divide", "once"], where);
    if (column(name)) fail(`"${name}" is both a column and a rate. Rename one.`);
    label(where, rate.label);
    number(where, rate.format);
    if (!Array.isArray(rate.divide) || rate.divide.length !== 2) fail(`${where} needs divide: ["the top", "the bottom"].`);
    for (const part of rate.divide) if (column(part)?.type !== "number") fail(`${where} uses "${part}", which isn't a number column.`);
      else if ((column(part) as NumberSpec).across === "none") fail(`${where} uses "${part}", which can't be added up. A rate divides one total by another.`);
    const { once } = rate;
    if (once === undefined) continue;
    if (!Array.isArray(once) || !once.length || new Set(once).size < once.length || once.some(name => column(name)?.type !== "category" && !isSecond(column(name)))) fail(`${where} has once: ${JSON.stringify(once)}. Use a list of different category columns, such as once: ["item", "phase"].`);
    if ((column(rate.divide[1]) as NumberSpec).overTime !== "sum") fail(`${where} has once, so "${rate.divide[1]}" needs overTime: "sum".`);
  }
  checkHide(spec);
}

function checkHide({ hide, columns }: TableSpec) {
  if (hide === undefined) return;
  onlyThese(hide, ["below", "count"], "The table's hide");
  if (!Number.isInteger(hide.below) || hide.below < 2) fail(`hide needs below: a whole number of 2 or more, such as 5. It has "${hide.below}".`);
  if (hide.count !== undefined && !(Object.hasOwn(columns, hide.count) && columns[hide.count]!.type === "number" && (columns[hide.count] as NumberSpec).across === "sum")) fail(`hide counts "${hide.count}", which isn't a number column that adds up.`);
}

/** Millions of numbers this large still add up without overflowing. */
const LARGEST = 1e290;
/** Whether a number in the settings can be used in math. */
export const isUsable = (value: unknown): value is number => Number.isFinite(value) && Math.abs(value as number) <= LARGEST;
const show = (value: unknown) => typeof value === "bigint" ? `${value}n` : brief(JSON.stringify(value) ?? String(value));

function readNumbers(name: string, data: ArrayLike<unknown>) {
  if (data instanceof Float64Array || data instanceof Float32Array) {
    for (let i = 0; i < data.length; i++) if (Math.abs(data[i]!) > LARGEST) fail(`"${name}" has a number too large to add up in row ${i + 1}.`);
    return data;
  }
  return Float64Array.from(data, (v, row) => {
    if (v === null || v === undefined || Number.isNaN(v)) return NaN;
    if (typeof v !== "number" || Math.abs(v) > LARGEST) return fail(`"${name}" has ${show(v)} in row ${row + 1}. Send a number, or null if it's missing.`);
    return v;
  });
}

type Kind = "date" | "category" | "groups" | "text";

function readNames(name: string, type: Kind, data: ArrayLike<unknown> | Coded<unknown>): CodedColumn {
  const { raw, codes } = isCoded(data) ? checkCodes(name, data) : findCodes(data);
  const members = type === "groups" ? raw.map(value => readGroups(name, value)) : undefined;
  const names = members ? members.map(nameGroups) : raw.map(value => readName(name, type, value));

  // Two different sets of groups must never end up as one.
  const sets = new Map<string, string>();
  members?.forEach((set, i) => {
    const key = JSON.stringify(set), before = sets.get(names[i]!);
    if (before !== undefined && before !== key) fail(`In "${name}", ${before} and ${key} would both read "${names[i]}". Rename one of the groups.`);
    sets.set(names[i]!, key);
  });

  const groups = new Set(members?.flat());
  for (const [label, set] of sets) if (groups.has(label)) fail(`In "${name}", the group "${label}" reads the same as ${set} would. Rename the group.`);

  const { move, names: sorted, codes: final } = inOrder(names, codes);
  if (type === "date" && sorted.some(d => d.length !== sorted[0]!.length)) fail(`"${name}" mixes months and days. Use one of them throughout.`);
  if (!members) return { codes: final, names: sorted };
  const ordered: string[][] = [];
  members.forEach((set, i) => { ordered[move[i]!] = set; });
  return { codes: final, names: sorted, members: ordered };
}

/** A second date, as the weeks, months or years it's in. They keep their order, and the rows without one go last. */
export function readPeriods(name: string, data: ArrayLike<unknown> | Coded<unknown>, each: Increment): CodedColumn {
  const { raw, codes } = isCoded(data) ? checkCodes(name, data) : findCodes(data), days = raw.map(value => value === null || value === undefined || value === "" ? "" : readName(name, "date", value));
  if (days.some(day => day.length === 7) && INCREMENTS.indexOf(each) < 2) fail(`"${name}" has months, so each can be "month", "quarter" or "year". It has "${each}".`);
  const sorted = inOrder(days.map(day => day ? periodOf(day, each) : "~"), codes);
  return { codes: sorted.codes, names: sorted.names.map(period => period === "~" ? NO_DATE : readDate(period)) };
}
/** What a second date says when a row has none, such as a case that's still open. */
const NO_DATE = "No date";

/** Gives every different value a number. */
function findCodes(data: ArrayLike<unknown>) {
  const raw: unknown[] = [], seen = new Map<unknown, number>(), codes = new Uint32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const value = data[i], key = Array.isArray(value) ? JSON.stringify(value) : value;
    let code = seen.get(key);
    if (code === undefined) { seen.set(key, code = raw.length); raw.push(value); }
    codes[i] = code;
  }
  return { raw, codes };
}

/** Checks codes the app sent, and drops names no row uses. An unused later month would look like missing data. */
function checkCodes(name: string, { codes, names }: Coded<unknown>) {
  const place = new Int32Array(names.length).fill(-1), raw: unknown[] = [], found = new Uint32Array(codes.length);
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]!, at = typeof code === "number" ? place[code] : undefined;
    if (at === undefined) fail(`"${name}" has code ${code} in row ${i + 1}, but only ${names.length} names.`);
    found[i] = at === -1 ? (place[code] = raw.push(names[code]) - 1) : at!;
  }
  return { raw, codes: found };
}

function readName(name: string, type: Kind, value: unknown): string {
  if (type === "text" && (value === null || value === undefined || typeof value === "string")) return value?.trim() ?? "";
  if (type === "date" && !isDate(value)) return fail(`"${name}" has ${show(value)}. Write dates as text, 2026-10 or 2026-10-31${typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) ? ", without the time" : ""}.`);
  if (typeof value === "number") return fail(`"${name}" has the number ${value}, and its type is "${type}". Send text, such as "${value}".`);
  if (typeof value !== "string" || !value.trim()) return fail(`"${name}" has an empty or unreadable value (${show(value)}). Send text, such as "Not stated".`);
  return value;
}
function readGroups(name: string, value: unknown): string[] {
  if (!Array.isArray(value) || value.some(v => typeof v !== "string" || !v.trim())) return fail(`"${name}" holds groups, so each value must be a list of names, such as ["Safety", "Training"].`);
  return [...new Set(value as string[])].sort();
}
/** "Safety" means anyone in Safety, so the ones in nothing else read "Safety only". */
export const nameGroups = (set: string[]) => set.length > 1 ? set.join(" + ") : set.length ? `${set[0]} only` : "None of these";
