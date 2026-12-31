// What small charts are made of. A small one has only its marks, with no scale and no words, and clicking it opens the whole chart.
import { px } from "./dial.ts";
import { svg } from "./dom.ts";
import { othersIn, type Extras } from "./extras.ts";
import type { Ink } from "./inks.ts";
import { inInk } from "./texture.ts";
import { placesFor } from "./trend.ts";
import type { AnyView, Settled } from "./view.ts";
import { nameItem } from "./words.ts";

/** Where a scale starts and ends. A level's has how far its ends are from its target instead. */
export type Ends = [low: number, high: number];
/** One small chart: which name's it is, how large, and what makes it look like that name everywhere. */
export type Spot = { shown: Settled; k: number; wide: number; high: number; /** The page's text size. Asking for it again for every chart is slow. */ rem: number; ends: Ends; ink: Ink; /** The place of the date it shows. */ at: number; sides?: AnyView["sides"]; named<E extends SVGElement>(name: string, part: E): E };
export type Small = {
  /** The scale that suits one name, or these numbers. Without this, every name is on the same one already. `spec.zero` says whether it has zero, which all of them decide together. */
  ends?(shown: Settled, k: number, spec: AnyView): Ends;
  draw(spot: Spot): SVGElement[];
  /** On one scale, every chart still has to use at least this much of it. Bars only have to be seen, and a line needs room for its shape. */
  least?: number;
  /** The number beside it, when it isn't simply the chart's number, and what that is, in words. */
  amount?(shown: Settled, k: number, spec: AnyView): string;
  what?(shown: Settled, spec: AnyView): string;
  /** The middle of a name's curve, for a file. */
  middle?(shown: Settled, k: number): number;
  /** What stands for its targets in the key. */
  icon?(): SVGElement;
  /** Where each date is, for pointing at one. */
  places?(shown: Settled, wide: number): number[];
};
/** The space around the marks, in pixels, and how tall a bar is in rem. */
export const EDGE = 5, BAR = 0.875, DOT = 4;
const limitsIn = (extras: Extras) => [extras.min, extras.max, ...othersIn(extras).map(o => o.at)].filter(at => at !== undefined);
/** Everything one name's number gets to, while one date shows at a time. */
export const rangeOf = ({ answer: { items, extent } }: Settled, k: number) => extent?.each?.get(nameItem(items[k]!));
/** Every number that one name's chart has to have room for. */
export function* numbersOf(shown: Settled, k: number) {
  const { answer: { values, items }, extras } = shown, limits = limitsIn(extras), range = rangeOf(shown, k);
  if (range && range.low <= range.high) yield* [range.low, range.high];
  for (let at = k; at < values.length; at += items.length) for (const v of [values[at]!, ...limits.map(limit => limit(at))]) if (!Number.isNaN(v)) yield v;
}
export const round = (x: number, y: number, wide: number, high: number, r = Math.min(4, wide / 2, high / 2)) =>
  `M${px(x + r)} ${px(y)}H${px(x + wide - r)}Q${px(x + wide)} ${px(y)} ${px(x + wide)} ${px(y + r)}V${px(y + high - r)}Q${px(x + wide)} ${px(y + high)} ${px(x + wide - r)} ${px(y + high)}H${px(x + r)}Q${px(x)} ${px(y + high)} ${px(x)} ${px(y + high - r)}V${px(y + r)}Q${px(x)} ${px(y)} ${px(x + r)} ${px(y)}Z`;
export const filled = ({ ink, named }: Spot, d: string) => inInk(ink, d).map((part, i) => named(`fill ${i}`, part));
/** A target or a comparison: a line in a gap of its own. */
export const tickAt = (d: string) => ["gap", "limit"].map(name => svg("path", { class: name, d, "data-decoration": name === "gap" }));
export const placesIn = ({ answer: { dates } }: Settled, wide: number) => placesFor(dates, EDGE, wide - EDGE);
