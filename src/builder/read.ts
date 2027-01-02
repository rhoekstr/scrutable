// Reads a CSV or JSON file, and turns what's in it into what `table()` takes: real numbers, dates like 2026-10-31, and null for what's missing.
import { brief, fail, isAny, list, onlyThese } from "../data/error.ts";
import { eachFor, type Increment } from "../data/periods.ts";
import { isDate, isSecond, type ColumnSpec, type Input } from "../data/table.ts";

export type Row = Record<string, unknown>;
export type ReadSpec = {
  /** The date columns where 3/4/2026 is April 3. Without it, the month is first, unless a first number over 12 shows that it can't be. */
  dayFirst?: string[];
  /** Adds a number column with this name that has a 1 in every row, for counting them. */
  count?: string;
  /** The date columns that keep the time of day, as it's written, for `phasesFrom()`. A month is its first day. */
  times?: string[];
};

const MISSING = new Set(["", "-", "--", "—", "–", ".", "na", "n/a", "nan", "null", "none", "#n/a"]);
/** Whether a cell says that there's nothing, such as "N/A". */
export const isMissing = (value: unknown) => value === null || value === undefined || typeof value === "string" && MISSING.has(value.trim().toLowerCase());
/** What a cell says, even when it's an object that can't say it itself. */
export const textOf = (value: unknown): string => Array.isArray(value) ? value.map(textOf).join("; ") : isAny(value) ? JSON.stringify(value) : String(value ?? "");
/** For a name that's missing, because a category can't be empty. */
export const NOT_GIVEN = "Not given";

/** The separator that's in the most lines the same number of times. Amounts such as 1,200 can have commas too, but not as evenly. */
function separatorOf(text: string) {
  const lines = text.slice(0, 20_000).replace(/"[^"]*"/g, "").split(/\r?\n/).filter(line => line.trim()).slice(0, 20);
  const all = [",", "\t", ";", "|"].map(mark => {
    const counts = new Map<number, number>();
    for (const line of lines) { const many = line.split(mark).length - 1; if (many) counts.set(many, (counts.get(many) ?? 0) + 1); }
    const [many, even] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0];
    return { mark, many, even };
  });
  return all.reduce((best, next) => next.even > best.even || next.even === best.even && next.many > best.many ? next : best).mark;
}
/** Every row of a file with commas, tabs, semicolons or bars between its cells. A cell in quotes can have any of those, and new lines. */
function cellsOf(text: string): string[][] {
  const mark = separatorOf(text), rows: string[][] = [];
  let row: string[] = [], at = 0;
  const end = () => { if (row.some(cell => cell.trim())) rows.push(row); row = []; };
  while (at < text.length) {
    let cell = "";
    if (text[at] === '"') {
      for (at++; at < text.length; at++) {
        if (text[at] !== '"') { const next = text.indexOf('"', at); cell += text.slice(at, next < 0 ? text.length : next); at = next < 0 ? text.length : next; }
        if (text[at + 1] !== '"') break;
        cell += '"'; at++;
      }
      at++;
    }
    const from = at;
    while (at < text.length && text[at] !== mark && text[at] !== "\n" && text[at] !== "\r") at++;
    row.push(cell + text.slice(from, at));
    if (text[at] === mark) { at++; if (at === text.length || text[at] === "\n" || text[at] === "\r") row.push(""); else continue; }
    if (text[at] === "\r" && text[at + 1] === "\n") at++;
    at++; end();
  }
  end();
  return rows;
}
/** Every row gets every column, so a short file with a very long first line would fill the memory. */
const MOST_COLUMNS = 500;
/** Names that can be used as they are: none empty, none twice, and none that JavaScript keeps for itself. */
function namesOf(head: string[]) {
  const seen = new Set<string>(), last = new Map<string, number>();
  if (head.length > MOST_COLUMNS) fail(`There are ${head.length.toLocaleString("en")} columns here, and there can be up to ${MOST_COLUMNS}.`);
  return head.map((cell, i) => {
    const plain = cell.replace(/[\0-\x1f]+/g, " ").trim(), first = !plain || plain === "__proto__" ? `Column ${i + 1}` : plain;
    let name = first;
    for (let n = last.get(first) ?? 2; seen.has(name); n++) { name = `${first} ${n}`; last.set(first, n + 1); }
    seen.add(name);
    return name;
  });
}
/** A short row gets every column too, so a small file with many columns could take seconds to read, and a lot of memory. */
const checkSize = (rows: number, columns: number, cells: number) => { if (rows * columns > 1e6 && rows * columns > 10 * cells) fail(`There are ${columns.toLocaleString("en")} columns here, and most rows have only a few of them. Take out the columns that are empty.`); };
/** What a file says, before anything is changed. */
export function rawRows(text: string): Row[] {
  text = text.replace(/^\ufeff/, "");
  const first = text.trimStart()[0];
  // Many servers send a page of their own in place of a file that isn't there.
  if (/^\s*<(!doctype|html)/i.test(text)) fail("This is a web page and not a CSV or JSON file, so the file may not be where the page looks for it. Check its name and its place.");
  if (first === "[" || first === "{") {
    let read: unknown;
    try { read = JSON.parse(text); } catch (error) { fail(`This isn't JSON that can be read. ${(error as Error).message}.`); }
    const rows = Array.isArray(read) ? read : Object.values(read as object).find(Array.isArray);
    if (!rows?.length || !rows.every((row: unknown) => isAny(row) && !Array.isArray(row))) fail("The JSON needs a list with an object for each row, such as [{ \"month\": \"2026-10\", \"visits\": 12 }].");
    const keys = [...new Set((rows as object[]).flatMap(Object.keys))], names = namesOf(keys);
    checkSize(rows!.length, keys.length, (rows as object[]).reduce((sum: number, row) => sum + Object.keys(row).length, 0));
    return (rows as Row[]).map(row => Object.fromEntries(keys.map((key, i) => [names[i]!, Object.hasOwn(row, key) ? row[key] : null])));
  }
  const cells = cellsOf(text), wide = Math.max(0, ...cells.slice(0, 50).map(row => row.length));
  // A spreadsheet can have a title over its table, in a line with only one cell. With two columns, the first can have no name.
  const start = wide < 2 ? 0 : cells.findIndex(row => row.filter(cell => cell.trim()).length > 1 || wide === 2 && row.length === 2 && !row[0]!.trim()), [head, ...rows] = cells.slice(Math.max(0, start));
  if (!head || !rows.length) fail("There are no rows here. The first line needs the names of the columns, with the rows under it.");
  const names = namesOf(Array.from({ length: wide }, (_, i) => head[i] ?? ""));
  checkSize(rows.length, wide, rows.reduce((sum, row) => sum + row.length, 0));
  return rows.map(row => Object.fromEntries(names.map((name, i) => [name, row[i] ?? ""])));
}

