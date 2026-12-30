// The one list of colors. The charts are drawn with it, and the 508 checker reads what was drawn.
import { fail, onlyThese } from "../data/error.ts";
import { contrast, mix, nudge, onTop, readHex } from "./color.ts";
import type { Rule } from "../check/check508.ts";
import { readPalette, type PaletteName } from "./palettes.ts";

export type Mode = "light" | "dark";
export type Look = {
  /** One accent color, written like #185FA5. It's adjusted if it would be hard to see. */
  accent?: string;
  /** Colors for lines, bars and pieces: a built-in name, or up to 5 of your own. The first one is the accent, unless there's an `accent` too. */
  palette?: PaletteName | string[];
  /** A font already on the page, in place of Inter. */
  font?: string;
  mode?: Mode | "auto";
  /** `high` makes text, chart lines and shapes stand out at 7 to 1 or more. A device or page that asks for it always gets it. */
  contrast?: "auto" | "high";
  /** `reduced` stops all movement. A device or page that asks for it always gets it. */
  motion?: "auto" | "reduced";
  /** Adds a pattern to each fill color. A page can ask for this too. */
  textures?: boolean;
};
/** Something Scrutable changed so that it meets the standard. */
export type Fix = { rule: Rule; detail: string; /** The chart it's in. Left out when it's the whole dashboard. */ view?: Element };

export const TEXT = 4.5, SHAPE = 3, HIGH = 7;
/** The name Scrutable gives its own copy of Inter, so it never mixes with one the page has. */
export const INTER = "Scrutable Inter";

/** `ground` is behind the cards, `background` is the cards themselves, and `track` is behind each bar. */
const BASE = {
  light: { ground: "#eceef4", background: "#ffffff", track: "#e7eaf2", line: "#d2d6e1", ink: "#14161f", soft: "#5a6074", edge: "#757b8e" },
  dark: { ground: "#161826", background: "#232532", track: "#30323f", line: "#3f424d", ink: "#e9e9ed", soft: "#b2b6ca", edge: "#75798c" },
};
const STRONG: typeof BASE = {
  light: { ground: "#ffffff", background: "#ffffff", track: "#ebedf3", line: "#757b8e", ink: "#000000", soft: "#2b2f3d", edge: "#14161f" },
  dark: { ground: "#000000", background: "#000000", track: "#1f2129", line: "#8a8fa3", ink: "#ffffff", soft: "#dfe2ee", edge: "#ffffff" },
};
/** Each line has its own dashes as well as its own color, so color is never the only difference. */
export const DASHES = ["", "7 3", "2 3", "11 3 2 3", "5 5"];

export function makeTheme(look: Look | undefined = {}, mode: Mode, isHigh = look.contrast === "high") {
  onlyThese(look, ["accent", "palette", "font", "mode", "contrast", "motion", "textures"], "The look");
  if (look.contrast && !["auto", "high"].includes(look.contrast)) fail(`The look's contrast is "${look.contrast}". Use high or auto.`);
  if (look.motion && !["auto", "reduced"].includes(look.motion)) fail(`The look's motion is "${look.motion}". Use reduced or auto.`);
  if (look.textures !== undefined && typeof look.textures !== "boolean") fail(`The look's textures is "${look.textures}". Use true or false.`);
  if (look.mode && !["light", "dark", "auto"].includes(look.mode)) fail(`The look's mode is "${look.mode}". Use light, dark or auto.`);
  const base = (isHigh ? STRONG : BASE)[mode], text = isHigh ? HIGH : TEXT, shape = isHigh ? HIGH : SHAPE, own = readPalette(look.palette, mode), { accent = own[0]!, font } = look, { ground, background, track, line } = base;
  /** Easy to see on every surface it might be on. */
  const fit = (color: string, least: number, ...more: string[]) => [ground, background, track, ...more].reduce((c, under) => nudge(c, under, least), color);
  // The wash is behind anything chosen.
  const wash = mix(fit(accent, shape), background, 0.14), lines = [accent, ...own.slice(1)].map(color => fit(color, shape, wash)), main = lines[0]!;
  // Behind the inner range of a projection. It's as strong as it can be while the line on top still stands out.
  const tint = [0.35, 0.3, 0.25, 0.2].map(part => mix(main, background, part)).find(color => contrast(readHex(main), readHex(color)) >= shape) ?? wash;
  const fixes: Fix[] = !look.accent || main === accent.toLowerCase() ? [] : [{ rule: "Accent color", detail: `${accent} became ${main}, to reach a contrast of ${shape} to 1 against the background` }];
  // Only an app's own colors are news. The built-in ones are Scrutable's to adjust.
  if (typeof look.palette === "object") look.palette.forEach((color, i) => { if (lines[i] !== color.toLowerCase() && !(i === 0 && look.accent)) fixes.push({ rule: "Palette colors", detail: `${color} became ${lines[i]}, to reach a contrast of ${shape} to 1 against the background` }); });
  const colors: Record<string, string> = {
    ground, background, track, line, wash, tint, focus: main, accent: fit(main, text, wash),
    ink: fit(base.ink, text, wash), soft: fit(base.soft, text), edge: fit(base.edge, shape), others: fit(BASE[mode].edge, shape),
  };
  lines.forEach((color, i) => { colors[`series-${i + 1}`] = color; });
  for (const name of [...lines.map((_, i) => `series-${i + 1}`), "others"]) colors[`on-${name}`] = onTop(readHex(colors[name]!));
  return { colors, fixes, font: `${font || `"${INTER}"`}, system-ui, sans-serif` };
}
