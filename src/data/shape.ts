// How a column's numbers spread out. Each row gets a place on a scale once, so a filter only has to count places.
import type { Format } from "./format.ts";

/** Where a chart starts and ends, and whether it's logarithmic. */
export type Scale = { from?: number; to?: number; log?: boolean };
/** A scale made of ranges with round ends. Each range is cut into small steps, for the curve. */
export type Axis = { /** The ends of the ranges, one more than there are ranges. */ edges: number[]; /** How many steps are in each range. */ parts: number[]; isLog: boolean; /** Whether any numbers are below or above it. */ isCut: [below: boolean, above: boolean] };
/** After the steps come three more places: below the scale, above it, and missing. */
export const BELOW = 0, ABOVE = 1, MISSING = 2, EXTRA = 3;
export const stepsIn = ({ parts }: Axis) => parts.reduce((sum, n) => sum + n, 0);

/** How many numbers are looked at to choose a scale. */
const SAMPLE = 20_000;

/**
 * Chooses a scale from all of a column's numbers, so it stays the same whatever the filters are. `fine` is about how many steps it has.
 * A few numbers far from the rest would squeeze everything else into a corner, so it can stop before them. `spare` says how far past the rest it goes, as a share of their spread.
 */
export function axisFor(values: ArrayLike<number>, { step }: Format, { from, to, log }: Scale = {}, fine = 480, spare = 0.25): Axis {
  let least = Infinity, most = -Infinity;
  for (let i = 0; i < values.length; i++) { const v = values[i]!; if (v < least) least = v; if (v > most) most = v; }
  if (least > most) least = most = 0; // They're all missing.
  const sample: number[] = [], skip = Math.max(1, values.length / SAMPLE);
  for (let i = 0; i < values.length; i += skip) { const v = values[Math.floor(i)]!; if (v === v) sample.push(v); }
  sample.sort((a, b) => a - b);
  const at = (share: number) => sample[Math.round(share * (sample.length - 1))] ?? 0, isPositive = (from ?? least) > 0;
  const isLog = isPositive && (log ?? (at(0.998) > 30 * at(0.002) && Math.abs(lean(sample.map(Math.log))) < Math.abs(lean(sample)) / 2));
  const read = isLog ? Math.log : Number, write = isLog ? Math.exp : Number;
  const more = (read(at(0.998)) - read(at(0.002))) * spare;
  const low = from ?? Math.max(least, write(read(at(0.002)) - more)), high = Math.max(to ?? Math.min(most, write(read(at(0.998)) + more)), low);
  const edges = isLog ? roundLog(Math.max(low, step), Math.max(high, step)) : roundLinear(low, high, step);
  if (from !== undefined) edges[0] = from;
  if (to !== undefined) edges[edges.length - 1] = to;
  const wide = edges.slice(1).map((edge, i) => read(edge) - read(edges[i]!)), all = wide.reduce((a, b) => a + b, 0);
  return { edges, parts: wide.map(w => Math.max(1, Math.round(w / all * fine))), isLog, isCut: [least < edges[0]!, most > edges.at(-1)!] };
}
/** Which way numbers lean. It's 0 when both sides look alike. */
function lean(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length, power = (p: number) => values.reduce((sum, v) => sum + (v - mean) ** p, 0) / values.length;
  return power(3) / (power(2) ** 1.5 || 1);
}
const tidy = (n: number) => Number(n.toPrecision(12));
/** From 8 to 20 ranges, all the same size, and never finer than the format can show. */
function roundLinear(low: number, high: number, finest: number) {
  const rough = Math.max((high - low) / 16, finest), power = 10 ** Math.floor(Math.log10(rough) + 1e-9);
  const step = [1, 2, 2.5, 5, 10].map(s => tidy(s * power)).find(s => s >= rough * (1 - 1e-9) && Math.abs(s / finest - Math.round(s / finest)) < 1e-6)!;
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

/** Every row's place. A number on the line between two ranges goes in the higher one, and the last range keeps its own end. */
export function placesOn(axis: Axis, values: ArrayLike<number>): Uint16Array {
  const { edges, parts, isLog } = axis, steps = stepsIn(axis), places = new Uint16Array(values.length), read = isLog ? Math.log : Number;
  const ends = edges.map(read), low = edges[0]!, high = edges.at(-1)!, before = parts.map((_, i) => parts.slice(0, i).reduce((a, b) => a + b, 0)), last = parts.length - 1;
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
