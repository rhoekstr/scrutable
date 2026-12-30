// The one list of colors. The charts are drawn with it, and the 508 checker reads what was drawn.
import { fail, onlyThese } from "../data/error.ts";
import { mix, nudge, onTop, readHex } from "./color.ts";

export type Mode = "light" | "dark";
export type Look = {
  /** One accent color, written like #185FA5. It's adjusted if it would be hard to see. */
  accent?: string;
  /** A font already on the page, in place of Inter. */
  font?: string;
  mode?: Mode | "auto";
};
/** Something Scrutable changed so that it meets the standard. */
export type Fix = { rule: string; detail: string; /** The chart it's in. Left out when it's the whole dashboard. */ view?: Element };

export const TEXT = 4.5, SHAPE = 3;
/** The name Scrutable gives its own copy of Inter, so it never mixes with one the page has. */
export const INTER = "Scrutable Inter";

/** `ground` is behind the cards, `background` is the cards themselves, and `track` is behind each bar. */
const BASE = {
  light: { ground: "#eceef4", background: "#ffffff", track: "#e7eaf2", line: "#d2d6e1", ink: "#14161f", soft: "#5a6074", edge: "#757b8e", accent: "#4b3fa6" },
  dark: { ground: "#161826", background: "#232532", track: "#30323f", line: "#3f424d", ink: "#e9e9ed", soft: "#b2b6ca", edge: "#75798c", accent: "#9184d9" },
};
/** Colors for lines after the accent, in order. Each line also has its own dashes, so color is never the only difference. */
const LINES = ["#c1861d", "#4d7b9f", "#6ea339", "#c05a4f"];
export const DASHES = ["", "7 3", "2 3", "11 3 2 3", "5 5"];

export function makeTheme(look: Look | undefined = {}, mode: Mode) {
  onlyThese(look, ["accent", "font", "mode"], "The look");
  if (look.mode && !["light", "dark", "auto"].includes(look.mode)) fail(`The look's mode is "${look.mode}". Use light, dark or auto.`);
  const base = BASE[mode], { accent = base.accent, font } = look, { ground, background, track, line } = base;
  /** Easy to see on every surface it might be on. */
  const fit = (color: string, least: number, ...more: string[]) => [ground, background, track, ...more].reduce((c, under) => nudge(c, under, least), color);
  // The wash is behind anything chosen.
  const wash = mix(fit(accent, SHAPE), background, 0.14), lines = [accent, ...LINES].map(color => fit(color, SHAPE, wash)), main = lines[0]!;
  const fixes: Fix[] = main === accent.toLowerCase() ? [] : [{ rule: "Accent color", detail: `${accent} became ${main}, to reach a contrast of ${SHAPE} to 1 against the background` }];
  const colors: Record<string, string> = {
    ground, background, track, line, wash, focus: main, accent: fit(main, TEXT, wash),
    ink: fit(base.ink, TEXT, wash), soft: fit(base.soft, TEXT), edge: fit(base.edge, SHAPE), others: fit(base.edge, SHAPE),
  };
  lines.forEach((color, i) => { colors[`series-${i + 1}`] = color; });
  for (const name of [...lines.map((_, i) => `series-${i + 1}`), "others"]) colors[`on-${name}`] = onTop(readHex(colors[name]!));
  return { colors, fixes, font: `${font || `"${INTER}"`}, system-ui, sans-serif` };
}
