// What a chart can show besides its own numbers: a target, something to compare with, and projections.
import { isOthers, STATUS, type Answer, type Numbers, type Question } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { growth, readGrowth, type Format } from "../data/format.ts";
import { isUsable } from "../data/table.ts";
import { KINDS, kindsThat, type Kind } from "./kinds.ts";
import type { MarkName } from "./tip.ts";
import type { ViewSpec } from "./view.ts";
import { sayDate, lower, readRange, upper } from "./words.ts";

/** At least `min`, at most `max`, or between them. Each is a number, or a column or rate that holds one. */
export type Target = { min?: number | string; max?: number | string };
/** What's expected after the day the data describes. `value` is a column or a rate. `low` and `high` are columns. */
export type Projection = { value: string;
      /** How sure each range is, such as 95 for 95%. */
      ranges?: { level: number; low: string; high: string }[] };
export type ExtraSpec = {
  /** Which side of a number is good: `{ min: 20 }` for at least 20, `{ max: 20 }` for at most, or both. The name of a column or a rate works too, and a column adds up with the filters. On a total, one fixed number is put away while a filter is on. */
  target?: Target;
  /** A column or rate to measure the difference from, such as a plan. */
  compare?: string;
  /** What's expected after the day the data describes: `{ value: "forecast" }`. */
  projection?: Projection;
  /** Compares with the same dates a year earlier, or as many years as it takes not to overlap. A dashboard starts with every date, so a total or a trend has nothing earlier until someone chooses dates, or `board.dates("2026-01", "2026-12")` does. */
  earlier?: boolean;
};
type At = (at: number) => number;
/** The same things, ready to read at any place in the answer's `values`. */
export type Extras = {
  min?: At; max?: At;
  compare?: { label: string; said?: string; at: At };
  /** The same dates earlier. It's the comparison too, unless there's a target or another one. */
  before?: { label: string; /** Its name inside a sentence. */ said: string; at: At; from: string; to: string; newest?: { from: string; to: string } | undefined; /** It's a number at the end of those dates, and not one for all of them. */ isMoment: boolean };
  /** True when an earlier period was asked for, and the data doesn't have it. */
  isTooEarly: boolean;
  /** Widest first. */
  ranges: { level: number; low: At; high: At; /** True where several rows were combined, so there's no range. */ isMixed(at: number): boolean; /** Drawn darker. */ isInner: boolean }[];
  /** True when some of the rows behind a target or comparison had no number. */
  isPartial(from: MarkName, at: number): boolean;
  /** What some of the numbers are missing for, such as "target" or "comparison with budget". */
  gaps: string[];
  /** True when a target with a fixed number is put away, because filters changed what the total covers. */
  isPaused: boolean;
  /** True when columns put a minimum above its maximum somewhere. Fixed numbers like that are refused. */
  isCrossed: boolean;
};

