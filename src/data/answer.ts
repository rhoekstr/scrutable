// Answers each view's question about the table, with the current filters applied.
import { bridges } from "./bridges.ts";
import { fail, isGiven, list, near, SpecError } from "./error.ts";
import { checkFilter, keeps, type Filter } from "./filter.ts";
import { HAS_GAP, HAS_NUMBER, shrink, type SmallTable } from "./shrink.ts";
import { format } from "./format.ts";
import { smoothField } from "./field.ts";
import { ABOVE, axisFor, BELOW, endsIn, EXTRA, joinSmall, MISSING, placesOn, stepOf, stepsIn, tidySums, type AskedScale, type Axis } from "./shape.ts";
import { dayAt, EACH, endOf, periodOf, startOf, timeOf, type Each, type Increment, type Joined } from "./periods.ts";
import { codesFor, isSecond, type CodedColumn, type Codes, type NumberSpec, type RateSpec, type Table, type TableSpec } from "./table.ts";

/** What a view needs to know. */
export type Question = {
  /** A number column or a rate. */
  value: string;
  /** Split by this category or groups column. */
  by?: string;
  /** Follow it through these columns, from each name in one to each name in the next. In place of `by`. */
  stages?: string[];
  /** For a chart in a card with a row for each name in `by`: count only the row that's open. `key` is the card's own, and a filter on it opens a row. */
  within?: { key: string; by: string };
  /** Split each name in `by` again, by what people answered. */
  answers?: AnswerSpec & { /** The names in `by` that come first, in order. */ rows?: string[] };
  /** Split each name in `by` again, by the names in this column. It needs `grid` too. */
  across?: string;
  /** Ask for every name in `by` with every name in `across`, or without that, with every date. `order` says which names to show across. `each` joins dates together. */
  grid?: { order?: string[] | undefined; each?: Each | undefined; /** Whether each number is shown as a share of all the names in `across`. */ isWhole?: boolean };
  /** Keep showing every name in `by` when some are chosen, so they can be compared with the rest. */
  isCompared?: boolean | undefined;
  /** Other columns whose filters it leaves out, such as the counties when it's about each state. */
  beyond?: string[];
  /** With `stages`: what goes from each phase to the next, for a process that plays. It keeps every phase too. */
  isMoves?: boolean;
  /** Every name in `by`, in the order they show, such as the phases of a process. Without it, the largest is first, and names without rows are left out. */
  order?: string[] | undefined;
  /** One result for each date, instead of one for the whole range. */
  eachDate?: boolean;
  /** Keep this many of the largest, and add the rest up as "Others". */
  most?: number;
  /** When chosen names are further down than that, show this many around them instead, where they are in the list. `most` can make the list longer after them, and `above` before them. `above` is undefined for a list that grew from the top, which keeps that. */
  around?: number | undefined;
  above?: number | undefined;
  /** Other columns or rates to add up the same way, such as a target. With `alone`, one is left out wherever it would mix several rows. With `isDrawn`, it has a line of its own, so its dates count too. */
  also?: { value: string; alone?: boolean; isDrawn?: boolean }[];
  /** Which of these are 0 when no rows match, such as how many arrived. */
  zeros?: string[];
  /** For dates after the day the data describes, use this column in place of `value`. Needs `eachDate`. */
  ahead?: string;
  /** Also answer for the same dates a year earlier, or as many years as it takes not to overlap. */
  earlier?: boolean;
  /** Ask how the value is spread out, a row at a time, instead of what it adds up to. Then each name's number is how many there are. `count` is the column that says how many each row stands for, and without it, that's one. */
  shape?: { count?: string; scale?: AskedScale; /** Add the value up for each name in this column first, among the rows the filters keep. Then each name is one, instead of each row. */ per?: string; /** With `per`, a name is left out when this number adds up to nothing for it. */ only?: string; /** Ask how the value goes together with this one, too. */ along?: { value: string; scale?: AskedScale } };
};

/** The column with people's answers, and what they are. */
export type AnswerSpec = {
  /** A category column with one answer in each row. */
  column: string;
  /** Every answer, from one end to the other, such as "Strongly disagree" to "Strongly agree". With an odd number, the one in the middle is neutral. */
  order: string[];
  /** Answers that aren't on that scale, such as "Not applicable". They're counted apart, and percents leave them out. */
  none?: string[];
};

/** The most columns. More names than this are refused, and more dates are joined into longer ones. Someone who asks for `each` gets up to the second number. Years are never joined, so there can be more of those. */
export const MOST_ACROSS = 13, MOST_ASKED = 2 * MOST_ACROSS;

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
  /** A rate of zero over zero, such as an average time when nothing has finished yet. */
  nothing: 7,
} as const;

/** One name, or everything that didn't fit, with how many names that is. */
export type Item = InTree & ({ name: string; /** The groups in it, when the column is a groups column. */ groups?: string[]; /** Which name it is in its column, for a pair of places. */ code?: number } | { others: number });
/** What bars that follow a map know about a place: for a larger one that the rest of the list is in, its own column, whether its bar is cut short, and whether nobody chose it, because another filter left it alone, and for a smaller one, its name without the larger one's. */
type InTree = { over?: string; isCut?: boolean; isHeld?: boolean; short?: string };
export const isOthers = (item: Item): item is Item & { others: number } => "others" in item;

export type Answer = {
  /** With `eachDate`, one for each row of numbers. Without it, only the last date, so use `covers` to say what a number includes. */
  dates: string[];
  /** Largest first, by the latest number. Names without one come after, and "Others" is last. */
  items: Item[];
  /** One number for each date and item, a date at a time. NaN when there isn't one. */
  values: Float64Array;
  status: Uint8Array;
  /** The last day or month behind it, when `dates` are longer than that. */
  until?: string;
  /** Which of `dates` have only some of their days or months, and which those are. Only for numbers that add up. */
  cut?: { name: string; from: string; to: string }[];
  /** The dates each column behind the value covers. A rate has two. */
  covers: { column: string; from: string; to: string }[];
  /** True when "Others" includes a name with a larger number than any shown, which can happen while the play button shows one date. When the table hides small counts, it's always true with "Others", because a hidden number could be the largest. Being true only then would say so. */
  largerInOthers: boolean;
  /** One for each of the question's `also`, laid out like `values`. */
  also: Numbers[];
  /** The place of the first projected date in `dates`. Without any, it's how many dates there are. */
  projected: number;
  /** The same dates earlier, laid out like `values`. Null when the data doesn't go back that far. */
  earlier?: Earlier | null;
  /** How the value is spread out, for a question about its shape. */
  spread?: Spread;
  /** How two values go together, for a question that has both. */
  field?: Field;
  /** What goes from each name to the next, for a question with stages. */
  flow?: Flow;
  /** How many of each name gave each answer, for a question with answers. */
  survey?: Survey;
  /** A number for each name with each column, for a question that has a grid. */
  grid?: Grid;
  /** Only while one date shows at a time, so a scale can stay the same from date to date. */
  extent?: Extent;
  /** How many larger names come before the first that shows, when it shows the ones around a chosen name. They're in "Others" too. */
  before?: number;
  /** What to say under its chart, when something about it isn't to scale. */
  caveat?: string;
  /** What else its chart asked, such as how many went from each phase of a process to the next. */
  more?: Answer[];
  /** How many more names there are, when a chart opened from a small one shows only some of them. */
  leftOut?: number;
};
/** The lowest and highest that a number, or anything it's compared with, gets on any one date. `apart` is the most there is between them on the same date. */
export type Extent = { low: number; high: number; /** The highest of the number itself, and then of each one in `also`. */ highs: number[]; /** The same, for the lowest. */ lows: number[]; /** For a process: every phase that something left, with where it went. */ ways?: Map<string, [from: string, to: string]>; apart: number; /** Every status that a date without a number has. A chart says those in words, and they need room too. */ gaps: Set<number>; /** With `each`, the same for the numbers in `also`. */ gapsBeside?: Set<number>; /** The lowest and highest without "Others". */ named?: [low: number, high: number]; /** The same for each name, when a chart shows all of them. */ each?: Map<string, Extent> };
/** The start of a column's name for the most that a running number is on any date showing. */
export const MOST = "\0most ";
const noExtent = (): Extent => ({ low: Infinity, high: -Infinity, highs: [], lows: [], apart: 0, gaps: new Set() });
/** Numbers for each answer, a name at a time. The first `many` answers are on the scale, and the rest are apart from it. `answered` adds up the ones on it, for percents. */
export type Survey = Numbers & { names: string[]; many: number; answered: Float64Array; /** When a filter leaves some answers out: where each one that's left is on the whole scale, and how long that is. */ among?: { places: number[]; many: number } };
/** Numbers for each column, a name at a time. */
export type Grid = Numbers & { columns: GridColumn[]; /** What each column of dates is. */ each?: Each; /** How many names have no column, of those a filter keeps. */ leftOut: number; /** With `across` and small counts hidden, whether the data has any number below zero. The filters don't change it, or it would say which hidden ones are. */ isSigned?: boolean };
/** A column of dates says which ones it has, and `isPart` when some of them aren't showing or aren't there yet. */
export type GridColumn = { name: string; from?: string; to?: string; isPart?: boolean };
export type Flow = { /** For a process, with small counts hidden: the least that shows. */ below?: number;
  /** The names in each column, with one number for each. */
  stages: (Numbers & { column: string; items: Item[] })[];
  /** Every pair that any rows have. `stage` is where it starts, and `from` and `to` are places in that stage's items and the next one's. */
  links: Link[];
};
export type Link = { stage: number; from: number; to: number; value: number; status: number };
export type Spread = {
  axis: Axis;
  /** How many are in each step of the scale, a name at a time. Below and above are for what's off it. */
  steps: Float64Array; below: number[]; above: number[];
  /** Each name's lowest number below the scale, and its highest above it. Infinite without any. */
  lowest: number[]; highest: number[];
  /** Where each range starts, and the end of the last one. Without small counts to hide, there's one for each on the axis. */
  starts: number[];
  /** Whether the first and last ranges include what's off the scale. They do when small counts are hidden. */
  isOpen: [below: boolean, above: boolean];
  /** True when small counts are hidden. Then each range is spread out evenly, and nothing says where in it they are. */
  isEven: boolean;
  /** Whether some have no number. */
  hasMissing: boolean;
  /** How many units have no total, when each one is added up first. */
  missing?: number;
};
export type Field = {
  x: Axis; y: Axis;
  /** How many of each name are in each cell, in the same order as `shares`. With small counts hidden, they're spread evenly over their block. */
  cells: Float64Array;
  /** Each name's share of its total in each cell, smoothed. A name at a time, then a column at a time. */
  shares: Float64Array;
  /** For each name, how thick its crowd is at the edge. Where it's thinner, rows are on their own. */
  edges: Float64Array;
  /** Where each range of x starts, and the end of the last one, in steps. For each name and range, `counts` says how many, and `middles` has the ends of its middle half with its middle between them, in steps of y. With `isEven`, it's the ends of the range its middle is in. */
  starts: number[]; counts: Float64Array; middles: Float64Array;
  /** The ones farthest from the rest, a name at a time and the farthest first. Never with small counts hidden. */
  far: { k: number; x: number; y: number; count: number }[];
  /** How many are off either scale, for each name. */
  off: number[];
  isOpen: [below: boolean, above: boolean]; isEven: boolean; hasMissing: boolean;
};
export type Numbers = { values: Float64Array; status: Uint8Array };
export type Earlier = Numbers & { years: number; from: string; to: string; /** What the newest joined date is compared with. */ newest?: { from: string; to: string } | undefined };

/** Totals for each date and name. Marks say whether numbers, gaps or both went in, and 0 means no rows did. */
type Totals = { sum: Float64Array; marks: Uint8Array; /** With small counts hidden, how many are behind the sum, without the rows where the number is missing. Only for a number that's missing somewhere. */ few?: Totals };
const noTotals = (size: number): Totals => ({ sum: new Float64Array(size), marks: new Uint8Array(size) });
type Cell = { value: number; status: number };
/** A number that comes from too few. */
const GONE: Cell = { value: NaN, status: STATUS.hidden };
const numbersOf = (cells: Cell[]): Numbers => ({ values: Float64Array.from(cells, c => c.value), status: Uint8Array.from(cells, c => c.status) });
/** The numbers at these places, in this order. -1 is for none. */
export const numbersAt = <N extends Numbers>(all: N, places: number[]): N => ({ ...all, values: Float64Array.from(places, at => at < 0 ? NaN : all.values[at]!), status: Uint8Array.from(places, at => at < 0 ? STATUS.noRows : all.status[at]!) });
/** Which dates to add up for the earlier answer. */
type Span = { years: number; from: string; to: string; newest?: Earlier["newest"]; start: number; last: number; first(part: string): number; /** For each date showing, the place of the one it's compared with, or -1. For joined dates, it's the place in `joins`. */ places: number[]; /** What each joined date is compared with, as the places of the first and last date. */ joins?: (Dates | undefined)[] };
/** One question's totals, for its own dates and the earlier ones. */
type Kept = { now: Map<string, Totals>; span?: Span | null; before: Map<string, Totals>; /** For stages, each pair of columns has its own. `every` is the same without the filters on those columns, and only there when small counts are hidden and one is on. */ pairs?: Map<string, Totals>[]; every?: Map<string, Totals>[] | undefined };
/** The name of a count of the rows sent. */
const ROWS = "\0";
/** The count behind joined dates, when it isn't the same as the number people see. */
const COUNTED = "\0counted";
/** Every row's place on a question's scale. The codes put the name and the place in one number, and each name has `many` places. The last one is for what has no number. With two scales, `across` is the second one. */
type Placed = { axis: Axis; across?: Axis; codes: Codes; many: number; width: number; /** For a question that adds up each unit first, the rows it adds up, and for each name, the ends of what's off its scale. */ units?: Units; lowest?: Float64Array; highest?: Float64Array; /** Whether its scale is logarithmic, once there have been numbers to decide it. */ isLog?: boolean };
/** The rows that a question adds up for each unit, such as an application, a date at a time. They're apart from the rest of the table, or one row for each unit would keep the others from being added up. `rows` has the table's row that each went into, which says what filters it fails. `held` says how much is in each, and `isThere` which dates have any number. */
type Loose = { starts: Uint32Array; rows: Uint32Array; codes: Codes; values: Float64Array; marks?: Uint8Array | undefined; held?: Float64Array | undefined; isThere: Uint8Array };
/** Which unit each of those is part of, such as an application, or an application in one team. `to` has the code of the name each one is split by. */
type Units = { loose: Loose; codes: Codes; width: number; to?: Codes };
/** What's behind an answer about shape, before small ranges are joined. */
type Sorted = Pick<Answer, "items" | "values" | "status" | "largerInOthers"> & { codes: number[][]; /** Names that aren't shown, with the chosen ones apart. */ rest: number[][] };

/** How finely a crowd is drawn, and the most of each name that show as dots. */
const ACROSS = 96, UP = 64;
export const MOST_FAR = 40;
/** Less than anyone, and more than nothing. */
const NOBODY = 1e-6;
/** Past this, a dashboard would need gigabytes. No charts anyone can read come close. */
const MOST_CELLS = 20_000_000;
/** Dates by names. Past this, finding a scale that fits every date could freeze the page for seconds, so each date has its own. */
const MOST_STEPS = 2_000_000;

export class Answers {
  readonly small: SmallTable;
  /** The dates people can choose, joined when the dashboard asks for that. Projected ones aren't in it. */
  readonly dates: string[];
  /** How many of the table's own dates aren't projected. */
  private real: number;
  /** Which of the table's dates are in each of `dates`, and then in each projected one. */
  private periods: Period[];
  /** Which of `periods` each of the table's dates is in. */
  private at: number[];
  private each: Joined | undefined;
  private spec: TableSpec;
  private questions: Question[];
  private bits = new Map<string, number>();
  /** The bits of the cards with a row for each name. Only the charts in a card heed its own. */
  private rowBits = 0;
  /** For each row, one bit for every filter it fails. */
  private fails: Fails;
  /** One bit for every filter that's on. */
  private active = 0;
  private chosen = new Map<string, Set<string>>();
  /** Each question's totals, by column. They're kept because a filter on what a chart's shares are of can't change them. During a moment, they're for that date only. */
  private totals: Kept[] = [];
  private from = 0;
  private to: number;
  /** The most rows on any date. */
  private longest: number;
  /** The scale for each question about shape. */
  private placed: (Placed | undefined)[];
  private sorted: (Sorted | undefined)[] = [];
  /** For each question with stages, every row's place in each pair of columns next to each other. */
  private pairs: (Pair[] | undefined)[];
  /** Where the ranges of each scale start, when small counts are hidden. Every chart of the same number has the same ones, or comparing two would show what's between them. */
  private joined = new Map<string, number[]>();
  /** The one date that charts show when they aren't over time, as a place in `dates`. */
  private moment: number | undefined;
  /** The names each question showed for all of its dates. They stay the same from date to date, so people can follow them. */
  private picked = new Map<string, Picked>();
  /** Whether each number column has any below zero, looked up once. */
  private signed: Record<string, boolean> = Object.create(null);
  /** For each number that counts something once: its column from `repeatsIn`, and for each split, the row before each that's the same one in the same place. */
  private once = new Map<string, { same: CodedColumn; before: Map<Codes | undefined, Int32Array> }>();
  private isStepping = false;
  /** The first date showing, also while people go from date to date. */
  private since = 0;
  /** While looking for the scale that fits every date: what everything since the start had added up to so far. Each date only adds its own rows, or the time would grow with the square of the dates. */
  /** The name of the count behind each number that's missing somewhere. */
  private few = new Map<string, string>();
  /** Puts those counts with their numbers. */
  private withFew(all: Map<string, Totals>) { for (const [part, key] of this.few) { const totals = all.get(part), few = all.get(key); if (totals && few) totals.few = few; } return all; }
  private sofar: Map<string, Totals & { last: number; now?: Float64Array }> | undefined;
  private extents: (Extent | undefined)[] | undefined;

