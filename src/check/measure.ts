// Reads colors as they really appear: after transparency, against whatever is behind them.
import { contrast, type RGB } from "../look/color.ts";
import { SHAPE, TEXT } from "../look/theme.ts";

type Property = "color" | "fill" | "stroke" | "backgroundColor";
export type Paint = { item: Element; property: Property; least: number };
/** `ratio` is missing when a color can't be read. `solid` is false when the thing is partly see-through. */
export type Measured = Paint & { ratio?: number; seen: RGB; behind: RGB; solid: boolean };

export const isShown = (e: Element) => e.checkVisibility() && e.getClientRects().length > 0;
export const parentOf = (e: Element): Element | null => e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null);

const hasWords = (e: Element) => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim());
const isLarge = ({ fontSize, fontWeight }: CSSStyleDeclaration) => { const px = parseFloat(fontSize); return px >= 24 || px >= 18.66 && Number(fontWeight) >= 700; };

export const textPaints = (all: Element[]): Paint[] => all.filter(hasWords).map(item => (
  { item, property: item instanceof SVGElement ? "fill" : "color", least: isLarge(getComputedStyle(item)) ? 3 : TEXT }));

/** Every shape in a chart, with each color it's drawn in. Only one of them has to stand out. */
export const shapePaints = (all: Element[]): Paint[][] => all.filter(e => e.closest("[data-view]") && !e.closest("[data-decoration]")).flatMap((item): Paint[][] => {
  const style = getComputedStyle(item), paints: Property[] = [];
  if (item instanceof SVGGeometryElement) {
    if (style.stroke !== "none" && parseFloat(style.strokeWidth) > 0) paints.push("stroke");
    if (style.fill !== "none") paints.push("fill");
  } else if (item instanceof HTMLElement && !item.childElementCount && !hasWords(item) && readColor(style.backgroundColor)?.alpha !== 0) paints.push("backgroundColor");
  return paints.length ? [paints.map(property => ({ item, property, least: SHAPE }))] : [];
});

/** Measures many colors. Things that share a parent share the work. */
export function measurer() {
  const fades = new Map<Element, number>(), backs = new Map<Element, RGB | undefined>();
  const fade = (e: Element | null): number => {
    if (!e) return 1;
    if (!fades.has(e)) fades.set(e, Number(getComputedStyle(e).opacity) * fade(parentOf(e)));
    return fades.get(e)!;
  };
  const behind = (e: Element | null): RGB | undefined => {
    if (!e) return [255, 255, 255];
    if (!backs.has(e)) {
      const color = readColor(getComputedStyle(e).backgroundColor), under = color?.alpha === 1 ? color.rgb : behind(parentOf(e));
      backs.set(e, color && under && over(color.rgb, color.alpha, under));
    }
    return backs.get(e);
  };
  return (paint: Paint): Measured => {
    const color = readColor(getComputedStyle(paint.item)[paint.property]), back = behind(paint.property === "backgroundColor" ? parentOf(paint.item) : paint.item), faded = fade(paint.item);
    if (!color || !back) return { ...paint, seen: [0, 0, 0], behind: [0, 0, 0], solid: false };
    const seen = over(color.rgb, color.alpha * faded, back);
    return { ...paint, ratio: contrast(seen, back), seen, behind: back, solid: faded === 1 };
  };
}

export function readColor(css: string): { rgb: RGB; alpha: number } | undefined {
  const parts = /^rgba?\(([^)]+)\)$/.exec(css)?.[1]!.split(/[\s,/]+/).map(Number);
  return parts && parts.length >= 3 && !parts.some(Number.isNaN) ? { rgb: parts.slice(0, 3) as RGB, alpha: parts[3] ?? 1 } : undefined;
}
const over = (top: RGB, alpha: number, under: RGB) => top.map((v, i) => v * alpha + under[i]! * (1 - alpha)) as RGB;