/** The rows of an app's own list, or of a file. */
export const rawFrom = (data: string | Row[]): Row[] => typeof data === "string" ? rawRows(data) : Array.isArray(data) ? rawRows(JSON.stringify(data)) : fail("The data has to be the text of a CSV or JSON file, or a list with an object for each row.");

/** Commas that separate thousands, as in 1,200 or 12,34,567. */
const THOUSANDS = /^\d{1,3}(,\d{2,3})*,\d{3}(?!\d)/;
/** Whether the numbers in a column are written like 1.234,50. One that isn't clear, such as 1,200, counts as thousands. */
function hasCommas(values: unknown[]) {
  let decimals = 0, others = 0;
  for (const value of new Set(values.filter(value => typeof value === "string" && value.includes(",")) as string[])) { const plain = value.replace(/[^\d.,]/g, ""); if (!THOUSANDS.test(plain) && /^[\d.]+,\d+$/.test(plain)) decimals++; else others++; }
  return decimals > others;
}
/** A number, or null for a missing one. Something else is undefined. A comma in the wrong place is too, because without it the number would be far too large. */
function numberIn(value: unknown, isComma = false): number | null | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (isMissing(value)) return null;
  if (typeof value !== "string") return undefined;
  const text = value.trim(), plain = text.replace(/[()\s$€£¥+]/g, ""), isLess = /^\(.*\)$/.test(text) || /^[-\u2212]/.test(plain), size = plain.replace(/^[-\u2212]/, ""), bare = isComma ? /^\d{1,3}(\.\d{3})+(?![\d.])/.test(size) || !size.includes(".") ? size.replace(/\./g, "").replace(",", ".") : size.replace(",", "x") : THOUSANDS.test(size) ? size.replace(/,/g, "") : size, isPercent = bare.endsWith("%"), digits = isPercent ? bare.slice(0, -1) : bare;
  if (!/^(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i.test(digits)) return undefined;
  const amount = isPercent ? Number((Number(digits) / 100).toPrecision(12)) : Number(digits);
  return isLess ? -amount : amount;
}
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NUMBERS = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[ ,T].*)?$/;
const two = (part: number | string) => String(part).padStart(2, "0"), full = (year: string) => year.length === 4 ? year : `${Number(year) < 70 ? 20 : 19}${year}`;
/** A date as 2026-10-31, or a month as 2026-10. A year or a quarter is its last month. */
function dateIn(value: unknown, isDayFirst = false): string | null | undefined {
  if (isMissing(value)) return null;
  const text = textOf(value).trim(), made = (year: string, month: number | string, day?: string) => { const date = `${full(year)}-${two(month)}${day ? `-${two(day)}` : ""}`; return isDate(date) ? date : undefined; };
  // 1500.5 is a number, so dots need a day too.
  let found = /^(\d{4})(?:[-/](\d{1,2})|\.(\d{1,2})(?=\.))(?:[-/.](\d{1,2})(?:[T ].*)?)?$/.exec(text);
  if (found) return made(found[1]!, (found[2] ?? found[3])!, found[4]);
  if (found = NUMBERS.exec(text)) return isDayFirst ? made(found[3]!, found[2]!, found[1]) : made(found[3]!, found[1]!, found[2]);
  if (found = /^(\d{1,2})[-/](\d{4})$/.exec(text)) return made(found[2]!, found[1]!);
  if (/^(1[89]|20|21)\d\d$/.test(text)) return `${text}-12`;
  if (found = /^(\d{4})[- ]?q([1-4])$/i.exec(text)) return made(found[1]!, Number(found[2]) * 3);
  if (found = /^q([1-4])[- ]?(\d{4})$/i.exec(text)) return made(found[2]!, Number(found[1]) * 3);
  // "Marker 10" isn't in March.
  const month = (name: string) => { const word = name.toLowerCase(), at = word === "sept" ? 8 : MONTHS.findIndex(full => full.startsWith(word)); return at < 0 ? "x" : at + 1; };
  if (found = /^([a-z]{3,9})\.?[- ](\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i.exec(text)) return made(found[3]!, month(found[1]!), found[2]);
  if (found = /^(\d{1,2})[- ]([a-z]{3,9})\.?,?[- ](\d{4}|\d{2})$/i.exec(text)) return made(found[3]!, month(found[2]!), found[1]);
  if (found = /^([a-z]{3,9})\.?,?[- ](\d{4}|\d{2})$/i.exec(text)) return made(found[2]!, month(found[1]!));
  return undefined;
}
/** The time at the end of a cell, such as "T14:05", or nothing. */
function timeIn(value: unknown) {
  const [, hour, minute, second, half] = /(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d+)?)?(?:\s*([ap])\.?(?:m\.?)?)?(?:\s*(?:Z|UTC|GMT|[-+]\d\d(?::?\d\d)?))?$/i.exec(textOf(value).trim()) ?? [], at = half ? Number(hour) % 12 + (/p/i.test(half) ? 12 : 0) : Number(hour);
  return at < 24 && Number(minute) < 60 && Number(second ?? 0) < 60 ? `T${two(at)}:${minute}${second ? `:${second}` : ""}` : "";
}
/** The words that mean yes, each with the one that means no. */
const ANSWERS = [["yes", "no"], ["true", "false"], ["y", "n"], ["t", "f"], ["pass", "fail"], ["passed", "failed"], ["met", "not met"], ["complete", "incomplete"], ["completed", "not completed"], ["on time", "late"], ["approved", "denied"]] as const;
const answerIn = (value: unknown, yes: string, no: string): boolean | null | undefined => {
  if (typeof value === "boolean") return value;
  if (isMissing(value)) return null;
  const text = textOf(value).trim().toLowerCase();
  if (text === yes.toLowerCase() || ANSWERS.some(([word]) => word === text) || text === "1") return true;
  return text === no.toLowerCase() || ANSWERS.some(([, word]) => word === text) || text === "0" ? false : undefined;
};
const SPLIT = /[;|]/;
const groupsIn = (value: unknown) => isMissing(value) ? [] : (Array.isArray(value) ? value.map(textOf) : textOf(value).split(SPLIT)).map(name => name.trim()).filter(Boolean);

