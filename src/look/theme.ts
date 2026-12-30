// The one list of colors. The charts are drawn with it, and the 508 checker reads what was drawn.
import { nudge } from "./color.ts";

export type Mode = "light" | "dark";
export type Look = {
  /** One accent color, written like #185FA5. It's adjusted if it would be hard to see. */
  accent?: string;
  /** A font already on the page. */
  font?: string;
  mode?: Mode | "auto";
};
/** Something Scrutable changed so that it meets the standard. */
export type Fix = { what: string; from: string; to: string; why: string };

export const TEXT = 4.5, SHAPE = 3;

const BASE = {
  light: { background: "#ffffff", ink: "#1a1a1a", soft: "#595959", line: "#d9d9d9", edge: "#767676", others: "#767676" },
  dark: { background: "#191919", ink: "#efefef", soft: "#b8b8b8", line: "#3d3d3d", edge: "#8f8f8f", others: "#9a9a9a" },
};
/** Colors for lines, in order. Each line also has its own dashes, so color is never the only difference. */
const LINES = ["#2f6fb7", "#c2571a", "#0f8a68", "#8a4fbf", "#a87900"];
export const DASHES = ["", "7 3", "2 3", "11 3 2 3", "5 5"];

export function makeTheme({ accent = LINES[0]!, font }: Look, mode: Mode) {
  const base = BASE[mode], fixes: Fix[] = [];
  const fit = (what: string, color: string, least: number, report = false) => {
    const to = nudge(color, base.background, least);
    if (report && to !== color.toLowerCase()) fixes.push({ what, from: color, to, why: `It needs a contrast of ${least} to 1 against the background` });
    return to;
  };
  const lines = [accent, ...LINES.slice(1)].map((c, i) => fit(i ? `Line color ${i + 1}` : "Accent color", c, SHAPE, i === 0));
  const colors: Record<string, string> = {
    background: base.background, line: base.line,
    ink: fit("Text", base.ink, TEXT), soft: fit("Quiet text", base.soft, TEXT),
    edge: fit("Borders", base.edge, SHAPE), others: fit("All others", base.others, SHAPE),
    focus: fit("Focus ring", accent, SHAPE),
  };
  lines.forEach((c, i) => { colors[`series-${i + 1}`] = c; });
  return { colors, fixes, font: font ? `${font}, system-ui, sans-serif` : "system-ui, sans-serif" };
}
