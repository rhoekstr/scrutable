// Answers each view's question about the table, with the current filters applied.
import { fail, list, SpecError } from "./error.ts";
import { checkFilter, keeps, type Filter } from "./filter.ts";
import { HAS_GAP, HAS_NUMBER, shrink, type SmallTable } from "./shrink.ts";
import type { Codes, NumberSpec, Table, TableSpec } from "./table.ts";

/** What a view needs to know. */
export type Question = {
  /** A number column or a rate. */
  value: string;
  /** Split by this category or groups column. */
  by?: string;
  /** One result for each date, instead of one for the whole range. */
  eachDate?: boolean;
  /** Keep this many of the largest, and add the rest up as "All others". */
  most?: number;
  /** Other columns or rates to add up the same way, such as a target. With `alone`, one is left out wherever it would mix several rows. */
  also?: { value: string; alone?: boolean }[];
  /** For dates after the day the data describes, use this column in place of `value`. Needs `eachDate`. */
  ahead?: string;
};

/** What's behind a value, so a chart never has to guess why a number is absent. */
export const STATUS = {
  known: 0,
  /** Some of the numbers behind it were missing. */
  partial: 1,
  /** Rows matched, but every number was missing. */
  missing: 2,
  /** No rows matched. */
  noRows: 3,
  /** A rate whose bottom number is zero. */
  dividedByZero: 4,
  /** Several rows went in, and this kind of number can't be added up. */
  mixed: 5,
} as const;

/** One name, or everything that didn't fit, with how many names that is. */
export type Item = { name: string; /** The groups in it, when the column is a groups column. */ groups?: string[] } | { others: number };
export const isOthers = (item: Item): item is { others: number } => "others" in item;

export type Answer = {
  /** With `eachDate`, one for each row of numbers. Without it, only the last date, so use `covers` to say what a number includes. */
  dates: string[];
  /** Largest first, by the latest number. Names without one come after, and "All others" is last. */
  items: Item[];
  /** One number for each date and item, a date at a time. NaN when there isn't one. */
  values: Float64Array;
  status: Uint8Array;
  /** The dates each column behind the value covers. A rate has two. */
  covers: { column: string; from: string; to: string }[];
  /** True when "All others" includes a name with a larger number than any shown. It only happens when people choose many. */
  largerInOthers: boolean;
  /** One for each of the question's `also`, laid out like `values`. */
  also: Numbers[];
  /** The place of the first projected date in `dates`. Without any, it's how many dates there are. */
  projected: number;
};
export type Numbers = { values: Float64Array; status: Uint8Array };

/** Totals for each date and name. Marks say whether numbers, gaps or both went in, and 0 means no rows did. */
type Totals = { sum: Float64Array; marks: Uint8Array };
type Cell = { value: number; status: number };

/** Past this, a dashboard would need gigabytes. No charts anyone can read come close. */
const MOST_CELLS = 20_000_000;

export class Answers {
  readonly small: SmallTable;
  /** The dates people can choose. Projected ones aren't in it. */
  readonly dates: string[];
  private spec: TableSpec;
  private questions: Question[];
  private bits = new Map<string, number>();
  /** For each row, one bit for every filter it fails. */
  private fails: Uint8Array;
  /** One bit for every filter that's on. */
  private active = 0;
  private chosen = new Map<string, Set<string>>();
  /** Each question's totals, by column. They're kept because a chart's own filter can't change them. */
  private totals: Map<string, Totals>[] = [];
  private from = 0;
  private to: number;
  /** The most rows on any date. */
  private longest: number;

