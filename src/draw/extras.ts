// What a chart can show besides its own numbers: a target, something to compare with, and projections.
import { isOthers, STATUS, type Answer, type Question } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { readDate, type Format } from "../data/format.ts";
import { lower, upper } from "./words.ts";

/** At least `min`, at most `max`, or between them. Each is a number, or a column or rate that holds one. */
export type Target = { min?: number | string; max?: number | string };
/** What's expected after the day the data describes. `value` is a column or a rate. `low` and `high` are columns. */
export type Projection = { value: string; /** How sure each range is, such as 95 for 95%. */ ranges?: { level: number; low: string; high: string }[] };
export type ExtraSpec = {
  target?: Target;
  /** A column or rate to measure the difference from, such as a plan. */
  compare?: string;
  projection?: Projection;
};
type At = (at: number) => number;
/** The same things, ready to read at any place in the answer's `values`. */
export type Extras = {
  min?: At; max?: At;
  compare?: { label: string; at: At };
  /** Widest first. */
  ranges: { level: number; low: At; high: At; /** True where several rows were combined, so there's no range. */ isMixed(at: number): boolean; /** Drawn darker. */ isInner: boolean }[];
  /** True when some of the rows behind a target or comparison had no number. */
  isPartial(name: string | number | undefined, at: number): boolean;
  hasGaps: boolean;
  /** True when a target with a fixed number is put away, because filters changed what the total covers. */
  isPaused: boolean;
};

/** Checks these settings, and says which columns they need. */
export function askFor({ kind, title, by, target, compare, projection }: { kind: string; title: string; by?: string } & ExtraSpec): Pick<Question, "also" | "ahead"> {
  const also: { value: string; alone?: boolean }[] = [], where = `"${title}"`;
  if (kind === "overlap" && (target || compare || projection)) fail(`${where} is a donut, which can't show a target, a comparison or projections. Use bars or a trend.`);
  if (target && compare !== undefined) fail(`${where} can show a target or a comparison, and not both.`);
  if (target) {
    onlyThese(target, ["min", "max"], `The target of ${where}`);
    const limits = [target.min, target.max].filter(l => l !== undefined);
    if (!limits.length) fail(`The target of ${where} needs a min, a max or both.`);
    for (const limit of limits) {
      if (typeof limit === "string") also.push({ value: limit });
      else if (!Number.isFinite(limit)) fail(`The target of ${where} is "${limit}". Use a number, or the name of a column.`);
    }
    if (typeof target.min === "number" && typeof target.max === "number" && target.min > target.max) fail(`The target of ${where} has a min above its max.`);
    if (kind === "trend" && by && also.length) fail(`${where} has a line for each name, so its target has to be one number for all of them. Leave out by, or use bars.`);
  }
  if (compare !== undefined) {
    if (kind === "trend" && by) fail(`${where} has a line for each name, so it can't show the difference from "${compare}" too. Leave out by, or use bars.`);
    also.push({ value: compare });
  }
  if (!projection) return { also };
  if (kind !== "trend") fail(`${where} can't show projections. Only a trend can.`);
  onlyThese(projection, ["value", "ranges"], `The projection of ${where}`);
  const { ranges = [] } = projection;
  if (!Array.isArray(ranges) || ranges.length > 2) fail(`The projection of ${where} can have up to 2 ranges.`);
  if (ranges.length && by) fail(`${where} has a line for each name, so there's no room for ranges. Leave out by, or the ranges.`);
  for (const range of ranges) {
    onlyThese(range, ["level", "low", "high"], `A range in ${where}`);
    if (!(range.level > 0 && range.level < 100)) fail(`A range in ${where} has the level "${range.level}". Use a percentage, such as 95.`);
  }
  // Ranges of several rows can't be added up. The result would be too wide, or too narrow.
  for (const { low, high } of widestFirst(ranges)) also.push({ value: low, alone: true }, { value: high, alone: true });
  return { also, ahead: projection.value };
}
const widestFirst = (ranges: NonNullable<Projection["ranges"]>) => [...ranges].sort((a, b) => b.level - a.level);

