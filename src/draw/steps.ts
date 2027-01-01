// What a scale of ranges says and shows: its numbers, its ranges in words, and how far it's zoomed in. Distributions and density fields share it.
import { exactly, plain, type Format } from "../data/format.ts";
import { endsIn, partFor, placeOf, stepsIn, valueAt, type Axis, type Part, type Scale } from "../data/shape.ts";
import type { Shown } from "./view.ts";

/** Zooms a scale in to what a chart draws. A scale that an app set stays as it is, and `zero` keeps zero on it. While dates play, it holds still, or gets longer when it has to. */
export function zoomer(scale?: Scale, zero?: boolean) {
  let last: { within: string; part: Part } | undefined;
  return ({ moment, within }: Shown, axis: Axis, starts: number[], low: number, high: number): Part => {
    if (scale?.from !== undefined || scale?.to !== undefined) return { from: 0, to: stepsIn(axis) };
    if (zero && low <= high) { const none = placeOf(axis, 0); low = Math.min(low, none); high = Math.max(high, none); }
    const held = moment !== undefined && last?.within === within ? last.part : undefined, part = partFor(starts, low, high);
    // With small counts hidden, a date can have other ranges, and the ends have to be on those.
    last = { within, part: held ? { from: starts.findLast(s => s <= Math.min(held.from, part.from)) ?? starts[0]!, to: starts.find(s => s >= Math.max(held.to, part.to)) ?? starts.at(-1)! } : part };
    return last.part;
  };
}

export function readRangeOf(from: number | undefined, to: number | undefined, isLast: boolean, read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "All" : `Under ${read(to)}`;
  // The end of the scale is in its last range.
  return to === undefined ? `${read(from)} or more` : `${read(from)} to ${isLast ? "" : "under "}${read(to)}`;
}

/** Where something is, when only its range is known. */
export function readBetween(from: number | undefined, to: number | undefined, read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "somewhere on the scale" : `under ${read(to)}`;
  return to === undefined ? `${read(from)} or more` : `between ${read(from)} and ${read(to)}`;
}

/** The number at a place on the scale, rounded to what one step can tell apart. */
export function roundStep(axis: Axis, step: number, format: Format) {
  const value = valueAt(axis, step), near = Math.min(Math.floor(step), stepsIn(axis) - 1), size = Math.abs(valueAt(axis, near + 1) - valueAt(axis, near)), round = Math.max(format.step, 10 ** Math.floor(Math.log10(size)));
  return Number((Math.round(value / round) * round).toPrecision(15));
}
export const readStep = (axis: Axis, step: number, format: Format, isSpoken = false) => format[isSpoken ? "spoken" : "short"](roundStep(axis, step, format));

/** As many of the axis's round numbers as there's room for. Long ones are shortened when that loses nothing. On a logarithmic scale, each one is on its own, because they're so far apart in size. */
export function ticksFor(axis: Axis, format: Format, room: (text: string) => number, wide: number, part: Part = { from: 0, to: stepsIn(axis) }) {
  const { edges, isLog } = axis, places = endsIn(axis), many = part.to - part.from, size = (edges.at(-2) ?? 1) - (edges[1] ?? 0), unit = edges.length > 3 ? size / (edges.length - 3) : edges.at(-1)! - edges[0]!;
  const shared = isLog ? format : plain(exactly(format, edges), edges), all = edges.map((edge, i) => ({ edge, step: places[i]!, text: (isLog ? plain(exactly(format, [edge]), [edge]) : shared).short(edge) })).filter(({ step }) => step >= part.from && step <= part.to);
  const digit = (edge: number) => Number(edge.toExponential()[0]);
  const rules = isLog ? [() => true, (e: number) => digit(e) !== 2, (e: number) => digit(e) === 1, (e: number) => digit(e) === 1 && Math.round(Math.log10(e)) % 2 === 0, (e: number) => digit(e) === 1 && Math.round(Math.log10(e)) % 3 === 0]
    : [1, 2, 4, 5, 10].map(n => (e: number) => Math.abs(e / unit / n - Math.round(e / unit / n)) < 1e-6);
  for (const rule of rules) {
    const some = all.filter(t => rule(t.edge)), fits = some.every((t, i) => !i || (t.step - some[i - 1]!.step) / many * wide >= (room(t.text) + room(some[i - 1]!.text)) / 2);
    if (some.length > 1 && fits) return some;
  }
  const ends = [all[0]!, all.at(-1)!];
  return room(ends[0]!.text) + room(ends[1]!.text) <= wide ? ends : [ends[1]!];
}