  /** `filters` names the columns people can filter by, besides those the views split by. */
  constructor(table: Table, questions: Question[], filters: string[] = []) {
    this.spec = table.spec;
    this.questions = questions;
    const { categories, numbers } = columnsFor(table, questions, filters);
    categories.forEach((name, i) => this.bits.set(name, 1 << i));
    // Counts the rows behind numbers that can't be added up. A row with a projection and no range counts too, or one row's range would pass for the total's.
    const counts: Record<string, Float32Array> = {};
    for (const names of questions.map(q => aloneIn(this.spec, q))) if (names.length && !counts[keyOf(names)]) {
      const count = counts[keyOf(names)] = new Float32Array(table.rows);
      for (const name of names) { const column = table.numbers[name]!; for (let r = 0; r < count.length; r++) if (!Number.isNaN(column[r]!)) count[r] = 1; }
    }
    this.small = shrink({ ...table, numbers: { ...table.numbers, ...counts } }, categories, [...numbers, ...Object.keys(counts)]);
    const { dates } = this.small, isPast = (date: string) => date.slice(0, table.spec.asOf.length) <= table.spec.asOf;
    // A later date counts when it has a real number. With projections, only their own views can say so, because a plan often runs past the data.
    const ahead = questions.filter(q => q.ahead), last = dates.findLastIndex((date, d) => isPast(date) || this.hasNumber(ahead.length ? ahead : questions, d));
    this.dates = last < 0 && !ahead.length ? dates : dates.slice(0, last + 1);
    if (!this.dates.length) fail(`Every date is after ${table.spec.asOf}, the day the data describes, so there's nothing but projections. Check asOf.`);
    this.fails = new Uint8Array(this.small.rows);
    this.to = this.dates.length - 1;
    this.longest = this.small.dates.reduce((most, _, d) => Math.max(most, this.small.starts[d + 1]! - this.small.starts[d]!), 0);
  }

  all(): Answer[] { this.count(this.questions.map(() => true)); return this.questions.map((q, i) => this.answer(q, i)); }

  /** Changes any number of filters, then counts once. A view whose answer can't have changed gets null. */
  filter(...filters: Filter[]): (Answer | null)[] {
    const checked = filters.map(f => checkFilter(f, { dates: this.dates, coded: this.small.coded })); // All of them, before changing anything.
    const changed = new Set<string>();
    for (const f of checked) {
      if (f.kind === "keep") { this.mark(f.column, f.names); changed.add(f.column); continue; }
      this.from = this.small.dates.indexOf(f.from); this.to = this.small.dates.indexOf(f.to);
      changed.add("");
    }
    // A chart ignores a filter on what it's split by, so people can still see the other choices.
    const onlyOwn = this.questions.map(q => !!q.by && [...changed].every(column => column === q.by));
    this.count(this.questions.map((_, i) => !onlyOwn[i] || !this.totals[i]));
    return this.questions.map((q, i) => onlyOwn[i] && !q.most ? null : this.answer(q, i));
  }

  private mark(column: string, names: string[]) {
    const bit = this.bits.get(column)!, data = this.small.coded[column]!, wanted = new Set(names);
    // The old marks can stay, because nothing reads the bit of a filter that's off.
    if (!wanted.size) { this.chosen.delete(column); this.active &= ~bit; return; }
    this.chosen.set(column, wanted); this.active |= bit;
    const failing = Uint8Array.from(keeps(data, wanted), kept => kept ? 0 : bit);
    const { codes } = data, { fails } = this, others = 255 ^ bit;
    for (let i = 0; i < codes.length; i++) fails[i] = fails[i]! & others | failing[codes[i]!]!;
  }

