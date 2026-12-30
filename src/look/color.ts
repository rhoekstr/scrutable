// Contrast, and nudging a color until it passes.
import { fail } from "../data/error.ts";

export type RGB = [number, number, number];

export function readHex(hex: string): RGB {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) fail(`"${hex}" isn't a color Scrutable can read. Write it like #185FA5.`);
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;
}
export const writeHex = (rgb: RGB) => "#" + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

const toLinear = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const fromLinear = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function brightness(rgb: RGB) {
  const [r, g, b] = rgb.map(toLinear) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast, from 1 to 21. It's never rounded, because 4.496 is a fail. */
export function contrast(a: RGB, b: RGB) {
  const [dark, light] = [brightness(a), brightness(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Black or white, whichever is easier to read on this color. One of them always passes for text. */
export const onTop = (under: RGB) => contrast([0, 0, 0], under) > contrast([255, 255, 255], under) ? "#000000" : "#ffffff";

/** A little of one color over another. */
export const mix = (top: string, under: string, part: number) => { const below = readHex(under); return writeHex(readHex(top).map((v, i) => v * part + below[i]! * (1 - part)) as RGB); };

/** Returns the closest color that reaches `least` against `against`. The hue stays the same. */
export function nudge(hex: string, against: string, least: number): string {
  const base = readHex(against), passes = (h: string) => contrast(readHex(h), base) >= least;
  return shift(hex, passes) ?? onTop(base);
}

/** How different two colors look, from 0 to about 1. */
export const distance = (a: string, b: string) => { const other = toLab(readHex(b)); return Math.hypot(...toLab(readHex(a)).map((v, i) => v - other[i]!)); };
/** The closest color of the same hue that passes, by changing only the lightness. */
export function shift(hex: string, passes: (color: string) => boolean): string | undefined {
  const [lightness, a, b] = toLab(readHex(hex));
  for (let step = 0; step <= 1; step += 0.005) for (const l of [lightness - step, lightness + step]) if (l >= 0 && l <= 1) { const tried = step ? fromLab(l, a, b) : hex.toLowerCase(); if (passes(tried)) return tried; }
}

// OKLab, where changing only the lightness keeps the hue looking the same.
function toLab(rgb: RGB): RGB {
  const [r, g, b] = rgb.map(toLinear) as RGB;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab(lightness: number, a: number, b: number): string {
  // Fade the color a little if the screen can't show it at this lightness.
  for (let strength = 1; ; strength -= 0.05) {
    const x = a * Math.max(strength, 0), y = b * Math.max(strength, 0);
    const l = (lightness + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (lightness - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (lightness - 0.0894841775 * x - 1.291485548 * y) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (strength <= 0 || rgb.every(v => v >= -0.0001 && v <= 1.0001)) return writeHex(rgb.map(v => fromLinear(Math.max(0, v))) as RGB);
  }
}
