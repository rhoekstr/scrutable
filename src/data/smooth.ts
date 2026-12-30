// Turns counts into a smooth shape.

/** How wide to smooth, in steps. It's Silverman's rule: wider when there are few, and narrower when most are close together. */
export function widthFor(counts: ArrayLike<number>, least: number) {
  let n = 0, sum = 0, squares = 0;
  for (let i = 0; i < counts.length; i++) { const c = counts[i]!; n += c; sum += c * i; squares += c * i * i; }
  if (!(n > 0)) return least;
  const spread = Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2)), at = (share: number) => { let left = n * share, i = 0; while (i < counts.length - 1 && left > counts[i]!) left -= counts[i++]!; return i; };
  const middle = (at(0.75) - at(0.25)) / 1.34;
  return Math.min(Math.max(0.9 * (middle ? Math.min(spread, middle) : spread) * n ** -0.2, least), counts.length / 10);
}
/** The first and last places with anything in them. Without anything, the last is before the first. */
export function endsWith(counts: ArrayLike<number>) {
  let first = 0, last = counts.length - 1;
  while (first < counts.length && !(counts[first]! > 0)) first++;
  while (last >= 0 && !(counts[last]! > 0)) last--;
  return { first, last };
}
/** The bell curve, from its middle out, and what it all adds up to. */
function bellOf(width: number, reach: number) {
  const bell = Float64Array.from({ length: reach + 1 }, (_, i) => Math.exp(-((i / width) ** 2) / 2));
  return { bell, total: bell.reduce((a, b) => a + 2 * b, -1) };
}
/** How much of a count is still at its own place after smoothing. */
export const peakOf = (width: number) => 1 / bellOf(width, Math.ceil(width * 3)).total;
/** Spreads each count over its neighbors, along a bell curve. What would fall off an end is folded back, so nothing is lost and a shape that stops at the end doesn't seem to fade out. */
export function smooth(counts: ArrayLike<number>, width: number): Float64Array {
  const many = counts.length, reach = Math.min(Math.ceil(width * 3), many), { bell, total } = bellOf(width, reach), out = new Float64Array(many);
  const fold = (i: number) => i < 0 ? -i - 1 : i >= many ? 2 * many - 1 - i : i;
  for (let i = 0; i < many; i++) {
    const c = counts[i]! / total;
    if (c) for (let j = -reach; j <= reach; j++) out[fold(i + j)]! += c * bell[j < 0 ? -j : j]!;
  }
  return out;
}