  private answer(q: Question, index: number): Answer {
    const names = q.by ? this.small.coded[q.by]!.names : [""], columns = partsOf(this.spec, q.value)!;
    const totals = this.totals[index]!, partsFor = (value: string) => partsOf(this.spec, value)!.map(part => totals.get(part)!);
    const parts = partsFor(q.value), dates = q.eachDate ? this.small.dates.slice(this.from, this.end(q) + 1) : [this.small.dates[this.to]!];
    const projected = q.ahead ? Math.min(this.to - this.from + 1, dates.length) : dates.length;
    const { items, codes, largerInOthers } = this.choose(q, parts, names, projected, q.ahead ? partsFor(q.ahead) : [], dates.length);

    const readAll = (parts: Totals[], start = 0, into: Numbers = { values: new Float64Array(dates.length * items.length), status: new Uint8Array(dates.length * items.length) }) => {
      for (let d = start, at = start * items.length; d < dates.length; d++) for (const group of codes) {
        const cell = read(parts, group, d * names.length);
        into.values[at] = cell.value; into.status[at++] = cell.status;
      }
      return into;
    };
    const alone = aloneIn(this.spec, q), rows = alone.length ? readAll([totals.get(keyOf(alone))!]).values : [];
    const { values, status } = readAll(parts), also = (q.also ?? []).map(({ value, alone }) => {
      const numbers = readAll(partsFor(value));
      if (alone) rows.forEach((count, at) => { if (count > 1) { numbers.values[at] = NaN; numbers.status[at] = STATUS.mixed; } });
      return numbers;
    });
    if (q.ahead) readAll(partsFor(q.ahead), projected, { values, status });
    const covers = columns.map(column => ({ column, from: this.small.dates[this.firstDate(column, q)]!, to: this.small.dates[this.to]! }));
    return { dates, items, values, status, covers, largerInOthers, also, projected };
  }

  /** Something counted at a moment uses only the last date, unless the view shows every date. */
  private firstDate(part: string, q: Question) {
    return !q.eachDate && (this.spec.columns[part] as NumberSpec).overTime === "last" ? this.to : this.from;
  }

  /** Whether any of these views has a number of its own on this date. */
  private hasNumber(questions: Question[], d: number) {
    const { starts, numbers } = this.small;
    return questions.some(q => partsOf(this.spec, q.value)!.some(name => {
      const { marks } = numbers[name]!;
      for (let r = starts[d]!; r < starts[d + 1]!; r++) if (!marks || marks[r]! & HAS_NUMBER) return true;
      return false;
    }));
  }

  /** The last date a view shows. Projections only follow the newest real date. */
  private end(q: Question) { return q.ahead && this.to === this.dates.length - 1 ? this.small.dates.length - 1 : this.to; }

  /** Adds up everything the needed views ask for, a date at a time. Views that heed the same filters share one list of the rows that pass. */
  private count(needed: boolean[]) {
    const { starts, numbers, coded } = this.small, lists = new Map<number, { rows: Uint32Array; length: number }>();
    let cells = 0;
    const jobs = this.questions.flatMap((q, index) => {
      if (!needed[index]) return [];
      const split = q.by ? coded[q.by] : undefined, width = split?.names.length ?? 1, last = this.end(q), height = q.eachDate ? last - this.from + 1 : 1, size = height * width;
      const alone = aloneIn(this.spec, q), partsFor = (values: string[]) => values.flatMap(value => partsOf(this.spec, value)!);
      const real = new Set(partsFor([q.value, ...(q.also ?? []).filter(a => !a.alone).map(a => a.value)]));
      // Projections and their ranges only show on projected dates, so nothing before those is added up.
      const later = this.dates.length, parts = [...new Set([...real, ...(q.ahead ? partsFor([q.ahead]) : []), ...alone, ...(alone.length ? [keyOf(alone)] : [])])];
      if ((cells += size * parts.length) > MOST_CELLS) fail(`${height} dates by ${width} names is too much to chart. Group some of the names or dates first.`);
      const heeds = this.active & ~(q.by ? this.bits.get(q.by)! : 0), list = lists.get(heeds) ?? { rows: new Uint32Array(this.longest), length: 0 };
      lists.set(heeds, list);
      const kept = this.totals[index] = new Map<string, Totals>();
      return parts.map(part => {
        const { values, marks } = numbers[part]!, totals = { sum: new Float64Array(size), marks: new Uint8Array(size) };
        kept.set(part, totals);
        return { list, codes: split?.codes, values, marks, totals, step: q.eachDate ? width : 0, first: real.has(part) || !q.ahead ? this.firstDate(part, q) : Math.max(this.from, later), last, add: marks ? split ? addMarkedSplit : addMarkedAll : split ? addSplit : addAll };
      });
    });
    // Chromium copies a function into this loop when it only ever sees one, and that made eight bar charts take twice as long. So it always sees two.
    if (jobs.length) jobs.unshift({ ...jobs[0]!, first: -Infinity, last: Infinity, add: addNothing });
    for (let d = Math.min(...jobs.slice(1).map(j => j.first)); d <= Math.max(...jobs.slice(1).map(j => j.last)); d++) {
      for (const [heeds, list] of lists) list.length = passing(this.fails, heeds, starts[d]!, starts[d + 1]!, list.rows);
      for (const { list, codes, values, marks, totals, step, first, last, add } of jobs)
        if (d >= first && d <= last) add(list.rows, list.length, values, (d - this.from) * step, totals, codes, marks);
    }
  }

