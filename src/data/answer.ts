// Answers each view's question about the table, with the current filters applied.
import { fail, list, SpecError } from "./error.ts";
import { checkFilter, keeps, type Filter } from "./filter.ts";
import { shrink, type SmallTable } from "./shrink.ts";
import type { NumberSpec, Table, TableSpec } from "./table.ts";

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
} as const;

/** One name, or everything that didn't fit, with how many names that is. */
export type Item = { name: string } | { others: number };
export const isOthers = (item: Item): item is { others: number } => "others" in item;

export type Answer = {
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
};

/** Totals for each date and name. */
type Totals = { sum: Float64Array; seen: Uint8Array; gaps: Uint8Array };
type Cell = { value: number; status: number };

/** Past this, a chart would need gigabytes. No chart anyone can read comes close. */
const MOST_CELLS = 20_000_000;

export class Answers {
  readonly small: SmallTable;
  private spec: TableSpec;
  private questions: Question[];
  private bits = new Map<string, number>();
  /** For each row, one bit for every filter it fails. */
  private fails: Uint8Array;
  /** One bit for every filter that's on. */
  private active = 0;
  private chosen = new Map<string, Set<string>>();
  /** Each question's totals, kept because a chart's own filter can't change them. */
  private totals: Totals[][] = [];
  private from = 0;
  private to: number;

  /** `filters` names the columns people can filter by, besides those the views split by. */
  constructor(table: Table, questions: Question[], filters: string[] = []) {
    this.spec = table.spec;
    this.questions = questions;
    const { categories, numbers } = columnsFor(table, questions, filters);
    categories.forEach((name, i) => this.bits.set(name, 1 << i));
    this.small = shrink(table, categories, numbers);
    this.fails = new Uint8Array(this.small.rows);
    this.to = this.small.dates.length - 1;
  }

  all(): Answer[] { return this.questions.map((q, i) => this.answer(q, i)); }

  /** Changes any number of filters, then counts once. A view whose answer can't have changed gets null. */
  filter(...filters: Filter[]): (Answer | null)[] {
    const checked = filters.map(f => checkFilter(f, this.small)); // All of them, before changing anything.
    const changed = new Set<string>();
    for (const f of checked) {
      if (f.kind === "keep") { this.mark(f.column, f.names); changed.add(f.column); continue; }
      this.from = this.small.dates.indexOf(f.from); this.to = this.small.dates.indexOf(f.to);
      changed.add("");
    }
    return this.questions.map((q, i) => {
      // A chart ignores a filter on what it's split by, so people can still see the other choices.
      const onlyOwn = !!q.by && [...changed].every(column => column === q.by);
      return onlyOwn && !q.most ? null : this.answer(q, i, onlyOwn);
    });
  }

  private mark(column: string, names: string[]) {
    const bit = this.bits.get(column)!, data = this.small.coded[column]!, wanted = new Set(names);
    if (wanted.size) { this.chosen.set(column, wanted); this.active |= bit; }
    else { this.chosen.delete(column); this.active &= ~bit; }
    const failing = Uint8Array.from(keeps(data, wanted), kept => kept || !wanted.size ? 0 : bit);
    const { codes } = data, { fails } = this, others = 255 ^ bit;
    for (let i = 0; i < codes.length; i++) fails[i] = fails[i]! & others | failing[codes[i]!]!;
  }

  private answer(q: Question, index: number, sameTotals = false): Answer {
    const names = q.by ? this.small.coded[q.by]!.names : [""], columns = partsOf(this.spec, q.value)!;
    const parts = sameTotals && this.totals[index] || columns.map(part => this.total(part, q, names.length));
    this.totals[index] = parts;
    const dates = q.eachDate ? this.small.dates.slice(this.from, this.to + 1) : [this.small.dates[this.to]!];
    const { items, codes, largerInOthers } = this.choose(q, parts, names, dates.length);

    const values = new Float64Array(dates.length * items.length), status = new Uint8Array(values.length);
    for (let d = 0, at = 0; d < dates.length; d++) for (const group of codes) {
      const cell = read(parts, group, d * names.length);
      values[at] = cell.value; status[at++] = cell.status;
    }
    const covers = columns.map(column => ({ column, from: this.small.dates[this.firstDate(column, q)]!, to: this.small.dates[this.to]! }));
    return { dates, items, values, status, covers, largerInOthers };
  }

  /** Something counted at a moment uses only the last date, unless the view shows every date. */
  private firstDate(part: string, q: Question) {
    return !q.eachDate && (this.spec.columns[part] as NumberSpec).overTime === "last" ? this.to : this.from;
  }

