// Shades from pale to strong, for heat tables and maps.
import { plain, type Format } from "../data/format.ts";
import { axisFor, type Scale } from "../data/shape.ts";
import { SHADES } from "../look/theme.ts";
import { html, svg } from "./dom.ts";
import { steadier } from "./rows.ts";
import { textured, type DotTexture } from "./texture.ts";
import type { Settled } from "./view.ts";
import { cellOf, readValue, readWhole } from "./words.ts";

/** The numbers of one name, a column at a time. */
export function rowOf({ answer: { grid }, format }: Settled, k: number) {
  const { columns, values } = grid!, at = (a: number) => k * columns.length + a, say = (a: number) => readValue(grid!, at(a), format);
  return { say, value: (a: number) => values[at(a)]!, read: (a: number) => readWhole(grid!, at(a), format), cell: (a: number, isFile: boolean) => cellOf(grid!, at(a), format, isFile) };
}
export type Shading = { low: number; high: number; isLog: boolean; isCut: [below: boolean, above: boolean] };
/** A filter can leave one number, and then there's nothing for it to be stronger or paler than. */
export const isOne = ({ low, high }: Pick<Shading, "low" | "high">) => low === high;
/** Whether there are numbers on both sides of zero. */
export const hasBoth = ({ low, high }: Pick<Shading, "low" | "high">) => low < 0 && high > 0;
/** Where the shades start and end. It's logarithmic when one that isn't would leave nearly everything pale. With numbers on both sides of zero, each side goes as far as the other. */
export function shadingFor(values: Float64Array, format: Format, scale?: Scale, was?: Shading): Shading | undefined {
  const known = values.filter(v => !Number.isNaN(v));
  if (!known.length) return;
  const { edges, isLog, isCut } = axisFor(known, format, scale), isAlone = scale?.from === undefined && scale?.to === undefined && known.every(v => v === known[0]), ends = isAlone ? { low: known[0]!, high: known[0]! } : { low: edges[0]!, high: edges.at(-1)! }, far = Math.max(-ends.low, ends.high), { low, high } = hasBoth(ends) ? { low: -far, high: far } : ends, isOff: Shading["isCut"] = hasBoth(ends) ? [known.some(v => v < low), known.some(v => v > high)] : isCut;
  // From date to date, it only gets longer, so a pale shade never turns into a strong one for the same number.
  if (!was || was.isLog !== isLog) return { low, high, isLog, isCut: isOff };
  return { low: Math.min(was.low, low), high: Math.max(was.high, high), isLog, isCut: [isOff[0] || was.isCut[0], isOff[1] || was.isCut[1]] };
}
/** Works out a chart's shades each time it's drawn. Whether they're logarithmic is chosen only once, or a filter could change what a shade means. */
export function shader(asked?: Scale) {
  const isSteady = steadier();
  let shading: Shading | undefined, log = asked?.log;
  return (now: Settled, values: Float64Array) => {
    shading = shadingFor(values, now.format, { ...asked, ...(log !== undefined && { log }) }, isSteady(now) ? shading : undefined);
    log ??= shading?.isLog;
    return shading;
  };
}
const MIDDLE = Math.ceil(SHADES / 2);
/** The name of a number's shade, from the palest to the strongest. Below zero, there's another color. Nothing at zero, when there are numbers on both sides of it. */
export function shadeOf(value: number, shading: Shading | undefined): DotTexture | "" {
  if (!shading || Number.isNaN(value) || hasBoth(shading) && !value) return "";
  if (isOne(shading)) return `shade-${value < 0 ? 2 : 1}-${MIDDLE}`;
  const { low, high, isLog } = shading, isBoth = hasBoth(shading), read = isLog ? Math.log : Number, isUnder = high <= 0 || isBoth && value < 0;
  const share = isBoth ? Math.abs(value) / high : value <= low ? 0 : (read(value) - read(low)) / (read(high) - read(low));
  return `shade-${isUnder ? 2 : 1}-${Math.min(SHADES, Math.max(1, Math.ceil((high <= 0 ? 1 - share : share) * SHADES)))}`;
}
/** What the shades mean, for the Info panel. */
export const sayShades = (shading: Shading | undefined) => !shading || isOne(shading) ? "" : (hasBoth(shading) ? "A stronger shade is farther from zero, with one color above it and another below." : shading.high <= 0 ? "A stronger shade is farther below zero." : "A stronger shade is a larger number.") + (shading.isLog ? " Each shade covers numbers that are several times the ones before, so small numbers can be told apart too." : "");
/** The shades in order, with the numbers they start and end at. `isDotted` is for a chart whose shades have dots when patterns are on. */
export function ramp(shading: Shading, format: Format, name = "", isDotted = false): HTMLLIElement {
  const { low, high, isCut } = shading, even = plain(format, [low, high]), one = (side: 1 | 2) => Array.from({ length: SHADES }, (_, i): DotTexture => `shade-${side}-${i + 1}`), wide = 10;
  const isAlone = isOne(shading), shades = isAlone ? [`shade-${low < 0 ? 2 : 1}-${MIDDLE}` as const] : hasBoth(shading) ? [...one(2).reverse(), ...one(1)] : high <= 0 ? one(2).reverse() : one(1), box = { y: 1, height: 12 };
  const icon = svg("svg", { class: "ramp", "aria-hidden": "true", viewBox: `0 0 ${shades.length * wide} 14` }, ...shades.map((shade, i) => { const part = svg("rect", { ...box, x: i * wide, width: wide, "data-decoration": true }); part.style.fill = `var(--${shade})`; return part; }), ...(isDotted ? shades.map((shade, i) => textured(shade, `M${i * wide} 1h${wide}v12h${-wide}Z`)) : []), svg("rect", { ...box, x: 0.5, width: shades.length * wide - 1, class: "ramp-edge" }));
  return html("li", { class: "shades" }, html("span", { class: name ? "" : "said" }, `${name || "Shades"}: `), html("span", {}, even.short(low) + (isCut[0] ? " or less" : "")), icon, ...(isAlone ? [] : [html("span", { class: "said" }, " to "), html("span", {}, even.short(high) + (isCut[1] ? " or more" : ""))]));
}