  /** `filters` names the columns people can filter by, besides those the views split by. */
  constructor(table: Table, questions: Question[], filters: string[] = [], each?: Joined) {
    this.each = each;
    this.spec = table.spec;
    this.questions = questions = questions.map(q => ({ ...q })); // How many names one shows can change.
    const { categories, added } = columnsFor(table, questions, filters), once = added.filter(part => onceOf(this.spec, part));
    categories.forEach((name, i) => this.bits.set(name, 1 << i));
    // Counts the rows behind numbers that can't be added up. A row with a projection and no range counts too, or one row's range would pass for the total's.
    const counts: Table["numbers"] = {};
    for (const names of questions.map(q => aloneIn(this.spec, q))) if (names.length && !counts[keyOf(names)]) {
      const count = counts[keyOf(names)] = new Float32Array(table.rows);
      for (const name of names) { const column = table.numbers[name]!; for (let r = 0; r < count.length; r++) if (!Number.isNaN(column[r]!)) count[r] = 1; }
    }
    // A row where the number is missing isn't behind it. Otherwise one person's pay could show because 19 others, with no pay in the data, are in the same team.
    if (this.floor) {
      const behind = this.floor === ROWS ? undefined : table.numbers[this.floor]!, columns = { ...this.spec.columns };
      for (const part of added) {
        const own = table.numbers[part]!; if (part === this.floor || part.startsWith("\0most") || this.isRunning(part) || once.includes(part) || !Array.prototype.some.call(own, Number.isNaN)) continue;
        const key = `\0few ${part}`, count = counts[key] = new Float64Array(table.rows);
        for (let r = 0; r < count.length; r++) if (!Number.isNaN(own[r]!)) count[r] = behind ? behind[r]! || 0 : 1;
        columns[key] = { ...columns[part] as NumberSpec }; this.few.set(part, key);
      }
      if (this.few.size) this.spec = { ...this.spec, columns };
    }
    if (this.floor === ROWS || questions.some(q => q.shape && !q.shape.per && !q.shape.count)) counts[ROWS] = new Float32Array(table.rows).fill(1);
    for (const { shape } of questions) if (shape?.count) for (const n of table.numbers[shape.count]!) if (n < 0) fail(`"${shape.count}" says how many each row stands for, and one is below zero.`);
    // Rows merge only when they're in the same place on every scale, so a place is one more thing they have to share.
    const made = new Map<string, Omit<Placed, "codes" | "width">>(), coded = { ...table.coded }, exact: Record<string, ArrayLike<number>> = {}, off: Record<string, Uint32Array> = {};
    for (const part of once) coded[part] = repeatsIn(onceOf(this.spec, part)!.map(name => table.coded[name]!), counts[part] = new Float32Array(table.numbers[part]!));
    for (const q of questions) if (q.shape && !q.shape.per && !made.has(scaleKey(q))) {
      const { along } = q.shape, key = scaleKey(q), read = (value: string, scale?: AskedScale, fine?: number) => {
        const values = eachRow(table, value), axis = axisFor(values, format(specOf(this.spec, value).format), scale, fine, along && !this.floor ? 1 : undefined);
        return { values, axis };
      };
      const y = read(q.value, q.shape.scale, along && UP), x = along && read(along.value, along.scale, ACROSS);
      let places: Codes = placesOn(y.axis, y.values), many = stepsIn(y.axis) + EXTRA;
      if (x) {
        // Hiding small counts works on whole ranges, so finer steps would only take longer.
        const [ys, xs] = [y, x].map(({ values, axis }) => { const all = this.floor ? { ...axis, parts: axis.parts.map(() => 1) } : axis; return { places: all === axis && axis === y.axis ? places : placesOn(all, values), steps: stepsIn(all) }; }) as [{ places: Codes; steps: number }, { places: Codes; steps: number }];
        many = xs.steps * ys.steps + 2;
        const both = codesFor(many, table.rows), hold = (place: number, steps: number) => place < steps ? place : place === steps + MISSING ? NaN : !this.floor ? -1 : place === steps + BELOW ? 0 : steps - 1;
        for (let r = 0; r < both.length; r++) { const a = hold(xs.places[r]!, xs.steps), b = hold(ys.places[r]!, ys.steps); both[r] = a !== a || b !== b ? many - 1 : a < 0 || b < 0 ? many - 2 : a * ys.steps + b; }
        places = both;
        if (!this.floor) { exact[q.value] = y.values; exact[along!.value] = x.values; }
      }
      made.set(key, { axis: y.axis, across: x?.axis, many }); coded[key] = { codes: places, names: Array.from({ length: many }, () => "") };
    }
    // With small counts hidden, nothing says what's off a scale. The rest needs each row on its own, before any merge, because one that counts for nobody can't be the farthest.
    if (!this.floor) for (const q of questions) if (q.shape && !q.shape.per && !q.shape.along && !off[offKey(q)] && made.get(scaleKey(q))!.axis.isCut.some(Boolean)) {
      const { codes } = coded[scaleKey(q)]!, steps = stepsIn(made.get(scaleKey(q))!.axis), weights = counts[weightOf(q)] ?? table.numbers[weightOf(q)]!, isOff = (r: number) => codes[r]! >= steps && codes[r] !== steps + MISSING && weights[r]! > 0;
      let n = 0;
      for (let r = 0; r < codes.length; r++) if (isOff(r)) n++;
      const rows = off[offKey(q)] = new Uint32Array(n);
      for (let r = 0, i = 0; r < codes.length; r++) if (isOff(r)) rows[i++] = r;
    }
    const loose = new Map<string, Loose>();
    for (const q of questions) if (q.shape?.per && !loose.has(looseKey(q))) { const rows = looseIn(table, q); loose.set(looseKey(q), rows); off[looseKey(q)] = rows.rows; }
    this.small = shrink({ ...table, coded, numbers: { ...table.numbers, ...counts } }, [...categories, ...made.keys(), ...once], [...new Set([...added, ...Object.keys(counts)])], exact, off);
    for (const q of questions) if (q.shape && !q.shape.per && off[offKey(q)]) { const values = eachRow(table, q.value); this.off.set(offKey(q), { rows: this.small.watched[offKey(q)]!, values: Float64Array.from(off[offKey(q)]!, r => values[r]!) }); }
    for (const [key, rows] of loose) rows.rows = this.small.watched[key]!;
    const units = new Map<string, Units>();
    this.placed = questions.map(q => {
      if (!q.shape) return;
      if (q.shape.per) {
        const { per } = q.shape, own = loose.get(looseKey(q))!, key = looseKey(q) + keyOf([q.by ?? ""]), { names } = table.coded[per]!, split = q.by ? this.small.coded[q.by]! : undefined, codes = codesFor(split?.names.length ?? 0, split ? own.rows.length : 0);
        for (let r = 0; r < codes.length; r++) codes[r] = split!.codes[own.rows[r]!]!;
        if (!units.has(key)) units.set(key, { loose: own, ...(split ? pairsOf([{ codes: own.codes, names }, { codes, names: split.names }], [per, q.by!], codes.length) : { codes: own.codes, width: names.length }) });
        return { units: units.get(key)!, many: 0, width: 0, codes: own.codes, axis: axisFor([], format(specOf(this.spec, q.value).format)) }; // Its scale is made when it's counted.
      }
      const own = made.get(scaleKey(q))!, { many } = own, places = this.small.coded[scaleKey(q)]!.codes, split = q.by ? this.small.coded[q.by] : undefined, width = many * (split?.names.length ?? 1);
      const codes = split ? codesFor(width, places.length) : places;
      if (split) for (let r = 0; r < codes.length; r++) codes[r] = split.codes[r]! * many + places[r]!;
      return { ...own, codes, width };
    });
    const same = new Map<string, Pair>();
    // Hiding tries every set of names that show, and there are twice as many sets with each name.
    if (this.floor) for (const { stages, most, isMoves } of questions) if (stages && isMoves && stages.some(column => coded[column]!.names.length > 8)) fail("With small counts hidden, a process that plays can have at most 8 phases, counting the ones that end it. Join some of them, or leave out to and moves."); else if (stages && !isMoves && !(most! <= 8)) fail("With small counts hidden, a chart with stages can show at most 8 names in each.");
    this.pairs = questions.map(q => stagesOf(q)?.slice(1).map((to, i) => {
      const stages = stagesOf(q)!, key = keyOf([stages[i]!, to]), found = same.get(key);
      if (found) return found;
      const pair = pairsOf([this.small.coded[stages[i]!]!, this.small.coded[to]!], [stages[i]!, to], this.small.rows); same.set(key, pair);
      return pair;
    }));
    for (const part of once) this.once.set(part, { same: this.small.coded[part]!, before: new Map() });
    for (const key of [...made.keys(), ...once]) delete this.small.coded[key]; // The questions have these places now, and nobody can filter by them.
    const { dates } = this.small, isPast = (date: string) => date.slice(0, table.spec.asOf.length) <= table.spec.asOf;
    // A later date counts when it has a real number. With projections, only their own views can say so, because a plan often runs past the data.
    const ahead = questions.filter(q => q.ahead), last = dates.findLastIndex((date, d) => isPast(date) || questions.some((q, i) => (!ahead.length || q.ahead) && this.hasNumber(q, i, d)));
    this.real = last < 0 && !ahead.length ? dates.length : last + 1;
    if (!this.real) fail(`Every date is after ${table.spec.asOf}, the day the data describes, so there's nothing but projections. Check asOf.`);
    for (const { within } of questions) if (within && !this.bits.has(within.key)) {
      if (this.bits.size > 30) fail("One dashboard has room for 31 filters, counting one for each Expanding Card with a row for each name. Use fewer of those.");
      const bit = 1 << this.bits.size;
      this.bits.set(within.key, bit); this.rowBits |= bit; this.small.coded[within.key] = this.small.coded[within.by]!;
    }
    this.fails = new (this.bits.size > 8 ? Uint32Array : Uint8Array)(this.small.rows);
    this.to = this.real - 1;
    // Projections start after the last real one, even when that isn't over.
    const now = periodsIn(dates, 0, this.real, each);
    this.dates = now.map(p => p.name); this.periods = [...now, ...periodsIn(dates, this.real, dates.length, each).filter(p => p.name !== now.at(-1)!.name)];
    let p = 0;
    this.at = dates.map((_, d) => this.periods[p + 1]?.first === d ? ++p : p); // One that's left out above is in the period before it.
    this.longest = this.small.dates.reduce((most, _, d) => Math.max(most, this.small.starts[d + 1]! - this.small.starts[d]!), 0);
  }

  /** The column that says how many are behind a number, when the table hides small counts. */
  private get floor() { const { hide } = this.spec; return hide ? hide.count ?? ROWS : undefined; }

  all(): Answer[] { this.count(this.questions.map(() => true)); this.joinRanges(); return this.questions.map((q, i) => this.answer(q, i)); }

  /** Changes any number of filters, then counts once. A view whose answer can't have changed gets null. */
  filter(...filters: Filter[]): (Answer | null)[] {
    const checked = filters.map(f => checkFilter(f, { dates: this.dates, coded: this.small.coded })); // All of them, before changing anything.
    const changed = new Set<string>(), resized = new Set<number>(), wasMoment = this.moment !== undefined;
    for (const f of checked) {
      if (f.kind === "moment") { this.moment = f.at === undefined ? undefined : this.dates.indexOf(f.at); continue; }
      if (f.kind === "most") { Object.assign(this.questions[f.question]!, { most: f.most, above: f.above }); resized.add(f.question); continue; }
      if (f.kind === "keep") { this.mark(f.column, f.names); changed.add(f.column); continue; }
      this.from = this.periods[this.dates.indexOf(f.from)]!.first; this.to = this.periods[this.dates.indexOf(f.to)]!.last;
      changed.add("");
    }
    if (!this.shown(this.from, this.to).includes(this.periods[this.moment!]!)) this.moment = undefined;
    const answers = changed.size || resized.size || wasMoment && this.moment === undefined ? this.answerAll(changed, wasMoment, resized) : this.questions.map(() => null);
    if (this.moment === undefined) return answers;
    const now = this.answerMoment(this.moment);
    return answers.map((answer, i) => now[i] ?? answer);
  }

  /** `wasMoment` says that charts were showing one date, so what they kept is only for that one. The ones in `resized` show more names or fewer, and aren't counted again for that. */
  private answerAll(changed: Set<string>, wasMoment: boolean, resized: Set<number>): (Answer | null)[] {
    this.extents = undefined;
    /** Another card's open row changes nothing for it. */
    const heard = this.questions.map(({ within }) => [...changed].filter(column => !(this.rowBits & this.bits.get(column)!) || column === within?.key));
    const isStale = this.questions.map((q, i) => wasMoment && !q.eachDate || heard[i]!.some(column => column !== wholeOf(q) && !q.beyond?.includes(column)));
    this.count(isStale.map((stale, i) => stale || !this.totals[i]));
    this.joinRanges();
    // A filter on a column like that changes which names a chart shows, but not what it counted.
    // With small counts hidden, charts of the same number share their ranges, and a row can change those for all of them.
    return this.questions.map((q, i) => isStale[i] || heard[i]!.length || resized.has(i) || this.floor && q.shape ? this.answer(q, i) : null);
  }

  /** What each chart that isn't over time shows for one date. Only that date's rows are counted, so it's quick. */
  private answerMoment(moment: number) {
    const { from, to } = this, dates = this.shown(from, to), only = ({ first, last }: Period, isAsked: (q: Question) => boolean) => {
      this.from = first; this.to = last;
      this.count(this.questions.map(isAsked));
    };
    this.isStepping = true; this.since = from;
    try {
      const isPlain = (q: Question) => !q.eachDate && !q.shape && (!stagesOf(q) || !!q.isMoves);
      if (!this.extents) {
        this.addEarly();
        const isAsked = this.questions.reduce((sum, q, i) => sum + (isPlain(q) ? q.isMoves ? this.pairs[i]![0]!.width : q.by ? this.small.coded[q.by]!.names.length : 1 : 0), 0) * dates.length <= MOST_STEPS;
        const found = this.questions.map((q): Extent | undefined => isAsked && isPlain(q) ? { ...noExtent(), ...(q.by && !q.most && { each: new Map() }) } : undefined);
        this.sofar = new Map();
        if (isAsked) for (const date of dates) {
          only(date, isPlain);
          this.questions.forEach((q, i) => { if (found[i]) widen(found[i], this.answer(q, i)); });
        }
        this.sofar = undefined;
        this.extents = found.map(e => e && e.low <= e.high ? e : undefined);
      }
      only(this.periods[moment]!, q => !q.eachDate);
      this.joinRanges();
      return this.questions.map((q, i) => q.eachDate ? null : { ...this.answer(q, i), ...(this.extents![i] && { extent: this.extents![i] }) });
    } finally { this.from = from; this.to = to; this.isStepping = false; this.sofar = undefined; }
  }

  /** A number at one moment shows only names that are there on the last date. Going through the dates, others can turn up, such as a team that closed. */
  private addEarly() {
    const { starts } = this.small, first = starts[this.from]!, end = starts[this.to + 1]!;
    this.questions.forEach((q, index) => {
      // A sum over the dates has every name already.
      if (q.eachDate || !q.shape && partsOf(this.spec, q.value)!.every(part => this.showsFrom(part, q) === this.from)) return;
      const heeds = this.heeds(q), { fails } = this;
      // Every answer shows on every date.
      (q.stages ?? columnsOf(q).slice(0, 1)).forEach((column, stage) => {
        const key = q.stages ? `${index} ${stage}` : `${index}`, { items, codes } = this.picked.get(key)!, { codes: rows, names } = this.small.coded[column]!, heedsOwn = heeds | this.active & this.bits.get(column)!, isAbsent = new Uint8Array(names.length).fill(1), early: number[] = [];
        for (const code of codes.flat()) isAbsent[code] = 0;
        // Most have every name already, and then there's nothing to look for.
        for (let r = first, left = isAbsent.reduce((sum, n) => sum + n, 0); left && r < end; r++) { const code = rows[r]!; if (isAbsent[code] && !(fails[r]! & heedsOwn)) { isAbsent[code] = 0; left--; early.push(code); } }
        if (!early.length) return;
        early.sort((a, b) => a - b);
        const hasOthers = items.length > 0 && isOthers(items.at(-1)!), most = q.most ?? Infinity, shown = hasOthers ? codes.slice(0, -1) : codes, together = [...shown, ...early.map(code => [code])];
        const places = hasOthers ? shown.length : together.length > most ? most - 1 : together.length;
        this.picked.set(key, this.named(column, together.slice(0, places).flat(), [...together.slice(places).flat(), ...(hasOthers ? codes.at(-1)! : [])]));
      });
    });
  }
  /** Names to show, each on its own, and the rest together. */
  private named(column: string, shown: number[], rest: number[]): Picked {
    const { names, members, isFlow } = this.small.coded[column]!;
    return { items: [...shown.map((code): Item => ({ name: names[code]!, ...(members && { groups: members[code]! }), ...(isFlow && { code }) })), ...(rest.length ? [{ others: rest.length }] : [])], codes: [...shown.map(code => [code]), ...(rest.length ? [rest] : [])] };
  }

  private mark(column: string, names: string[]) {
    const bit = this.bits.get(column)!, data = this.small.coded[column]!, wanted = new Set(names);
    // The old marks can stay, because nothing reads the bit of a filter that's off.
    if (!wanted.size) { this.chosen.delete(column); this.active &= ~bit; return; }
    this.chosen.set(column, wanted); this.active |= bit;
    const failing = Uint32Array.from(keeps(data, wanted), kept => kept ? 0 : bit);
    const { codes } = data, { fails } = this, others = ~bit;
    for (let i = 0; i < codes.length; i++) fails[i] = fails[i]! & others | failing[codes[i]!]!;
  }

