// How two numbers go together: how thick the crowd is at each place, the line through its middle, and what's far from it.
import { peakOf, smooth, widthFor } from "./smooth.ts";
import { stepOf } from "./shape.ts";

/** Fewer rows than this near each other aren't a crowd. */
const FEW = 2.5;
/** The crowd is never less than the first of these shares of a name's total, or more than the second. */
const CROWD = [0.97, 0.99];
/** One name's share of its total in each cell, smoothed, and how thick its crowd is at the edge. Cells go up a column, then on to the next one across. `usual` is how many a row usually stands for. */
export function smoothField(cells: Float64Array, across: number, up: number, usual: number): { shares: Float64Array; edge: number } {
  const wide = new Float64Array(across), tall = new Float64Array(up), out = new Float64Array(cells.length);
  let total = 0;
  for (let x = 0; x < across; x++) for (let y = 0; y < up; y++) { const n = cells[x * up + y]!; total += n; wide[x]! += n; tall[y]! += n; }
  if (!(total > 0)) return { shares: out, edge: 0 };
  // Two directions share the same rows, so each is smoothed a little more than a curve is.
  const sideways = widthFor(wide, 1) * 1.2, upward = widthFor(tall, 1) * 1.2;
  for (let x = 0; x < across; x++) out.set(smooth(cells.subarray(x * up, (x + 1) * up), upward), x * up);
  const row = new Float64Array(across);
  for (let y = 0; y < up; y++) {
    for (let x = 0; x < across; x++) row[x] = out[x * up + y]! / total;
    smooth(row, sideways).forEach((share, x) => { out[x * up + y] = share; });
  }
  // Without this, a few rows on their own could be as thick as the edge of the crowd, and would be shaded in place of having dots.
  const [least, most] = levelsFor(out, CROWD) as [number, number], few = FEW * usual / total * peakOf(sideways) * peakOf(upward);
  return { shares: out, edge: Math.max(most, Math.min(least, few)) };
}
/** How thick the crowd is at the edge of the part that holds this share of it. Everything thicker is inside. With `counts`, it's a share of the rows themselves, because smoothing moves some of them out. */
export function levelsFor(field: Float64Array, shares: number[], counts?: Float64Array): number[] {
  if (counts) {
    const order = Uint32Array.from(field.keys()).filter(i => counts[i]! > 0).sort((a, b) => field[b]! - field[a]!), all = order.reduce((sum, i) => sum + counts[i]!, 0);
    return shares.map(share => { let sum = 0, i = 0; while (i < order.length - 1 && (sum += counts[order[i]!]!) < share * all) i++; return field[order[i]!] ?? 0; });
  }
  const sorted = Float64Array.from(field).sort(), all = sorted.reduce((a, b) => a + b, 0);
  return shares.map(share => {
    let sum = 0, i = sorted.length;
    while (i > 0 && sum < share * all) sum += sorted[--i]!;
    return sorted[i] ?? 0;
  });
}
/** The middle of each column, in steps up. NaN where there's too little to say. */
export function middleLine(field: Float64Array, across: number, up: number): Float64Array {
  const sums = Float64Array.from({ length: across }, (_, x) => field.subarray(x * up, (x + 1) * up).reduce((a, b) => a + b, 0)), low = stepOf(sums, 0.01), high = stepOf(sums, 0.99);
  return sums.map((sum, x) => x + 1 > low && x < high && sum > 0 ? stepOf(field.subarray(x * up, (x + 1) * up), 0.5) : NaN);
}
