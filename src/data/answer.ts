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
  /** Also answer for the same dates a year earlier, or as many years as it takes not to overlap. */
  earlier?: boolean;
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
  /** It came from too few, so the table says to hide it. Or hiding it keeps another one from being worked out. */
  hidden: 6,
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
  /** The same dates earlier, laid out like `values`. Null when the data doesn't go back that far. */
  earlier?: Earlier | null;
};
export type Numbers = { values: Float64Array; status: Uint8Array };
export type Earlier = Numbers & { years: number; from: string; to: string };

/** Totals for each date and name. Marks say whether numbers, gaps or both went in, and 0 means no rows did. */
type Totals = { sum: Float64Array; marks: Uint8Array };
type Cell = { value: number; status: number };
/** Which dates to add up for the earlier answer. */
type Span = { years: number; from: string; to: string; start: number; last: number; first(part: string): number; /** For each date showing, the place of the one it's compared with, or -1. */ places: number[] };
/** One question's totals, for its own dates and the earlier ones. */
type Kept = { now: Map<string, Totals>; span?: Span | null; before: Map<string, Totals> };
/** The name of a count of the rows sent. */
const ROWS = "\0";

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
  private totals: Kept[] = [];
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
    if (this.floor === ROWS) counts[ROWS] = new Float32Array(table.rows).fill(1);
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

  /** The column that says how many are behind a number, when the table hides small counts. */
  private get floor() { const { hide } = this.spec; return hide ? hide.count ?? ROWS : undefined; }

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
    // With small counts hidden, it can change which numbers have to be.
    return this.questions.map((q, i) => onlyOwn[i] && !q.most && !(this.floor && changed.size) ? null : this.answer(q, i));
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
    const { now: totals, span, before } = this.totals[index]!, partsFor = (value: string) => partsOf(this.spec, value)!.map(part => totals.get(part)!);
    const parts = partsFor(q.value), dates = q.eachDate ? this.small.dates.slice(this.from, this.end(q) + 1) : [this.small.dates[this.to]!];
    const projected = q.ahead ? Math.min(this.to - this.from + 1, dates.length) : dates.length;
    const hidden = this.floor ? this.tooFew(q, parts, totals.get(this.floor)!, dates.map((_, d) => d < projected ? d * names.length : -1), names.length) : undefined;
    // What's expected of a hidden number would say about how large it is.
    if (hidden) for (let d = projected; d < dates.length; d++) hidden.copyWithin(d * names.length, (projected - 1) * names.length, projected * names.length);
    const { items, codes, largerInOthers } = this.choose(q, parts, names, projected, q.ahead ? partsFor(q.ahead) : [], dates.length, hidden);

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
    if (hidden) this.hideSmall(q, [{ values, status }, ...also], hidden, totals.get(this.floor!)!, dates.map((_, d) => Math.min(d, projected - 1) * names.length), codes, names.length);
    const covers = columns.map(column => ({ column, from: this.small.dates[this.firstDate(column, q)]!, to: this.small.dates[this.to]! }));
    return { dates, items, values, status, covers, largerInOthers, also, projected, ...(q.earlier && { earlier: span ? this.readEarlier(q, span, before, codes, names.length) : null }) };
  }

  private readEarlier(q: Question, { years, from, to, places, start }: Span, before: Map<string, Totals>, codes: number[][], width: number): Earlier {
    const parts = partsOf(this.spec, q.value)!.map(part => before.get(part)!), bases = places.map(place => place < 0 ? -1 : q.eachDate ? (place - start) * width : 0);
    const cells = bases.flatMap(base => codes.map((group): Cell => base < 0 ? { value: NaN, status: STATUS.noRows } : read(parts, group, base)));
    const numbers = { values: Float64Array.from(cells, c => c.value), status: Uint8Array.from(cells, c => c.status) };
    if (this.floor) this.hideSmall(q, [numbers], this.tooFew(q, parts, before.get(this.floor)!, bases, width), before.get(this.floor)!, bases, codes, width);
    return { ...numbers, years, from, to };
  }

  /**
   * Which numbers come from too few, for every name on every date, whether or not the chart has room for it. So charts split by the same column hide the same names.
   * The hidden ones on a date have to reach the floor together, or the total minus the rest would give them away. If they don't, the next smallest goes too.
   * Names someone chose and the rest are kept apart, because the other charts add up only the chosen ones.
   */
  private tooFew(q: Question, parts: Totals[], counts: Totals, bases: number[], width: number): Uint8Array {
    const { below } = this.spec.hide!, hidden = new Uint8Array(bases.length * width), side = this.sidesOf(q, width);
    // When another view adds up the dates, each name's hidden dates need company too, and one alone is never enough.
    const acrossDates = this.addsDates(q);
    const count = (cell: number) => counts.sum[bases[Math.floor(cell / width)]! + cell % width]!, hasRows = (cell: number) => { const base = bases[Math.floor(cell / width)]!; return base >= 0 && parts.some(({ marks }) => marks[base + cell % width]); };
    for (let cell = 0; cell < hidden.length; cell++) if (bases[Math.floor(cell / width)]! >= 0 && !(count(cell) >= below) && hasRows(cell)) hidden[cell] = 1;
    /** A missing number can't cover for another one, because the total leaves it out too. */
    const hasNumber = (cell: number) => { const base = bases[Math.floor(cell / width)]!; return base >= 0 && parts.every(({ marks }) => marks[base + cell % width]! & HAS_NUMBER); };
    /** Hides more of these until the hidden ones can't be told apart. */
    const cover = (first: number, step: number, end: number, only?: number) => {
      const isIn = (cell: number) => only === undefined || side[cell % width] === only;
      let behind = 0, some = 0;
      for (let cell = first; cell < end; cell += step) if (hidden[cell] && isIn(cell) && hasNumber(cell)) { behind += count(cell); some++; }
      const isEnough = () => behind >= below && (!acrossDates || some > 1);
      if (!some || isEnough()) return false;
      const rest: number[] = [];
      for (let cell = first; cell < end; cell += step) if (!hidden[cell] && hasNumber(cell) && isIn(cell)) rest.push(cell);
      rest.sort((a, b) => count(a) - count(b) || a - b);
      for (const cell of rest) { hidden[cell] = 1; behind += count(cell); some++; if (isEnough()) break; }
      return rest.length > 0;
    };
    for (let isDone = false; !isDone;) {
      isDone = true;
      for (let at = 0; at < hidden.length; at += width) for (const only of [0, 1]) if (cover(at, 1, at + width, only) && acrossDates) isDone = false;
      if (acrossDates) for (let code = 0; code < width; code++) if (cover(code, width, hidden.length)) isDone = false;
    }
    // A 2 is hidden, but has no number to give away or to cover for another.
    for (let cell = 0; cell < hidden.length; cell++) if (hidden[cell] && !hasNumber(cell)) hidden[cell] = 2;
    return hidden;
  }
  /** For each name, 1 if someone chose it. */
  private sidesOf(q: Question, width: number) { const chosen = q.by && this.chosen.get(q.by); return Uint8Array.from(chosen ? keeps(this.small.coded[q.by!]!, chosen) : new Uint8Array(width), Number); }
  /** Whether another view adds up the dates this one shows, as its own number or as a target or comparison. */
  private addsDates(q: Question) {
    const partsIn = ({ value, also = [] }: Question) => [value, ...also.map(a => a.value)].flatMap(name => partsOf(this.spec, name)!);
    const own = partsIn(q).filter(part => (this.spec.columns[part] as NumberSpec).overTime === "sum");
    return !!q.eachDate && this.questions.some(o => !o.eachDate && partsIn(o).some(part => own.includes(part)));
  }
  /** Takes the hidden numbers out. "All others" goes too when it would tell some hidden names from the rest, or when those in it are too few together. */
  private hideSmall(q: Question, all: Numbers[], hidden: Uint8Array, counts: Totals, bases: number[], codes: number[][], width: number) {
    const { below } = this.spec.hide!, side = this.sidesOf(q, width), others = codes.findIndex(group => group.length > 1), othersOn = (d: number) => codes[others]!.reduce((sum, code) => sum + counts.sum[bases[d]! + code]!, 0);
    const hide = (d: number, k: number) => { for (const { values, status } of all) { const at = d * codes.length + k; values[at] = NaN; status[at] = STATUS.hidden; } };
    const givesAway = (d: number) => [0, 1].some(s => {
      const isOne = (code: number) => side[code] === s && hidden[d * width + code] === 1, inside = codes[others]!.filter(isOne);
      return inside.length > 0 && (inside.reduce((sum, code) => sum + counts.sum[bases[d]! + code]!, 0) < below || codes.some((group, k) => k !== others && isOne(group[0]!)));
    });
    bases.forEach((_, d) => codes.forEach((group, k) => { if (k !== others && hidden[d * width + group[0]!]) hide(d, k); }));
    if (others < 0) return;
    const dates = [...bases.keys()].filter(d => bases[d]! >= 0), gone = dates.filter(givesAway);
    if (gone.length && this.addsDates(q)) for (const d of dates.filter(d => !gone.includes(d)).sort((a, b) => othersOn(a) - othersOn(b))) {
      if (gone.length > 1 && gone.reduce((sum, d) => sum + othersOn(d), 0) >= below) break;
      gone.push(d);
    }
    for (const d of gone) hide(d, others);
  }

  /** The same dates, moved back by whole years until they don't overlap. Null when the data doesn't have them, because part of a period isn't a fair comparison. */
  private spanFor(q: Question): Span | null {
    const { dates } = this.small, parts = partsOf(this.spec, q.value)!, first = Math.min(...parts.map(part => this.firstDate(part, q)));
    let years = 1;
    while (yearsBefore(dates[this.to]!, years) >= dates[first]!) years++;
    const from = yearsBefore(dates[first]!, years), to = yearsBefore(dates[this.to]!, years);
    if (q.eachDate) {
      const places = placesOf(dates, dates.slice(this.from, this.to + 1).map(date => yearsBefore(date, years))), found = places.filter(place => place >= 0);
      // The dates it really has, which may be fewer than were asked for.
      return found.length ? { years, from: dates[found[0]!]!, to: dates[found.at(-1)!]!, places, start: found[0]!, last: found.at(-1)!, first: () => found[0]! } : null;
    }
    const isLast = (part: string) => this.firstDate(part, q) === this.to && this.from < this.to || first === this.to;
    const last = dates.findLastIndex(date => date <= to), start = parts.every(isLast) ? last : dates.findIndex(date => date >= from);
    if (last < start || last < 0 || parts.some(isLast) && placesOf(dates, [to])[0]! < 0 || !parts.every(isLast) && dates[0]! > from) return null;
    return { years, from, to, places: [last], start, last, first: part => isLast(part) ? last : start };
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
    const { starts, numbers, coded } = this.small, lists = new Map<number, { rows: Uint32Array; length: number }>(), made = new Map<string, Totals>();
    let cells = 0;
    const jobs = this.questions.flatMap((q, index) => {
      if (!needed[index]) return [];
      const split = q.by ? coded[q.by] : undefined, width = split?.names.length ?? 1, last = this.end(q), height = q.eachDate ? last - this.from + 1 : 1, size = height * width;
      const span = q.earlier ? this.spanFor(q) : undefined, tall = span ? q.eachDate ? span.last - span.start + 1 : 1 : 0;
      const alone = aloneIn(this.spec, q), partsFor = (values: string[]) => values.flatMap(value => partsOf(this.spec, value)!);
      const real = new Set(partsFor([q.value, ...(q.also ?? []).filter(a => !a.alone).map(a => a.value)]));
      // Projections and their ranges only show on projected dates, so nothing before those is added up.
      const later = this.dates.length, parts = [...new Set([...real, ...(q.ahead ? partsFor([q.ahead]) : []), ...alone, ...(alone.length ? [keyOf(alone)] : []), ...(this.floor ? [this.floor] : [])])];
      if ((cells += (size + tall * width) * parts.length) > MOST_CELLS) fail(`${height} dates by ${width} names is too much to chart. Group some of the names or dates first.`);
      const heeds = this.active & ~(q.by ? this.bits.get(q.by)! : 0), list = lists.get(heeds) ?? { rows: new Uint32Array(this.longest), length: 0 };
      lists.set(heeds, list);
      const kept: Kept = this.totals[index] = { now: new Map(), before: new Map(), span }, own = partsOf(this.spec, q.value)!;
      const job = (part: string, into: Map<string, Totals>, size: number, start: number, first: number, last: number) => {
        const { values, marks } = numbers[part]!, key = JSON.stringify([heeds, q.by, part, !!q.eachDate, size, start, first, last]), same = made.get(key);
        // Views often share a number, such as a target or the count behind it, so it's added up once.
        if (same) { into.set(part, same); return []; }
        const totals = { sum: new Float64Array(size), marks: new Uint8Array(size) };
        into.set(part, totals); made.set(key, totals);
        return [{ list, codes: split?.codes, values, marks, totals, step: q.eachDate ? width : 0, start, first, last, add: marks ? split ? addMarkedSplit : addMarkedAll : split ? addSplit : addAll }];
      };
      // The count behind a number covers the fewest dates that any part of the number does.
      const fewest = (first: (part: string) => number) => Math.max(...own.map(first), ...(this.floor && this.floor !== ROWS ? [first(this.floor)] : []));
      const firstNow = (part: string) => part === this.floor && !own.includes(part) ? fewest(p => this.firstDate(p, q)) : real.has(part) || !q.ahead ? this.firstDate(part, q) : Math.max(this.from, later);
      return [
        ...parts.flatMap(part => job(part, kept.now, size, this.from, firstNow(part), last)),
        ...(span ? [...new Set([...own, ...(this.floor ? [this.floor] : [])])].flatMap(part => job(part, kept.before, tall * width, span.start, own.includes(part) ? span.first(part) : fewest(span.first), span.last)) : []),
      ];
    });
    addUp(starts, this.fails, lists, jobs);
  }

  /** Picks which names to show, and puts them in order. Anything someone chose is shown first. */
  private choose(q: Question, parts: Totals[], names: string[], dates: number, ahead: Totals[], end: number, hidden?: Uint8Array) {
    const all = names.map((_, code) => code);
    if (!q.by) return { items: [{ name: "" }], codes: [all], largerInOthers: false };
    const width = names.length, latest = (dates - 1) * width;
    // Hidden numbers go last, by name, or their order would say which is larger.
    const rank = all.map(code => { const { value } = read(parts, [code], latest); return Number.isNaN(value) || hidden?.[latest + code] ? -Infinity : value; });
    const bySize = (a: number, b: number) => rank[a] === rank[b] ? a - b : rank[b]! - rank[a]!;
    const hasRows = (code: number) => {
      for (let at = code; at < dates * width; at += width) if (parts.some(p => p.marks[at])) return true;
      // Something new can have projections and nothing else yet.
      for (let at = code + dates * width; at < end * width; at += width) if (ahead.some(p => p.marks[at]! & HAS_NUMBER)) return true;
      return false;
    };

    const chosen = this.chosen.get(q.by), isChosen = chosen ? keeps(this.small.coded[q.by]!, chosen) : [];
    const present = all.filter(hasRows).sort((a, b) => Number(isChosen[b] ?? 0) - Number(isChosen[a] ?? 0) || bySize(a, b));
    // "All others" takes one of the places, so it never stands for a single name.
    const places = q.most && present.length > q.most ? q.most - 1 : present.length, shown = present.slice(0, places).sort(bySize), rest = present.slice(places);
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

/** Such as "2025-02-28", a year before "2026-02-28". February 29 becomes 28. */
function yearsBefore(date: string, years: number) {
  const moved = `${String(Number(date.slice(0, 4)) - years).padStart(4, "0")}${date.slice(4)}`;
  return moved.endsWith("-02-29") && new Date(moved).toISOString().slice(0, 10) !== moved ? moved.replace("-29", "-28") : moved;
}
const WEEK = 7 * 864e5;
/** Where each of these dates is. A day that isn't there, such as a weekend, uses the last one in the week before it. Both lists are in order. */
function placesOf(dates: string[], wanted: string[]) {
  let at = -1;
  return wanted.map(date => {
    while (at + 1 < dates.length && dates[at + 1]! <= date) at++;
    return at >= 0 && (dates[at] === date || date.length > 7 && Date.parse(date) - Date.parse(dates[at]!) < WEEK) ? at : -1;
  });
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
  if (spec.hide?.count) numbers.add(spec.hide.count);
  const usable = Object.keys(coded).filter(c => ["category", "groups"].includes(columns[c]!.type));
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
type List = { rows: Uint32Array; length: number };
type Job = { list: List; codes?: Codes; values: Float64Array; marks?: Uint8Array; totals: Totals; step: number; start: number; first: number; last: number; add: Add };
/** Goes through the rows once, one date at a time. It's apart from the code that sets the jobs up, because Chromium sometimes made the two together run at half the speed. */
function addUp(starts: Uint32Array, fails: Uint8Array, lists: Map<number, List>, jobs: Job[]) {
  if (!jobs.length) return;
  const from = Math.min(...jobs.map(j => j.first)), to = Math.max(...jobs.map(j => j.last));
  // Chromium copies a function into this loop when it only ever sees one, and that made eight bar charts take twice as long. So it always sees two.
  jobs.unshift({ ...jobs[0]!, first: -Infinity, last: Infinity, add: addNothing });
  for (let d = from; d <= to; d++) {
    for (const [heeds, list] of lists) list.length = passing(fails, heeds, starts[d]!, starts[d + 1]!, list.rows);
    for (const { list, codes, values, marks, totals, step, start, first, last, add } of jobs)
      if (d >= first && d <= last) add(list.rows, list.length, values, (d - start) * step, totals, codes, marks);
  }
}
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
