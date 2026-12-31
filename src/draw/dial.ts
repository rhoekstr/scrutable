// What a gauge and a level share: round numbers for their ends, and marks for the target and the earlier period. Other charts use the key under it.
import type { Format } from "../data/format.ts";
import { arrange, html, svg, type measure } from "./dom.ts";
import { othersIn } from "./extras.ts";
import type { MarkName } from "./tip.ts";
import type { Shown } from "./view.ts";

const ROUND = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
/** The next round number up, that this format can write in full. */
export function roundUp(value: number, { step }: Format) {
  const least = Math.max(value, step), power = 10 ** Math.floor(Math.log10(least) + 1e-9), enough = least * (1 - 1e-9);
  const round = ROUND.map(r => r * power).find(r => r >= enough && isWhole(r / step)) ?? Math.ceil(least / step - 1e-9) * step;
  return Number(round.toPrecision(12)); // Without the noise from multiplying decimals.
}
const isWhole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;
export const px = (n: number) => Math.round(n * 100) / 100;
export const circleAt = (x: number, y: number, r: number) => `M${px(x - r)} ${px(y)}a${px(r)} ${px(r)} 0 1 1 ${px(2 * r)} 0a${px(r)} ${px(r)} 0 1 1 ${px(-2 * r)} 0Z`;

export type Mark = { name: string; from: MarkName; at: number; isBefore: boolean };
/** A mark people can point at. They're thin, so what they can hit is wider. */
export const marked = (from: MarkName, shapes: SVGElement[]) => { const hit = shapes.at(-1)!.cloneNode() as SVGElement; hit.setAttribute("class", "hit"); hit.setAttribute("data-decoration", "true"); return svg("g", { "data-mark": from }, ...shapes, hit); };
/** Everything the number is held up against, apart from what has no number. */
export function marksOf({ answer, extras }: Pick<Shown, "answer" | "extras">, k = 0): Mark[] {
  const all = [{ from: "min" as const, label: "Minimum", at: extras.min, isBefore: false }, { from: "max" as const, label: "Maximum", at: extras.max, isBefore: false }, ...othersIn(extras)];
  return answer.values.length ? all.flatMap(({ from, label: name, at, isBefore }) => at && !Number.isNaN(at(k)) ? [{ name, from, at: at(k), isBefore }] : []) : [];
}

/** Points down at 0, 0, from just past where a target's line ends. It's hollow, and a target is a line, so the two never depend on color. */
export const pointer = (transform?: string) => svg("path", { class: "before", d: "M0 -6L-5 -15H5Z", transform });
/** A line in a gap of its own, so it's clear on any color. */
export const limit = (x1: number, y1: number, x2: number, y2: number) => ["gap", "limit"].map((name, i) => svg("line", { class: name, x1: px(x1), y1: px(y1), x2: px(x2), y2: px(y2), "data-decoration": !i }));

/** What the two ends say, one under the other when they don't fit side by side. `more` is the room that takes. */
export function endLabels([first, last]: [string, string], left: number, right: number, y: number, rem: number, pen: ReturnType<typeof measure>) {
  const more = pen(first, SMALL * rem) + pen(last, SMALL * rem) > right - left ? LINE * rem : 0;
  return { more, labels: [svg("text", { x: px(left), y: px(y) }, first), svg("text", { x: px(right), y: px(y + more), "text-anchor": "end" }, last)] };
}
/** In rem: the size of those words, and of a line of them. */
const SMALL = 0.8125, LINE = 1.125;

/** Says what each mark is, under a chart. */
export function keyList() {
  const list = html("ul", { class: "marks", hidden: true });
  return { list, draw(marks: ({ words: string; icon?: SVGElement } | /** A row that stays, so focus does too. */ HTMLLIElement)[]) {
    arrange(list, marks.map(mark => mark instanceof HTMLElement ? mark : html("li", {}, mark.icon, mark.words)));
    list.hidden = !marks.length;
  } };
}
/** What stands for a mark in the key: a target's line, or the pointer for an earlier period. `isLevel` is for a line across an upright bar. */
export const markIcon = (isBefore = false, isLevel = false) => svg("svg", { "aria-hidden": "true", viewBox: "-7 -17 14 14" }, isBefore ? pointer() : svg("line", { class: "limit", ...(isLevel ? { x1: -7, y1: -10, x2: 7, y2: -10 } : { x1: 0, y1: -17, x2: 0, y2: -3 }) }));
export const sayMark = ({ name, at }: Mark, format: Format) => `${name}: ${format.short(at)}`;