/** Reads each different value one time, because a column of dates has the same few over and over. */
const once = <T>(read: (value: unknown) => T) => { const seen = new Map<unknown, T>(); return (value: unknown) => { let made = seen.get(value); if (made === undefined && !seen.has(value)) seen.set(value, made = read(value)); return made as T; }; };
/** Whether the numbers in a column can only be a day, then a month. */
const isDayFirst = (values: unknown[]) => values.some(value => Number(NUMBERS.exec(textOf(value).trim())?.[1]) > 12);
/** Whether they could be, going by another column. */
const canBeDayFirst = (values: unknown[]) => { const all = values.flatMap(value => NUMBERS.exec(textOf(value).trim()) ?? []); return all.length > 0 && !values.some(value => Number(NUMBERS.exec(textOf(value).trim())?.[2]) > 12); };
/** What's in a column, from rows or from a list for each column. */
export const valuesIn = (data: Row[] | Input, name: string) => Array.isArray(data) ? data.map(row => row[name]) : Array.from(data[name] as ArrayLike<unknown>);
/** The first and last date in a column, unless it has none. */
export function endsOf(rows: Row[], name: string): [string, string] | undefined {
  let first = "", last = "";
  for (const { [name]: day } of rows) if (typeof day === "string") { if (!first || day < first) first = day; if (day > last) last = day; }
  return last ? [first, last] : undefined;
}
/** More days than this are hard to read one by one, so they start as months. */
const MOST_DAYS = 60;
/** How to group the dates in a column. `main` is for charts that go over it, when they need it, and `other` is for a second date. A file can say so itself, with years or quarters. */
export function lengthsFor(raw: Row[], name: string, dayFirst?: boolean): { main: Increment | undefined; other: Increment } {
  const cells = [...new Set(raw.map(row => row[name]))].filter(cell => !isMissing(cell)), first = dayFirst || isDayFirst(cells), texts = cells.map(cell => textOf(cell).trim());
  const days = [...new Set(cells.map(cell => dateIn(cell, first)).filter(day => typeof day === "string"))], written = texts.every(text => /^\d{4}$/.test(text)) ? "year" : texts.every(text => /q[1-4]/i.test(text)) ? "quarter" : undefined;
  return days.length ? { main: written ?? (days.length > MOST_DAYS && days.every(day => day.length === 10) ? "month" : undefined), other: written ?? eachFor(days) } : { main: undefined, other: "month" };
}
/** A reader for each column. What can't be read is null, or "Not given" for a category. */
function readerFor(column: ColumnSpec, values: () => unknown[], dayFirst: boolean | undefined, hasTime?: boolean): (value: unknown) => unknown {
  switch (column.type) {
    case "number": { const isComma = hasCommas(values()); return value => numberIn(value, isComma) ?? null; }
    case "yesno": return once(value => answerIn(value, column.yes ?? "yes", column.no ?? "no") ?? null);
    case "groups": return groupsIn;
    case "text": return value => isMissing(value) ? "" : textOf(value).trim();
    case "category": return once(value => isMissing(value) ? NOT_GIVEN : textOf(value).trim());
    default: {
      const all = [...new Set(values())], first = dayFirst ?? isDayFirst(all), read = once(value => dateIn(value, first));
      if (hasTime) return once(value => { const date = read(value); return date ? date.length === 7 ? `${date}-01` : date + timeIn(value) : null; });
      // Dates in one column are all days or all months.
      const isMonths = all.some(value => read(value)?.length === 7);
      return once(value => { const date = read(value); return date && isMonths ? date.slice(0, 7) : date ?? null; });
    }
  }
}
/** Whether it's the date that charts go over. Another one says what it's grouped by. */
const isMain = (column: ColumnSpec) => column.type === "date" && !isSecond(column);
/** The columns as `table()` takes them. A row without the table's date is left out, because every row needs one. */
export function cleaned(raw: Row[], columns: Record<string, ColumnSpec>, { dayFirst, count, times }: ReadSpec = {}): Row[] {
  const names = Object.keys(columns).filter(name => name !== count);
  for (const name of names) if (!raw.some(row => Object.hasOwn(row, name))) fail(`The file has no column called "${name}". It has: ${Object.keys(raw[0] ?? {}).join(", ")}.`);
  const readers = names.map(name => [name, readerFor(columns[name]!, () => raw.map(row => row[name]), dayFirst?.includes(name) || undefined, times?.includes(name))] as const), dates = names.filter(name => isMain(columns[name]!));
  const rows = raw.map(row => { const made: Row = {}; for (const [name, read] of readers) made[name] = read(row[name]); if (count) made[count] = 1; return made; });
  const unread = (name: string): never => { const found = raw.find(row => !isMissing(row[name]))?.[name]; return fail(`No row has a date that can be read in "${name}"${found === undefined ? "" : `. It has "${brief(textOf(found))}"`}.`); };
  // A second date can be blank in every row, such as when no case is closed yet, but not full of something else.
  for (const name of names) if (columns[name]!.type === "date" && !dates.includes(name) && rows.every(row => row[name] === null) && raw.some(row => !isMissing(row[name]))) unread(name);
  if (!dates.length) return rows;
  const dated = rows.filter(row => dates.every(name => row[name] !== null)), none = dates.find(name => rows.every(row => row[name] === null));
  if (dated.length) return dated;
  return none === undefined ? fail("No row has all of its dates.") : unread(none);
}
/** Reads the text of a CSV or JSON file, or a list with an object for each row, into rows for `table()`. `columns` are the same ones that `table()` gets, and a column that isn't in them is left out. */
export function readRows(data: string | Row[], columns: Record<string, ColumnSpec>, spec: ReadSpec = {}): Row[] {
  onlyThese(spec, ["dayFirst", "count", "times"], "readRows()");
  const dates = Object.keys(columns).filter(name => columns[name]!.type === "date");
  for (const key of ["dayFirst", "times"] as const) if (spec[key] !== undefined && !(Array.isArray(spec[key]) && spec[key].every(name => dates.includes(name)))) fail(`${key} is a list of date columns, such as ["${dates[0] ?? "month"}"]. The dates here are: ${list(dates)}.`);
  return cleaned(rawFrom(data), columns, spec);
}

