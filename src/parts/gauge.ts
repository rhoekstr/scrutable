// Gauges.
import { marksOf, px } from "../draw/dial.ts";
import { svg } from "../draw/dom.ts";
import { endsOf, gauge, ringPart } from "../draw/gauge.ts";
import { EDGE, filled, numbersOf, tickAt, type Small } from "../draw/mini.ts";
import { addPart } from "../draw/parts.ts";
import { DIALS } from "../look/dials.ts";

const small: Small = {
  ends: (shown, k, { scale }) => { const all = [...numbersOf(shown, k)], { first, last } = endsOf(all, scale ?? {}, shown.format); return all.length ? [first, last] : [0, 0]; },
  draw(spot) {
    const { shown, k, wide, high, ends: [first, last] } = spot, outer = Math.min(high - 2 * EDGE, wide / 2 - EDGE), hole = outer * 0.6, middle = wide / 2, floor = (high + outer) / 2, value = shown.answer.values[k]!;
    const turn = (v: number) => Math.PI * (Math.min(Math.max((v - first) / (last - first), 0), 1) - 1), part = ringPart(outer, hole, 3, middle, floor), zero = Math.min(Math.max(0, first), last);
    return [svg("path", { class: "rail", d: part(turn(first), turn(last)), "data-decoration": true }),
      ...(Number.isNaN(value) ? [] : filled(spot, part(turn(Math.min(zero, value)), turn(Math.max(zero, value))))),
      ...marksOf(shown, k).flatMap(({ at: v }) => { const at = (r: number) => `${px(middle + r * Math.cos(turn(v)))} ${px(floor + r * Math.sin(turn(v)))}`; return tickAt(`M${at(hole - 2)}L${at(outer + 3)}`); })];
  },
};

addPart("gauge", { styles: [DIALS], make: gauge, small });