/** `isPaused` is true when filters are on that would make one fixed number the wrong target. Then the whole target is put away, because half of a range would be a different target. */
export function readExtras(spec: { kind: string; title: string; by?: string } & ExtraSpec, answer: Answer, labelOf: (value: string) => string, isPaused: boolean): Extras {
  const { target, compare, projection } = spec, { also } = askFor(spec), { projected, items, dates } = answer, hasEnded = projected === dates.length;
  const numbers = (name: string, alone = false) => answer.also[also!.findIndex(a => a.value === name && !!a.alone === alone)]!;
  const column = (name: string, alone?: boolean): At => { const { values } = numbers(name, alone); return at => values[at]!; };
  isPaused &&= typeof target?.min === "number" || typeof target?.max === "number";
  const limit = (l?: number | string) => l === undefined || isPaused ? undefined : typeof l === "string" ? column(l) : () => l;
  const besides = [target?.min, target?.max, compare].filter(l => typeof l === "string").map(l => numbers(l).status.subarray(0, projected * items.length));
  return {
    isPaused, min: limit(target?.min), max: limit(target?.max), compare: compare === undefined ? undefined : { label: labelOf(compare), at: column(compare) },
    isPartial: (name, at) => typeof name === "string" && numbers(name).status[at] === STATUS.partial,
    hasGaps: !isPaused && besides.some(status => status.some(s => s === STATUS.partial || s === STATUS.missing)),
    // Without projected dates showing, there's nothing for a range to say.
    ranges: hasEnded ? [] : widestFirst(projection?.ranges ?? []).map(({ level, low, high }, i, { length }) => {
      const { status } = numbers(low, true);
      return { level, low: column(low, true), high: column(high, true), isMixed: at => status[at] === STATUS.mixed, isInner: i > 0 || length === 1 };
    }),
  };
}

type Verdict = "met" | "below" | "above";
/** How far one number is from another. Adding up decimals leaves tiny errors, and those aren't a difference. */
function gap(value: number, other: number) {
  const difference = value - other;
  return Math.abs(difference) <= 1e-12 * Math.max(Math.abs(value), Math.abs(other)) ? 0 : difference;
}
/** Whether a number is where it should be, or how it sits beside what it's compared with. Nothing when either is missing: with no limits at all, they add up to NaN. */
export function judge(value: number, { min, max, compare }: Extras, at: number): Verdict | undefined {
  const least = (min ?? compare?.at)?.(at) ?? -Infinity, most = (max ?? compare?.at)?.(at) ?? Infinity;
  if (Number.isNaN(value + least + most)) return;
  return gap(value, least) < 0 ? "below" : gap(value, most) > 0 ? "above" : "met";
}
/** The limit a number is on the wrong side of, when both are written the same way. "90% is below 90%" needs explaining. */
function tooClose(value: number, verdict: Verdict | undefined, { min, max }: Extras, at: number, say: (v: number) => string) {
  const limit = verdict === "below" ? min : verdict === "above" ? max : undefined;
  return limit && say(limit(at)) === say(value) ? limit(at) : undefined;
}
const nameTarget = ({ min, max }: Extras) => min && max ? "target range" : min ? "minimum" : "maximum";
/** The target itself, such as "the minimum of 90%". */
function readTarget(extras: Extras, at: number, say: (v: number) => string) {
  const { min, max } = extras;
  return `the ${nameTarget(extras)} of ${min && max ? `${say(min(at))} to ${say(max(at))}` : say((min ?? max)!(at))}`;
}

/** How one number compares, in a sentence. `at` is its place in the answer. */
export function sayNow(value: number, at: number, extras: Extras, format: Format, when = ""): string {
  const verdict = judge(value, extras, at), { max, compare } = extras, limit = tooClose(value, verdict, extras, at, format.spoken);
  if (!verdict) return "";
  if (limit !== undefined) return `${upper(format.gap(value - limit, true))} ${verdict} ${readTarget(extras, at, format.spoken)}${when}.`;
  if (!compare) return `${{ met: max ? "Within" : "Meets", below: "Below", above: "Above" }[verdict]} ${readTarget(extras, at, format.spoken)}${when}.`;
  return `${verdict === "met" ? "The same as" : `${upper(format.gap(value - compare.at(at), true))} ${verdict}`} ${lower(compare.label)}${when}.`;
}