  private answer(q: Question, index: number): Answer {
    if (q.shape) return this.answerShape(q, index);
    if (q.stages) return this.answerFlow(q, q.stages, index);
    if (q.answers) return this.answerSurvey(q, q.answers, index);
    if (q.grid) return this.answerGrid(q, q.grid, index);
    const names = q.by ? this.small.coded[q.by]!.names : [""];
    let { now: totals } = this.totals[index]!;
    const { span, before } = this.totals[index]!, partsFor = (value: string) => partsOf(this.spec, value)!.map(part => totals.get(part)!);
    const parts = partsFor(q.value), shown = this.shown(this.from, this.end(q)), dates = q.eachDate ? shown.map(p => p.name) : [this.periodAt(this.to).name];
    const projected = q.ahead ? Math.min(this.shown(this.from, this.to).length, dates.length) : dates.length;
    const numbers = [parts, ...(q.also ?? []).filter(a => !a.alone).flatMap(({ value }) => {
      // A rate beside an amount it's made from gives away its other part, so that has to be safe by itself too.
      const own = partsFor(value);
      const sent = this.sentIn(value), other = own.filter((_, i) => sent[i] !== q.value);
      // A rate can leave out rows that the part's own total has, so that total counts too.
      return parts.length === 1 && own.length === 2 && other.length === 1 ? [own, other, ...sent.filter((name, i) => name !== q.value && partsOf(this.spec, value)![i] !== name).map(name => [totals.get(name)!])] : [own];
    })], hidden = this.floor ? this.tooFew(q, numbers, this.countsIn(totals), dates.map((_, d) => d < projected ? d * names.length : -1), names.length) : undefined;
    // What's expected of a hidden number would say about how large it is.
    if (hidden) for (let d = projected; d < dates.length; d++) hidden.copyWithin(d * names.length, (projected - 1) * names.length, projected * names.length);
    const { items, codes, largerInOthers, before: skipped } = this.choose(q, parts, names, projected, q.ahead ? partsFor(q.ahead) : [], dates.length, hidden, `${index}`);
    totals = this.onceInOthers(q, totals, codes, q.eachDate ? shown : [{ first: this.from, last: this.to }]);

    const readAll = (parts: Totals[], start = 0, into: Numbers = { values: new Float64Array(dates.length * items.length), status: new Uint8Array(dates.length * items.length) }) => {
      for (let d = start, at = start * items.length; d < dates.length; d++) for (const group of codes) {
        const cell = read(parts, group, d * names.length);
        into.values[at] = cell.value; into.status[at++] = cell.status;
      }
      return into;
    };
    const alone = aloneIn(this.spec, q), rows = alone.length ? readAll([totals.get(keyOf(alone))!]).values : [];
    const { values, status } = readAll(partsFor(q.value)), also = (q.also ?? []).map(({ value, alone }) => {
      const numbers = readAll(partsFor(value));
      if (alone) rows.forEach((count, at) => { if (count > 1) { numbers.values[at] = NaN; numbers.status[at] = STATUS.mixed; } });
      return numbers;
    });
    if (q.ahead) readAll(partsFor(q.ahead), projected, { values, status });
    const all = [{ values, status }, ...also];
    // While one date shows, nobody may have been there yet, and that's zero of them.
    if (q.zeros || this.isStepping) [q.value, ...(q.also ?? []).map(a => a.value)].forEach((name, i) => { if (q.zeros?.includes(name) || this.isStepping && this.isRunning(name)) all[i]!.status.forEach((s, at) => { if (s === STATUS.noRows) { all[i]!.values[at] = 0; all[i]!.status[at] = STATUS.known; } }); });
    if (hidden) this.hideSmall(q, all, hidden, this.countsIn(totals), dates.map((_, d) => Math.min(d, projected - 1) * names.length), codes, names.length, numbers);
    const cut = this.each && q.eachDate && partsOf(this.spec, q.value)!.some(part => !this.isLast(part)) ? shown.slice(0, projected).flatMap(p => { const cut = this.cutOf(p); return cut ? { name: cut.name, from: cut.from, to: cut.to } : []; }) : [];
    return { dates, items, values, status, covers: this.coversOf(q), largerInOthers, ...(skipped && { before: skipped }), also, projected, ...(this.each && { until: this.small.dates[this.to]! }), ...(cut.length && { cut }), ...(q.earlier && { earlier: span ? this.readEarlier(q, span, before, codes, names.length) : null }) };
  }

  /** Each name's total in one stage, from the pair it's in. */
  private collapse(index: number, stage: number, part: string) {
    const pairs = this.pairs[index]!, pair = Math.min(stage, pairs.length - 1), codes = pairs[pair]![pair === stage ? "from" : "to"];
    const q = this.questions[index]!, { names, codes: own } = this.small.coded[stagesOf(q)![stage]!]!, kept = this.totals[index]!;
    // One that's in two pairs still counts once.
    if (this.once.has(part)) return this.countOnce(part, own, names.length, [{ first: this.from, last: this.to }], kept.pairs === kept.every ? this.without(q, stagesOf(q)!) : this.heeds(q));
    return regroup(kept.pairs![pair]!.get(part)!, names.length, at => codes[at]!);
  }
  private answerFlow(q: Question, stages: string[], index: number): Answer {
    const floor = this.floorOf(q), kept = this.totals[index]!;
    // A row where nothing moved, such as an arrival, isn't a small number of moves.
    if (floor && q.isMoves) kept.pairs = kept.pairs!.map(all => new Map(Array.from(all, ([part, { sum, marks }]) => [part, { sum, marks: marks.map((mark, at) => sum[at] ? mark : mark & HAS_GAP) }])));
    const { pairs } = kept, { value } = q, coded = stages.map(column => this.small.coded[column]!), collapse = (stage: number, part: string) => this.collapse(index, stage, part);
    let largerInOthers = false;
    const shown = stages.map((by, stage) => {
      const own = { value, by, most: q.most, isCompared: !!q.isMoves && !stage }, totals = [collapse(stage, value)], counts = floor ? collapse(stage, floor) : undefined, { names } = coded[stage]!;
      const hidden = counts && this.tooFew(own, [totals], counts, [0], names.length), { items, codes, largerInOthers: isLarger } = this.choose(own, totals, names, 1, [], 1, hidden, `${index} ${stage}`), cells = codes.map(group => read(totals, group, 0));
      const numbers = numbersOf(cells), itemOf = new Uint32Array(names.length);
      if (hidden) this.hideSmall(own, [numbers], hidden, counts, [0], codes, names.length, [totals]);
      codes.forEach((group, k) => { for (const code of group) itemOf[code] = k; });
      largerInOthers ||= isLarger;
      return { column: by, items, ...numbers, itemOf };
    });
    const links = pairs!.flatMap((totals, stage) => {
      const from = shown[stage]!, to = shown[stage + 1]!, across = to.items.length, size = from.items.length * across, pair = this.pairs[index]![stage]!;
      /** Adds up the names that are shown together. */
      const group = (totals: Totals) => regroup(totals, size, at => from.itemOf[pair.from[at]!]! * across + to.itemOf[pair.to[at]!]!);
      const all = group(totals.get(value)!), goneIn = ({ status }: Numbers) => [...status.keys()].filter(k => status[k] === STATUS.hidden);
      const hidden = floor && this.thinLinks(group(totals.get(floor)!).sum, all.marks, across, goneIn(from), goneIn(to));
      return Array.from(all.marks, (mark, cell): Link[] => {
        const place = { stage, from: Math.floor(cell / across), to: cell % across };
        return !mark ? [] : hidden && hidden[cell] ? [{ ...place, ...GONE }] : [{ ...place, ...read([all], [cell], 0) }];
      }).flat();
    });
    const first = [collapse(0, value)], all = coded[0]!.names.map((_, code) => code), { value: total, status } = read(first, all, 0), counts = floor && collapse(0, floor), isSmall = counts && status !== STATUS.noRows && !(Math.min(...[counts, ...(first[0]!.few && !Number.isNaN(total) ? [first[0]!.few] : [])].map(n => sumAt(n, all, 1, 0))) >= this.spec.hide!.below);
    return {
      dates: [this.small.dates[this.to]!], items: [{ name: "" }], values: Float64Array.of(isSmall ? NaN : total), status: Uint8Array.of(isSmall ? STATUS.hidden : status), largerInOthers, also: [], projected: 1,
      covers: this.coversOf(q), flow: { stages: shown.map(({ itemOf: _, ...stage }) => stage), links, ...(floor && q.isMoves && { below: this.spec.hide!.below }) },
    };
  }
  private answerSurvey(q: Question, { column, order, none = [], rows = [] }: NonNullable<Question["answers"]>, index: number): Answer {
    const { value } = q, { names } = this.small.coded[q.by!]!, answers = [...order, ...none], across = answers.length, key = `${index}`;
    const placeOf = this.small.coded[column]!.names.map(name => answers.indexOf(name)), all = this.pairCells(index, value, names.length, across, code => placeOf[code]!), codeOf = answers.map((_, a) => placeOf.indexOf(a)), grid = (part: string) => this.pairCells(index, part, names.length, placeOf.length), apart = placeOf.map(a => a >= order.length), thin = this.floor && this.thinTwice(index, seeds => this.thinCells(this.goneIn(q, index), [grid(value)], grid(this.floor!).sum, apart, seeds));
    const isHidden = (code: number, a: number) => !!thin && codeOf[a]! >= 0 && !!thin[code * placeOf.length + codeOf[a]!];
    if (!this.isStepping) {
      const isTime = isSecond(this.spec.columns[q.by!]), rank = new Map(rows.map((name, i) => [name, i])), rankOf = (code: number) => rank.get(names[code]!) ?? Infinity;
      const present = names.flatMap((_, code) => all.marks.subarray(code * across, (code + 1) * across).some(Boolean) ? [code] : []).sort((a, b) => rankOf(a) === rankOf(b) ? isTime ? a - b : inOrder(names[a]!, names[b]!) : rankOf(a) - rankOf(b));
      this.picked.set(key, this.named(q.by!, present, []));
    }
    const { items, codes } = this.picked.get(key)!, places = answers.map((_, a) => a), scale = places.slice(0, order.length);
    // With a number hidden that's apart from the scale, or all of those on it, the total would say what it is.
    const isAllGone = (code: number) => scale.some(a => isHidden(code, a)) && scale.every(a => isHidden(code, a) || !all.marks[code * across + a]);
    const totals = codes.map(([code]) => isAllGone(code!) || places.some(a => a >= order.length && isHidden(code!, a)) ? GONE : read([all], places, code! * across));
    // The shares are still of everyone who answered, or an answer someone chose would always have 100%.
    const isIn = this.isIn(column), shown = isIn ? places.filter(a => isIn(codeOf[a]!)) : places;
    return {
      dates: [this.small.dates[this.to]!], items, ...numbersOf(totals), largerInOthers: false, also: [], projected: 1, covers: this.coversOf(q),
      survey: {
        names: shown.map(a => answers[a]!), many: shown.filter(a => a < order.length).length, ...(isIn && { among: { places: shown, many: order.length } }), answered: Float64Array.from(codes, ([code]) => isAllGone(code!) ? NaN : read([all], scale, code! * across).value || 0),
        // An answer nobody gave has no rows, and that's zero of them.
        ...numbersOf(codes.flatMap(([code]) => shown.map((a): Cell => { const at = code! * across + a; return isHidden(code!, a) ? GONE : !all.marks[at] && all.marks.subarray(code! * across, (code! + 1) * across).some(Boolean) ? { value: 0, status: STATUS.known } : read([all], [at], 0); }))),
      },
    };
  }
  /** A number for every name with every column, whether that's a date or another name. */
  private answerGrid(q: Question, { order, each, isWhole }: NonNullable<Question["grid"]>, index: number): Answer {
    const { value, across } = q, by = q.by!, { floor } = this, { names } = this.small.coded[by]!, own = partsOf(this.spec, value)!, dates = this.small.dates.slice(this.from, this.to + 1), kept = this.totals[index]!;
    const joined = across ? undefined : joinDates(dates, each, this.small.dates, this.each), all = across ? this.small.coded[across]!.names : joined!.columns.map(c => c.name), wide = all.length;
    const join = (spans: Dates[]) => this.joinTotals(q, kept.now, spans, this.from, names.length), ends = joined && all.map((_, a): Dates => ({ first: this.from + joined.places.indexOf(a), last: this.from + joined.places.lastIndexOf(a) })), inColumns = ends && join(ends), inAll = joined && join([{ first: this.from, last: this.to }]);
    const cellsOf = (part: string) => inColumns ? regroup(inColumns.get(part)!, names.length * wide, at => at % names.length * wide + Math.floor(at / names.length)) : this.pairCells(index, part, names.length, wide), totalOf = (part: string) => inAll ? inAll.get(part)! : this.collapse(index, 0, part);
    const cells = own.map(cellsOf), whole = own.map(totalOf), rows: Question = { value, by }, counted = joined && this.needsCounted(q) ? COUNTED : floor!, counts = floor ? totalOf(counted) : undefined, gone = counts && this.tooFew(rows, [whole], counts, [0], names.length);
    const thin = floor && this.thinTwice(index, (seeds: Uint8Array = new Uint8Array(names.length * wide)) => {
      const cells = own.map(cellsOf), inCells = cellsOf(counted), downward = (totals: Totals) => regroup(totals, wide, at => at % wide), [rowsGone, columns] = joined ? [gone!, this.tooFew({ value }, [cells.map(downward)], downward(inCells), [0], wide)] : this.goneIn(q, index) as [Uint8Array, Uint8Array];
      // Another chart can show the dates one by one, so a column can't have more in it than those that show there.
      // For something counted at a moment, only the last date in a column is in it.
      const spans = this.shown(this.from, this.to), rows = joined && this.each ? join(spans) : kept.now, columnOf = (row: number) => joined!.places[spans[row]!.last - this.from], isIn = (row: number) => !own.every(part => this.isLast(part)) || row + 1 === spans.length || columnOf(row) !== columnOf(row + 1);
      if (joined && (joined.each === (this.each ?? "date") || this.questions.some(o => o.eachDate && o.by === by && o !== q))) this.tooFew(q, [own.map(part => rows.get(part)!)], this.countsIn(rows), spans.map((_, d) => d * names.length), names.length)
        .forEach((mark, at) => { const row = Math.floor(at / names.length); if (mark === 1 && isIn(row)) seeds[at % names.length * wide + columnOf(row)!] = 1; });
      // With its rows and columns traded, a table has to hide the same ones, or two of them would give each other's away.
      const turn = (at: number) => at % wide * names.length + Math.floor(at / wide), turned = (totals: Totals) => regroup(totals, seeds.length, turn);
      if (!across || across > by) return this.thinCells([rowsGone, columns], cells, inCells.sum, all.map(() => false), seeds);
      const start = new Uint8Array(seeds.length);
      seeds.forEach((mark, at) => { start[turn(at)] = mark; });
      const other = this.thinCells([columns, rowsGone], cells.map(turned), turned(inCells).sum, names.map(() => false), start);
      return seeds.map((_, at) => other[turn(at)]!);
    });
    const { items, codes, largerInOthers } = this.choose(rows, whole, names, 1, [], 1, gone, `${index}`), totals = numbersOf(codes.map(group => read(whole, group, 0)));
    if (gone) this.hideSmall(rows, [totals], gone, counts!, [0], codes, names.length, [whole]);
    // Only a filter on the columns changes which ones there are, so each one stays in the same place.
    const places = all.map((_, a) => a), asked = joined ? places : order ? order.map(name => all.indexOf(name)) : isSecond(this.spec.columns[across!]) ? places : places.sort((a, b) => inOrder(all[a]!, all[b]!)), isIn = across && !isWhole ? this.isIn(across) : undefined, shown = isIn ? asked.filter(isIn) : asked;
    return {
      dates: [this.periodAt(this.to).name], items, ...totals, largerInOthers, also: [], projected: 1, covers: this.coversOf(q),
      grid: {
        columns: shown.map(a => joined?.columns[a] ?? { name: all[a]! }), leftOut: (isIn ? all.filter((_, a) => isIn(a)).length : wide) - shown.length, ...(joined && { each: joined.each }), ...(floor && across && { isSigned: own.some(part => this.signed[part] ??= this.small.numbers[part]!.values.some(n => n < 0)) }),
        ...numbersOf(codes.flatMap(([code]) => shown.map((a): Cell => { const at = code! * wide + a; return thin?.[at] ? GONE : read(cells, [at], 0); }))),
      },
    };
  }
  /** Which cells to hide among everything, and then among what's chosen. Other charts add up only the chosen ones, and a choice can't show what was hidden to cover for something. */
  private thinTwice(index: number, thin: (seeds?: Uint8Array) => Uint8Array) {
    const kept = this.totals[index]!, { pairs, every } = kept;
    if (!every) return thin();
    kept.pairs = every;
    const seeds = thin();
    kept.pairs = pairs!;
    return thin(seeds);
  }

