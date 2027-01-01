// A pattern for each fill color, for people who can't tell the colors apart. Lines don't need one, because each has its own marks inside.
import { set, svg } from "./dom.ts";

/** How thick a pattern's lines are. */
export const THICK = 1.5;
/** How thick the border around a filled shape is, in pixels. */
export const RIM = 1.5;
/** One square of each pattern, drawn as lines, and how wide the square is. They all tilt, because lines straight across or down look odd on a bar. The middle of a donut stays solid, and is the only thing that does. */
const TEXTURES = {
  "series-1": { d: "M-2 2L2 -2M0 8L8 0M6 10L10 6", wide: 8 }, "series-2": { d: "M-2 6L2 10M0 0L8 8M6 -2L10 2", wide: 8 },
  "series-3": { d: "M1 7L3 5M5 3L7 1", wide: 8 }, "series-4": { d: "M0 0L8 8M8 0L0 8", wide: 8 }, "series-5": { d: "M1 1L3 3M5 5L7 7", wide: 8 },
  spare: { d: "M-2 14L2 18M0 0L16 16M14 -2L18 2", wide: 16 },
  others: { d: "M-2 2L2 -2M0 16L16 0M14 18L18 14", wide: 16 },
};
export type InkTexture = keyof typeof TEXTURES;
export const PATTERNS = Object.keys(TEXTURES) as InkTexture[];
/** How far apart the dots are for each shade, from the palest to the strongest. The share of the area they cover grows evenly. Half pixels keep them sharp in a picture. */
const APART = [13, 9.5, 7.5, 6.5, 6, 5.5, 5];
export type DotTexture = `shade-${1 | 2}-${number}`;
export type Texture = InkTexture | DotTexture;
/** What a pattern is made of. A stronger shade has more dots. Below zero, they're rings. */
export function markOf(name: Texture): { d: string; wide: number; thick: number } {
  if (!isDots(name)) return { ...TEXTURES[name], thick: THICK };
  const [, side, step] = name.split("-").map(Number), wide = APART[step! - 1]!, spots = [[0, 0], [wide, 0], [0, wide], [wide, wide], [wide / 2, wide / 2]];
  return { wide, thick: side === 1 ? 2 : 0.75, d: spots.map(([x, y]) => side === 1 ? `M${x} ${y}h0` : `M${x! - 1.25} ${y}a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0`).join("") };
}
export const isDots = (name: Texture): name is DotTexture => name.startsWith("shade-");

/** The patterns themselves. They can't be inside a chart, because they stop working when it's hidden. */
export function pattern(name: Texture, id: string, color?: string) {
  const { d, wide, thick } = markOf(name);
  return svg("pattern", { id, width: wide, height: wide, patternUnits: "userSpaceOnUse" }, svg("path", { d, fill: "none", stroke: color, "stroke-width": thick, "stroke-linecap": isDots(name) && "round", class: isDots(name) && "dots-in", "data-decoration": true }));
}
export const patterns = () => svg("svg", { class: "patterns", "aria-hidden": "true", width: 0, height: 0 },
  svg("defs", {}, ...[...PATTERNS, ...([1, 2] as const).flatMap(side => APART.map((_, i): Texture => `shade-${side}-${i + 1}`))].map(name => pattern(name, `texture-${name}`))));
/** Goes over a shape of that color. It only shows when patterns are on, unless `isReused` says that another shape has the same color. */
export const textured = (name: Texture, d: string, isChosen = false, isReused = false) => svg("path", { d, class: `texture${isChosen ? " chosen" : ""}${isReused ? " reused" : ""}`, fill: `url(#texture-${name})`, "data-texture": name, "data-decoration": true });
/** The border of a filled shape, in a stronger shade of its color. It goes over the pattern, so the shape has a clean edge. */
export function rim(color: string, d: string) {
  const line = svg("path", { class: "rim", d });
  line.style.stroke = `var(--rim-${color})`;
  return line;
}
/** Whether it's a pale shade from the theme, which can only be seen with its border. */
export const isPale = (color: string) => /^(pale|mid)-/.test(color);
/** A filled shape in someone's color, with their pattern and border. */
export function inInk({ color, texture, isReused }: { color: string; texture: Texture; isReused?: boolean }, d: string) {
  // A pale one is seen by its border, which is what gets checked.
  const shape = svg("path", { class: isPale(color) ? "value pale" : "value", d, "data-decoration": isPale(color) });
  shape.style.fill = `var(--${color})`;
  return [shape, textured(texture, d, false, isReused), rim(color, d)];
}
/** Changes one that's already there, which takes less than making another. */
export function retexture(path: Element, name: Texture, d: string) { set(path, "d", d); set(path, "fill", `url(#texture-${name})`); set(path, "data-texture", name); }