type Spec = { kind: ViewSpec["kind"]; title: string; by?: string } & ExtraSpec;
/** Checks these settings, and says which columns they need. What a kind can't show at all is refused before this. */
export function askFor({ kind, title, by, target, compare, projection, earlier }: Spec): Pick<Question, "also" | "ahead" | "earlier"> {
  const also: { value: string; alone?: boolean }[] = [], where = `"${title}"`, { isOne, eachDate }: Kind = KINDS[kind], isSplit = eachDate && by;
  if (earlier !== undefined && typeof earlier !== "boolean") fail(`${where} has earlier: "${earlier}". Use true or false.`);
  if (earlier) {
    if (compare !== undefined && !isOne) fail(`${where} can be compared with "${compare}" or an earlier period, and not both. Use ${kindsThat(k => k.isOne && k.takes.includes("earlier"))} for that.`);
    if (projection) fail(`${where} can show projections or an earlier period, and not both.`);
    if (target && !isOne) fail(`${where} can show a target or an earlier period, and not both. Use ${kindsThat(k => k.isOne && k.takes.includes("earlier"))} for that.`);
    if (isSplit) fail(`${where} has a line for each name, so there's no room for an earlier period. Leave out by, or use bars.`);
  }
  if (target && compare !== undefined) fail(`${where} can show a target or a comparison, and not both.`);
  if (target) {
    if (typeof target === "number") fail(`The target of ${where} is ${target}. Say which side is good: target: { min: ${target} } for at least that, or { max: ${target} } for at most.`);
    onlyThese(target, ["min", "max"], `The target of ${where}`);
    const limits = [target.min, target.max].filter(l => l !== undefined);
    if (!limits.length) fail(`The target of ${where} needs a min, a max or both.`);
    for (const limit of limits) {
      if (typeof limit === "string") also.push({ value: limit });
      else if (!isUsable(limit)) fail(`The target of ${where} is "${limit}". Use a number, or the name of a column.`);
    }
    if (typeof target.min === "number" && typeof target.max === "number" && target.min > target.max) fail(`The target of ${where} has a min above its max.`);
    if (isSplit && also.length) fail(`${where} has a line for each name, so its target has to be one number for all of them. Leave out by, or use bars.`);
  }
  if (compare !== undefined) {
    if (isSplit) fail(`${where} has a line for each name, so it can't show the difference from "${compare}" too. Leave out by, or use bars.`);
    also.push({ value: compare });
  }
  if (!projection) return { also, ...(earlier && { earlier }) };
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
export function readExtras(spec: Spec, answer: Answer, labelOf: (value: string) => string, isPaused: boolean, isMoment: boolean): Extras {
  const { target, compare, projection } = spec, { also } = askFor({ ...spec, by: undefined }), { projected, items, dates, earlier } = answer, hasEnded = projected === dates.length;
  const numbers = (name: string, alone = false) => answer.also[also!.findIndex(a => a.value === name && !!a.alone === alone)]!;
  const column = (name: string, alone?: boolean): At => { const { values } = numbers(name, alone); return at => values[at]!; };
  isPaused &&= typeof target?.min === "number" || typeof target?.max === "number";
  const limit = (l?: number | string) => l === undefined || isPaused ? undefined : typeof l === "string" ? column(l) : () => l;
  const names = { min: target?.min, max: target?.max, compare }, statusOf = (from: MarkName) => {
    const name = from === "before" ? undefined : names[from];
    // Without a target or a comparison of its own, the earlier period is what it's compared with.
    return typeof name === "string" ? numbers(name).status : from === "before" || from === "compare" && !target ? earlier?.status : undefined;
  };
  const hasGap = (from: MarkName) => !!statusOf(from)?.subarray(0, projected * items.length).some(s => s === STATUS.partial || s === STATUS.missing);
  const before = earlier ? { label: earlier.years === 1 ? PRIOR : `${earlier.years} years prior`, said: earlier.years === 1 ? "the prior year" : `the same dates ${earlier.years} years earlier`, isMoment, at: (at: number) => earlier.values[at]!, from: earlier.from, to: earlier.to, newest: earlier.newest } : undefined;
  const min = limit(target?.min), max = limit(target?.max);
  return {
    isPaused, min, max, isCrossed: !!min && !!max && answer.values.some((_, at) => min(at) > max(at)), before, isTooEarly: earlier === null,
    compare: compare !== undefined ? { label: labelOf(compare), at: column(compare) } : target ? undefined : before,
    isPartial: (from, at) => statusOf(from)?.[at] === STATUS.partial,
    gaps: [...(!isPaused && (hasGap("min") || hasGap("max")) ? ["target"] : []), ...(compare !== undefined && hasGap("compare") ? [`comparison with ${lower(labelOf(compare))}`] : []), ...(before && hasGap("before") ? [`comparison with ${before.said}`] : [])],
    // Without projected dates showing, there's nothing for a range to say.
    ranges: hasEnded ? [] : widestFirst(projection?.ranges ?? []).map(({ level, low, high }, i, { length }) => {
      const { status } = numbers(low, true);
      return { level, low: column(low, true), high: column(high, true), isMixed: at => status[at] === STATUS.mixed, isInner: i > 0 || length === 1 };
    }),
  };
}

/** What the earlier period is called when it's one year before. */
export const PRIOR = "Prior year";
/** What it's called in the middle of a sentence. */
export const nameIn = (other: { label: string; said?: string }) => other.said ?? lower(other.label);
type Verdict = "met" | "below" | "above";
/** How far one number is from another. Adding up decimals leaves tiny errors, and those aren't a difference. */
export function gap(value: number, other: number) {
  const difference = value - other;
  return Math.abs(difference) <= 1e-12 * Math.max(Math.abs(value), Math.abs(other)) ? 0 : difference;
}
/** Whether a number is where it should be, or how it sits beside what it's compared with. Nothing when either is missing, or when nothing could be right. With no limits at all, they add up to NaN. */
export function judge(value: number, { min, max, compare }: Extras, at: number): Verdict | undefined {
  const least = (min ?? compare?.at)?.(at) ?? -Infinity, most = (max ?? compare?.at)?.(at) ?? Infinity;
  if (Number.isNaN(value + least + most) || least > most) return;
  return gap(value, least) < 0 ? "below" : gap(value, most) > 0 ? "above" : "met";
}
/** True when a number is on the wrong side of a limit, and both are written the same way. "90% is below 90%" needs explaining. */
function isTooClose(value: number, verdict: Verdict | undefined, { min, max }: Extras, at: number, say: (v: number) => string) {
  const limit = verdict === "below" ? min : verdict === "above" ? max : undefined;
  return !!limit && say(limit(at)) === say(value);
}
const nameTarget = ({ min, max }: Extras) => min && max ? "target range" : min ? "minimum" : "maximum";
/** How far a number is from the limit it's on the wrong side of, or has to spare. Nothing inside a range, where there are two answers. */
export function distance(value: number, extras: Extras, at: number): number | undefined {
  const { min, max, compare } = extras, verdict = judge(value, extras, at);
  const limit = verdict && (verdict === "below" ? min : verdict === "above" ? max : min && max ? undefined : min ?? max) || verdict && compare?.at;
  return limit && gap(value, limit(at));
}
/** The target itself, such as "the minimum of 90%". */
function readTarget(extras: Extras, at: number, say: (v: number) => string) {
  const { min, max } = extras;
  return `the ${nameTarget(extras)} of ${min && max ? `${say(min(at))} to ${say(max(at))}` : say((min ?? max)!(at))}`;
}

/** How one number compares, in a sentence. `at` is its place in the answer. `isExact` says how far it is from its target too. */
export function sayNow(value: number, at: number, extras: Extras, format: Format, when = "", isExact = false): string {
  const verdict = judge(value, extras, at), { max, compare } = extras;
  if (!verdict) return "";
  if (compare) return `${verdict === "met" ? "The same as" : `${upper(format.gap(value - compare.at(at), true))} ${verdict}`} ${nameIn(compare)}${when}.`;
  const far = distance(value, extras, at), target = `${readTarget(extras, at, format.spoken)}${when}`;
  if (verdict !== "met" && (isExact || isTooClose(value, verdict, extras, at, format.spoken))) return `${upper(format.gap(far!, true))} ${verdict} ${target}.`;
  return `${{ met: max ? "Within" : "Meets", below: "Below", above: "Above" }[verdict]} ${target}${isExact && far ? `, with ${format.gap(far, true)} to spare` : ""}.`;
}

/** How a number changed, such as "Up 5.2% from 1,182 in Dec 2025." A rate changes by points. */
export function sayChange(value: number, at: number, { before }: Extras, format: Format, isRate: boolean): string {
  if (!before) return "";
  const then = before.at(at), difference = gap(value, then), when = `${before.from === before.to ? "in" : "for"} ${readRange(before.from, before.to)}`;
  if (Number.isNaN(difference)) return "";
  if (!difference) return `The same as ${when}.`;
  const share = isRate ? NaN : growth(value, then);
  return `${difference > 0 ? "Up" : "Down"} ${Number.isNaN(share) ? format.gap(difference, true) : readGrowth(share)} from ${format.spoken(then)} ${when}.`;
}
/** The same thing in a glance, such as "▲ 5.2%". */
export const showChange = (value: number, { before }: Extras, format: Format, isRate: boolean) => showGap(value, before?.at(0) ?? NaN, format, isRate);
/** `isAmount` leaves out the percent. A rate changes by points, and a plan isn't where a number started. */
export function showGap(value: number, then: number, format: Format, isAmount: boolean): string {
  const difference = gap(value, then), share = isAmount ? NaN : growth(value, then);
  if (Number.isNaN(difference)) return "";
  return difference ? `${difference > 0 ? "▲" : "▼"} ${Number.isNaN(share) ? format.gap(Math.abs(difference)).replace(/^(\+|Above by )/, "") : readGrowth(share)}` : "No change";
}

/** Such as "3 of 4 dates": how many are on target, or above what they're compared with, of the ones that can be judged. */
function tally({ values }: Answer, extras: Extras, places: number[], what: string) {
  const known = places.map(at => judge(values[at]!, extras, at)).filter(v => v !== undefined), isOne = known.length === 1;
  return { isOne, found: known.length ? `${known.filter(v => v === (extras.compare ? "above" : "met")).length} of ${known.length} ${isOne ? what : `${what}s`}` : "" };
}

/** On how many dates one line was where it should be. */
export function sayDates(answer: Answer, extras: Extras): string {
  const { found } = tally(answer, extras, [...answer.dates.keys()].slice(0, answer.projected), "date");
  return found && `${extras.compare ? `Above ${nameIn(extras.compare)}` : "The target was met"} on ${found}.`;
}

/** How many names are where they should be on the latest date. "Others" isn't one name, so it doesn't count. */
export function sayCount(answer: Answer, extras: Extras, what: string, format: Format): string {
  const { items, projected } = answer, { min, max, compare } = extras, latest = (projected - 1) * items.length;
  const places = items.flatMap((item, k) => isOthers(item) || item.over ? [] : [latest + k]), { found, isOne } = tally(answer, extras, places, what);
  if (!found || compare) return found && `${found} ${isOne ? "is" : "are"} above ${nameIn(compare!)}.`;
  const isFixed = [min, max].every(limit => !limit || places.every(at => limit(at) === limit(places[0]!)));
  return `${found} ${max ? isOne ? "is within" : "are within" : isOne ? "meets" : "meet"} ${isFixed ? readTarget(extras, places[0]!, format.spoken) : `${isOne ? "its" : "their"} ${nameTarget(extras)}`}.`;
}

/** What's expected at the end, with the widest range that's showing. */
export function sayAhead({ dates, values, projected, items }: Answer, { ranges }: Extras, format: Format): string {
  if (projected >= dates.length || items.length > 1) return "";
  const at = values.length - 1, widest = ranges.find(({ low, high }) => !Number.isNaN(low(at) + high(at)));
  if (Number.isNaN(values[at]!)) return "";
  const range = widest ? `, with a ${widest.level}% range of ${format.spoken(widest.low(at))} to ${format.spoken(widest.high(at))}` : "";
  return `Projected to be ${format.spoken(values[at]!)} in ${sayDate(dates.at(-1)!)}${range}.`;
}

/** What a number is compared with: a plan, the same dates earlier, or both. The first is always called "compare", so a chart with room for one needs no other name. */
export const othersIn = ({ compare, before }: Pick<Extras, "compare" | "before">) => [...new Set([compare, before])].flatMap((other, i, all) => other ? [{ ...other, from: i && all[0] ? "before" as const : "compare" as const, isBefore: other === before }] : []);

/** More columns for the table and the CSV file. Numbers are kept as numbers, so a file can have them in full. */
export type Column = { label: string; /** The setting it comes from, for saying when some of it is missing. */ from?: MarkName; /** Another number of its own, such as the one that shades a map's dots. It's read the way the main one is. */ own?: { numbers: Numbers; format: Format }; cell(at: number): number | string; write?(value: number): string };
export function extraColumns(value: At, extras: Extras, format: Format, isAhead: (at: number) => boolean, isRate: boolean): Column[] {
  const { min, max, before, ranges } = extras;
  /** Real dates have no range. */
  const ahead = (limit: At, isMixed: (at: number) => boolean) => (at: number) => !isAhead(at) ? "" : isMixed(at) ? "Can't be added up" : limit(at);
  const target = (at: number) => { const verdict = judge(value(at), extras, at); return `${isTooClose(value(at), verdict, extras, at, format.short) ? "just " : ""}${verdict ?? ""}`; };
  return [
    ...(min ? [{ label: "Minimum", cell: min, from: "min" as const }] : []), ...(max ? [{ label: "Maximum", cell: max, from: "max" as const }] : []),
    ...(min || max ? [{ label: "Target", cell: (at: number) => upper(target(at)) }] : []),
    ...othersIn(extras).flatMap(({ label, at: other, from }) => [{ label, cell: other, from }, { label: from === "before" ? "Change" : "Difference", cell: (at: number) => gap(value(at), other(at)), write: (v: number) => format.gap(v) }]),
    ...(before && !isRate ? [{ label: "Change (%)", cell: (at: number) => { const share = growth(value(at), before.at(at)); return Number.isNaN(share) ? Number.isNaN(value(at) + before.at(at)) ? "" : "No percent" : share * 100; }, write: (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${readGrowth(v / 100)}` }] : []),
    ...ranges.flatMap(({ level, low, high, isMixed }) => [{ label: `${level}% range, low`, cell: ahead(low, isMixed) }, { label: `${level}% range, high`, cell: ahead(high, isMixed) }]),
  ];
}
