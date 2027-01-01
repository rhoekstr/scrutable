// Half a ring that fills up to the number, with its target and the earlier period marked on it.
import { plain, type Format } from "../data/format.ts";
import { endLabels, keyList, limit, marked, markIcon, marksOf, pointer, px, roundUp, sayMark } from "./dial.ts";
import { html, measure, remOf, svg, widthOf } from "./dom.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { figure } from "./number.ts";
import { findMark } from "./tip.ts";
import { inInk } from "./texture.ts";
import type { Scale } from "../data/shape.ts";
import type { Chart } from "./view.ts";

/** In rem: the widest it gets, the ring, its corners, the room for marks around it, and the line for its two ends. The corners are as round as a bar's, for how thick the ring is. */
const WIDEST = 20, THICK = 1.5, CORNER = THICK * 2 / 7, EDGE = 1.125, ENDS = 1.5;
/** How many steps the ring takes on its way. */
const STEPS = 12;

/** Where it starts and ends. It's always long enough for every number on it, so nothing is cut off. */
export function endsOf(numbers: number[], { from = 0, to }: Scale, format: Format) {
  const end = to ?? (format.isPercent ? 1 : 0), low = Math.min(...numbers), high = Math.max(...numbers), noise = 1e-9 * Math.max(Math.abs(low), Math.abs(high));
  const first = low >= from - noise ? from : low < 0 ? -roundUp(-low * 1.1, format) : 0, last = high <= end + noise ? end : high > 0 ? roundUp(high * 1.1, format) : 0;
  return { first, last: last > first ? last : first + roundUp(Math.abs(first) / 10, format) };
}

/** The angle of each number on a ring from `first` to `last`. One past an end stays at it. */
export const turnFor = (first: number, last: number) => (v: number) => Math.PI * (Math.min(Math.max((v - first) / (last - first), 0), 1) - 1);
const pointOn = (x = 0, y = 0) => (r: number, angle: number) => `${px(x + r * Math.cos(angle))} ${px(y + r * Math.sin(angle))}`;
/** Draws part of a ring from one angle to another, around this place. */
export function ringPart(outer: number, hole: number, corner: number, x?: number, y?: number) {
  const at = pointOn(x, y);
  return (from: number, to: number, isFlat = (_end: number) => false) => {
    const [r, s] = [from, to].map(end => isFlat(end) ? 0 : Math.min(corner, (to - from) * hole / 2)) as [number, number];
    return `M${at(hole + r, from)}L${at(outer - r, from)}Q${at(outer, from)} ${at(outer, from + r / outer)}A${px(outer)} ${px(outer)} 0 0 1 ${at(outer, to - s / outer)}Q${at(outer, to)} ${at(outer - s, to)}L${at(hole + s, to)}Q${at(hole, to)} ${at(hole, to - s / hole)}A${px(hole)} ${px(hole)} 0 0 0 ${at(hole, from + r / hole)}Q${at(hole, from)} ${at(hole + r, from)}Z`;
  };
}