/** What's in a file, as far as the values can say. */
export type Guess = {
  columns: Record<string, ColumnSpec>;
  date: string | undefined;
  /** What to group that date by, when there are too many days to compare, or the file has years or quarters. */
  each: Increment | undefined;
  /** The dates with the day before the month. */
  dayFirst: string[] | undefined;
  /** Something to know about a column, such as cells that aren't numbers. */
  notes: Record<string, string>;
};
const words = (name: string) => name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_\s]+/g, " ").trim();
/** What people read, such as "Order date" for order_date. */
export const labelFor = (name: string) => { const text = words(name) || name, plain = /[_]|[a-z][A-Z]/.test(name) ? text.replace(/\b[A-Z][a-z]+\b/g, word => word.toLowerCase()) : text; return plain[0]!.toUpperCase() + plain.slice(1); };
const ALONE = /\b(age|score|rate|avg|average|mean|median|percent|pct|ratio|index|temperature|temp|price|year|rank|grade|level)\b/i, MOMENT = /\b(headcount|employees|staff|population|balance|enrolled|enrollment|members|inventory|stock|open|active|residents|customers|subscribers|beds)\b/i;
/** "Number of employees" isn't one, and "Case number" is. */
const ID = /\b(id|code|zip|zipcode|fips|geoid|ssn|postal)\b|\b(phone|number|no|account)$/i;
/** How many of these a column needs before it's taken for one. The rest are then missing. */
const MOST = 0.9;

