// Answers each view's question about the table, with the current filters applied.
import { shrink, type SmallTable } from "./shrink.ts";
import { TableError, type Table } from "./table.ts";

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

export type Filter =
  | { kind: "keep"; column: string; names: string[] }
  | { kind: "dates"; from: string; to: string };

export type Answer = {
  dates: string[];
  names: string[];
  /** True when the last name stands for everything that didn't fit. */
  hasOthers: boolean;
  /** One number for each date and name, a date at a time. NaN means no data. */
  values: Float64Array;
  /** 1 where some of the numbers behind a value were missing. */
  partial: Uint8Array;
};

type Totals = { sum: Float64Array; seen: Uint8Array; gaps: Uint8Array };

export class Answers {
  readonly startedWith: number;
  readonly small: SmallTable;
  private table: Omit<Table, "coded" | "numbers">;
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
    this.table = { spec: table.spec, rows: table.rows };
    this.questions = questions;
    const categories = new Set(filters), numbers = new Set<string>();
    for (const q of questions) {
      if (q.by) categories.add(q.by);
      for (const part of this.parts(q.value)) numbers.add(part);
    }
    for (const name of categories)
      if (!table.coded[name] || name === table.spec.date) throw new TableError(`"${name}" isn't a category or groups column, so views can't split or filter by it.`);
    if (categories.size > 8) throw new TableError("One dashboard can split and filter by up to 8 columns.");
    [...categories].forEach((name, i) => this.bits.set(name, 1 << i));

    this.startedWith = table.rows;
    this.small = shrink(table, [...categories], [...numbers]);
    this.fails = new Uint8Array(this.small.rows);
    this.to = this.small.dates.length - 1;
  }

  /** The columns behind a value: itself, or the two halves of a rate. */
  private parts(value: string): string[] {
    const { rates, columns } = this.table.spec;
    if (rates?.[value]) return rates[value].divide;
    if (columns[value]?.type === "number") return [value];
    throw new TableError(`"${value}" isn't a number column or a rate. Choose one of: ${[
      ...Object.keys(columns).filter(c => columns[c]!.type === "number"), ...Object.keys(rates ?? {})].join(", ")}.`);
  }

  all(): Answer[] { return this.questions.map((q, i) => this.answer(q, i)); }

  /** Changes any number of filters, then counts once. A view whose answer can't have changed gets null. */
  filter(...filters: Filter[]): (Answer | null)[] {
    for (const f of filters) if (f.kind === "dates") this.range(f.from, f.to); else this.mark(f.column, f.names);
    const changed = new Set(filters.map(f => f.kind === "dates" ? "" : f.column));
    return this.questions.map((q, i) => {
      // A chart ignores a filter on what it's split by, so people can still see the other choices.
      const onlyOwn = !!q.by && [...changed].every(column => column === q.by);
      return onlyOwn && !q.most ? null : this.answer(q, i, onlyOwn);
    });
  }

  private range(from: string, to: string) {
    const { dates } = this.small, first = dates.findIndex(d => d >= from), last = dates.findLastIndex(d => d <= to);
    if (first < 0 || last < first) throw new TableError(`There is no data from ${from} to ${to}.`);
    this.from = first; this.to = last;
  }

  private mark(column: string, names: string[]) {
    const bit = this.bits.get(column), data = this.small.coded[column];
    if (!bit || !data) throw new TableError(`"${column}" can't be filtered on this dashboard.`);
    const wanted = new Set(names);
    if (wanted.size) { this.chosen.set(column, wanted); this.active |= bit; }
    else { this.chosen.delete(column); this.active &= ~bit; }
    // Choosing one group keeps every intersection that includes it.
    const failing = Uint8Array.from(data.names, (name, code) =>
      !wanted.size || wanted.has(name) || data.members?.[code]!.some(m => wanted.has(m)) ? 0 : bit);
    const { codes } = data, { fails } = this, others = 255 ^ bit;
    for (let i = 0; i < codes.length; i++) fails[i] = fails[i]! & others | failing[codes[i]!]!;
  }

  private answer(q: Question, index: number, sameTotals = false): Answer {
    const names = q.by ? this.small.coded[q.by]!.names : [""];
    const parts = sameTotals && this.totals[index] || this.parts(q.value).map(part => this.total(part, q, names.length));
    this.totals[index] = parts;
    const dates = q.eachDate ? this.small.dates.slice(this.from, this.to + 1) : [this.small.dates[this.to]!];
    const kept = this.choose(q, parts, names, dates.length);

    const width = kept.names.length, values = new Float64Array(dates.length * width).fill(NaN), partial = new Uint8Array(values.length);
    for (let d = 0; d < dates.length; d++) for (let k = 0; k < width; k++) {
      const halves = parts.map(({ sum, seen, gaps }) => {
        let value = 0, any = 0, gap = 0;
        for (const code of kept.codes[k]!) { const at = d * names.length + code; value += sum[at]!; any |= seen[at]!; gap |= gaps[at]!; }
        return { value: any ? value : NaN, gap };
      });
      const [top, bottom] = halves, at = d * width + k;
      values[at] = !bottom ? top!.value : bottom.value === 0 ? NaN : top!.value / bottom.value;
      partial[at] = halves.some(h => h.gap) ? 1 : 0;
    }
    return { dates, names: kept.names, hasOthers: kept.hasOthers, values, partial };
  }

  /** Adds one column up for a question. */
  private total(part: string, q: Question, width: number): Totals {
    const { starts, numbers, coded } = this.small, { values, gaps: missing } = numbers[part]!, { fails } = this;
    const codes = q.by ? coded[q.by]!.codes : undefined;
    const heeds = this.active & ~(q.by ? this.bits.get(q.by)! : 0);
    const column = this.table.spec.columns[part]!;
    const latestOnly = !q.eachDate && column.type === "number" && column.overTime === "last";
    const first = latestOnly ? this.to : this.from;
    const height = q.eachDate ? this.to - this.from + 1 : 1;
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

  /** Picks which names to show, largest first. Anything someone chose stays visible. */
  private choose(q: Question, parts: Totals[], names: string[], dates: number) {
    const everyone = names.map((_, code) => code);
    if (!q.most) return { names, codes: everyone.map(c => [c]), hasOthers: false };
    const size = parts.at(-1)!, last = (dates - 1) * names.length;
    const present = everyone.filter(c => { for (let d = 0; d < dates; d++) if (size.seen[d * names.length + c] || size.gaps[d * names.length + c]) return true; return false; });
    const chosen = this.chosen.get(q.by!), rank = (c: number) => size.sum[last + c]!;
    const isChosen = (c: number) => chosen?.has(names[c]!) ? 1 : 0;
    present.sort((a, b) => isChosen(b) - isChosen(a) || rank(b) - rank(a));
    const room = present.length > q.most ? q.most : present.length;
    const shown = present.slice(0, room).sort((a, b) => rank(b) - rank(a)), rest = present.slice(room);
    return {
      names: [...shown.map(c => names[c]!), ...(rest.length ? [`All others (${rest.length})`] : [])],
      codes: [...shown.map(c => [c]), ...(rest.length ? [rest] : [])],
      hasOthers: rest.length > 0,
    };
  }
}
