// How a column's numbers spread out. Each row gets a place on a scale once, so a filter only has to count places.
import type { Format } from "./format.ts";

/** Where a chart starts and ends, and whether it's logarithmic. */
export type Scale = {
  /** Where it starts. */
  from?: number;
  /** Where it ends. */
  to?: number;
  /** `true` makes each step multiply. It can't show zero or below. */
  log?: boolean;
};
/** The same, and whether it always reaches zero. */
export type AskedScale = Scale & { zero?: boolean };
/** A scale made of ranges with round ends. Each range is cut into small steps, for the curve. */
export type Axis = { /** The ends of the ranges, one more than there are ranges. */ edges: number[]; /** How many steps are in each range. */ parts: number[]; isLog: boolean; /** Whether any numbers are below or above it. */ isCut: [below: boolean, above: boolean] };
/** After the steps come three more places: below the scale, above it, and missing. */
export const BELOW = 0, ABOVE = 1, MISSING = 2, EXTRA = 3;
export const stepsIn = ({ parts }: Axis) => parts.reduce((sum, n) => sum + n, 0);
/** Where each range starts, in steps, and the end of the last one. */
export const endsIn = ({ parts }: Axis) => { const ends = [0]; for (const size of parts) ends.push(ends.at(-1)! + size); return ends; };

/** How many numbers are looked at to choose a scale. */
const SAMPLE = 20_000;

/**
 * Chooses a scale from all of a column's numbers, so it stays the same whatever the filters are. `fine` is about how many steps it has.
 * A few numbers far from the rest would squeeze everything else into a corner, so it stops before them, about 3 standard deviations from the average. With `spare`, it reaches farther, for charts that show each of those on its own. It says how far past nearly all of them it goes, as a share of their spread.
 * With `zero`, it always reaches zero. With `log`, it has room only for numbers above zero. Without any, it isn't logarithmic after all.
 */
