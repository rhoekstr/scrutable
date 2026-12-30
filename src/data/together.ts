// What a crowd says in numbers: how much of it is inside an outline, and which way its two numbers go together.
import { valueAt, type Axis } from "./shape.ts";

export type Loop = [x: number, y: number][];
/** How many lines cross each column of cells to see what's inside. */
const LINES = 4;
/** How much is inside these loops. Each cell's rows count as spread over it. Cells go up a column, then on to the next one across. */
export function insideOf(cells: Float64Array, across: number, up: number, loops: Loop[]): number {
  let sum = 0;
  for (let line = 0; line < across * LINES; line++) {
    const x = (line + 0.5) / LINES, column = Math.floor(x) * up, crossings: number[] = [];
    for (const loop of loops) loop.forEach(([a, b], i) => {
      const [c, d] = loop[(i + 1) % loop.length]!;
      if ((a <= x) !== (c <= x)) crossings.push(b + (x - a) / (c - a) * (d - b));
    });
    crossings.sort((a, b) => a - b);
    for (let i = 1; i < crossings.length; i += 2) {
      const from = Math.max(0, crossings[i - 1]!), to = Math.min(up, crossings[i]!);
      for (let y = Math.floor(from); y < to; y++) sum += cells[column + y]! * Math.max(0, Math.min(to, y + 1) - Math.max(from, y));
    }
  }
  return sum / LINES;
}

/** `few` and `none` have no slope, and `curved` has no single one. */
export type Trend = { kind: "few" | "none" | "curved" } | { kind: "steady"; /** How much y changes when x goes up by 1. Missing on a logarithmic scale, where that isn't one number. */ slope?: number; isUp: boolean; /** From 0 to 1, how often a higher x comes with a higher y, or a lower one if it goes down. */ close: number };
/** How many points stand for the whole crowd, the fewest that say anything, and how weak a trend can be. */
const POINTS = 400, LEAST = 10, WEAK = 0.1;
/** Finds the middle of the slopes between pairs of points, which a few far ones don't pull. This is the Theil-Sen estimator, and Kendall's tau says how closely they go together. */
export function trendIn(cells: Float64Array, across: number, up: number, x: Axis, y: Axis): Trend {
  let total = 0, filled = 0;
  for (const n of cells) if (n > 0) { total += n; filled++; }
  if (filled < LEAST) return { kind: "few" };
  // Evenly spaced through the crowd from left to right, so the same crowd always gives the same points.
  const place = (axis: Axis, step: number) => { const v = valueAt(axis, step); return axis.isLog ? Math.log(v) : v; };
  const points: Point[] = [], sure = Math.min(1, filled / POINTS);
  for (let at = 0, sum = 0; at < across * up && points.length < POINTS; at++) {
    sum += cells[at]!;
    while (points.length < POINTS && (points.length + 0.5) / POINTS * total < sum) {
      // In the middle of each cell, points would line up in rows, and so would their slopes. These places are spread evenly over a cell.
      const i = points.length + 1, column = Math.floor(at / up);
      points.push([place(x, column + i * 0.7548776662 % 1), place(y, at % up + i * 0.5698402910 % 1), column]);
    }
  }
  const all = slopes(points, sure), half = points.length >> 1, [left, right] = [slopes(points.slice(0, half), sure), slopes(points.slice(half), sure)];
  // It bends when its two halves surely differ, and by a lot.
  const [least, most] = [left.middle, right.middle].sort((a, b) => Math.abs(a) - Math.abs(b)) as [number, number];
  if ((left.high < right.low || right.high < left.low) && (least * most < 0 || Math.abs(least) < Math.abs(most) / 2)) return { kind: "curved" };
  if (!(all.low > 0 || all.high < 0) || Math.abs(all.tau) < WEAK) return { kind: "none" };
  return { kind: "steady", isUp: all.middle > 0, close: Math.abs(all.tau), ...(!x.isLog && !y.isLog && { slope: all.middle }) };
}
type Point = [x: number, y: number, column: number];
/** The number that sorting the first `many` would put at `place`. It only sorts as much as it has to, which takes a quarter of the time. */
function nth(all: Float64Array, place: number, many: number): number {
  let low = 0, high = many - 1;
  while (high > low) {
    const [, middle] = [all[low]!, all[low + high >> 1]!, all[high]!].sort((a, b) => a - b) as [number, number, number];
    let i = low, j = high;
    while (i <= j) {
      while (all[i]! < middle) i++;
      while (all[j]! > middle) j--;
      if (i <= j) { const moved = all[i]!; all[i++] = all[j]!; all[j--] = moved; }
    }
    if (place <= j) high = j; else if (place >= i) low = i; else break;
  }
  return all[place]!;
}
/** The middle slope, and the ends of what it could be, 95 times in 100. `sure` is less than 1 when fewer places than points were filled, so they say less than that many would. */
function slopes(points: Point[], sure: number) {
  const n = points.length, all = new Float64Array(n * (n - 1) / 2);
  let many = 0, ups = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const wide = points[j]![0] - points[i]![0], high = points[j]![1] - points[i]![1];
    if (points[j]![2] === points[i]![2] || !(wide > 0)) continue; // One above the other, they have no slope.
    all[many++] = high / wide; ups += Math.sign(high);
  }
  const at = (place: number) => many ? nth(all, Math.max(0, Math.min(many - 1, Math.round(place))), many) : NaN;
  const reach = 1.96 * Math.sqrt(n * (n - 1) * (2 * n + 5) / 18 / sure) / 2, middle = (many - 1) / 2;
  return { middle: at(middle), low: middle < reach ? -Infinity : at(middle - reach), high: middle < reach ? Infinity : at(middle + reach), tau: many ? ups / many : 0 };
}
