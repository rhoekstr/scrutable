// A pattern for each fill color, for people who can't tell the colors apart. Lines don't need one, because each has its own dashes.
import { svg } from "./dom.ts";

/** One square of each pattern, drawn as lines. The middle of a donut stays solid, and is the only thing that does. */
export const TILE = 8, THICK = 1.5;
export const TEXTURES = {
  "series-1": "M-2 2L2 -2M0 8L8 0M6 10L10 6", "series-2": "M-2 6L2 10M0 0L8 8M6 -2L10 2", "series-3": "M1 2H5M5 6H9M-3 6H1",
  "series-4": "M0 0L8 8M8 0L0 8", "series-5": "M0 2H8M0 6H8",
  others: "M4 0V8",
};
export type Texture = keyof typeof TEXTURES;

/** The patterns themselves. They can't be inside a chart, because they stop working when it's hidden. */
export const pattern = (name: Texture, id: string, color?: string) => svg("pattern", { id, width: TILE, height: TILE, patternUnits: "userSpaceOnUse" },
  svg("path", { d: TEXTURES[name], fill: "none", stroke: color, "stroke-width": THICK, "data-decoration": true }));
export const patterns = () => svg("svg", { class: "patterns", "aria-hidden": "true", width: 0, height: 0 },
  svg("defs", {}, ...(Object.keys(TEXTURES) as Texture[]).map(name => pattern(name, `texture-${name}`))));
/** Goes over a shape of that color. It only shows when patterns are on. */
export const textured = (name: Texture, d: string, isChosen = false) => svg("path", { d, class: isChosen ? "texture chosen" : "texture", fill: `url(#texture-${name})`, "data-texture": name, "data-decoration": true });