export function axisFor(values: ArrayLike<number>, { step }: Pick<Format, "step">, { from, to, log, zero }: AskedScale = {}, fine = 480, spare?: number): Axis {
  // Only the numbers the scale can hold say how long it should be.
  const bottom = Math.max(from ?? -Infinity, log ? Number.MIN_VALUE : -Infinity), top = to ?? Infinity;
  let lowest = Infinity, highest = -Infinity, least = Infinity, most = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v < lowest) lowest = v; if (v > highest) highest = v;
    if (v >= bottom && v <= top) { if (v < least) least = v; if (v > most) most = v; }
  }
  if (log && !(highest > 0) && from === undefined) return axisFor(values, { step }, { to }, fine, spare);
  if (least > most) least = most = from ?? to ?? 0; // There are none.
  const sample: number[] = [], skip = Math.max(1, values.length / SAMPLE);
  for (let i = 0; i < values.length; i += skip) { const v = values[Math.floor(i)]!; if (v >= bottom && v <= top) sample.push(v); }
  if (!sample.length) sample.push(least);
  sample.sort((a, b) => a - b);
  const at = (share: number) => sample[Math.round(share * (sample.length - 1))]!;
  // A few numbers far from the rest don't make a scale logarithmic. They're cut off instead.
  const usual = trimmed(sample), isLog = !zero && (from ?? least) > 0 && (log ?? (usual.at(-1)! > 20 * usual[0]! && Math.abs(lean(usual.map(Math.log))) < Math.abs(lean(usual)) / 2));
  const read = isLog ? Math.log : Number, write = isLog ? Math.exp : Number;
  const more = (read(at(0.998)) - read(at(0.002))) * (spare ?? 0);
  const [start, stop] = spare === undefined ? fence(sample.map(read), read(least), read(most)) : [read(at(0.002)) - more, read(at(0.998)) + more];
  const low = from ?? Math.min(Math.max(least, write(start)), zero ? 0 : Infinity), high = to ?? Math.max(low, Math.min(most, write(stop)), zero ? 0 : -Infinity);
  const round = isLog ? roundLog(Math.max(low, step), Math.max(high, step)) : roundLinear(low, high, step);
  // Its own ends stay as they are, and the round numbers go between them.
  const apart = (at: number) => Math.max(step, Math.abs(at) * 1e-12), first = from ?? (to !== undefined && round[0]! >= to ? isLog ? to / 10 : tidy(to - apart(to)) : round[0]!), end = to ?? (round.at(-1)! > first ? round.at(-1)! : first + apart(first)), edges = [first, ...round.slice(1, -1).filter(e => e > first && e < end), end];
  const wide = edges.slice(1).map((edge, i) => read(edge) - read(edges[i]!)), all = wide.reduce((a, b) => a + b, 0);
  return { edges, parts: wide.map(w => Math.max(1, Math.round(w / all * fine))), isLog, isCut: [lowest < first, highest > end] };
}
/** How many standard deviations from the average a scale goes, how much room it leaves after that, and how much of its length numbers have to add before they're cut off. */
const FAR = 3, PAD = 0.05, WORTH = 0.2;
/** Sorted numbers without the farthest 1% at each end. */
const trimmed = (sorted: number[]) => { const trim = Math.round(sorted.length * 0.01); return sorted.slice(trim, sorted.length - trim); };
/** Where a scale can stop, for sorted numbers. */
function fence(sorted: number[], least: number, most: number): [number, number] {
  // A few huge numbers would stretch the deviation so much that they'd never look far.
  const usual = spreadOf(trimmed(sorted)), { mean, deviation } = usual.deviation > 0 ? usual : spreadOf(sorted);
  const reach = deviation * FAR * (1 + 2 * PAD), low = mean - reach, high = mean + reach, start = Math.max(low, least), stop = Math.min(high, most), worth = (stop - start) * WORTH;
  return [start - least > worth ? start : least, most - stop > worth ? stop : most];
}
function spreadOf(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return { mean, deviation: Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length) };
}
/** Which way numbers lean. It's 0 when both sides look alike. */
function lean(values: number[]) {
  const { mean, deviation } = spreadOf(values);
  return values.reduce((sum, v) => sum + (v - mean) ** 3, 0) / values.length / (deviation ** 3 || 1);
}
/** Without the noise from multiplying decimals. */
const tidy = (n: number) => Number(n.toPrecision(15));
/** The same for many sums at once, in place and faster. With the noise, 0.1 + 0.2 would be past the end of a scale that stops at 0.3. The largest sum decides how many decimals there can be. */
export function tidySums(sums: Float64Array) {
  const most = sums.reduce((most, n) => Math.max(most, Math.abs(n) || 0), 0), decimals = Math.min(22, 12 - Math.ceil(Math.log10(most || 1))), by = 10 ** Math.abs(decimals);
  for (let i = 0; i < sums.length; i++) sums[i] = decimals < 0 ? Math.round(sums[i]! / by) * by : Math.round(sums[i]! * by) / by;
  return sums;
}
/** From 8 to 20 ranges, all the same size, and never finer than the format can show. */
function roundLinear(low: number, high: number, finest: number) {
  // Past 15 digits, a computer can't tell two numbers apart.
  const rough = Math.max((high - low) / 16, finest, Math.max(Math.abs(low), Math.abs(high)) * 1e-13), power = 10 ** Math.floor(Math.log10(rough) + 1e-9);
  const step = [1, 2, 2.5, 5, 10].map(s => tidy(s * power)).find(s => s >= rough * (1 - 1e-9) && Math.abs(s / finest - Math.round(s / finest)) < 1e-6 * Math.max(1, s / finest))!;
  const first = Math.floor(low / step + 1e-9), last = Math.max(Math.ceil(high / step - 1e-9), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => tidy((first + i) * step));
}
/** 1, 2, 5, 10, 20 and so on, but never less than the format can show. Past six of those rounds, only 1, 10, 100. */
function roundLog(low: number, high: number) {
  const first = Math.floor(Math.log10(low) + 1e-9), last = Math.ceil(Math.log10(high) - 1e-9), all: number[] = [];
  for (let p = first; p <= Math.max(last, first + 1); p++) for (const n of last - first > 6 ? [1] : [1, 2, 5]) all.push(tidy(n * 10 ** p));
  const start = Math.max(all.findLastIndex(e => e <= low * (1 + 1e-9)), 0), end = all.findIndex(e => e >= high * (1 - 1e-9));
  return all.slice(start, Math.max(end, start + 1) + 1);
}

/** The part of a scale that shows, in steps. */
export type Part = { from: number; to: number };
/** How much of its scale a chart can use and still zoom in, and the fewest ranges it shows then. */
const ZOOMS = 0.8, FEWEST = 3;
/** The ranges that hold everything from `low` to `high`, so the ends are still round numbers. It's the whole scale when that's most of it. `starts` is where each range starts, and the end of the last one. */
export function partFor(starts: number[], low: number, high: number): Part {
  const end = starts.length - 1, whole = { from: starts[0]!, to: starts[end]! };
  if (!(low <= high)) return whole;
  let first = Math.max(0, starts.findLastIndex(s => s <= low)), last = starts.findIndex((s, i) => i > first && s >= high);
  if (last < 0) last = end;
  while (last - first < Math.min(FEWEST, end)) { if (last < end) last++; if (last - first < FEWEST && first > 0) first--; }
  return starts[last]! - starts[first]! > ZOOMS * (whole.to - whole.from) ? whole : { from: starts[first]!, to: starts[last]! };
}

