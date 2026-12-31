// Small charts of the kinds that are always here, and the scales that small charts share. The other kinds bring their own.
import type { Format } from "../data/format.ts";
import { marksOf, px, roundUp } from "./dial.ts";
import { svg } from "./dom.ts";
import { BAR, EDGE, filled, numbersOf, placesIn, round, tickAt, type Ends, type Small } from "./mini.ts";
import { partOf } from "./parts.ts";
import { across, AHEAD, band, GOAL, inColor, lineOf, scale, shade, trace } from "./trend.ts";
import type { ViewSpec } from "./view.ts";

/** Every kind that's drawn small. A plain number isn't. */
export const smallOf = (kind: ViewSpec["kind"]): Small | undefined => DRAWN[kind] ?? partOf(kind)?.small;

const DRAWN: { [K in ViewSpec["kind"]]?: Small } = {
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
};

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
