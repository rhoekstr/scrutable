// The one list of colors. The charts are drawn with it, and the 508 checker reads what was drawn.
import { fail, onlyThese } from "../data/error.ts";
import { contrast, distance, mix, nudge, onTop, readHex, shift } from "./color.ts";
import type { Rule } from "../check/check508.ts";
import type { Own } from "../draw/inks.ts";
import { readPalette, type PaletteName } from "./palettes.ts";

export type Mode = "light" | "dark";
export type Look = {
  /** One accent color, written like #185FA5. It's adjusted if it would be hard to see. */
  accent?: string;
  /** Colors for lines, bars and pieces: a built-in name, or up to 5 of your own. The first one is the accent, unless there's an `accent` too. */
  palette?: PaletteName | string[];
  /** Colors for certain names, by column, such as `{ department: { Fire: "#b3261e" } }`. Each name keeps its color in every chart. One that's hard to see, or hard to tell from another, is adjusted. */
  colors?: Record<string, Record<string, string>>;
  /** A font already on the page, in place of Inter or the device's own. */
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
/** Colors closer than this are hard to tell apart. */
const APART = 0.08;
/** How many shades a heat table has, from the palest to the strongest. */
export const SHADES = 7;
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
/** Each line has its own marks inside as well as its own color, so color is never the only difference. They run along the middle, and the edges stay whole, so a break in a line always means a missing or hidden number. "" is solid, and "none" is one long mark, which leaves the line hollow. */
export const INSIDES = ["", "7 4", "2 3", "none", "12 3 2 3"];

export function makeTheme(look: Look | undefined = {}, mode: Mode, isHigh = look.contrast === "high") {
  onlyThese(look, ["accent", "palette", "colors", "font", "mode", "contrast", "motion", "textures"], "The look");
  if (look.contrast && !["auto", "high"].includes(look.contrast)) fail(`The look's contrast is "${look.contrast}". Use high or auto.`);
  if (look.font !== undefined && (typeof look.font !== "string" || /[;{}()]/.test(look.font))) fail(`The look's font is "${look.font}". Use the name of a font that's already on the page, such as "Source Sans 3".`);
  if (look.motion && !["auto", "reduced"].includes(look.motion)) fail(`The look's motion is "${look.motion}". Use reduced or auto.`);
  if (look.textures !== undefined && typeof look.textures !== "boolean") fail(`The look's textures is "${look.textures}". Use true or false.`);
  if (look.mode && !["light", "dark", "auto"].includes(look.mode)) fail(`The look's mode is "${look.mode}". Use light, dark or auto.`);
  const base = (isHigh ? STRONG : BASE)[mode], text = isHigh ? HIGH : TEXT, shape = isHigh ? HIGH : SHAPE, palette = readPalette(look.palette, mode), { accent = palette[0]!, font } = look, { ground, background, track, line } = base;
  /** Easy to see on every surface it might be on. */
  const fit = (color: string, least: number, ...more: string[]) => [ground, background, track, ...more].reduce((c, under) => nudge(c, under, least), color);
  // The wash is behind anything chosen.
  const wash = mix(fit(accent, shape), background, 0.14), lines = [accent, ...palette.slice(1)].map(color => fit(color, shape, wash)), main = lines[0]!;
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
  /** What goes with a fill color: the words on it, and the border around it, which is darker on a light card and lighter on a dark one. */
  const finish = (name: string) => { colors[`on-${name}`] = onTop(readHex(colors[name]!)); colors[`rim-${name}`] = mix(mode === "dark" ? "#ffffff" : "#000000", colors[name]!, 0.4); };
  for (const name of [...lines.map((_, i) => `series-${i + 1}`), "others"]) finish(name);
  // Answers get paler toward the middle of a survey's scale: 0 is gray, and 1 and 2 are the first two colors. Their borders have the whole color, so they still stand out.
  for (const [i, color] of [colors.others!, ...lines.slice(0, 2)].entries()) for (const [name, part] of [["mid", 0.6], ["pale", 0.3]] as const) { colors[`${name}-${i}`] = mix(color, background, part); colors[`rim-${name}-${i}`] = color; }
  colors["rim-ink"] = colors.ink!;
  // A heat table's shades. Each has a number on it, so the strongest one is as strong as it can be while the number still stands out.
  lines.slice(0, 2).forEach((color, side) => {
    const strongest = [0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2].find(part => contrast(readHex(colors.ink!), readHex(mix(color, background, part))) >= text) ?? 0.1;
    for (let i = 1; i <= SHADES; i++) colors[`shade-${side + 1}-${i}`] = mix(color, background, strongest * i / SHADES);
  });
  const own: Record<string, Own> = {};
  Object.entries(look.colors ?? {}).forEach(([column, names], c) => {
    if (typeof names !== "object" || !names) fail(`The look's colors for "${column}" need names, such as { "Fire": "#b3261e" }.`);
    const chosen: { name: string; color: string }[] = [];
    own[column] = { colors: {}, near: [] };
    Object.entries(names).forEach(([name, asked], n) => {
      const seen = fit(asked, shape, wash), like = chosen.find(o => distance(o.color, seen) < APART && names[o.name]!.toLowerCase() !== asked.toLowerCase());
      // Two names can share a color on purpose.
      const color = like && shift(seen, c => fit(c, shape, wash) === c && chosen.every(o => distance(o.color, c) >= APART)) || seen, id = `own-${c}-${n}`;
      chosen.push({ name, color });
      own[column]!.colors[name] = id; colors[id] = color; finish(id);
      if (color !== asked.toLowerCase()) fixes.push({ rule: "Category colors", detail: `${asked} for "${name}" became ${color}, ${[seen !== asked.toLowerCase() && `to reach a contrast of ${shape} to 1 against the background`, color !== seen && `to look different from "${like!.name}"`].filter(Boolean).join(", and ")}` });
    });
    own[column]!.near = lines.flatMap((line, i) => chosen.some(o => distance(o.color, line) < APART) ? [i] : []);
  });
  // CSS drops a name with a word that starts with a digit, such as Source Sans 3, unless it's in quotes.
  return { colors, fixes, own, font: `${!font ? `"${INTER}"` : /["'\\]/.test(font) ? font : font.split(",").map(name => /(^|\s)\d/.test(name.trim()) ? `"${name.trim()}"` : name.trim()).join(", ")}, system-ui, sans-serif` };
}