export function guess(raw: Row[]): Guess {
  const columns: Record<string, ColumnSpec> = {}, notes: Record<string, string> = {}, dates: string[] = [];
  for (const name of Object.keys(raw[0] ?? {})) {
    // Each different value is looked at one time, with how many rows have it.
    const many = new Map<unknown, number>(); for (const row of raw) many.set(row[name], (many.get(row[name]) ?? 0) + 1);
    const values = [...many.keys()].filter(value => !isMissing(value)), filled = values.reduce((sum: number, value) => sum + many.get(value)!, 0), label = labelFor(name), called = words(name), texts = values.map(value => textOf(value).trim());
    if (!values.length) { notes[name] = "It's empty, so it's left out."; continue; }
    if (values.some(value => typeof value === "object" && !Array.isArray(value))) { notes[name] = "It has lists of its own in it, so it's left out."; continue; }
    const share = (isOne: (value: unknown) => boolean) => values.reduce((sum: number, value) => isOne(value) ? sum + many.get(value)! : sum, 0) / filled, different = new Set(texts.map(text => text.toLowerCase()));
    if (values.some(Array.isArray) || share(value => SPLIT.test(textOf(value))) >= 0.2 && different.size > 2) { columns[name] = { type: "groups", label }; continue; }
    const pair = ANSWERS.find(([yes, no]) => different.size <= 2 && [...different].every(text => text === yes || text === no));
    if (pair || different.size === 2 && different.has("0") && different.has("1") && /^(is|has|was|did)\b/i.test(called)) {
      const [yes, no] = pair ?? ["yes", "no"], isPlain = ["yes", "true", "y", "t"].includes(yes);
      columns[name] = { type: "yesno", label, ...(!isPlain && { yes: labelFor(yes), no: labelFor(no) }) };
      continue;
    }
    const isYear = /\b(year|fy)\b/i.test(called), dayFirst = isDayFirst(values);
    if (share(value => typeof dateIn(value, dayFirst) === "string") >= (isYear ? 1 : MOST) && (isYear || !texts.every(text => /^\d+$/.test(text)))) { columns[name] = { type: "date", label }; dates.push(name); continue; }
    const isCode = texts.some(text => /^0\d/.test(text)) || ID.test(called) && texts.every(text => /^\d+$/.test(text));
    const isComma = hasCommas(values), numbers = share(value => typeof numberIn(value, isComma) === "number");
    if (!isCode && numbers >= MOST) {
      const isPercent = texts.some(text => text.endsWith("%")), isMoney = texts.some(text => /^[-(]*\s*\$/.test(text)), decimals = texts.reduce((most, text) => Math.max(most, (isComma ? /,(\d+)/ : /\.(\d+)/).exec(text)?.[1]!.length ?? 0), 0);
      const isPlace = /\b(lat|latitude|lon|lng|long|longitude)\b/i.test(called), isAlone = isPercent || isPlace || ALONE.test(called);
      columns[name] = { type: "number", label, format: isPercent ? ".1%" : `${isMoney ? "$" : ""},.${isPlace ? 4 : isMoney ? decimals && 2 : Math.min(decimals, 2)}f`, across: isAlone ? "none" : "sum", overTime: isAlone ? "all" : MOMENT.test(called) ? "last" : "sum" };
      const missed = Math.round((1 - numbers) * filled);
      if (missed) notes[name] = `${missed.toLocaleString("en")} ${missed === 1 ? "cell isn't a number, so it's" : "cells aren't numbers, so they're"} missing.`;
      continue;
    }
    columns[name] = { type: texts.reduce((sum, text, i) => sum + text.length * many.get(values[i])!, 0) / filled > 60 ? "text" : "category", label };
    const empty = raw.length - filled;
    if (empty && columns[name].type === "category") notes[name] = `${empty.toLocaleString("en")} empty ${empty === 1 ? "cell is" : "cells are"} "${NOT_GIVEN}".`;
  }
  // When one date can only have the day first, the others in the file most likely do too.
  const cellsIn = (name: string) => [...new Set(raw.map(row => row[name]))], sure = dates.filter(name => isDayFirst(cellsIn(name))), dayFirst = dates.filter(name => sure.includes(name) || sure.length && canBeDayFirst(cellsIn(name)));
  for (const name of dayFirst) if (!sure.includes(name)) notes[name] = `The day is read before the month, as in "${columns[sure[0]!]!.label}".`;
  // Charts go over one date, and the others are grouped, such as by month. One with a date in every row is best, then one that's called that.
  const found = dates.map(name => { const read = once(value => dateIn(value, dayFirst.includes(name))); return { name, gaps: raw.filter(row => !read(row[name])).length, called: /date|month|week|quarter|period/i.test(name) ? 0 : 1 }; }).sort((a, b) => a.gaps - b.gaps || a.called - b.called);
  // Every row needs one, so a date that most rows don't have, such as when a case closed, would leave most of them out.
  const date = found[0] && found[0].gaps <= raw.length / 2 ? found[0].name : undefined, lengthsOf = (name: string) => lengthsFor(raw, name, dayFirst.includes(name));
  for (const { name } of found) if (name !== date) columns[name] = { type: "date", label: labelFor(name), each: lengthsOf(name).other };
  return { columns, date, each: date ? lengthsOf(date).main : undefined, dayFirst: dayFirst.length ? dayFirst : undefined, notes };
}
