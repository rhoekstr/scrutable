// Each kind of chart at its small size: only its marks, with no scale and no words. Clicking one opens the whole chart.
import { STATUS } from "../data/answer.ts";
import type { Format } from "../data/format.ts";
import { stepsIn } from "../data/shape.ts";
import { endsWith, smooth, widthFor } from "../data/smooth.ts";
import { lookOf, pairOf } from "./change.ts";
import { circleAt, marksOf, px, roundUp } from "./dial.ts";
import { leastWidth, middleStep } from "./distribution.ts";
import { svg } from "./dom.ts";
import { othersIn, type Extras } from "./extras.ts";
import { endsOf, ringPart } from "./gauge.ts";
import type { Ink } from "./inks.ts";
import { nameItem } from "./words.ts";
import type { KINDS } from "./kinds.ts";
import { bubbleAt, pastFor, targetOf } from "./level.ts";
import { inkAt, looksOf, reachOf, rowOf, sidesOf, spansOf } from "./survey.ts";
import { inInk } from "./texture.ts";
import { AHEAD, across, band, GOAL, inColor, lineOf, placesFor, scale, shade, trace } from "./trend.ts";
import type { AnyView, Settled, SmallSpec } from "./view.ts";

/** Where a scale starts and ends. A level's has how far its ends are from its target instead. */
export type Ends = [low: number, high: number];
/** One small chart: which name's it is, how large, and what makes it look like that name everywhere. */
type Spot = { shown: Settled; k: number; wide: number; high: number; /** The page's text size. Asking for it again for every chart is slow. */ rem: number; ends: Ends; ink: Ink; /** The place of the date it shows. */ at: number; sides?: AnyView["sides"]; named<E extends SVGElement>(name: string, part: E): E };
type Small = {
  /** The scale that suits one name, or these numbers. Without this, every name is on the same one already. `spec.zero` says whether it has zero, which all of them decide together. */
  ends?(shown: Settled, k: number, spec: AnyView): Ends;
  draw(spot: Spot): SVGElement[];
  /** On one scale, every chart still has to use at least this much of it. Bars only have to be seen, and a line needs room for its shape. */
  least?: number;
  /** Where each date is, for pointing at one. */
  places?(shown: Settled, wide: number): number[];
};

/** The space around the marks, in pixels, and how tall a bar is in rem. */
const EDGE = 5, BAR = 0.875, DOT = 4;
const limitsIn = (extras: Extras) => [extras.min, extras.max, ...othersIn(extras).map(o => o.at)].filter(at => at !== undefined);
/** Everything one name's number gets to, while one date shows at a time. */
const rangeOf = ({ answer: { items, extent } }: Settled, k: number) => extent?.each?.get(nameItem(items[k]!));
/** Every number that one name's chart has to have room for. */
function* numbersOf(shown: Settled, k: number) {
  const { answer: { values, items }, extras } = shown, limits = limitsIn(extras), range = rangeOf(shown, k);
  if (range && range.low <= range.high) yield* [range.low, range.high];
  for (let at = k; at < values.length; at += items.length) for (const v of [values[at]!, ...limits.map(limit => limit(at))]) if (!Number.isNaN(v)) yield v;
}
const round = (x: number, y: number, wide: number, high: number, r = Math.min(4, wide / 2, high / 2)) =>
  `M${px(x + r)} ${px(y)}H${px(x + wide - r)}Q${px(x + wide)} ${px(y)} ${px(x + wide)} ${px(y + r)}V${px(y + high - r)}Q${px(x + wide)} ${px(y + high)} ${px(x + wide - r)} ${px(y + high)}H${px(x + r)}Q${px(x)} ${px(y + high)} ${px(x)} ${px(y + high - r)}V${px(y + r)}Q${px(x)} ${px(y)} ${px(x + r)} ${px(y)}Z`;
const filled = ({ ink, named }: Spot, d: string) => inInk(ink, d).map((part, i) => named(`fill ${i}`, part));
/** A target or a comparison: a line in a gap of its own. */
const tickAt = (d: string) => ["gap", "limit"].map(name => svg("path", { class: name, d, "data-decoration": name === "gap" }));