  /** A total for each pair of names, a row at a time for the first column. `placeOf` says where the second column's names go. */
  private pairCells(index: number, part: string, tall: number, wide: number, placeOf = (code: number) => code) {
    const { from, to } = this.pairs[index]![0]!;
    return regroup(this.totals[index]!.pairs![0]!.get(part)!, tall * wide, at => from[at]! * wide + placeOf(to[at]!));
  }
  /** The names in each of a question's two columns that every chart hides. */
  private goneIn(q: Question, index: number) {
    return columnsOf(q).map((by, stage) => { const counts = this.collapse(index, stage, this.floor!); return this.tooFew({ value: q.value, by }, [partsOf(this.spec, q.value)!.map(part => this.collapse(index, stage, part))], counts, [0], counts.sum.length); });
  }
  /** Which cells to hide for a number with one or two parts. Each part has to be safe by itself, because they can be missing in different places. Hiding a cell for one can give away the other, so it goes around until nothing changes. `hidden` starts with cells that have to be hidden already. */
  private thinCells(isGone: Uint8Array[], parts: Totals[], counts: Float64Array, apart: boolean[], hidden: Uint8Array = new Uint8Array(counts.length)) {
    for (let many = -1, now = 0; many !== now;) {
      many = now;
      for (const part of parts) hidden = this.thinPart(isGone, part.marks, part.few ? counts.map((n, at) => part.marks[at]! & HAS_NUMBER ? Math.min(n, part.few!.sum[at]!) : n) : counts, apart, hidden);
      now = hidden.reduce((sum, n) => sum + n, 0);
    }
    return hidden;
  }
  /**
   * Which cells come from too few, with a place for each name in the columns' own order, so every chart hides the same ones. In each row and each column, the hidden ones have to reach the floor together, and one alone is never enough.
   * If not, the next smallest goes too. A survey's percents give away how many answered on the scale, so those have to cover for each other without the ones that are `apart` from it.
   */
  private thinPart(isGone: Uint8Array[], marks: Uint8Array, counts: Float64Array, apart: boolean[], seeds: Uint8Array) {
    const { below } = this.spec.hide!, width = apart.length, tall = counts.length / width;
    const hidden = Uint8Array.from(counts, (n, cell) => seeds[cell] || marks[cell] && (!(n >= below) || isGone[0]![Math.floor(cell / width)] || isGone[1]![cell % width]) ? 1 : 0), places = apart.map((_, a) => a), scale = places.filter(a => !apart[a]), rows = Array.from({ length: tall }, (_, k) => k * width);
    const smallest = (cells: number[]) => cells.reduce((least, cell) => !hidden[cell] && marks[cell]! & HAS_NUMBER && (least < 0 || counts[cell]! < counts[least]!) ? cell : least, -1);
    const inRow = (row: number) => scale.map(a => row + a), inColumn = (a: number) => rows.map(row => row + a), groups = [...rows.map(inRow), ...places.map(inColumn)];
    const hide = (cell: number) => cell >= 0 && !!(hidden[cell] = 1), cover = (cells: number[]) => {
      const gone = cells.filter(cell => hidden[cell] && marks[cell]! & HAS_NUMBER), next = gone.length && (gone.length < 2 || gone.reduce((sum, cell) => sum + counts[cell]!, 0) < below) ? smallest(cells) : -1;
      return hide(next);
    };
    for (let isDone = false; !isDone;) {
      isDone = true;
      for (const cells of groups) while (cover(cells)) isDone = false;
      if (!isDone) continue;
      // Totals that are hidden too don't give anything away. They share one place on the map.
      const none = tall + width, isKnown = rows.map((row, k) => !isGone[0]![k] && (scale.length === width || inRow(row).some(cell => marks[cell] && !hidden[cell]))), gone = [...hidden.keys()].filter(cell => hidden[cell] && marks[cell]! & HAS_NUMBER), touched = new Set<number>();
      const ends = (cell: number): [number, number] => { const k = Math.floor(cell / width), a = cell % width; return [apart[a] || !isKnown[k] ? none : k, isGone[1]![a] ? none : tall + a]; }, joins = gone.map(ends), alone = bridges(joins, none + 1);
      for (const i of alone) {
        const a = gone[i]! % width, row = gone[i]! - a, key = apart[a] ? tall + a : row / width;
        if (!touched.has(key) && [apart[a] ? [] : inRow(row), inColumn(a)].some(cells => hide(smallest(cells)))) { touched.add(key); isDone = false; }
      }
      // Its question and its answer have nothing left to hide, so it's the smallest one anywhere.
      if (!alone.length || !isDone) continue;
      const rest = rows.flatMap(inRow).filter(cell => !hidden[cell] && marks[cell]! & HAS_NUMBER);
      // When every one that's left still couldn't cover for it, they'd all go, so they go at once. One at a time takes seconds in a large table.
      if (scale.length === width && bridges([...joins, ...rest.map(ends)], none + 1).some(i => i < joins.length)) { for (const cell of rest) hide(cell); isDone = !rest.length; }
      else isDone = !hide(smallest(rest));
    }
    return hidden;
  }
  /**
   * Which pairs come from too few. What some names send, minus what some others get, is a sum of the pairs that only one side has. So for every set of each, the hidden pairs in it can't be the only unknown.
   * When they are, there have to be at least two that reach the floor together. If not, the next smallest goes too. A column has 6 names at most, so there aren't many sets.
   */
  private thinLinks(counts: Float64Array, marks: Uint8Array, across: number, goneFrom: number[], goneTo: number[]) {
    const { below } = this.spec.hide!, bits = (places: number[]) => places.reduce((all, k) => all | 1 << k, 0), lostFrom = bits(goneFrom), lostTo = bits(goneTo);
    const hidden = Array.from(counts, (n, cell) => marks[cell]! > 0 && (n < below || goneFrom.includes(Math.floor(cell / across)) || goneTo.includes(cell % across))), cells = [...hidden.keys()].filter(cell => marks[cell]! & HAS_NUMBER);
    // Hidden totals are only known together, as what the others leave.
    const isKnown = (set: number, lost: number) => !(set & lost) || (set & lost) === lost;
    for (let isDone = false; !isDone;) {
      isDone = true;
      for (let from = 0; from < 1 << counts.length / across; from++) if (isKnown(from, lostFrom)) for (let to = 0; to < 1 << across; to++) if (isKnown(to, lostTo)) {
        let some = 0, behind = 0, isMixed = false, next = -1;
        for (const cell of cells) {
          const sends = from >> Math.floor(cell / across) & 1;
          if (sends === (to >> cell % across & 1)) continue;
          if (!hidden[cell]) { if (next < 0 || counts[cell]! < counts[next]!) next = cell; } else if (sends) { some++; behind += counts[cell]!; } else isMixed = true;
        }
        if (some && !isMixed && (some < 2 || behind < below) && next >= 0) { hidden[next] = true; isDone = false; }
      }
    }
    return hidden;
  }

  /** Adds up places for each group of names. `inside` says which places count. */
  private placesIn({ sum }: Totals, group: number[], many: number, inside: (place: number) => number, into: Float64Array) {
    for (const code of group) for (let at = 0; at < many - 1; at++) { const n = sum[code * many + at]!; if (n) { const to = inside(at); if (to >= 0) into[to]! += n; } }
    return into;
  }
  /** Each range's place on a scale, for a count kept with this question. */
  private rangeOf(q: Question, { axis, across }: Placed, name: string): (place: number) => number {
    const up = axis.parts.length;
    if (across) return name === scaleOf(q.value, q.shape!.scale) ? place => place % up : place => Math.floor(place / up);
    const ranges = axis.parts.flatMap((size, i) => Array.from({ length: size }, () => i));
    return place => ranges[place] ?? (place === ranges.length + BELOW ? 0 : up - 1);
  }
  /** The name of the ranges a question joins. Charts with one scale share them. One that adds each unit up has a scale of its own, so its ranges are its own too. */
  private rangesOf({ value, shape }: Question, index: number) { return shape!.per ? `${index}` : scaleOf(value, shape!.scale); }
  /** Picks the names for each question about shape. With small counts hidden, it also joins ranges until each has enough of every name, and of the names left out, or taking the others from a total would give them away. */
  private joinRanges() {
    const { floor } = this, lists = new Map<string, { all: number[][]; ranges: number }>();
    this.sorted = this.questions.map((q, index) => {
      const placed = this.placed[index];
      if (!placed) return;
      const { many, axis, across } = placed, names = q.by ? this.small.coded[q.by]!.names : [""], cells = this.totals[index]!.now, counts = cells.get(weightOf(q))!, floors = floor ? cells.get(floor)! : undefined;
      /** Each name's total, without the ones that have no number. */
      const collapse = ({ sum, marks }: Totals) => {
        const all: Totals = noTotals(names.length);
        names.forEach((_, code) => {
          const end = (code + 1) * many - 1;
          for (let at = code * many; at < end; at++) { all.sum[code]! += sum[at]!; all.marks[code]! |= marks[at]!; }
          if (!all.marks[code] && marks[end]) all.marks[code] = HAS_GAP; // It has rows, and none of them has a number.
        });
        return all;
      };
      const parts = [collapse(counts)], few = floors && collapse(floors), hidden = few && this.tooFew(q, [parts], few, [0], names.length);
      const side = this.sidesOf(q, names.length), sort = (isAll = false): Sorted => {
        const { items, codes, largerInOthers } = this.choose(q, parts, names, 1, [], 1, hidden, `${index}`, isAll), { values, status } = numbersOf(codes.map(group => read(parts, group, 0)));
        if (hidden) this.hideSmall(q, [{ values, status }], hidden, few, [0], codes, names.length);
        const shown = new Set(codes.flatMap((group, k) => values[k]! > 0 ? group : []));
        return { items, values, status, largerInOthers, codes, rest: [0, 1].map(s => names.map((_, code) => code).filter(code => !shown.has(code) && side[code] === s)) };
      };
      // The names someone left out keep their part in where the ranges are, or choosing one would move them. What shows comes last, because it's what's kept.
      const all = floors && this.isIn(q.by ?? "") ? [sort(true)] : [], made = sort();
      if (floors) for (const [name, scale] of [[this.rangesOf(q, index), axis], ...(across ? [[scaleOf(q.shape!.along!.value, q.shape!.along!.scale), across]] : [])] as [string, Axis][]) {
        const ranges = scale.parts.length, list = lists.get(name) ?? { all: [], ranges }, place = this.rangeOf(q, placed, name);
        lists.set(name, list); for (const sorted of [...all, made]) list.all.push(...this.enough(sorted, counts, floors, many, place, ranges));
      }
      return made;
    });
    this.joined = new Map([...lists].map(([name, { all, ranges }]) => [name, joinSmall(all, ranges, this.spec.hide!.below)]));
  }
  /** How many of each name shown are behind each range, and of those left out. A group that's too small altogether has nothing to be taken from. */
  private enough({ codes, values, rest }: Sorted, counts: Totals, floors: Totals, many: number, place: (at: number) => number, ranges: number) {
    return [...codes.filter((_, k) => values[k]! > 0), ...rest].map(group => {
      const drawn = this.placesIn(counts, group, many, place, new Float64Array(ranges));
      // A range with something in it isn't empty, even when nobody is behind it.
      return [...this.placesIn(floors, group, many, place, new Float64Array(ranges))].map((n, i) => n || (drawn[i] ? NOBODY : 0));
    }).filter(list => list.reduce((a, b) => a + b, 0) >= this.spec.hide!.below);
  }

  private answerShape(q: Question, index: number): Answer {
    const placed = this.placed[index]!, { axis, across, many } = placed, { rest: _, codes, ...sorted } = this.sorted[index]!, { items, values } = sorted, counts = this.totals[index]!.now.get(weightOf(q))!, names = q.by ? this.small.coded[q.by]!.names.length : 1;
    const isIn = q.by ? this.isIn(q.by) : undefined, hasMissing = Array.from({ length: names }, (_, code) => (!isIn || isIn(code)) && counts.marks[(code + 1) * many - 1]).some(Boolean), isShown = (k: number) => values[k]! > 0;
    const covers = [{ column: q.value, ...this.nameSpan(this.firstOf(q), this.to) }];
    const answer: Answer = { dates: [this.small.dates[this.to]!], ...sorted, covers, also: [], projected: 1 };
    if (across) return { ...answer, field: { ...this.fieldFor(q, index), hasMissing } };
    const steps = stepsIn(axis), all = new Float64Array(items.length * steps), ends = endsIn(axis);
    codes.forEach((group, k) => { if (isShown(k)) this.placesIn(counts, group, many, at => at < steps ? at : -1, all.subarray(k * steps, (k + 1) * steps)); });
    const off = (place: number) => codes.map((group, k) => isShown(k) ? sumAt(counts, group, many, steps + place) : 0);
    const spread: Spread = { axis, steps: all, below: off(BELOW), above: off(ABOVE), starts: ends, isOpen: [false, false], isEven: !!this.floor, hasMissing, ...(q.shape!.per && !this.floor && { missing: Array.from({ length: names }, (_, code) => !isIn || isIn(code) ? counts.sum[(code + 1) * many - 1]! : 0).reduce((a, b) => a + b, 0) }), ...this.farthest(q, index) };
    if (this.floor) {
      const { below, above } = spread, starts = spread.starts = this.joined.get(this.rangesOf(q, index))!.map(i => ends[i]!), last = starts.length - 2;
      // The page gets each range spread out evenly, and never where in it they really are.
      codes.forEach((_, k) => starts.slice(0, -1).forEach((start, i) => {
        const list = all.subarray(k * steps + start, k * steps + starts[i + 1]!);
        list.fill((list.reduce((a, b) => a + b, 0) + (i ? 0 : below[k]!) + (i < last ? 0 : above[k]!)) / list.length);
      }));
      // Names in "Others" can be past the ends of a scale that they had no part in.
      spread.isOpen = [below, above].map((counts, i) => axis.isCut[i]! || counts.some(n => n > 0)) as [boolean, boolean]; below.fill(0); above.fill(0);
    }
    return { ...answer, spread };
  }