  /** Picks which names to show, and puts them in order. Anything someone chose is shown first. */
  private choose(q: Question, parts: Totals[], names: string[], dates: number, ahead: Totals[], end: number) {
    const all = names.map((_, code) => code);
    if (!q.by) return { items: [{ name: "" }], codes: [all], largerInOthers: false };
    const width = names.length, latest = (dates - 1) * width;
    const rank = all.map(code => { const { value } = read(parts, [code], latest); return Number.isNaN(value) ? -Infinity : value; });
    const bySize = (a: number, b: number) => rank[a] === rank[b] ? a - b : rank[b]! - rank[a]!;
    const hasRows = (code: number) => {
      for (let at = code; at < dates * width; at += width) if (parts.some(p => p.marks[at])) return true;
      // Something new can have projections and nothing else yet.
      for (let at = code + dates * width; at < end * width; at += width) if (ahead.some(p => p.marks[at]! & HAS_NUMBER)) return true;
      return false;
    };

    const chosen = this.chosen.get(q.by), isChosen = chosen ? keeps(this.small.coded[q.by]!, chosen) : [];
    const present = all.filter(hasRows).sort((a, b) => Number(isChosen[b] ?? 0) - Number(isChosen[a] ?? 0) || bySize(a, b));
    const shown = present.slice(0, q.most).sort(bySize), rest = q.most ? present.slice(q.most) : [];
    const { members } = this.small.coded[q.by]!;
    const items: Item[] = shown.map(code => ({ name: names[code]!, ...(members && { groups: members[code]! }) })), codes = shown.map(code => [code]);
    if (rest.length) { items.push({ others: rest.length }); codes.push(rest); }
    return { items, codes, largerInOthers: rest.some(code => rank[code]! > rank[shown[0]!]!) };
  }
}

/** Adds up some names on one date, and says what's behind the result. */
function read(parts: Totals[], codes: number[], base: number): Cell {
  const [top, bottom] = parts.map(({ sum, marks }) => {
    let value = 0, mark = 0;
    for (const code of codes) { value += sum[base + code]!; mark |= marks[base + code]!; }
    const gap = mark & HAS_GAP;
    return mark & HAS_NUMBER ? { value, status: gap ? STATUS.partial : STATUS.known } : { value: NaN, status: gap ? STATUS.missing : STATUS.noRows };
  }) as [Cell, Cell?];
  if (!bottom) return top;
  if (top.status === STATUS.noRows && bottom.status === STATUS.noRows) return top;
  if (Number.isNaN(top.value) || Number.isNaN(bottom.value)) return { value: NaN, status: [top, bottom].some(c => c.status === STATUS.missing) ? STATUS.missing : STATUS.noRows };
  if (bottom.value === 0) return { value: NaN, status: STATUS.dividedByZero };
  return { value: top.value / bottom.value, status: Math.max(top.status, bottom.status) };
}

/** The columns that can't be added up, with the projection they belong to. */
const aloneIn = (spec: TableSpec, { also = [], ahead }: Question) => {
  const alone = also.filter(a => a.alone).map(a => a.value);
  return alone.length && ahead ? [...partsOf(spec, ahead)!, ...alone] : alone;
};
/** The name of the count of rows behind them. A table refuses columns that start with a null, so it's never a real one. */
const keyOf = (columns: string[]) => `\0${columns.join("\0")}`;