/** Such as "3 of 4 dates": how many are on target, or above what they're compared with, of the ones that can be judged. */
function tally({ values }: Answer, extras: Extras, places: number[], what: string) {
  const known = places.map(at => judge(values[at]!, extras, at)).filter(v => v !== undefined), isOne = known.length === 1;
  return { isOne, found: known.length ? `${known.filter(v => v === (extras.compare ? "above" : "met")).length} of ${known.length} ${isOne ? what : `${what}s`}` : "" };
}

/** On how many dates one line was where it should be. */
export function sayDates(answer: Answer, extras: Extras): string {
  const { found } = tally(answer, extras, [...answer.dates.keys()].slice(0, answer.projected), "date");
  return found && `${extras.compare ? `Above ${lower(extras.compare.label)}` : "The target was met"} on ${found}.`;
}

/** How many names are where they should be on the latest date. "All others" isn't one name, so it doesn't count. */
export function sayCount(answer: Answer, extras: Extras, what: string, format: Format): string {
  const { items, projected } = answer, { min, max, compare } = extras, latest = (projected - 1) * items.length;
  const places = items.flatMap((item, k) => isOthers(item) ? [] : [latest + k]), { found, isOne } = tally(answer, extras, places, what);
  if (!found || compare) return found && `${found} ${isOne ? "is" : "are"} above ${lower(compare!.label)}.`;
  const isFixed = [min, max].every(limit => !limit || places.every(at => limit(at) === limit(places[0]!)));
  return `${found} ${max ? isOne ? "is within" : "are within" : isOne ? "meets" : "meet"} ${isFixed ? readTarget(extras, places[0]!, format.spoken) : `${isOne ? "its" : "their"} ${nameTarget(extras)}`}.`;
}

/** What's expected at the end, with the widest range that's showing. */
export function sayAhead({ dates, values, projected, items }: Answer, { ranges }: Extras, format: Format): string {
  if (projected >= dates.length || items.length > 1) return "";
  const at = values.length - 1, widest = ranges.find(({ low, high }) => !Number.isNaN(low(at) + high(at)));
  if (Number.isNaN(values[at]!)) return "";
  const range = widest ? `, with a ${widest.level}% range of ${format.spoken(widest.low(at))} to ${format.spoken(widest.high(at))}` : "";
  return `Projected to be ${format.spoken(values[at]!)} in ${readDate(dates.at(-1)!)}${range}.`;
}

/** More columns for the table and the CSV file. Numbers are kept as numbers, so a file can have them in full. */
export type Column = { label: string; /** The setting it comes from, for saying when some of it is missing. */ from?: "min" | "max" | "compare"; cell(at: number): number | string; write?(value: number): string };
export function extraColumns(value: At, extras: Extras, format: Format, isAhead: (at: number) => boolean): Column[] {
  const { min, max, compare, ranges } = extras;
  /** Real dates have no range. */
  const ahead = (limit: At, isMixed: (at: number) => boolean) => (at: number) => !isAhead(at) ? "" : isMixed(at) ? "Can't be added up" : limit(at);
  const target = (at: number) => { const verdict = judge(value(at), extras, at); return `${tooClose(value(at), verdict, extras, at, format.short) === undefined ? "" : "just "}${verdict ?? ""}`; };
  return [
    ...(min ? [{ label: "Minimum", cell: min, from: "min" as const }] : []), ...(max ? [{ label: "Maximum", cell: max, from: "max" as const }] : []),
    ...(min || max ? [{ label: "Target", cell: (at: number) => upper(target(at)) }] : []),
    ...(compare ? [{ label: compare.label, cell: compare.at, from: "compare" as const }, { label: "Difference", cell: (at: number) => gap(value(at), compare.at(at)), write: (v: number) => format.gap(v) }] : []),
    ...ranges.flatMap(({ level, low, high, isMixed }) => [{ label: `${level}% range, low`, cell: ahead(low, isMixed) }, { label: `${level}% range, high`, cell: ahead(high, isMixed) }]),
  ];
}
