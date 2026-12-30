// What a chart can show besides its own numbers: a target, something to compare with, and projections.
import type { Answer, Question } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { readDate, type Format } from "../data/format.ts";
import { isOthers } from "../data/answer.ts";

/** At least `min`, at most `max`, or between them. Each is a number, or a column or rate that holds one. */
export type Target = { min?: number | string; max?: number | string };
/** What's expected after the day the data describes. `value`, `low` and `high` are columns. */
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
  ranges: { level: number; low: At; high: At }[];
  /** True when a target of one fixed number is put away, because filters are on. */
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

/** `isPaused` is true when filters are on that would make one fixed number the wrong target. */
export function readExtras({ target, compare, projection }: ExtraSpec, { also }: Answer, labelOf: (value: string) => string, isPaused: boolean): Extras {
  let next = 0;
  const column = (): At => { const { values } = also[next++]!; return at => values[at]!; };
  const limit = (l?: number | string) => typeof l === "string" ? column() : l === undefined || isPaused ? undefined : () => l;
  const min = limit(target?.min), max = limit(target?.max);
  return {
    min, max, compare: compare === undefined ? undefined : { label: labelOf(compare), at: column() },
    ranges: widestFirst(projection?.ranges ?? []).map(({ level }) => ({ level, low: column(), high: column() })),
    isPaused: isPaused && [target?.min, target?.max].some(l => typeof l === "number"),
  };
}

type Verdict = "met" | "below" | "above";
/** Whether a number is where it should be. Nothing when there's no number, or no target for it. */
export function judge(value: number, { min, max }: Extras, at: number): Verdict | undefined {
  const least = min?.(at) ?? -Infinity, most = max?.(at) ?? Infinity;
  if (Number.isNaN(value + least + most) || !min && !max) return;
  return value < least ? "below" : value > most ? "above" : "met";
}
const nameTarget = ({ min, max }: Extras) => min && max ? "target range" : min ? "minimum" : "maximum";
/** The target itself, such as "the minimum of 90%". */
function readTarget(extras: Extras, at: number, say: (v: number) => string) {
  const { min, max } = extras;
  return `the ${nameTarget(extras)} of ${min && max ? `${say(min(at))} to ${say(max(at))}` : say((min ?? max)!(at))}`;
}
const WORDS = { met: { both: "Within", min: "Meets", max: "Within" }, below: "Below", above: "Above" } as const;

/** How one number compares, in a sentence. `at` is its place in the answer. */
export function sayNow(value: number, at: number, extras: Extras, format: Format, when = ""): string {
  const verdict = judge(value, extras, at);
  if (verdict) return `${verdict === "met" ? WORDS.met[extras.min && extras.max ? "both" : extras.min ? "min" : "max"] : WORDS[verdict]} ${readTarget(extras, at, format.spoken)}${when}.`;
  const other = extras.compare?.at(at) ?? NaN;
  if (Number.isNaN(value + other)) return "";
  const label = lower(extras.compare!.label);
  return value === other ? `The same as ${label}${when}.` : `${upper(format.gap(value - other, true))} ${value > other ? "above" : "below"} ${label}${when}.`;
}

/** On how many dates one line was where it should be. */
export function sayDates({ values, projected }: Answer, extras: Extras): string {
  const known = [...values.slice(0, projected)].map((v, at) => extras.compare ? v - extras.compare.at(at) : judge(v, extras, at)).filter(v => v !== undefined && !Number.isNaN(v));
  const good = known.filter(v => v === "met" || Number(v) > 0).length;
  return !known.length ? "" : extras.compare ? `Above ${lower(extras.compare.label)} on ${good} of ${known.length} dates.` : `The target was met on ${good} of ${known.length} dates.`;
}

/** How many names are where they should be. "All others" isn't one name, so it doesn't count. */
export function sayCount({ items, values }: Answer, extras: Extras, places: number[], what: string, format: Format): string {
  const known = places.filter(at => !isOthers(items[at % items.length]!)), judged = known.map(at => judge(values[at]!, extras, at)).filter(v => v !== undefined);
  if (judged.length) {
    const met = judged.filter(v => v === "met").length, fixed = known.every(at => (extras.min?.(at) ?? 0) === (extras.min?.(known[0]!) ?? 0) && (extras.max?.(at) ?? 0) === (extras.max?.(known[0]!) ?? 0));
    return `${met} of ${judged.length} ${what} ${extras.min && !extras.max ? "meet" : "are within"} ${fixed ? readTarget(extras, known[0]!, format.spoken) : `their ${nameTarget(extras)}`}.`;
  }
  const compared = extras.compare ? known.map(at => values[at]! - extras.compare!.at(at)).filter(v => !Number.isNaN(v)) : [];
  return compared.length ? `${compared.filter(v => v > 0).length} of ${compared.length} ${what} are above ${lower(extras.compare!.label)}.` : "";
}

/** What's expected at the end, with the surest range that's showing. */
export function sayAhead({ dates, values, projected, items }: Answer, { ranges }: Extras, format: Format): string {
  if (projected >= dates.length || items.length > 1) return "";
  const at = values.length - 1, [widest] = ranges;
  if (Number.isNaN(values[at]!)) return "";
  const range = widest && !Number.isNaN(widest.low(at) + widest.high(at)) ? `, with a ${widest.level}% range of ${format.spoken(widest.low(at))} to ${format.spoken(widest.high(at))}` : "";
  return `Projected to be ${format.spoken(values[at]!)} in ${readDate(dates.at(-1)!)}${range}.`;
}

/** More columns for the table and the CSV file. Numbers are kept as numbers, so a file can have them in full. */
export type Column = { label: string; cell(at: number): number | string; write?(value: number): string };
export function extraColumns(value: At, extras: Extras, format: Format, isAhead: (at: number) => boolean): Column[] {
  const { min, max, compare, ranges } = extras;
  /** Real dates have no range. */
  const ahead = (limit: At) => (at: number) => isAhead(at) ? Number.isNaN(limit(at)) ? "Can't be added up" : limit(at) : "";
  return [
    ...(min ? [{ label: "Minimum", cell: min }] : []), ...(max ? [{ label: "Maximum", cell: max }] : []),
    ...(min || max ? [{ label: "Target", cell: (at: number) => ({ met: "Met", below: "Below", above: "Above", none: "" })[judge(value(at), extras, at) ?? "none"] }] : []),
    ...(compare ? [{ label: compare.label, cell: compare.at }, { label: "Difference", cell: (at: number) => value(at) - compare.at(at), write: (v: number) => format.gap(v) }] : []),
    ...ranges.flatMap(({ level, low, high }) => [{ label: `${level}% range, low`, cell: ahead(low) }, { label: `${level}% range, high`, cell: ahead(high) }]),
  ];
}

const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** A label in the middle of a sentence. One like "FTE plan" keeps its capitals. */
export const lower = (text: string) => /^\p{Lu}\p{Ll}/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