/** The columns behind a value: itself, or the two halves of a rate. */
export function partsOf({ columns, rates = {} }: TableSpec, value: string): string[] | undefined {
  if (Object.hasOwn(rates, value)) return rates[value]!.divide;
  return Object.hasOwn(columns, value) && columns[value]!.type === "number" ? [value] : undefined;
}

/** The same table with only the columns these questions use, so the page doesn't hold on to the rest. */
export function slim(table: Table, questions: Question[], filters: string[]): Table {
  const { categories, numbers } = columnsFor(table, questions, filters);
  const only = <T>(all: Record<string, T>, names: string[]) => Object.fromEntries(names.map(n => [n, all[n]!]));
  return { ...table, coded: only(table.coded, [table.spec.date, ...categories]), numbers: only(table.numbers, numbers) };
}

/** Checks what the views ask for, and lists the columns that takes. */
function columnsFor({ spec, coded }: Table, questions: Question[], filters: string[]) {
  const { columns, rates = {} } = spec, categories = new Set(filters), numbers = new Set<string>();
  for (const { by, value, also = [], ahead } of questions) {
    if (by !== undefined) categories.add(by);
    for (const name of [value, ...also.map(a => a.value), ...(ahead === undefined ? [] : [ahead])]) {
      const parts = partsOf(spec, name) ?? fail(`"${name}" isn't a number column or a rate. Choose one of: ${list([...Object.keys(columns).filter(c => columns[c]!.type === "number"), ...Object.keys(rates)])}.`);
      for (const part of parts) numbers.add(part);
    }
    for (const { value, alone } of also) if (alone && Object.hasOwn(rates, value)) fail(`"${value}" is a rate, and a range needs number columns.`);
  }
  const usable = Object.keys(coded).filter(c => c !== spec.date);
  for (const name of categories) if (!usable.includes(name)) fail(`"${name}" isn't a category or groups column, so views can't split or filter by it. These are: ${list(usable)}.`);
  if (categories.size > 8) throw new SpecError("One dashboard can split and filter by up to 8 columns.");
  return { categories: [...categories], numbers: [...numbers] };
}

/** Lists the rows that pass. Every row is written, but the place only moves on after one that passes, so there's no branch to guess wrong. */
function passing(fails: Uint8Array, heeds: number, start: number, end: number, rows: Uint32Array) {
  let length = 0;
  for (let i = start; i < end; i++) { rows[length] = i; length += (fails[i]! & heeds) - 1 >>> 31; }
  return length;
}

// One loop for each case, because asking "is it split?" and "is it missing?" on every row takes longer than the adding.
// Keep them as separate functions. One function that chooses inside made Chromium take twice as long (118 ms against 61).
type Add = (rows: Uint32Array, length: number, values: Float64Array, base: number, totals: Totals, codes?: Codes, rowMarks?: Uint8Array) => void;
const addNothing: Add = () => {};
const addAll: Add = (rows, length, values, base, { sum, marks }) => {
  let total = sum[base]!;
  for (let k = 0; k < length; k++) total += values[rows[k]!]!;
  sum[base] = total;
  if (length) marks[base] = HAS_NUMBER;
};
const addSplit: Add = (rows, length, values, base, { sum, marks }, codes) => {
  for (let k = 0; k < length; k++) { const i = rows[k]!, at = base + codes![i]!; sum[at]! += values[i]!; marks[at] = HAS_NUMBER; }
};
// Missing numbers were stored as 0 with a mark, so there's nothing to ask here either.
const addMarkedAll: Add = (rows, length, values, base, { sum, marks }, _codes, rowMarks) => {
  let total = sum[base]!, mark = marks[base]!;
  for (let k = 0; k < length; k++) { const i = rows[k]!; total += values[i]!; mark |= rowMarks![i]!; }
  sum[base] = total; marks[base] = mark;
};
const addMarkedSplit: Add = (rows, length, values, base, { sum, marks }, codes, rowMarks) => {
  for (let k = 0; k < length; k++) { const i = rows[k]!, at = base + codes![i]!; sum[at]! += values[i]!; marks[at]! |= rowMarks![i]!; }
};
