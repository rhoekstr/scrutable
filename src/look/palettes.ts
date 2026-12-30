// The built-in colors for lines, bars and pieces. The first one in each list is also the accent.
import { fail } from "../data/error.ts";
import { readHex } from "./color.ts";

type Colors = readonly [string, string, string, string, string];
/** Five colors each, in the order charts use them, so neighbors look as different as they can. */
export const PALETTES = {
  violet: { light: ["#4b3fa6", "#c1861d", "#4d7b9f", "#6ea339", "#c05a4f"], dark: ["#9184d9", "#c1861d", "#4d7b9f", "#6ea339", "#c05a4f"] },
  "blue-green": { light: ["#1864aa", "#0f6e56", "#2f97a8", "#12324f", "#6b9a3a"], dark: ["#6ab0e8", "#26ce98", "#c4dcf2", "#32a9c2", "#a9cf6a"] },
  landscape: { light: ["#0f6e56", "#286ea9", "#9a7a3c", "#5f8f45", "#7d4a32"], dark: ["#26ce98", "#6ab0e8", "#d4b06a", "#8cc070", "#d09072"] },
  seasons: { light: ["#364b59", "#317338", "#b07d10", "#803516", "#4b87ab"], dark: ["#9fb2bf", "#7ac284", "#f2ca5c", "#d08a5c", "#62a9d2"] },
  navy: { light: ["#1f3a5c", "#557197", "#3f86c6", "#0b1a33", "#7f93b0"], dark: ["#8fa8c6", "#dbe4ef", "#5b9bd8", "#b4c5da", "#6f86a8"] },
  gray: { light: ["#3d3d3d", "#767676", "#1c1c1c", "#8a8a8a", "#5c5c5c"], dark: ["#c4c4c4", "#8e8e8e", "#ededed", "#a0a0a0", "#7d7d7d"] },
  americana: { light: ["#0d47a1", "#b71c1c", "#757575", "#2f8ad8", "#6b1f3a"], dark: ["#90caf9", "#ef5350", "#bdbdbd", "#4a90dd", "#e39ab4"] },
} as const satisfies Record<string, { light: Colors; dark: Colors }>;
export type PaletteName = keyof typeof PALETTES;

/** An app's own list can be short. Scrutable's own colors fill in the rest. */
export function readPalette(palette: PaletteName | readonly string[] = "violet", mode: "light" | "dark"): string[] {
  if (typeof palette === "string") {
    if (!Object.hasOwn(PALETTES, palette)) fail(`"${palette}" isn't a palette. Use ${Object.keys(PALETTES).join(", ")}, or a list of up to 5 colors.`);
    return [...PALETTES[palette][mode]];
  }
  if (!Array.isArray(palette) || !palette.length || palette.length > 5) fail("The look's palette needs a name, or a list of 1 to 5 colors such as #185FA5.");
  const own = palette.map(color => { readHex(color); return color.toLowerCase(); });
  return [...own, ...PALETTES.violet[mode].slice(own.length)];
}