export function gauge({ scale = {} }: { scale?: Scale }): Chart {
  const picture = svg("svg", { "aria-hidden": "true" }), { element: words, draw: write } = figure(), key = keyList();
  const element = html("div", { class: "dial gauge" }, picture, words), amount = words.firstElementChild!, change = words.lastElementChild!;
  /** What the ring shows now, to move from. `read` finds the number in a shape that's on its way. */
  let now: { value: number; ring?: Element; read(d: string): number } | undefined;
  return {
    element, key: key.list,
    fitsWidth: true,
    pointed: { find: findMark },
    draw(shown, moves) {
      const { answer, format } = shown, value = answer.values[0] ?? NaN, marks = marksOf(shown), { extent } = answer, numbers = [value, ...marks.map(m => m.at), ...(extent ? [extent.low, extent.high] : [])].filter(v => !Number.isNaN(v));
      write(shown); key.draw(marks.map(m => ({ words: sayMark(m, format), icon: markIcon(m.isBefore) })));
      picture.toggleAttribute("hidden", !numbers.length);
      const was = now;
      now = undefined;
      if (!numbers.length) return;

      const rem = remOf(), wide = Math.min(Math.max(widthOf(element), 160), WIDEST * shown.tall * rem), big = Math.max(Math.min(1, shown.tall), wide / WIDEST / rem), outer = wide / 2 - EDGE * rem, hole = outer - THICK * big * rem;
      words.style.setProperty("--big", String(big));
      const { first, last } = endsOf(numbers, scale, format), turn = turnFor(first, last), zero = Math.min(Math.max(0, first), last);
      const at = pointOn(), ring = ringPart(outer, hole, CORNER * big * rem);
      /** Part of the ring. An end is flat only where a target's line runs along it. */
      const band = (a: number, b: number, isFlat?: (end: number) => boolean) => ring(turn(Math.min(a, b)), turn(Math.max(a, b)), isFlat);
      const { min, max } = shown.extras, from = min?.(0) ?? first, to = max?.(0) ?? last, good = (min || max) && from <= to ? band(from, to, end => end !== turn(first) && end !== turn(last)) : "", drawn = Number.isNaN(value) ? "" : band(zero, value), ink = shown.ink(answer.items[0]!);
      const fill = drawn ? inInk(ink, drawn) : [], pen = measure(element), { labels, more } = endLabels([first, last].map(plain(format, [first, last]).short) as [string, string], -outer, outer, 1.1 * rem, rem, pen);
      picture.setAttribute("viewBox", `${px(-wide / 2)} ${px(-wide / 2)} ${px(wide)} ${px(wide / 2 + ENDS * rem + more)}`);
      picture.style.width = `${px(wide)}px`;
      picture.replaceChildren(svg("path", { class: "rail", d: band(first, last), "data-decoration": true }), ...good ? [svg("path", { class: "good", d: good, "data-decoration": true })] : [],
        svg("g", { "data-grow": value < zero ? "back" : "across" }, ...fill),
        ...marks.map(({ at: v, from, isBefore }) => { const angle = turn(v), [x, y] = [Math.cos(angle), Math.sin(angle)]; return marked(from, isBefore ? [pointer(`translate(${at(outer, angle)}) rotate(${px(angle * 180 / Math.PI + 90)})`)] : limit((hole - 4) * x, (hole - 4) * y, (outer + 4) * x, (outer + 4) * y)); }),
        ...labels);

      // The number sits inside the ring when it fits there, and under it when it doesn't.
      const size = (e: Element, rems: number, weight: number) => (e as HTMLElement).hidden ? 0 : pen(e.textContent!, rems * big * rem, weight), high = (3 + ((change as HTMLElement).hidden ? 0 : 1.7)) * big;
      words.classList.toggle("inside", !more && Math.max(size(amount, 2.5, 500), size(change, 1.125, 600)) < 2 * Math.sqrt(Math.max(hole ** 2 - (high * rem) ** 2, 0)) - rem);

      now = { value, ring: fill[0], read(d) {
        const n = d.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number), [a, b] = [[n[0], n[1]], [n[19], n[20]]].map(([x, y]) => last - (last - first) * Math.abs(Math.atan2(y!, x!)) / Math.PI);
        return Math.abs(a! - zero) > Math.abs(b! - zero) ? a! : b!;
      } };
      if (!moves || !drawn) return;
      const midway = was?.ring && moves.midway(was.ring, "d"), start = was && !Number.isNaN(was.value), begin = midway ? was.read(midway) : start ? was.value : marks.find(m => m.isBefore)?.at ?? zero;
      if (begin === value) return;
      const frames = Array.from({ length: STEPS }, (_, i) => ({ offset: i / STEPS, d: `path("${band(zero, begin + (value - begin) * i / STEPS)}")` }));
      moves.add(() => () => { for (const shape of fill) moveFrom(shape, frames, start ? SHIFT : GROW); });
    },
  };
}