  /** The numbers off each question's scale, and the merged row each one went into. */
  private off = new Map<string, { rows: Uint32Array; values: Float64Array }>();
  /** The ends of what's off a scale, for each name, among the rows the filters keep. */
  private farthest(q: Question, index: number): Pick<Spread, "lowest" | "highest"> {
    const { codes: groups } = this.sorted[index]!, lowest = groups.map(() => Infinity), highest = groups.map(() => -Infinity), placed = this.placed[index]!, off = this.off.get(offKey(q));
    if (placed.units) groups.forEach((group, k) => { for (const code of group) { lowest[k] = Math.min(lowest[k]!, placed.lowest![code]!); highest[k] = Math.max(highest[k]!, placed.highest![code]!); } });
    if (placed.units || !off) return { lowest, highest };
    const { codes, many, axis } = placed, { rows, values } = off, { fails, small: { starts } } = this, heeds = this.heeds(q), from = starts[this.firstOf(q)]!, end = starts[this.to + 1]!, first = axis.edges[0]!;
    const itemOf = new Map(groups.flatMap((group, k) => group.map(code => [code, k] as const)));
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]!, v = values[i]!;
      if (r < from || r >= end || fails[r]! & heeds) continue;
      const k = itemOf.get(Math.floor(codes[r]! / many));
      if (k === undefined) continue;
      if (v < first) lowest[k] = Math.min(lowest[k]!, v); else highest[k] = Math.max(highest[k]!, v);
    }
    return { lowest, highest };
  }

  private fieldFor(q: Question, index: number): Omit<Field, "hasMissing"> {
    const { axis: y, across, many } = this.placed[index]!, x = across!, sorted = this.sorted[index]!, { codes, values } = sorted, cells = this.totals[index]!.now, counts = cells.get(weightOf(q))!;
    const wide = stepsIn(x), tall = stepsIn(y), size = wide * tall, raw = new Float64Array(codes.length * size), xs = endsIn(x), ys = endsIn(y), isShown = (k: number) => values[k]! > 0;
    let starts = xs, blocksIn: number[][] | undefined;
    if (!this.floor) codes.forEach((group, k) => { if (isShown(k)) this.placesIn(counts, group, many, at => at < size ? at : -1, raw.subarray(k * size, (k + 1) * size)); });
    else {
      // The picture is made of blocks that each have enough of every name, or none. Inside one, they're spread out evenly.
      const across = this.joined.get(scaleOf(q.shape!.along!.value, q.shape!.along!.scale))!, upward = this.joined.get(scaleOf(q.value, q.shape!.scale))!, floors = cells.get(this.floor)!, ups = y.parts.length;
      starts = across.map(i => xs[i]!);
      blocksIn = [];
      for (let i = 1; i < across.length; i++) {
        const isIn = (at: number) => { const column = Math.floor(at / ups); return column >= across[i - 1]! && column < across[i]!; }, blockOf = (at: number) => isIn(at) ? upward.findLastIndex(start => start <= at % ups) : -1;
        const blocks = joinSmall(this.enough(sorted, counts, floors, many, blockOf, upward.length - 1), upward.length - 1, this.spec.hide!.below).map(b => upward[b]!);
        blocksIn.push(blocks.map(b => ys[b]!));
        codes.forEach((group, k) => { if (isShown(k)) for (let b = 1; b < blocks.length; b++) {
          const [n] = this.placesIn(counts, group, many, at => isIn(at) && at % ups >= blocks[b - 1]! && at % ups < blocks[b]! ? 0 : -1, new Float64Array(1)), [low, high, from, to] = [ys[blocks[b - 1]!]!, ys[blocks[b]!]!, xs[across[i - 1]!]!, xs[across[i]!]!];
          for (let c = from; c < to; c++) raw.fill(n! / ((high - low) * (to - from)), k * size + c * tall + low, k * size + c * tall + high);
        } });
      }
    }
    const shares = new Float64Array(raw.length), edges = new Float64Array(codes.length), usual = this.usually(weightOf(q)), ranges = starts.length - 1, inRanges = new Float64Array(codes.length * ranges), middles = new Float64Array(codes.length * ranges * 3).fill(NaN);
    codes.forEach((_, k) => {
      const mine = raw.subarray(k * size, (k + 1) * size);
      const field = smoothField(mine, wide, tall, usual);
      shares.set(field.shares, k * size); edges[k] = field.edge;
      for (let i = 0; i < ranges; i++) {
        const column = new Float64Array(tall);
        for (let at = starts[i]! * tall; at < starts[i + 1]! * tall; at++) column[at % tall]! += mine[at]!;
        const n = column.reduce((a, b) => a + b, 0);
        inRanges[k * ranges + i] = this.floor ? Number(n.toPrecision(12)) : n;
        if (!(n > 0)) continue;
        const [low, middle, high] = [0.25, 0.5, 0.75].map(share => stepOf(column, share)) as [number, number, number], blocks = blocksIn?.[i], block = blocks && Math.min(blocks.findLastIndex(b => b < middle), blocks.length - 2);
        middles.set(block === undefined ? [low, middle, high] : [blocks![block]!, middle, blocks![block + 1]!], (k * ranges + i) * 3);
      }
    });
    const off = codes.map((group, k) => isShown(k) ? sumAt(counts, group, many, many - 2) : 0);
    return { x, y, cells: raw, shares, edges, starts, counts: inRanges, middles, far: this.floor ? [] : this.farFrom(q, index, shares, edges, size), off, isOpen: this.floor ? x.isCut : [false, false], isEven: !!this.floor };
  }
  /** How many a row stands for, on average. */
  private usually(weight: string) {
    if (!this.usual.has(weight)) { const { values } = this.small.numbers[weight]!; let sum = 0, rows = 0; for (const n of values) if (n > 0) { sum += n; rows++; } this.usual.set(weight, rows ? sum / rows : 1); }
    return this.usual.get(weight)!;
  }
  private usual = new Map<string, number>();
  /** The rows outside their crowd, where it's thinnest first. */
  private farFrom(q: Question, index: number, shares: Float64Array, edges: Float64Array, size: number): Field["far"] {
    const { codes, many } = this.placed[index]!, { codes: groups, values: totals } = this.sorted[index]!, { starts, exact, numbers } = this.small, heeds = this.heeds(q), weights = numbers[weightOf(q)]!.values, xs = exact[q.shape!.along!.value]!, ys = exact[q.value]!;
    const { fails } = this, itemOf = new Int32Array(q.by ? this.small.coded[q.by]!.names.length : 1).fill(-1), isThin = new Uint8Array(itemOf.length * many);
    // Few rows are where it's thin, so each one is asked about that first, with one small lookup.
    groups.forEach((group, k) => { if (totals[k]! > 0) for (const code of group) { itemOf[code] = k; for (let cell = 0; cell < size; cell++) if (!(shares[k * size + cell]! >= edges[k]!)) isThin[code * many + cell] = 1; } });
    const found: { k: number; r: number; share: number }[][] = groups.map(() => []);
    const end = starts[this.to + 1]!;
    for (let r = starts[this.firstOf(q)]! - 1; (r = nextThin(codes, isThin, fails, heeds, r + 1, end)) < end;) {
      if (!(weights[r]! > 0)) continue;
      const code = codes[r]!, cell = code % many, k = itemOf[(code - cell) / many]!, share = shares[k * size + cell]!, list = found[k]!;
      if (list.length === MOST_FAR && share >= list.at(-1)!.share) continue;
      list.splice(list.findLastIndex(other => other.share <= share) + 1, 0, { k, r, share });
      if (list.length > MOST_FAR) list.pop();
    }
    return found.flat().map(({ k, r }) => ({ k, x: xs[r]!, y: ys[r]!, count: weights[r]! }));
  }
  /** The filters a question counts by: all that are on, but the one on what its shares are of. */
  private heeds(q: Question) {
    const whole = wholeOf(q);
    if (whole !== undefined) return this.without(q, [whole, ...q.beyond ?? []]);
    // With small counts hidden, the names someone left out can still decide what else is hidden, but they never show. Next to shares of everything, taking the shown ones away would leave theirs. A distribution's ranges stay the same, or two sets of them would show what's between.
    return this.without(q, this.floor && q.by && !stagesOf(q) && (q.shape || this.questions.some(o => wholeOf(o) === q.by)) ? [q.by] : []);
  }
  /** The filters that are on for a question, but the ones on these columns. */
  private without({ within }: Question, columns: string[]) { return columns.reduce((heeds, column) => heeds & ~this.bits.get(column)!, this.active & (~this.rowBits | (within ? this.bits.get(within.key)! : 0))); }
  /** Whether a name passes its column's own filter, by its code, when that's on. */
  private isIn(column: string) {
    const chosen = this.chosen.get(column), kept = chosen && keeps(this.small.coded[column]!, chosen);
    return kept && ((code: number) => !!kept[code]);
  }

  /** In a long list of areas, which ones have a smaller place that's chosen. */
  private holds({ by, beyond, most }: Question) {
    const { starts, coded } = this.small, { codes, names } = coded[by!]!, heeds = this.active & ~this.rowBits;
    if (!most || names.length <= most || !beyond?.some(column => this.chosen.has(column))) return;
    const held = new Uint8Array(names.length);
    for (let r = starts[this.from]!, end = starts[this.to + 1]!; r < end; r++) if (!(this.fails[r]! & heeds)) held[codes[r]!] = 1;
    return (code: number) => !!held[code];
  }

  /** The first date a question about shape counts. When any part of it is counted at a moment, that's the last one. */
  private firstOf(q: Question) { return Math.max(...[...partsOf(this.spec, q.value)!, ...(q.shape!.along ? partsOf(this.spec, q.shape!.along.value)! : []), ...(q.shape!.count ? [q.shape!.count] : [])].map(part => this.firstDate(part, q))); }

  private readEarlier(q: Question, { years, from, to, newest, places, start, last, joins, first }: Span, before: Map<string, Totals>, codes: number[][], width: number): Earlier {
    before = this.onceInOthers(q, before, codes, !q.eachDate ? [{ first: first(partsOf(this.spec, q.value)!.at(-1)!), last }] : joins ?? this.shown(start, last));
    const parts = partsOf(this.spec, q.value)!.map(part => before.get(part)!), bases = places.map(place => place < 0 ? -1 : q.eachDate ? (place - start) * width : 0);
    const cells = bases.flatMap(base => codes.map((group): Cell => base < 0 ? { value: NaN, status: STATUS.noRows } : read(parts, group, base)));
    const numbers = numbersOf(cells);
    if (this.floor) this.hideSmall(q, [numbers], this.tooFew(q, [parts], this.countsIn(before), bases, width), this.countsIn(before), bases, codes, width, [parts]);
    return { ...numbers, years, from, to, ...(newest && { newest }) };
  }

  /**
   * Which numbers come from too few, for every name on every date, whether or not the chart has room for it. So charts split by the same column hide the same names.
   * The hidden ones on a date have to reach the floor together, or the total minus the rest would give them away. If they don't, the next smallest goes too.
   * Names someone chose and the rest are kept apart. A chart of shares still counts the rest, and the other charts add up only the chosen ones.
   * `numbers` has the parts of each number in the chart. They're hidden together, and each one has to be safe by itself, because they can be missing in different places.
   */
  private tooFew(q: Question, numbers: Totals[][], counts: Totals, bases: number[], width: number): Uint8Array {
    const { below } = this.spec.hide!, hidden = new Uint8Array(bases.length * width), side = this.sidesOf(q, width);
    // When another view adds up the dates, each name's hidden dates need company too, and one alone is never enough.
    const joins = this.joinsFor(q), acrossDates = this.addsDates(q) || joins.length > 0, sides = this.sidesFor(q);
    const count = (cell: number, parts: Totals[] = []) => this.behind(parts, counts, bases[Math.floor(cell / width)]! + cell % width), hasRows = (cell: number) => { const base = bases[Math.floor(cell / width)]!; return base >= 0 && numbers.some(parts => parts.some(({ marks }) => marks[base + cell % width])); };
    /** A missing number can't cover for another one, because the total leaves it out too. */
    const hasNumber = (parts: Totals[], cell: number) => { const base = bases[Math.floor(cell / width)]!; return base >= 0 && parts.every(({ marks }) => marks[base + cell % width]! & HAS_NUMBER); };
    for (let cell = 0; cell < hidden.length; cell++) if (bases[Math.floor(cell / width)]! >= 0 && (!(count(cell) >= below) && hasRows(cell) || numbers.some(parts => hasNumber(parts, cell) && !(count(cell, parts) >= below)))) hidden[cell] = 1;
    /** The dates and names where something was hidden since they were last checked. Checking the rest again would be slow. */
    const dates = new Uint8Array(bases.length).fill(1), codes = new Uint8Array(width).fill(1);
    /** Hides more of these until the hidden ones can't be told apart. */
    const cover = (parts: Totals[], first: number, step: number, end: number, only?: number) => {
      const isIn = (cell: number) => only === undefined || side[cell % width] === only;
      let behind = 0, some = 0;
      for (let cell = first; cell < end; cell += step) if (hidden[cell] && isIn(cell) && hasNumber(parts, cell)) { behind += count(cell, parts); some++; }
      const isEnough = () => behind >= below && (!acrossDates || some > 1);
      if (!some || isEnough()) return false;
      const rest: number[] = [];
      for (let cell = first; cell < end; cell += step) if (!hidden[cell] && hasNumber(parts, cell) && isIn(cell)) rest.push(cell);
      rest.sort((a, b) => count(a, parts) - count(b, parts) || a - b);
      for (const cell of rest) { hidden[cell] = 1; dates[Math.floor(cell / width)] = codes[cell % width] = 1; behind += count(cell, parts); some++; if (isEnough()) break; }
      return rest.length > 0;
    };
    for (let isDone = false; !isDone;) {
      isDone = true;
      for (let d = 0; d < dates.length; d++) if (dates[d]) { dates[d] = 0; for (const parts of numbers) for (const only of sides) if (cover(parts, d * width, 1, (d + 1) * width, only) && (acrossDates || sides.includes(undefined) || numbers.length > 1)) isDone = false; }
      if (acrossDates) for (let code = 0; code < width; code++) if (codes[code]) { codes[code] = 0; for (const parts of numbers) for (const [start, end] of [...joins, [0, dates.length]] as const) if (cover(parts, start * width + code, width, end * width)) isDone = false; }
    }
    // A 2 is hidden, but has no number to give away or to cover for another.
    for (let cell = 0; cell < hidden.length; cell++) if (hidden[cell] && !numbers.some(parts => hasNumber(parts, cell))) hidden[cell] = 2;
    return hidden;
  }
  /** The chosen names, the rest, and both together when another chart counts this column in pairs, because one with shares still shows everyone's total. */
  private sidesFor(q: Question) { return this.questions.some(o => stagesOf(o)?.includes(q.by!) || o.beyond?.includes(q.by!)) ? [0, 1, undefined] : [0, 1]; }
  /** For each name, 1 if someone chose it. */
  private sidesOf(q: Question, width: number) { const chosen = q.by && this.chosen.get(q.by); return chosen ? Uint8Array.from(keeps(this.small.coded[q.by!]!, chosen), Number) : new Uint8Array(width); }
  /** The dates that a heat table adds up into one column, as places in the dates showing. A chart of each date has to hide enough of every one of these too. */
  private joinsFor(q: Question): [start: number, end: number][] {
    const sums = (o: Question) => [o.value, ...(o.also ?? []).map(a => a.value)].flatMap(name => this.sentIn(name)).filter(part => (this.spec.columns[part] as NumberSpec).overTime === "sum");
    if (!q.eachDate) return [];
    const own = sums(q), dates = this.small.dates.slice(this.from, this.to + 1), shown = this.shown(this.from, this.to);
    return this.questions.flatMap(o => {
      if (!o.grid || o.across || o.by === q.by || !sums(o).some(part => own.includes(part))) return [];
      const { each, columns, places } = joinDates(dates, o.grid.each, this.small.dates, this.each);
      // A week can be in two months, and then it counts in both.
      const isIn = (a: number) => ({ first, last }: Period) => places[first - this.from]! <= a && a <= places[last - this.from]!;
      return each === (this.each ?? "date") ? [] : columns.map((_, a): [number, number] => [shown.findIndex(isIn(a)), shown.findLastIndex(isIn(a)) + 1]);
    });
  }
  /** The columns behind a value, as they were sent. One that counts something once still says about how many there are in its column. */
  private sentIn(value: string) { return partsOf(this.spec, value)!.map(part => (this.spec.columns[part] as NumberSpec).of ?? part); }
  /** Whether another view adds up the dates this one shows, as its own number or as a target or comparison. */
  private addsDates(q: Question) {
    const partsIn = ({ value, also = [], shape }: Question) => shape ? [shape.count ?? []].flat() : [value, ...also.map(a => a.value)].flatMap(name => this.sentIn(name));
    const own = partsIn(q).filter(part => (this.spec.columns[part] as NumberSpec).overTime === "sum");
    return !!q.eachDate && this.questions.some(o => !o.eachDate && partsIn(o).some(part => own.includes(part)));
  }
  /** Takes the hidden numbers out. "Others" goes too when it would tell some hidden names from the rest, or when those in it are too few together. Names someone didn't choose can still have rows here, and they're looked at apart. */
  private hideSmall(q: Question, all: Numbers[], hidden: Uint8Array, counts: Totals, bases: number[], codes: number[][], width: number, numbers: Totals[][] = []) {
    const { below } = this.spec.hide!, side = this.sidesOf(q, width), others = codes.findIndex(group => group.length > 1), othersOn = (d: number) => codes[others]!.reduce((sum, code) => sum + counts.sum[bases[d]! + code]!, 0);
    const hide = (d: number, k: number) => { for (const { values, status } of all) { const at = d * codes.length + k; values[at] = NaN; status[at] = STATUS.hidden; } };
    const givesAway = (d: number) => this.sidesFor(q).some(s => {
      const isOne = (code: number) => (s === undefined || side[code] === s) && hidden[d * width + code] === 1, inside = codes[others]!.filter(isOne);
      return inside.length > 0 && ([[], ...numbers.filter(parts => inside.some(code => parts.every(({ marks }) => marks[bases[d]! + code]! & HAS_NUMBER)))].some(parts => inside.reduce((sum, code) => sum + this.behind(parts, counts, bases[d]! + code), 0) < below) || inside.length < side.reduce((sum, _, code) => sum + Number(isOne(code)), 0)); // One outside it can have no place in the chart at all.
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
    const { dates } = this.small, parts = partsOf(this.spec, q.value)!, first = Math.min(...parts.map(part => this.showsFrom(part, q)));
    let years = 1;
    // A week is compared with a whole week, so both start on a Monday.
    const back = (date: string) => this.each === "week" ? dayAt(timeOf(date) - Math.round(years * 365.25 / 7) * WEEK) : yearsBefore(date, years);
    while (back(dates[this.to]!) >= dates[first]!) if (++years > 9999) return null; // Weeks can't go back past year 0, so this would never end.
    const from = back(dates[first]!), to = back(dates[this.to]!);
    if (this.each) {
      const until = (date: string) => date.slice(0, dates[0]!.length);
      // Only as far into the last one as this year's has gone, so part of a year is never compared with a whole one.
      const joins = this.shown(this.from, this.to).map((p): Dates | undefined => {
        const cut = this.cutOf(p), from = back(cut?.isLate ? dates[p.first]! : until(startOf(p.name))), to = back(cut?.isEarly ? dates[p.last]! : until(endOf(p.name))), first = placeAfter(dates, from), last = placeAfter(dates, to, true) - 1;
        return last < first || until(startOf(this.dates[0]!)) > from || this.cutOf(this.periods[0]!) && dates[0]! > from ? undefined : { first, last };
      }), found = joins.filter(join => !!join), newest = joins.at(-1), isMoment = parts.every(part => this.isLast(part));
      if (!q.eachDate) {
        const oldest = isMoment ? newest : joins[0];
        if (!oldest || !newest) return null;
        const { last } = newest, start = isMoment ? last : oldest.first;
        return { years, ...this.nameSpan(start, last), places: [last], start, last, first: part => this.isRunning(part) ? 0 : this.isLast(part) ? last : start };
      }
      if (!found.length) return null;
      const start = found[0]!.first, { last } = found.at(-1)!;
      return { years, ...this.nameSpan(start, last), ...(newest && !isMoment && { newest: this.nameSpan(newest.first, newest.last) }), places: joins.map((join, p) => join ? p : -1), joins, start, last, first: () => start };
    }
    if (q.eachDate) {
      const places = placesOf(dates, dates.slice(this.from, this.to + 1).map(date => yearsBefore(date, years))), found = places.filter(place => place >= 0);
      // The dates it really has, which may be fewer than were asked for.
      return found.length ? { years, from: dates[found[0]!]!, to: dates[found.at(-1)!]!, places, start: found[0]!, last: found.at(-1)!, first: () => found[0]! } : null;
    }
    const isLast = (part: string) => this.isLast(part) || first === this.to;
    const last = placeAfter(dates, to, true) - 1, start = parts.every(isLast) ? last : placeAfter(dates, from);
    if (last < start || last < 0 || parts.some(isLast) && placesOf(dates.slice(last, last + 1), [to])[0]! < 0 || !parts.every(isLast) && dates[0]! > from) return null;
    return { years, from, to, places: [last], start, last, first: part => this.isRunning(part) ? 0 : isLast(part) ? last : start };
  }

  /** What to call the ends of an earlier period: the joined dates when all of both are in it, or the days or months. */
  private nameSpan(start: number, last: number) {
    const first = this.periodAt(start), end = this.periodAt(last);
    return first.first === start && end.last === last && !this.cutOf(first) && !this.cutOf(end) ? { from: first.name, to: end.name } : { from: this.small.dates[start]!, to: this.small.dates[last]! };
  }

  /** The dates behind each part of its number. */
  private coversOf(q: Question) {
    // One with only some of its days or months says which those are, and so does something counted on the last one.
    const last = this.small.dates[this.to]!, { from, to } = this.nameSpan(this.from, this.to);
    return partsOf(this.spec, q.value)!.map(column => !q.eachDate && this.isLast(column) ? { column, from: last, to: last } : { column, from, to });
  }
  /** A number that's hidden when few are behind it has to go by the few on a joined date's last day, when that's all it counts. */
  private needsCounted(q: Question) {
    if (this.runs(q)) return true;
    const isMoment = (parts: string[]) => !parts.includes(this.floor!) && parts.some(part => this.isLast(part));
    return !!this.floor && this.valuesOf(q).some(name => isMoment(partsOf(this.spec, name)!));
  }
  private valuesOf(q: Question) { return [q.value, ...(q.also ?? []).filter(a => !a.alone).map(a => a.value)]; }
  /** Whether small counts are hidden, and any of its numbers adds up everything since the start. Then every row since then is behind it. */
  private runs(q: Question) { return !!this.floor && this.valuesOf(q).some(name => partsOf(this.spec, name)!.some(part => this.isRunning(part))); }
  /** What says whether a number is small. For moves, that's how many moved, because a table has rows for other things too. */
  private floorOf(q: Question) { return q.isMoves && this.floor === ROWS ? q.value : this.floor; }
  /** A number, and the count behind it when it has one of its own. */
  private also(part: string) { const key = this.few.get(part); return key ? [part, key] : [part]; }
  /** How many are behind a number in one place. Its parts can be missing in different rows, so it's the smallest of them. */
  private behind(parts: Totals[], counts: Totals, at: number) { let n = counts.sum[at]!; for (const { few, marks } of parts) if (few && marks[at]! & HAS_NUMBER) n = Math.min(n, few.sum[at]!); return n; }
  private countsIn(totals: Map<string, Totals>) { return totals.get(COUNTED) ?? totals.get(this.floor!)!; }
  /** Whether it's a number at the end of the dates, and not one for all of them. */
  private isLast(part: string) { return isAtMoment(this.spec, part); }
  /** Whether it adds up everything since the first date in the table. */
  private isRunning(part: string) { return overTimeOf(this.spec, part) === "running"; }
  /** The joined dates from one of the table's dates to another. */
  private shown(from: number, to: number) { return this.periods.slice(this.at[from]!, this.at[to]! + 1); }
  private periodAt(d: number) { return this.periods[this.at[d]!]!; }
  /** Which days or months the first or last date has, when that isn't all of them. */
  private cutOf(period: Period) {
    if (!this.each) return undefined;
    if (period.cut !== undefined) return period.cut ?? undefined;
    const { name, first, last } = period, { dates } = this.small, beside = this.beside ??= neighbors(dates, this.each), from = dates[first]!, to = dates[last]!, isIn = (date: string) => periodOf(date, this.each!) === name, isLate = !first && isIn(beside(from, -1)), isEarly = last === this.real - 1 && isIn(beside(to, 1));
    return (period.cut = isLate || isEarly ? { name, from, to, isLate, isEarly } : null) ?? undefined;
  }
  private beside: ReturnType<typeof neighbors> | undefined;
  /** Adds up each date's totals into the joined dates. Something counted at a moment uses only the last date in each. `start` is the date the totals start at. */
  private joinTotals(q: Question, all: Map<string, Totals>, spans: (Dates | undefined)[], start: number, width: number) {
    /** `isLastOnly` is for something counted at a moment. */
    const join = ({ sum, marks }: Totals, isLastOnly: boolean) => {
      const to: Totals = noTotals(spans.length * width);
      spans.forEach((span, p) => {
        if (span) for (let d = isLastOnly ? span.last : span.first; d <= span.last; d++) for (let k = 0, at = (d - start) * width, cell = p * width; k < width; k++, at++, cell++) if (marks[at]) { to.sum[cell]! += sum[at]!; to.marks[cell]! |= marks[at]!; }
      });
      return to;
    };
    const joined = new Map(Array.from(all, ([part, totals]) => [part, this.once.has(part) ? this.countOnce(part, q.by ? this.small.coded[q.by]!.codes : undefined, width, spans, this.heeds(q)) : join(totals, part === COUNTED || this.isLast(part))]));
    if (this.needsCounted(q) && !all.has(COUNTED)) joined.set(COUNTED, join(all.get(this.floor!)!, true));
    return this.withFew(joined);
  }
  /** What adds up a number that counts each item once. Any other number has none. */
  private onceIn(part: string, codes: Codes | undefined, width: number, heeds: number, fails = this.fails): Add | undefined {
    const once = this.once.get(part), { rows, numbers } = this.small;
    if (!once) return undefined;
    let before = once.before.get(codes);
    if (!before) {
      once.before.set(codes, before = beforeIn({ codes: codes ?? new Uint8Array(rows), names: { length: width } }, once.same));
      // Rows of the same one can merge, and it still counts once.
      for (let r = 0; r < rows; r++) if (once.same.codes[r]) numbers[part]!.values[r] = 1; else before[r] = -1;
    }
    return addOnce(before, fails, heeds);
  }
  /** Counts each item once in every span of dates, which can't be added up from date to date. `codes` says where each row goes. */
  private countOnce(part: string, codes: Codes | undefined, width: number, spans: (Dates | undefined)[], heeds: number, fails = this.fails): Totals {
    const { starts, numbers } = this.small, { values, marks } = numbers[part]!, add = this.onceIn(part, codes, width, heeds, fails)!, totals = noTotals(spans.length * width), rows = new Uint32Array(this.longest);
    spans.forEach((span, p) => { if (span) for (let d = span.first; d <= span.last; d++) add(rows, passing(fails, heeds, starts[d]!, starts[d + 1]!, rows), values, p * width, totals, codes, marks); });
    return totals;
  }
  /** One item can be under several of the names in "Others", and it still counts once there. So the first of those names gets how many there are, and the rest get none. `spans` has the dates behind each row of totals. */
  private onceInOthers(q: Question, all: Map<string, Totals>, codes: number[][], spans: (Dates | undefined)[]) {
    if (!this.once.size) return all;
    const others = new Set(codes.find(group => group.length > 1)), { codes: rows, names } = this.small.coded[q.by!] ?? {}, heeds = this.heeds(q);
    return !others.size ? all : new Map(Array.from(all, ([part, totals]) => {
      if (!this.once.has(part) || onceOf(this.spec, part)!.includes(q.by!)) return [part, totals];
      const sum = totals.sum.slice(), isOut = this.fails.map((fail, r) => fail & heeds || !others.has(rows![r]!) ? 1 : 0);
      this.countOnce(part, undefined, 1, spans, 1, isOut).sum.forEach((n, p) => { for (const code of others) { sum[p * names!.length + code] = n; n = 0; } });
      return [part, { ...totals, sum }];
    }));
  }
  /** Something counted at a moment uses only the last date, unless the view shows every date. */
  private firstDate(part: string, q: Question) {
    return this.isRunning(part) ? 0 : this.showsFrom(part, q);
  }
  /** The same, but for something that's added up since the start, it's the date the number is about. */
  private showsFrom(part: string, q: Question) { return !q.eachDate && this.isLast(part) ? this.to : this.from; }

  /** Whether this view has a number of its own on this date. One about shape has it when any row has a place on its scale. */
  private hasNumber(q: Question, index: number, d: number) {
    const { starts, numbers } = this.small, placed = this.placed[index];
    if (placed?.units) return !!placed.units.loose.isThere[d];
    return (placed ? [weightOf(q)] : [q.value, ...(q.also ?? []).filter(a => a.isDrawn).map(a => a.value)].flatMap(name => partsOf(this.spec, name)!)).some(name => {
      const { marks } = numbers[name]!;
      for (let r = starts[d]!; r < starts[d + 1]!; r++) if ((!marks || marks[r]! & HAS_NUMBER) && !(placed && placed.codes[r]! % placed.many === placed.many - 1)) return true;
      return false;
    });
  }

  /** The last date a view shows. Projections only follow the newest real date. */
  private end(q: Question) { return q.ahead && this.to === this.real - 1 ? this.small.dates.length - 1 : this.to; }

  /** Adds up everything the needed views ask for, a date at a time. Views that heed the same filters share one list of the rows that pass. */
  private count(needed: boolean[]) {
    const { starts, numbers, coded } = this.small, lists = new Map<number, List>(), made = new Map<string, Totals>();
    let cells = 0;
    /** The ones that go on from date to date, once every date has its own total. */
    const running: { totals: Totals; width: number }[] = [];
    const tops: { all: Totals; totals: Totals; width: number; first: number; now: Float64Array }[] = [];
    /** The ones that go on from the date before. */
    const carried: { was: Totals & { now?: Float64Array }; totals: Totals }[] = [];
    /** Running numbers for names that all show, such as phases. Nobody has to have been in one. */
    const ordered: Totals[] = [];
    const rows = new Map<string, Int32Array>();
    /** Which joined date each of the table's dates is added to, or -1. */
    const rowsFor = (joined: Period[], isLastOnly: boolean) => {
      const key = `${joined.length} ${isLastOnly}`, found = rows.get(key) ?? new Int32Array(this.small.dates.length).fill(-1);
      if (!rows.has(key)) { joined.forEach((p, row) => found.fill(row, isLastOnly ? p.last : p.first, p.last + 1)); rows.set(key, found); }
      return found;
    };
    const jobs = this.questions.flatMap((q, index) => {
      if (!needed[index]) return [];
      if (q.shape?.per) { this.countEach(q, index); return []; }
      if (stagesOf(q)) return this.countFlow(q, index, lists, made, size => { if ((cells += size) > MOST_CELLS) fail(`"${columnsOf(q).join('", "')}" have too many names to follow from one to the next. Group some of them first.`); });
      const placed = this.placed[index], split = placed ?? (q.by ? coded[q.by] : undefined), width = placed?.width ?? (q.by ? coded[q.by]!.names.length : 1), last = this.end(q);
      const joined = this.each && q.eachDate && !q.grid ? this.shown(this.from, last) : undefined, height = joined?.length ?? (q.eachDate ? last - this.from + 1 : 1), size = height * width; // A heat table joins its own.
      const span = q.earlier ? this.spanFor(q) : undefined, tall = span ? q.eachDate ? span.last - span.start + 1 : 1 : 0;
      const alone = aloneIn(this.spec, q), partsFor = (values: string[]) => values.flatMap(value => partsOf(this.spec, value)!);
      const real = new Set(q.shape ? [weightOf(q)] : partsFor(this.valuesOf(q)));
      // Projections and their ranges only show on projected dates, so nothing before those is added up.
      const later = this.real, parts = [...new Set([...real, ...(q.ahead ? partsFor([q.ahead]) : []), ...alone, ...(alone.length ? [keyOf(alone)] : []), ...(this.floor ? [this.floor, ...(q.shape ? [] : this.valuesOf(q).flatMap(name => this.sentIn(name)))] : [])])];
      if ((cells += (size + tall * width) * parts.flatMap(part => this.also(part)).length) > MOST_CELLS) fail(`${placed ? `${width / placed.many} names is` : `${height} dates by ${width} names is`} too much to chart. Group some of the names${placed ? "" : " or dates"} first.`);
      const heeds = this.heeds(q), list = lists.get(heeds) ?? { rows: new Uint32Array(this.longest), length: 0 };
      lists.set(heeds, list);
      const kept: Kept = this.totals[index] = { now: new Map(), before: new Map(), span }, own = q.shape ? [weightOf(q)] : partsOf(this.spec, q.value)!;
      const job = (part: string, into: Map<string, Totals>, size: number, start: number, first: number, last: number, name = part, rowOf?: Int32Array, isRunning = !!q.eachDate && this.isRunning(part)) => {
        const { values, marks } = numbers[part]!, key = JSON.stringify([heeds, q.by, q.shape && scaleKey(q), part, !!q.eachDate, size, start, first, last, rowOf && [...rows.values()].indexOf(rowOf), isRunning]), same = made.get(key);
        // Views often share a number, such as a target or the count behind it, so it's added up once.
        if (same) { into.set(name, same); return []; }
        const totals = noTotals(size);
        into.set(name, totals); made.set(key, totals);
        const isMost = part.startsWith(MOST) && !q.eachDate;
        let now: Float64Array | undefined = isMost ? new Float64Array(size) : undefined;
        if (this.sofar && !q.eachDate && first === 0) {
          const own = JSON.stringify([heeds, q.by, part, into === kept.now]), was = this.sofar.get(own);
          if (was && was.last < last) { first = was.last + 1; now = was.now; carried.push({ was, totals }); }
          this.sofar.set(own, { ...totals, last, ...(now && { now }) });
        }
        const adds = { list, codes: split?.codes, values, marks, last, add: this.onceIn(part, split?.codes, width, heeds) ?? (marks ? split ? addMarkedSplit : addMarkedAll : split ? addSplit : addAll) };
        if (isMost) {
          // Every date needs its own total first, even when only one is showing.
          const all = noTotals((last + 1 - first) * width);
          totals.sum.fill(-Infinity);
          tops.push({ all, totals, width, first, now: now! });
          return [{ ...adds, totals: all, step: width, start: first, first }];
        }
        // With small counts hidden, one with no rows has to look like it.
        if (q.order && !this.floor && this.isRunning(part)) ordered.push(totals);
        if (isRunning) { running.push({ totals, width }); first = 0; rowOf = Int32Array.from(this.small.dates, (_, d) => rowOf ? d < start ? 0 : rowOf[d]! : Math.max(0, d - start)); }
        return [{ ...adds, totals, step: q.eachDate ? width : 0, start, first, rowOf }];
      };
      // The count behind a number covers the fewest dates that any part of the number does.
      const runs = this.runs(q), fewest = (first: (part: string) => number) => Math.max(...(runs ? [...real] : own).map(first), ...(this.floor && this.floor !== ROWS ? [first(this.floor)] : []));
      const firstNow = (part: string) => q.shape ? this.firstOf(q) : part === this.floor && !own.includes(part) ? fewest(p => this.firstDate(p, q)) : real.has(part) || !q.ahead ? this.firstDate(part, q) : Math.max(this.from, later);
      return [
        ...parts.flatMap(part => this.also(part).flatMap(name => job(name, kept.now, size, this.from, firstNow(part), last, name, joined && rowsFor(joined, this.isLast(part) && !this.isRunning(part))))),
        ...(runs && !q.eachDate && fewest(p => this.firstDate(p, q)) > 0 ? job(this.floor!, kept.now, size, this.from, 0, last, COUNTED) : []),
        ...(runs && q.eachDate ? job(this.floor!, kept.now, size, this.from, 0, last, COUNTED, joined && rowsFor(joined, false), true) : joined && this.needsCounted(q) ? job(this.floor!, kept.now, size, this.from, firstNow(this.floor!), last, COUNTED, rowsFor(joined, true)) : []),
        ...(span ? [...new Set([...own, ...(this.floor ? [this.floor] : [])])].flatMap(part => this.also(part).flatMap(name => job(name, kept.before, tall * width, span.start, own.includes(part) ? span.first(part) : fewest(span.first), span.last))) : []),
        ...(span && runs && q.eachDate ? job(this.floor!, kept.before, tall * width, span.start, 0, span.last, COUNTED, undefined, true) : []),
      ];
    });
    // These sums start at -0, and adding any number to that takes the minus away. So a sum says by itself whether any rows went in, and nothing has to be marked for each row.
    const plain = jobs.flatMap(({ add, totals }) => add === addSplit ? [totals] : []);
    for (const { sum } of plain) sum.fill(-0);
    for (const { was, totals: { sum, marks } } of carried) for (let at = 0; at < sum.length; at++) if (was.now || was.marks[at]) { sum[at] = was.sum[at]!; marks[at] = was.marks[at]!; }
    addUp(starts, this.fails, lists, together(jobs));
    const going = new Set(running.map(r => r.totals));
    for (const totals of plain) if (!going.has(totals)) tell(totals);
    for (const { totals, width } of running) goOn(totals, width, plain.includes(totals));
    for (const { all, totals, width, first, now } of tops) for (let k = 0; k < width; k++) {
      let sum = now[k]!, most = totals.sum[k]!;
      const since = this.isStepping ? this.since : this.from, isPart = this.each && startOf(this.periodAt(since).name).slice(0, this.small.dates[since]!.length) < this.small.dates[since]!;
      // A week that starts before its first row has what was there already.
      for (let d = first, at = k; at < all.sum.length; d++, at += width) { if (d === since && isPart) most = sum; sum += all.sum[at]!; totals.marks[k]! |= all.marks[at]!; if (d >= since) most = Math.max(most, sum); }
      totals.sum[k] = most; now[k] = sum;
    }
    for (const { marks } of ordered) for (let at = 0; at < marks.length; at++) marks[at]! |= HAS_NUMBER;
    this.questions.forEach((q, index) => {
      const kept = this.totals[index], span = kept?.span;
      if (needed[index] && kept && this.few.size) for (const all of [kept.now, kept.before, ...kept.pairs ?? [], ...kept.every ?? []]) this.withFew(all);
      if (needed[index] && kept && !q.eachDate && this.runs(q) && kept.now.has(COUNTED)) {
        // How many are there now comes from every row so far. Where nothing happened on the dates showing, those are the count behind it.
        const recent = kept.now.get(this.floor!)!, all = kept.now.get(COUNTED)!;
        kept.now.set(COUNTED, { sum: all.sum.map((n, at) => recent.marks[at] ? recent.sum[at]! : n), marks: all.marks });
      }
      if (!needed[index] || !span?.joins) return;
      kept!.before = this.joinTotals(q, kept!.before, span.joins, span.start, q.by ? coded[q.by]!.names.length : 1); kept!.span = { ...span, start: 0 }; // Its totals are in the order of `joins` now.
    });
  }

  /** Adds up the value for each unit, such as each application, and counts how many are at each place on a scale made for those totals. One with a missing number has no total. */
  private countEach(q: Question, index: number) {
    const placed = this.placed[index]!, { codes, width, to, loose: { starts, rows, values, marks, held: weights } } = placed.units!, { fails, small: { coded } } = this, heeds = this.heeds(q), end = starts[this.to + 1]!;
    const sums = new Float64Array(width), seen = new Uint8Array(width), there = new Uint32Array(width), held = weights && new Float64Array(width), names = q.by ? coded[q.by]!.names.length : 1;
    for (let r = starts[this.firstOf(q)]!; r < end; r++) if (!(fails[rows[r]!]! & heeds)) { const at = codes[r]!; sums[at]! += values[r]!; seen[at]! |= marks ? marks[r]! : HAS_NUMBER; if (held) held[at]! += weights![r]!; }
    // The ones with rows move to the front, in place, because there can be millions of them.
    let found = 0;
    for (let at = 0; at < width; at++) if (seen[at] && (held?.[at] !== 0 || seen[at]! & HAS_GAP)) { sums[found] = seen[at]! & HAS_GAP ? NaN : sums[at]!; there[found++] = at; }
    const totals = tidySums(sums.subarray(0, found));
    // With small counts hidden, a name with too few has no part in the scale, or its ends would say about where those are.
    const few = new Float64Array(names);
    if (this.floor) for (let i = 0; i < found; i++) if (!Number.isNaN(totals[i]!)) few[to ? to[there[i]!]! : 0]!++;
    const seenBy = this.floor ? totals.filter((_, i) => few[to ? to[there[i]!]! : 0]! >= this.spec.hide!.below) : totals;
    // From date to date, the scale stays the one for all of them. A filter that leaves nothing keeps the last one. Whether it's logarithmic is decided once, like any other column's.
    const isKnown = seenBy.some(n => !Number.isNaN(n));
    if (!this.isStepping && isKnown || !placed.many) {
      placed.axis = axisFor(seenBy, format(specOf(this.spec, q.value).format), { log: placed.isLog, ...q.shape!.scale } as AskedScale);
      if (isKnown) placed.isLog ??= placed.axis.isLog;
      placed.many = stepsIn(placed.axis) + EXTRA; placed.width = placed.many * names;
    }
    const { axis, many } = placed, steps = stepsIn(axis), places = placesOn(axis, totals), counts: Totals = noTotals(placed.width);
    const { sum, marks: has } = counts, lowest = placed.lowest = new Float64Array(names).fill(Infinity), highest = placed.highest = new Float64Array(names).fill(-Infinity), below = this.floor ? -1 : steps + BELOW, above = this.floor ? -1 : steps + ABOVE;
    for (let i = 0; i < found; i++) {
      const code = to ? to[there[i]!]! : 0, place = places[i]!, cell = code * many + place;
      sum[cell]!++; has[cell] = HAS_NUMBER;
      if (place === below) lowest[code] = Math.min(lowest[code]!, totals[i]!); else if (place === above) highest[code] = Math.max(highest[code]!, totals[i]!);
    }
    this.totals[index] = { now: new Map([[ROWS, counts]]), before: new Map() };
  }

  /** What there is to add up for a question with stages. */
  private countFlow(q: Question, index: number, lists: Map<number, List>, made: Map<string, Totals>, claim: (cells: number) => void): Job[] {
    const { value } = q, own = partsOf(this.spec, value)!, stages = stagesOf(q)!, kept = this.totals[index] ??= { now: new Map(), before: new Map() }, pairs = this.pairs[index]!, heeds = this.heeds(q), floor = this.floorOf(q), columns = [...new Set([...own.flatMap(part => this.also(part)), ...(floor ? [floor] : [])])], isOwn = (part: string) => own.some(name => this.also(name).includes(part));
    const isTwice = this.floor && !q.stages, empty = () => pairs.map(() => new Map<string, Totals>()), wide = this.without(q, stages);
    // Room for both is claimed even when no filter is on yet, so a dashboard that loads never runs out when someone chooses a name.
    claim(pairs.reduce((sum, { width }) => sum + width, 0) * columns.length * (isTwice ? 2 : 1));
    kept.pairs = empty(); kept.every = isTwice && wide !== heeds ? empty() : undefined;
    const add = (heeds: number, into: Map<string, Totals>[]) => pairs.flatMap(({ codes, width }, pair) => columns.flatMap((part): Job[] => {
      // The count behind a number covers the same dates.
      const first = Math.max(...(isOwn(part) ? [] : own.map(p => this.firstDate(p, q))), part === ROWS ? 0 : this.firstDate(part, q)), key = JSON.stringify([heeds, stages[pair], stages[pair + 1], part, first]), same = made.get(key);
      if (same) { into[pair]!.set(part, same); return []; }
      const { values, marks } = this.small.numbers[part]!, totals = noTotals(width), list = lists.get(heeds) ?? { rows: new Uint32Array(this.longest), length: 0 };
      lists.set(heeds, list); into[pair]!.set(part, totals); made.set(key, totals);
      return [{ list, codes, values, marks, totals, step: 0, start: 0, first, last: this.to, add: this.onceIn(part, codes, width, heeds) ?? (marks ? addMarkedSplit : addSplit) }];
    }));
    return [...add(heeds, kept.pairs), ...(kept.every ? add(wide, kept.every) : [])];
  }

  /** The names around the chosen ones, when those are further down the list than it shows. `all` has the largest first, or the earliest when it's dates, and then the last ones are the ones that show. Chosen names that are far apart don't fit in one part of the list. */
  private nearTo({ most, around, above }: Question, all: number[], isIn: (code: number) => boolean, isTime: boolean) {
    const at = all.flatMap((code, i) => isIn(code) ? [i] : []), first = at[0], last = at.at(-1);
    if (!around || last === undefined || (isTime ? all.length - 1 - first! : last) < (above === undefined ? most! - 1 : around) || last - first! >= around) return;
    const start = Math.min(all.length - around, Math.round((first! + last - around + 1) / 2)), before = Math.max(0, start - (above ?? 0)), end = start + most! - 1;
    if (before + Math.max(0, all.length - end) === 1) return { shown: all, rest: [], before: 0 }; // "Others" never stands for a single name.
    return { shown: all.slice(before, end), rest: [...all.slice(0, before), ...all.slice(end)], before };
  }

  /** Picks which names to show, and puts them in order. With `isAll`, the ones someone left out are in it too. When a chart compares, the chosen ones always have a place. */
  private choose(q: Question, parts: Totals[], names: string[], dates: number, ahead: Totals[], end: number, hidden: Uint8Array | undefined, key: string, isAll = false) {
    const all = names.map((_, code) => code);
    if (!q.by) return { items: [{ name: "" }], codes: [all], largerInOthers: false };
    const width = names.length, latest = (dates - 1) * width, canHide = !!this.spec.hide;
    // Hidden numbers go last, by name, or their order would say which is larger.
    const [{ sum, marks }, bottom] = parts as [Totals, Totals?], sizeOf = (code: number) => bottom ? read(parts, [code], latest).value : marks[latest + code]! & HAS_NUMBER ? sum[latest + code]! : NaN;
    const rank = new Float64Array(width);
    for (let code = 0; code < width; code++) { const value = sizeOf(code); rank[code] = Number.isNaN(value) || hidden?.[latest + code] ? -Infinity : value; }
    if (this.isStepping) {
      const picked = this.picked.get(key)!, { items, codes } = picked, most = Math.max(...codes.flatMap((group, k) => isOthers(items[k]!) ? [] : group.map(code => rank[code]!)));
      return { ...picked, largerInOthers: codes.some((group, k) => isOthers(items[k]!) && (canHide || group.some(code => rank[code]! > most))) };
    }
    // A second date's are in order by time, and the latest have the first places.
    const isTime = isSecond(this.spec.columns[q.by]);
    const bySize = (a: number, b: number) => isTime ? b - a : rank[a] === rank[b] ? a - b : rank[b]! - rank[a]!;
    // With some below zero, the ones closest to zero are joined, and both ends show.
    const isSigned = !isTime && rank.some(n => n < 0 && n > -Infinity), far = (code: number) => isSigned ? rank[code] === -Infinity ? -1 : Math.abs(rank[code]!) : 0;
    const hasRows = (code: number) => {
      for (let at = code; at < dates * width; at += width) if (parts.some(p => p.marks[at])) return true;
      // Something new can have projections and nothing else yet.
      for (let at = code + dates * width; at < end * width; at += width) if (ahead.some(p => p.marks[at]! & HAS_NUMBER)) return true;
      return false;
    };

    if (q.order) { const picked = this.named(q.by, q.order.map(name => names.indexOf(name)), []); this.picked.set(key, picked); return { ...picked, largerInOthers: false }; }
    const isIn = isAll ? undefined : this.isIn(q.by) ?? this.holds(q), found = all.filter(code => (!isIn || q.isCompared || isIn(code)) && hasRows(code));
    // "Others" takes one of the places, so it never stands for a single name.
    const places = q.most && found.length > q.most ? q.most - 1 : found.length, isCut = places < found.length;
    // Sorting thousands of names to show 11 of them would take most of the time.
    const sorted = isSigned ? found.sort((a, b) => far(b) - far(a) || bySize(a, b)) : isCut && !isIn ? largestFirst(found, places, bySize) : found.sort(bySize);
    const present = isIn ? [...sorted.filter(isIn), ...sorted.filter(code => !isIn(code))] : sorted, near = isIn && !isSigned && (isCut || q.above !== undefined) && this.nearTo(q, isTime ? sorted.toReversed() : sorted, isIn, isTime);
    const { shown, rest, before } = near || { shown: present.slice(0, places).sort(isTime ? (a, b) => a - b : bySize), rest: present.slice(places), before: 0 }, picked = { ...this.named(q.by, shown, rest), before };
    this.picked.set(key, picked);
    return { ...picked, largerInOthers: rest.some(code => canHide || shown.every(other => rank[code]! > rank[other]!)) };
  }
}

/** The first few in order, and then the rest as they came. */
function largestFirst(all: number[], few: number, compare: (a: number, b: number) => number) {
  const first: number[] = [], rest: number[] = [];
  for (const one of all) {
    if (first.length === few && compare(one, first.at(-1)!) > 0) { rest.push(one); continue; }
    first.splice(first.findLastIndex(other => compare(other, one) < 0) + 1, 0, one);
    if (first.length > few) rest.push(first.pop()!);
  }
  return [...first, ...rest];
}

type Picked = { items: Item[]; codes: number[][]; before?: number };

function widen(extent: Extent, { items, values, status, also, earlier, flow }: Answer) {
  if (flow) {
    const [from, to] = flow.stages.map(s => s.items.map(item => isOthers(item) ? "" : item.name)) as [string[], string[]], gone = new Map<string, number>();
    for (const { value, ...link } of flow.links) if (value > 0) {
      const [a, b] = [from[link.from]!, to[link.to]!], isGone = !from.includes(b), many = value + (isGone ? gone.get(a) ?? 0 : 0);
      if (isGone) gone.set(a, many);
      (extent.ways ??= new Map()).set(keyOf([a, b]), [a, b]);
      extent.low = 0; extent.high = Math.max(extent.high, many); // What left for good is shown together.
    }
    return;
  }
  const lists = [values, ...[...also, ...(earlier ? [earlier] : [])].map(o => o.values)], { each } = extent;
  values.forEach((v, k) => {
    const item = items[k]!, name = isOthers(item) ? "" : item.name;
    if (each && !each.has(name)) each.set(name, noExtent());
    let low = Infinity, high = -Infinity;
    for (const list of lists) { const n = list[k]!; if (n < low) low = n; if (n > high) high = n; }
    if (low <= high && !isOthers(item)) extent.named = [Math.min(extent.named?.[0] ?? low, low), Math.max(extent.named?.[1] ?? high, high)];
    for (const e of each ? [extent, each.get(name)!] : [extent]) {
      if (Number.isNaN(v)) e.gaps.add(status[k]!);
      if (each) for (const o of also) if (Number.isNaN(o.values[k]!)) (e.gapsBeside ??= new Set()).add(o.status[k]!);
      for (let i = 0; i <= also.length; i++) { const n = lists[i]![k]!; if (!(n <= e.highs[i]!)) e.highs[i] = Number.isNaN(n) ? e.highs[i] ?? -Infinity : n; if (!(n >= e.lows[i]!)) e.lows[i] = Number.isNaN(n) ? e.lows[i] ?? Infinity : n; }
      if (low <= high) { e.low = Math.min(e.low, low); e.high = Math.max(e.high, high); e.apart = Math.max(e.apart, high - low); }
    }
  });
}

/** The pairs of names that some row has. `codes` is each row's pair, and `from` and `to` are the names in each. */
type Pair = { codes: Codes; from: Codes; to: Codes; width: number };
/** With many names, most pairs never meet, so only the ones that do get a place. */
function pairsOf([a, b]: [CodedColumn, CodedColumn], labels: string[], rows: number): Pair {
  const wide = b.names.length, all = a.names.length * wide;
  if (all > MOST_CELLS) fail(`"${labels.join('" and "')}" have too many names to follow from one to the next. Group some of them first.`);
  const place = new Uint32Array(all);
  for (let r = 0; r < rows; r++) place[a.codes[r]! * wide + b.codes[r]!] = 1;
  const width = place.reduce((sum, n) => sum + n, 0), from = codesFor(a.names.length, width), to = codesFor(wide, width), codes = codesFor(width, rows);
  for (let at = 0, n = 0; at < all; at++) if (place[at]) { from[n] = Math.floor(at / wide); to[n] = at % wide; place[at] = n++; }
  for (let r = 0; r < rows; r++) codes[r] = place[a.codes[r]! * wide + b.codes[r]!]!;
  return { codes, from, to, width };
}

/** A column, when all that matters about its names is how many there are. */
type Names = { codes: Codes; names: { length: number } };
/** For each row, the one before it with the same names in both columns, or -1. */
function beforeIn(a: Names, b: Names) {
  // Rows with the same name in the first column are put next to each other, so each name in the second only has to remember the last row it was in.
  const rows = a.codes.length, from = new Uint32Array(a.names.length + 1), order = new Uint32Array(rows), last = new Int32Array(b.names.length).fill(-1), before = new Int32Array(rows);
  for (let r = 0; r < rows; r++) from[a.codes[r]! + 1]!++;
  for (let at = 1; at < from.length; at++) from[at]! += from[at - 1]!;
  for (let r = 0; r < rows; r++) order[from[a.codes[r]!]!++] = r;
  for (const r of order) { const was = last[b.codes[r]!]!; before[r] = was >= 0 && a.codes[was] === a.codes[r] ? was : -1; last[b.codes[r]!] = r; }
  return before;
}
/** Two columns as one, with a code for each pair of names. */
function bothOf(a: Names, b: Names): Names {
  const wide = b.names.length, all = a.names.length * wide;
  // When there aren't many more pairs than rows, each pair can have a code, and nothing has to be looked up.
  if (all <= a.codes.length * 4) { const codes = new Uint32Array(a.codes.length); for (let r = 0; r < codes.length; r++) codes[r] = a.codes[r]! * wide + b.codes[r]!; return { codes, names: { length: all } }; }
  const before = beforeIn(b, a), codes = new Uint32Array(before.length);
  let many = 0;
  for (let r = 0; r < codes.length; r++) codes[r] = before[r]! < 0 ? many++ : codes[before[r]!]!;
  return { codes, names: { length: many } };
}

const looseKey = ({ value, shape }: Question) => keyOf(["loose", value, shape!.per!, shape!.only ?? ""]);
/** The rows a question adds up for each unit. With `only`, one that has nothing to add and nothing in it can't change anything, so it's left out. That's half of them in a process. */
function looseIn({ spec, coded, numbers, rows: many }: Table, { value, shape }: Question): Loose {
  const { codes: days, names: dates } = coded[spec.date]!, { codes: units, names } = coded[shape!.per!]!, sent = numbers[value]!, weights = shape!.only === undefined ? undefined : numbers[shape!.only]!;
  const starts = new Uint32Array(dates.length + 1), isThere = new Uint8Array(dates.length), counts = (r: number) => !weights || sent[r] !== 0 || !!weights[r];
  let hasGaps = false;
  for (let r = 0; r < many; r++) { if (counts(r)) starts[days[r]! + 1]!++; if (sent[r] === sent[r]) isThere[days[r]!] = 1; else hasGaps = true; }
  for (let d = 0; d < dates.length; d++) starts[d + 1]! += starts[d]!;
  const size = starts[dates.length]!, next = starts.slice(), rows = new Uint32Array(size), codes = codesFor(names.length, size), values = new Float64Array(size), marks = hasGaps ? new Uint8Array(size) : undefined, held = weights && new Float64Array(size);
  for (let r = 0; r < many; r++) if (counts(r)) {
    const at = next[days[r]!]!++, n = sent[r]!;
    rows[at] = r; codes[at] = units[r]!; values[at] = n || 0;
    if (marks) marks[at] = n === n ? HAS_NUMBER : HAS_GAP;
    if (held) held[at] = weights![r] || 0;
  }
  return { starts, rows, codes, values, marks, held, isThere };
}

/** Counts 1 for each row that has any, and says which rows are the same one, such as an application in one phase. Most have only one row that counts. Those are 0, with the rows that don't count, so they can still be merged and added up. */
function repeatsIn(columns: Names[], count: Float32Array): CodedColumn {
  const { codes, names } = columns.reduce(bothOf), times = new Uint32Array(names.length);
  for (let r = 0; r < count.length; r++) if (count[r]) { count[r] = 1; times[codes[r]!]!++; }
  let many = 1;
  for (let at = 0; at < times.length; at++) times[at] = times[at]! > 1 ? many++ : 0;
  const own = codesFor(many, count.length);
  for (let r = 0; r < own.length; r++) if (count[r]) own[r] = times[codes[r]!]!;
  return { codes: own, names: new Array<string>(many) };
}

/** Adds up totals that belong together. `to` says where each one goes, or -1 for nowhere. */
function regroup({ sum, marks, few }: Totals, size: number, to: (at: number) => number): Totals {
  const all: Totals = noTotals(size);
  if (few) all.few = regroup(few, size, to);
  for (let at = 0; at < sum.length; at++) if (marks[at]) { const cell = to(at); if (cell < 0) continue; all.sum[cell]! += sum[at]!; all.marks[cell]! |= marks[at]!; }
  return all;
}

/** Puts names in order, with "Q2" before "Q10". */
export const inOrder = new Intl.Collator("en", { numeric: true }).compare;
/** How many of some names are in one place. */
const sumAt = ({ sum }: Totals, codes: number[], many: number, place: number) => codes.reduce((total, code) => total + sum[code * many + place]!, 0);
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
  if (bottom.value === 0) return { value: NaN, status: top.value !== 0 ? STATUS.dividedByZero : [top, bottom].some(c => c.status === STATUS.partial) ? STATUS.missing : STATUS.nothing };
  return { value: top.value / bottom.value, status: Math.max(top.status, bottom.status) };
}