/** Every row's place. A number on the line between two ranges goes in the higher one, and the last range keeps its own end. */
export function placesOn(axis: Axis, values: ArrayLike<number>): Uint16Array {
  const { edges, parts, isLog } = axis, steps = stepsIn(axis), places = new Uint16Array(values.length), read = isLog ? Math.log : Number;
  const ends = edges.map(read), low = edges[0]!, high = edges.at(-1)!, before = endsIn(axis), last = parts.length - 1;
  const most = (ends.at(-1)! - ends[0]!) / parts.length;
  for (let r = 0; r < values.length; r++) {
    const v = values[r]!;
    if (v !== v) { places[r] = steps + MISSING; continue; }
    if (v < low) { places[r] = steps + BELOW; continue; }
    if (v > high) { places[r] = steps + ABOVE; continue; }
    const x = isLog ? Math.log(v) : v;
    // A close guess, then compared with the real ends, because dividing decimals can land just off.
    let i = Math.min(last, Math.floor((x - ends[0]!) / most));
    while (i > 0 && v < edges[i]!) i--;
    while (i < last && v >= edges[i + 1]!) i++;
    const part = Math.floor((x - ends[i]!) / (ends[i + 1]! - ends[i]!) * parts[i]!);
    places[r] = before[i]! + (part < 0 ? 0 : part >= parts[i]! ? parts[i]! - 1 : part);
  }
  return places;
}

/** The value at a place on the scale, counted in steps. It can be between two. */
export function valueAt({ edges, parts, isLog }: Axis, step: number) {
  let i = 0, left = step;
  while (i < parts.length - 1 && left >= parts[i]!) left -= parts[i++]!;
  const share = left / parts[i]!, a = edges[i]!, b = edges[i + 1]!;
  return isLog ? a * (b / a) ** share : a + (b - a) * share;
}
/** The two ends of each range between these steps, as values. One that's open goes on forever. */
export function rangesFrom(axis: Axis, starts: number[], isOpen: [below: boolean, above: boolean]) {
  const edges = starts.map(s => tidy(valueAt(axis, s))), last = starts.length - 2;
  return starts.slice(0, -1).map((_, i) => ({ from: !i && isOpen[0] ? undefined : edges[i]!, to: i === last && isOpen[1] ? undefined : edges[i + 1]!, isLast: i === last }));
}
/** A value's own place on the scale, counted in steps, and not only the step it's in. */
export function placeOf({ edges, parts, isLog }: Axis, value: number) {
  const read = isLog ? Math.log : Number, last = parts.length - 1;
  let i = 0, before = 0;
  while (i < last && value >= edges[i + 1]!) before += parts[i++]!;
  return before + (read(value) - read(edges[i]!)) / (read(edges[i + 1]!) - read(edges[i]!)) * parts[i]!;
}
/** The step where this share of them is reached. NaN when there aren't any. */
export function stepOf(counts: ArrayLike<number>, share: number, before = 0, after = 0) {
  let total = before + after;
  for (let i = 0; i < counts.length; i++) total += counts[i]!;
  if (!(total > 0)) return NaN;
  let left = total * share - before;
  if (left < 0) return 0;
  for (let i = 0; i < counts.length; i++) { if (counts[i]! > 0 && left <= counts[i]!) return i + left / counts[i]!; left -= counts[i]!; }
  return counts.length;
}

/** Joins neighboring ranges until everything in each one is enough, or nothing at all. `counts` has a list of ranges for each name. Returns where each joined range starts, and the end. */
export function joinSmall(counts: number[][], ranges: number, below: number) {
  const starts = [0], sums = counts.map(() => 0), isEnough = (n: number) => !(n > 0) || n >= below;
  for (let i = 0; i < ranges; i++) {
    counts.forEach((list, k) => { sums[k]! += list[i]!; });
    if (sums.every(isEnough) && i < ranges - 1) { starts.push(i + 1); sums.fill(0); }
  }
  // What's left at the end joins the ranges before it.
  while (starts.length > 1 && !counts.every(list => isEnough(list.slice(starts.at(-1)).reduce((a, b) => a + b, 0)))) starts.pop();
  return [...starts, ranges];
}
