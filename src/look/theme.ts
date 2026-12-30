// The one list of colors. The charts are drawn with it, and the 508 checker reads what was drawn.
import { fail, onlyThese } from "../data/error.ts";
import { contrast, nudge, readHex } from "./color.ts";

export type Mode = "light" | "dark";
export type Look = {
  /** One accent color, written like #185FA5. It's adjusted if it would be hard to see. */
  accent?: string;
  /** A font already on the page. */
  font?: string;
  mode?: Mode | "auto";
};
/** Something Scrutable changed so that it meets the standard. */
export type Fix = { rule: string; detail: string; /** The chart it's in. Left out when it's the whole dashboard. */ view?: Element };

export const TEXT = 4.5, SHAPE = 3;

const BASE = {
  light: { background: "#ffffff", ink: "#1a1a1a", soft: "#595959", line: "#d9d9d9", edge: "#767676", others: "#767676" },
  dark: { background: "#191919", ink: "#efefef", soft: "#b8b8b8", line: "#3d3d3d", edge: "#8f8f8f", others: "#9a9a9a" },
};
/** Colors for lines, in order. Each line also has its own dashes, so color is never the only difference. */
const LINES = ["#2f6fb7", "#c2571a", "#0f8a68", "#8a4fbf", "#a87900"];
export const DASHES = ["", "7 3", "2 3", "11 3 2 3", "5 5"];

export function makeTheme(look: Look | undefined = {}, mode: Mode) {
  onlyThese(look, ["accent", "font", "mode"], "The look");
  if (look.mode && !["light", "dark", "auto"].includes(look.mode)) fail(`The look's mode is "${look.mode}". Use light, dark or auto.`);
  const { accent = LINES[0]!, font } = look, base = BASE[mode], fit = (color: string, least: number) => nudge(color, base.background, least);
  const lines = [accent, ...LINES.slice(1)].map(color => fit(color, SHAPE)), main = lines[0]!;
  const fixes: Fix[] = main === accent.toLowerCase() ? [] : [{ rule: "Accent color", detail: `${accent} became ${main}, to reach a contrast of ${SHAPE} to 1 against the background` }];
  const colors: Record<string, string> = {
    background: base.background, line: base.line, focus: main,
    ink: fit(base.ink, TEXT), soft: fit(base.soft, TEXT), edge: fit(base.edge, SHAPE), others: fit(base.others, SHAPE),
  };
  lines.forEach((color, i) => { colors[`series-${i + 1}`] = color; });
  // Text on top of a color is black or white, whichever is easier to read. One of them always passes.
  for (const name of [...lines.map((_, i) => `series-${i + 1}`), "others"]) {
    const under = readHex(colors[name]!);
    colors[`on-${name}`] = contrast([0, 0, 0], under) > contrast([255, 255, 255], under) ? "#000000" : "#ffffff";
  }
  return { colors, fixes, font: font ? `${font}, system-ui, sans-serif` : "system-ui, sans-serif" };
}