/** Such as "2025-02-28", a year before "2026-02-28". February 29 becomes 28. */
function yearsBefore(date: string, years: number) {
  const moved = `${String(Number(date.slice(0, 4)) - years).padStart(4, "0")}${date.slice(4)}`;
  return moved.endsWith("-02-29") && new Date(moved).toISOString().slice(0, 10) !== moved ? moved.replace("-29", "-28") : moved;
}
/** Where the first date on or after this one is, or with `isAlso`, the first one after it. The dates are in order, so it halves the list each time. */
function placeAfter(dates: string[], date: string, isAlso = false) {
  let low = 0, high = dates.length;
  while (low < high) { const middle = low + high >> 1; if (dates[middle]! < date || isAlso && dates[middle] === date) low = middle + 1; else high = middle; }
  return low;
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

/** The name of a scale. Like the ones above, no real column has it. */
const scaleOf = (value: string, scale: AskedScale = {}) => `\0${JSON.stringify([value, scale.from, scale.to, scale.log, scale.zero])}`;
const scaleKey = ({ value, shape }: Question) => scaleOf(value, shape!.scale) + (shape!.along ? scaleOf(shape!.along.value, shape!.along.scale) : "");
/** The column that says how many each row stands for. */
const weightOf = ({ shape }: Question) => shape!.count ?? ROWS;
/** What's off a scale depends on what counts, too. */
const offKey = (q: Question) => scaleKey(q) + weightOf(q);
/** A column or a rate, by its name. */
export const specOf = ({ columns, rates = {} }: TableSpec, name: string) => (Object.hasOwn(rates, name) ? rates[name]! : columns[name]!) as RateSpec | NumberSpec;
/** A value for every row sent. A rate is worked out for each one. */
function eachRow({ spec, numbers }: Table, value: string) {
  const [top, bottom] = partsOf(spec, value)!.map(part => numbers[part]!);
  return bottom ? Float64Array.from(top!, (v, r) => bottom[r] === 0 ? NaN : v / bottom[r]!) : top!;
}

/** Such as "2026-Q1", for a date in it. */
const spanOf = (date: string, each: Each) => each === "date" ? date : periodOf(date, each);
/** Some of the table's dates, joined, by where the first and last are. */
type Dates = { first: number; last: number };
type Period = Dates & { name: string; /** What `cutOf` found, or null when all of its days or months are there. */ cut?: { name: string; from: string; to: string; isLate: boolean; isEarly: boolean } | null };
function periodsIn(dates: string[], from: number, to: number, each: Increment = "day"): Period[] {
  const all: Period[] = [];
  for (let d = from; d < to; d++) { const name = periodOf(dates[d]!, each), last = all.at(-1); if (last?.name === name) last.last = d; else all.push({ name, first: d, last: d }); }
  return all;
}
/** Gives the date that should come before or after another, going by how far apart these dates usually are. So quarters without a January aren't short of one. */
function neighbors(all: string[], each?: Joined) {
  const middle = (at: number[]) => at.slice(1).map((n, i) => n - at[i]!).sort((a, b) => a - b)[at.length - 1 >> 1] ?? 0;
  const monthOf = (date: string) => Number(date.slice(0, 4)) * 12 + Number(startOf(date).slice(5, 7)) - 1, dayOf = (date: string) => timeOf(date) / 864e5;
  const months = middle([...new Set(all.map(monthOf))]) || 1, days = all[0]!.length > 7 ? middle(all.map(dayOf)) : 0;
  const weekday = (day: number) => new Date(day * 864e5).getUTCDay(), open = new Set(days && each ? all.map(date => weekday(dayOf(date))) : []), isExact = each === "week" || open.has(0) || open.has(6);
  return (date: string, way: 1 | -1) => {
    // When it has weekends, or the dates are weeks, the next day is missing unless the table never has that weekday.
    if (days && days < 28 && isExact) { let day = dayOf(date) + way * days; while (!open.has(weekday(day))) day += way; return dayAt(day * 864e5); }
    // Weekends and holidays leave short gaps, and those aren't missing days.
    if (days && days < 28) return dayAt((dayOf(date) + way * Math.max(5, days)) * 864e5);
    const month = Math.min(119999, Math.max(0, monthOf(date) + way * months)); // From year 0 to 9999, because dates are compared as text.
    return `${String(Math.floor(month / 12)).padStart(4, "0")}-${String(month % 12 + 1).padStart(2, "0")}`;
  };
}
/** Puts dates into columns: the shortest ones there's room for, or longer than asked when those are too many. `places` says which column each date is in. `all` are the dates there are without a filter, and `least` is how long the dashboard joins them. */
export function joinDates(dates: string[], asked?: Each, all = dates, least: Each = "date") {
  const cut = (each: Each) => dates.map(date => spanOf(date, each)), first = Math.max(EACH.indexOf(asked ?? "date"), EACH.indexOf(least)), most = asked ? MOST_ASKED : MOST_ACROSS, beside = neighbors(all);
  const each = EACH.slice(first).find(each => (each !== "week" || [asked, least].includes(each)) && new Set(cut(each)).size <= most) ?? "year", spans = cut(each), names = [...new Set(spans)];
  const columns = names.map((name): GridColumn => {
    const from = dates[spans.indexOf(name)]!, to = dates[spans.lastIndexOf(name)]!;
    return { name, from, to, isPart: [beside(from, -1), beside(to, 1)].some(date => spanOf(date, each) === name) };
  });
  return { each, columns, places: spans.map(span => names.indexOf(span)) };
}

/** The columns a question splits by. */
export const columnsOf = ({ by, stages, answers, across }: { by?: string; stages?: string[]; answers?: { column: string }; across?: string }) => stages ?? [by, answers?.column, across].filter(column => !!column) as string[];
/** The columns whose pairs a question counts: the stages of a flow, a survey's questions and answers, or both sides of a grid. */
const stagesOf = (q: Question) => q.stages ?? (q.answers || q.across ? columnsOf(q) : undefined);
/** The column a question still counts everything in, whatever is chosen: its names are shown as shares of all of them, or beside each other. */
const wholeOf = ({ by, stages, isCompared, isMoves, answers, grid, across }: Question) => isMoves ? stages![0] : isCompared ? by : answers?.column ?? (grid?.isWhole ? across : undefined);
/** The columns behind a value: itself, or the two halves of a rate. */
export function partsOf({ columns, rates = {} }: TableSpec, value: string): string[] | undefined {
  if (Object.hasOwn(rates, value)) return rates[value]!.divide;
  return Object.hasOwn(columns, value) && columns[value]!.type === "number" ? [value] : undefined;
}

/** The columns whose names a number counts once, if it does. */
const onceOf = ({ columns }: TableSpec, part: string) => (columns[part] as NumberSpec).once;
/** How a number column's dates combine. Anything else has no such thing. */
export const overTimeOf = ({ columns }: TableSpec, name: string) => Object.hasOwn(columns, name) ? (columns[name] as NumberSpec).overTime : undefined;
/** Whether a number is for one moment, such as how many are waiting, and not for every date that shows. */
export const isAtMoment = (spec: TableSpec, name: string) => ["last", "running"].includes(overTimeOf(spec, name)!);

/** The same table with only the columns these questions use, so the page doesn't hold on to the rest. */
export function slim(table: Table, questions: Question[], filters: string[]): Table {
  const { categories, numbers, added, apart } = columnsFor(table, questions, filters);
  const only = <T>(all: Record<string, T>, names: string[]) => Object.fromEntries(names.map(n => [n, all[n]!]));
  return { ...table, coded: only(table.coded, [table.spec.date, ...categories, ...apart, ...added.flatMap(part => onceOf(table.spec, part) ?? [])]), numbers: only(table.numbers, numbers) };
}

/** Refuses what one chart asks for, when the table can't answer it. */
export function checkColumns(table: Table, questions: Question[]) { columnsFor(table, questions, []); }

/** Checks what the views ask for, and lists the columns that takes. `added` leaves out numbers that are never added up, and `apart` has the ones that only say which rows go together. */
function columnsFor({ spec, coded }: Table, questions: Question[], filters: string[]) {
  const { columns, rates = {} } = spec, given = [...Object.keys(columns).filter(c => columns[c]!.type === "number" && isGiven(c)), ...Object.keys(rates)], categories = new Set(filters), numbers = new Set<string>(), added = new Set<string>(), apart = new Set<string>();
  for (const q of questions) {
    const { value, also = [], ahead, shape } = q;
    for (const column of [...columnsOf(q), ...(q.within ? [q.within.by] : [])]) categories.add(column);
    for (const name of [value, ...also.map(a => a.value), ...(ahead === undefined ? [] : [ahead]), ...(shape?.along ? [shape.along.value] : [])]) {
      const parts = partsOf(spec, name) ?? fail(`"${name}" isn't a number column or a rate.${near(name, given)} Choose one of: ${list(given)}.`);
      for (const part of parts) {
        numbers.add(part);
        if (shape) continue;
        if ((columns[part] as NumberSpec).across === "none") fail(`"${part}" can't be added up, so only a distribution or a density field can show it, or a curve with one row for each point.`);
        added.add(part);
        const { of } = columns[part] as NumberSpec; if (spec.hide && of) { numbers.add(of); added.add(of); } // What the rate left out can't be given away either.
      }
    }
    for (const [count, what] of [[shape?.count, "how many each row stands for"], [shape?.only, "which names to leave out"]] as const) if (count !== undefined) {
      if (!Object.hasOwn(columns, count) || (columns[count] as NumberSpec).across !== "sum") fail(`"${count}" can't say ${what}, because it isn't a number column that adds up.`);
      numbers.add(count); if (!shape!.per) added.add(count);
    }
    for (const { value, alone } of also) if (alone && Object.hasOwn(rates, value)) fail(`"${value}" is a rate, and a range needs number columns.`);
  }
  for (const { value, by, shape } of questions) if (shape?.per !== undefined) {
    const { per } = shape;
    if (!Object.hasOwn(columns, per) || columns[per]!.type !== "category") fail(`"${per}" can't say which rows go together, because it isn't a category column.`);
    if (per === by) fail(`"${per}" is used for the names and for what's added up in each. Use two different columns.`);
    if (partsOf(spec, value)!.length > 1) fail(`"${value}" is a rate, which can't be added up for each name in "${per}". Use a number column.`);
    if ((columns[value] as NumberSpec).across === "none") fail(`"${value}" can't be added up, so it has no total for each name in "${per}". Leave out per.`);
    if (spec.hide?.count) fail(`With per, each name in "${per}" counts as one, so hide can't have a count. Leave out count.`);
    apart.add(per);
  }
  // Two scales for one number have different ranges, and comparing them would show how many are in between.
  const scales = new Map<string, string>();
  if (spec.hide) for (const { value, shape } of questions) if (shape) for (const [name, scale] of [...(shape.per ? [] : [[value, shape.scale]]), ...(shape.along ? [[shape.along.value, shape.along.scale]] : [])] as [string, AskedScale?][]) {
    if ((scales.get(name) ?? scaleOf(name, scale)) !== scaleOf(name, scale)) fail(`"${name}" has two different scales. With hide on, comparing them could give small counts away, so use the same scale and the same zero in every chart.`);
    scales.set(name, scaleOf(name, scale));
  }
  if (spec.hide?.count) { numbers.add(spec.hide.count); added.add(spec.hide.count); }
  const usable = Object.keys(coded).filter(c => ["category", "groups"].includes(columns[c]!.type)), named = usable.filter(isGiven);
  for (const name of categories) if (!usable.includes(name)) fail(`"${name}" isn't a category or groups column, so views can't split or filter by it.${near(name, named)} These are: ${list(named)}.`);
  if (categories.size > 8) throw new SpecError("One dashboard can split and filter by up to 8 columns.");
  return { categories: [...categories], numbers: [...numbers], added: [...added], apart: [...apart].filter(name => !categories.has(name)) };
}

/** With more than 8 filters, a byte hasn't got the room. */
type Fails = Uint8Array | Uint32Array;
/** The next row that passes and is where its crowd is thin. It's a function of its own because the same loop beside the sorting ran at a fifth of the speed. */
function nextThin(codes: Codes, isThin: Uint8Array, fails: Fails, heeds: number, r: number, end: number) {
  while (r < end && (!isThin[codes[r]!] || fails[r]! & heeds)) r++;
  return r;
}

/** Lists the rows that pass. Every row is written, but the place only moves on after one that passes, so there's no branch to guess wrong. */
function passing(fails: Fails, heeds: number, start: number, end: number, rows: Uint32Array) {
  let length = 0;
  for (let i = start; i < end; i++) { rows[length] = i; length += (fails[i]! & heeds) - 1 >>> 31; }
  return length;
}

// One loop for each case, because asking "is it split?" and "is it missing?" on every row takes longer than the adding.
// Keep them as separate functions. One function that chooses inside made Chromium take twice as long (118 ms against 61).
type Add = (rows: Uint32Array, length: number, values: Float64Array, base: number, totals: Totals, codes?: Codes, rowMarks?: Uint8Array, also?: Job) => void;
const addNothing: Add = () => {};
type List = { rows: Uint32Array; length: number };
type Job = { list: List; codes?: Codes; values: Float64Array; marks?: Uint8Array; totals: Totals; step: number; start: number; first: number; last: number; /** Which row each date goes in, or -1, instead of counting from `start`. */ rowOf?: Int32Array | undefined; add: Add; also?: Job };
/** Goes through the rows once, one date at a time. It's apart from the code that sets the jobs up, because Chromium sometimes made the two together run at half the speed. */
function addUp(starts: Uint32Array, fails: Fails, lists: Map<number, List>, jobs: Job[]) {
  if (!jobs.length) return;
  const from = Math.min(...jobs.map(j => j.first)), to = Math.max(...jobs.map(j => j.last));
  // Chromium copies a function into this loop when it only ever sees one, and that made eight bar charts take twice as long. So it always sees two.
  jobs.unshift({ ...jobs[0]!, first: -Infinity, last: Infinity, add: addNothing });
  for (let d = from; d <= to; d++) {
    if (!jobs.some((j, i) => i > 0 && d >= j.first && d <= j.last)) continue; // Such as the months between a date and the one a year before.
    for (const [heeds, list] of lists) list.length = passing(fails, heeds, starts[d]!, starts[d + 1]!, list.rows);
    for (const { list, codes, values, marks, totals, step, start, first, last, rowOf, add, also } of jobs)
      if (d >= first && d <= last && !(rowOf && rowOf[d]! < 0)) add(list.rows, list.length, values, (rowOf ? rowOf[d]! : d - start) * step, totals, codes, marks, also);
  }
}
/** Marks the sums that rows went into. They started at -0. See `count`. */
function tell({ sum, marks }: Totals) { for (let at = 0; at < sum.length; at++) if (Object.is(sum[at], -0)) sum[at] = 0; else marks[at] = HAS_NUMBER; }
/** Adds each date to everything before it. Before a name's first row, nothing was there, and that's zero, so a name with any number has one on every date. */
function goOn({ sum, marks }: Totals, width: number, isPlain: boolean) {
  const now = new Float64Array(width).fill(-0), has = new Uint8Array(width);
  for (let base = 0; base < sum.length; base += width) for (let k = 0; k < width; k++) sum[base + k] = (now[k]! += sum[base + k]!) + 0; // Adding 0 takes the minus away.
  if (isPlain) for (let k = 0; k < width; k++) has[k] = Object.is(now[k], -0) ? 0 : HAS_NUMBER;
  else for (let at = 0, k = 0; at < marks.length; at++, k = k + 1 === width ? 0 : k + 1) marks[at] = has[k]! |= marks[at]!;
  for (let base = 0; base < marks.length; base += width) if (isPlain) marks.set(has, base); else for (let k = 0; k < width; k++) marks[base + k]! |= has[k]! & HAS_NUMBER;
}
const addAll: Add = (rows, length, values, base, { sum, marks }) => {
  let total = sum[base]!;
  for (let k = 0; k < length; k++) total += values[rows[k]!]!;
  sum[base] = total;
  if (length) marks[base] = HAS_NUMBER;
};
/** Its sums start at -0. See `count`. */
const addSplit: Add = (rows, length, values, base, { sum }, codes) => {
  for (let k = 0; k < length; k++) { const i = rows[k]!; sum[base + codes![i]!]! += values[i]!; }
};
/** Two numbers that go into the same places, in one trip through the rows. */
const addBoth: Add = (rows, length, values, base, { sum }, codes, _marks, also) => {
  const more = also!.values, count = also!.totals.sum;
  for (let k = 0; k < length; k++) { const i = rows[k]!, at = base + codes![i]!; sum[at]! += values[i]!; count[at]! += more[i]!; }
};
/** Joins jobs next to each other that go through the same rows into the same places, such as a number and the count behind it. */
function together(jobs: Job[]) {
  const all: Job[] = [];
  for (const job of jobs) {
    const last = all.at(-1);
    if (last?.add === addSplit && job.add === addSplit && (["list", "codes", "first", "last", "start", "step", "rowOf"] as const).every(k => last[k] === job[k])) all[all.length - 1] = { ...last, add: addBoth, also: job };
    else all.push(job);
  }
  return all;
}
// Missing numbers were stored as 0 with a mark, so there's nothing to ask here either.
const addMarkedAll: Add = (rows, length, values, base, { sum, marks }, _codes, rowMarks) => {
  let total = sum[base]!, mark = marks[base]!;
  for (let k = 0; k < length; k++) { const i = rows[k]!; total += values[i]!; mark |= rowMarks![i]!; }
  sum[base] = total; marks[base] = mark;
};
const addMarkedSplit: Add = (rows, length, values, base, { sum, marks }, codes, rowMarks) => {
  for (let k = 0; k < length; k++) { const i = rows[k]!, at = base + codes![i]!; sum[at]! += values[i]!; marks[at]! |= rowMarks![i]!; }
};
/** Counts each one once in the same place and dates: only when no row before it there passes. `before` is from `beforeIn`, and every base has dates of its own. */
const addOnce = (before: Int32Array, fails: Fails, heeds: number): Add => {
  let now = -1, start = 0;
  return (rows, length, values, base, { sum, marks }, codes, rowMarks) => {
    if (length && base !== now) { now = base; start = rows[0]!; }
    for (let k = 0; k < length; k++) {
      const i = rows[k]!, at = base + (codes ? codes[i]! : 0);
      let was = before[i]!;
      while (was >= start && fails[was]! & heeds) was = before[was]!;
      marks[at]! |= rowMarks ? rowMarks[i]! : HAS_NUMBER;
      if (was < start) sum[at]! += values[i]!;
    }
  };
};