const placesIn = ({ answer: { dates } }: Settled, wide: number) => placesFor(dates, EDGE, wide - EDGE);

const DRAWN: Record<Exclude<SmallSpec["kind"], "number" | "pill">, Small> = {
  trend: {
    ends: (shown, k, { zero }) => { const known = Float64Array.from(numbersOf(shown, k)); if (!known.length) return [0, 0]; const all = scale(known, shown.format, zero); return [all[0]!, all.at(-1)!]; },
    places: placesIn, least: 1 / 3,
    draw({ shown, k, wide, high, ends: [low, top], ink, at, named }) {
      const { answer, extras: { min, max, compare } } = shown, { dates, items, values, projected } = answer, last = projected - 1, places = placesIn(shown, wide), x = (d: number) => places[d]!;
      const y = (v: number) => EDGE + (top - v) / (top - low) * (high - 2 * EDGE), look = { color: `var(--${ink.color})`, inside: "" }, place = (d: number) => d * items.length + k;
      const points = (from: (at: number) => number, to: (at: number) => number) => dates.map((_, d): [number, number, number] => [x(d), from(place(d)), to(place(d))]);
      const line = trace(answer, k, x, y, 0, projected), later = projected < dates.length ? trace(answer, k, x, y, last, dates.length) : undefined, now = values[place(at)]!;
      return [
        ...(min || max ? [shade("good", band(points(at => min?.(at) ?? low, at => max?.(at) ?? top), y))] : line.area && low <= 0 && top >= 0 ? [named("area", shade("area", line.area))] : []),
        ...[min, max, compare?.at].flatMap(limit => limit ? lineOf(GOAL, across(points(() => 0, limit), y), "goal thin") : []),
        ...(line.path ? lineOf(look, line.path, "path only").map((part, i) => named(`line ${i}`, part)) : []),
        ...(later?.path ? lineOf({ ...look, inside: AHEAD }, later.path, "path only").map((part, i) => named(`ahead ${i}`, part)) : []),
        ...line.dots.map(([cx, cy]) => inColor(svg("circle", { cx, cy, r: 2.5 }), look.color)),
        ...(Number.isNaN(now) ? [] : [named("dot", inColor(svg("circle", { class: "mark", cx: x(at).toFixed(1), cy: y(now).toFixed(1), r: 4 }), look.color))]),
      ];
    },
  },
  bars: {
    ends: (shown, k) => { const all = [0, ...numbersOf(shown, k)]; return [Math.min(...all), Math.max(...all)]; },
    draw(spot) {
      const { shown, k, wide, high, rem, ends: [low, top] } = spot, tall = Math.min(BAR * rem, high - 2 * EDGE), y = (high - tall) / 2, x = (v: number) => EDGE + (v - low) / (top - low || 1) * (wide - 2 * EDGE), value = shown.answer.values[k]!, [from, to] = [x(0), x(value)];
      return [svg("path", { class: "rail", d: round(EDGE, y, wide - 2 * EDGE, tall), "data-decoration": true }),
        ...(Number.isNaN(value) || !value ? [] : filled(spot, round(Math.min(from, to), y, Math.max(3, Math.abs(to - from)), tall))),
        ...marksOf(shown, k).flatMap(({ at }) => tickAt(`M${px(x(at))} ${px(y - 3)}V${px(y + tall + 3)}`))];
    },
  },
  change: {
    ends: (shown, k, { zero }) => { const all = [...numbersOf(shown, k)], ends = zero ? [0, ...all] : all; return all.length ? [Math.min(...ends), Math.max(...ends)] : [0, 0]; },
    draw({ shown, k, wide, high, ends: [low, top], ink, named }) {
      const look = lookOf(shown, k, ink), { now, was } = pairOf(shown, k), y = px(high / 2), x = (v: number) => px(top > low ? EDGE + (v - low) / (top - low) * (wide - 2 * EDGE) : wide / 2);
      const dot = (name: string, at: number) => Number.isNaN(at) ? [] : [named(name, svg("circle", { class: name, cx: x(at), cy: y, r: DOT }))], parts = [...Number.isNaN(now + was) ? [] : [named("way", svg("path", { class: "dot-way", d: `M${x(was)} ${y}H${x(now)}` }))], ...dot("dot-was", was), ...dot("dot-now", now)];
      for (const part of parts) { part.style.stroke = `var(--${look.color})`; if (part.matches(".dot-now")) part.style.fill = `var(--${look.color})`; }
      return parts;
    },
  },
  gauge: {
    ends: (shown, k, { scale }) => { const all = [...numbersOf(shown, k)], { first, last } = endsOf(all, scale ?? {}, shown.format); return all.length ? [first, last] : [0, 0]; },
    draw(spot) {
      const { shown, k, wide, high, ends: [first, last] } = spot, outer = Math.min(high - 2 * EDGE, wide / 2 - EDGE), hole = outer * 0.6, middle = wide / 2, floor = (high + outer) / 2, value = shown.answer.values[k]!;
      const turn = (v: number) => Math.PI * (Math.min(Math.max((v - first) / (last - first), 0), 1) - 1), part = ringPart(outer, hole, 3, middle, floor), zero = Math.min(Math.max(0, first), last);
      return [svg("path", { class: "rail", d: part(turn(first), turn(last)), "data-decoration": true }),
        ...(Number.isNaN(value) ? [] : filled(spot, part(turn(Math.min(zero, value)), turn(Math.max(zero, value))))),
        ...marksOf(shown, k).flatMap(({ at: v }) => { const at = (r: number) => `${px(middle + r * Math.cos(turn(v)))} ${px(floor + r * Math.sin(turn(v)))}`; return tickAt(`M${at(hole - 2)}L${at(outer + 3)}`); })];
    },
  },
  level: {
    ends(shown, k, { reach }) { const target = targetOf(shown, k); return [0, target && !Number.isNaN(shown.answer.values[k]!) ? pastFor(shown, k, target, reach, rangeOf(shown, k)) : 0]; },
    draw(spot) {
      const { shown, k, wide, high, rem, ends: [, past] } = spot, target = targetOf(shown, k), tall = Math.min(1.25 * rem, high - 2 * EDGE), r = tall / 2 - 3, y = (high - tall) / 2, left = EDGE + tall / 2, right = wide - left;
      if (!target || Number.isNaN(shown.answer.values[k]!) || !past) return [];
      const [least, most] = target, first = least - past, place = (v: number) => left + (v - first) / (most + past - first) * (right - left), gap = r + 2, tube = round(EDGE, y, wide - 2 * EDGE, tall, tall / 2), x = bubbleAt(shown, k, target, place, gap, r), { min, max } = shown.extras;
      return [svg("path", { class: "inside", d: tube, "data-decoration": true }), svg("path", { class: "tube", d: tube }),
        ...filled(spot, circleAt(x, high / 2, r)),
        ...[min || !max ? place(least) - gap : undefined, max || !min ? place(most) + gap : undefined].flatMap(side => side === undefined ? [] : tickAt(`M${px(side)} ${px(y)}V${px(y + tall)}`))];
    },
  },
  survey: {
    ends(shown, k, { sides }) {
      return reachOf(rowOf(shown, k), shown.answer.survey!, sides);
    },
    least: 0, // Shares are always on one scale.
    draw({ shown, k, wide, high, rem, ends: [low, top], sides, named }) {
      const survey = shown.answer.survey!, { many } = survey, row = rowOf(shown, k), looks = looksOf(shown), filled = (a: number, ink: Ink, d: string) => inInk(ink, d).map((part, i) => named(`${a} ${i}`, part)), size = top - low;
      if (!row.isWhole || !size) return [];
      if (sides) {
        const tall = Math.min(BAR * rem, high - 2 * EDGE), y = (high - tall) / 2, x = (v: number) => EDGE + (v - low) / size * (wide - 2 * EDGE), middle = `M${px(x(0))} ${px(y - 3)}V${px(y + tall + 3)}`;
        return [...spansOf(row, survey, sides).flatMap(([from, to], a) => to > from ? filled(a, looks[a]!, round(x(from), y, Math.max(3, x(to) - x(from)), tall, 1)) : []), svg("path", { class: "limit thin", d: middle })];
      }
      const step = (wide - 2 * EDGE) / many, bar = Math.min(step * 0.7, 1.5 * rem), floor = high - EDGE, tops = row.top();
      return [...sidesOf(survey).all.flatMap(a => { const tall = row.share(a) / size * (floor - EDGE); return tall > 0 ? filled(a, inkAt(shown, looks, tops, a), round(EDGE + step * a + (step - bar) / 2, floor - Math.max(3, tall), bar, Math.max(3, tall), 1)) : []; }),
        svg("path", { class: "base", d: `M${EDGE} ${floor}H${wide - EDGE}`, "data-decoration": true })];
    },
  },
  distribution: {
    draw({ shown: { answer, step, format }, k, wide, high, ink, named }) {
      const { axis, steps, isEven, below, above } = answer.spread!, many = stepsIn(axis), mine = steps.subarray(k * many, (k + 1) * many), ends = endsWith(mine), look = { color: `var(--${ink.color})`, inside: "" };
      if (ends.first > ends.last || answer.status[k] === STATUS.hidden) return [];
      // Whatever is past an end of the scale gets a bar there, as in the whole chart. All of the names leave room for it, so their scales line up.
      const [before, after] = [below, above].map(counts => !isEven && counts.some(n => n > 0) ? TAIL + 3 : 0) as [number, number], left = EDGE + before, right = wide - EDGE - after;
      const all = smooth(mine, widthFor(mine, leastWidth(answer, step))), top = all.reduce((a, b) => Math.max(a, b)), floor = high - EDGE;
      const x = (step: number) => left + step / many * (right - left), y = (v: number) => floor - v / top * (high - 2 * EDGE), line = Array.from({ length: POINTS + 1 }, (_, i) => { const at = i / POINTS * (many - 1); return `${x(at + 0.5).toFixed(1)} ${y(all[Math.round(at)]!).toFixed(1)}`; }).join("L"), middle = middleStep(answer, k, format);
      return [named("area", shade("area", `M${x(0).toFixed(1)} ${floor}L${line}L${x(many).toFixed(1)} ${floor}Z`)), ...lineOf(look, `M${line}`, "path only").map((part, i) => named(`line ${i}`, part)),
        ...(!isEven && middle >= 0 ? lineOf(look, `M${x(middle).toFixed(1)} ${floor}V${y(all[Math.min(Math.floor(middle), many - 1)]!).toFixed(1)}`, "middle").map((part, i) => named(`middle ${i}`, part)) : []),
        ...([[below, EDGE], [above, wide - EDGE - TAIL]] as const).flatMap(([counts, at], i) => {
          if (isEven || !(counts[k]! > 0)) return [];
          // It takes up as much space for each one as the curve does, unless that's taller than the curve or too small to see.
          const tall = Math.max(3, Math.min(floor - y(top), floor - y(counts[k]! * (right - left) / TAIL / many))), d = `M${at} ${floor}V${px(floor - tall)}H${at + TAIL}V${floor}`;
          return [named(`end area ${i}`, shade("area", `${d}Z`)), ...lineOf(look, d, "path only").map((part, n) => named(`end ${i} ${n}`, part)), svg("path", { class: "base", d: `M${at} ${floor}h${TAIL}`, "data-decoration": true })];
        }),
        svg("path", { class: "base", d: `M${left} ${floor}H${right}`, "data-decoration": true })];
    },
  },
};
/** Every kind that's drawn small. A plain number isn't. */
export const SMALL: { [K in keyof typeof KINDS]?: Small } = DRAWN;
/** How wide the bar past an end of a small curve is. */
const TAIL = 6;
/** How many pieces a small curve has. */
const POINTS = 80;

/** Whether each can still be read on one scale for all of them. */
export function canShare(all: Ends[], least = 1 / 8) {
  const known = all.filter(([low, high]) => high > low), [low, high] = widest(known);
  return known.every(e => e[1] - e[0] >= least * (high - low));
}
export function together(all: Ends[], format: Format): Ends {
  const [low, high] = widest(all);
  return high > low ? [low, high] : [low, low + roundUp(0, format)];
}
/** From the lowest to the highest. There can be more names than a function can take at once. */
const widest = (all: Ends[]): Ends => all.reduce(([low, high], e) => [Math.min(low, e[0]), Math.max(high, e[1])], [Infinity, -Infinity]);