  /** Adds one column up for a question. */
  private total(part: string, q: Question, width: number): Totals {
    const { starts, numbers, coded } = this.small, { values, gaps: missing } = numbers[part]!, { fails } = this;
    const codes = q.by ? coded[q.by]!.codes : undefined;
    const heeds = this.active & ~(q.by ? this.bits.get(q.by)! : 0);
    const first = this.firstDate(part, q), height = q.eachDate ? this.to - this.from + 1 : 1;
    if (height * width > MOST_CELLS) fail(`${height} dates by ${width} names is too much to chart. Group some of the names or dates first.`);
    const sum = new Float64Array(height * width), seen = new Uint8Array(sum.length), gaps = new Uint8Array(sum.length);
    for (let d = first; d <= this.to; d++) {
      const base = q.eachDate ? (d - first) * width : 0, end = starts[d + 1]!;
      for (let i = starts[d]!; i < end; i++) {
        if (heeds && fails[i]! & heeds) continue;
        const at = codes ? base + codes[i]! : base, value = values[i]!;
        if (value === value) { sum[at]! += value; seen[at] = 1; }
        if (missing && missing[i]) gaps[at] = 1;
      }
    }
    return { sum, seen, gaps };
  }

  /** Picks which names to show, and puts them in order. Anything someone chose is shown first. */
  private choose(q: Question, parts: Totals[], names: string[], dates: number) {
    const all = names.map((_, code) => code);
    if (!q.by) return { items: [{ name: "" }], codes: [all], largerInOthers: false };
    const width = names.length, latest = (dates - 1) * width;
    const rank = all.map(code => { const { value } = read(parts, [code], latest); return Number.isNaN(value) ? -Infinity : value; });
    const bySize = (a: number, b: number) => rank[a] === rank[b] ? a - b : rank[b]! - rank[a]!;
    const hasRows = (code: number) => {
      for (let at = code; at < dates * width; at += width) if (parts.some(p => p.seen[at] || p.gaps[at])) return true;
      return false;
    };

    const chosen = this.chosen.get(q.by), isChosen = chosen ? keeps(this.small.coded[q.by]!, chosen) : [];
    const present = all.filter(hasRows).sort((a, b) => Number(isChosen[b] ?? 0) - Number(isChosen[a] ?? 0) || bySize(a, b));
    const shown = present.slice(0, q.most).sort(bySize), rest = q.most ? present.slice(q.most) : [];
    const items: Item[] = shown.map(code => ({ name: names[code]! })), codes = shown.map(code => [code]);
    if (rest.length) { items.push({ others: rest.length }); codes.push(rest); }
    return { items, codes, largerInOthers: rest.some(code => rank[code]! > rank[shown[0]!]!) };
  }
}

/** Adds up some names on one date, and says what's behind the result. */
function read(parts: Totals[], codes: number[], base: number): Cell {
  const [top, bottom] = parts.map(({ sum, seen, gaps }) => {
    let value = 0, any = 0, gap = 0;
    for (const code of codes) { value += sum[base + code]!; any |= seen[base + code]!; gap |= gaps[base + code]!; }
    return any ? { value, status: gap ? STATUS.partial : STATUS.known } : { value: NaN, status: gap ? STATUS.missing : STATUS.noRows };
  }) as [Cell, Cell?];
  if (!bottom) return top;
  if (top.status === STATUS.noRows && bottom.status === STATUS.noRows) return top;
  if (Number.isNaN(top.value) || Number.isNaN(bottom.value)) return { value: NaN, status: STATUS.missing };
  if (bottom.value === 0) return { value: NaN, status: STATUS.dividedByZero };
  return { value: top.value / bottom.value, status: Math.max(top.status, bottom.status) };
}

/** The columns behind a value: itself, or the two halves of a rate. */
export function partsOf({ columns, rates = {} }: TableSpec, value: string): string[] | undefined {
  if (Object.hasOwn(rates, value)) return rates[value]!.divide;
  return Object.hasOwn(columns, value) && columns[value]!.type === "number" ? [value] : undefined;
}

/** Checks what the views ask for, and lists the columns that takes. */
export function columnsFor({ spec, coded }: Table, questions: Question[], filters: string[]) {
  const { columns, rates = {} } = spec, categories = new Set(filters), numbers = new Set<string>();
  for (const { by, value } of questions) {
    if (by !== undefined) categories.add(by);
    const parts = partsOf(spec, value) ?? fail(`"${value}" isn't a number column or a rate. Choose one of: ${list([...Object.keys(columns).filter(c => columns[c]!.type === "number"), ...Object.keys(rates)])}.`);
    for (const part of parts) numbers.add(part);
  }
  const usable = Object.keys(coded).filter(c => c !== spec.date);
  for (const name of categories) if (!usable.includes(name)) fail(`"${name}" isn't a category or groups column, so views can't split or filter by it. These are: ${list(usable)}.`);
  if (categories.size > 8) throw new SpecError("One dashboard can split and filter by up to 8 columns.");
  return { categories: [...categories], numbers: [...numbers] };
}
