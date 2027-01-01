// Reads colors as they really appear: after transparency, against whatever is behind them.
import { contrast, type RGB } from "../look/color.ts";
import { SHAPE, TEXT } from "../look/theme.ts";
import { cornersOf } from "../draw/place.ts";

export type Property = "color" | "fill" | "stroke" | "backgroundColor" | "borderTopColor";
export type Paint = { item: Element; property: Property; least: number };
/** `ratio` is missing when a color can't be read. `solid` is false when the thing is partly see-through. */
export type Measured = Paint & { ratio?: number; seen: RGB; behind: RGB; solid: boolean };

export const isShown = (e: Element) => e.checkVisibility() && e.getClientRects().length > 0;
/** Whether this browser's own box for SVG text has a few pixels to spare on every side, as Firefox's does. The first text says so for all. */
let isLoose: boolean | undefined;
/** Where the letters of some SVG text are on the screen. With a loose box, this adds up the space each letter takes, which is slower. */
export function lettersOf(text: SVGTextContentElement): DOMRect {
  const own = text.getBoundingClientRect();
  if (isLoose === false) return own;
  const place = text.getScreenCTM(), spaces = place ? Array.from({ length: text.getNumberOfChars() }, (_, i) => text.getExtentOfChar(i)).filter(s => s.width > 0) : [];
  if (!place || !spaces.length) return own;
  const left = Math.min(...spaces.map(s => s.x)), right = Math.max(...spaces.map(s => s.x + s.width)), top = Math.min(...spaces.map(s => s.y)), bottom = Math.max(...spaces.map(s => s.y + s.height));
  const exact = new DOMQuad(...cornersOf({ left, right, top, bottom }).map(p => DOMPoint.fromPoint(p).matrixTransform(place))).getBounds();
  isLoose ??= own.width - exact.width > 1;
  return exact;
}
export const parentOf = (e: Element): Element | null => e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null);

const hasWords = (e: Element) => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim());
const isLarge = ({ fontSize, fontWeight }: CSSStyleDeclaration) => { const px = parseFloat(fontSize); return px >= 24 || px >= 18.66 && Number(fontWeight) >= 700; };

/** Every piece of text, with the one color it's drawn in. */
export const textPaints = (all: Element[]): Paint[][] => all.filter(hasWords).map(item => [
  { item, property: item instanceof SVGElement ? "fill" : "color", least: isLarge(getComputedStyle(item)) ? 3 : TEXT }]);

/** What has a border that says where it is. */
const BORDERED = "button, select, input:not([type=range])";
/** Every shape in a chart and the border of every button, menu and text field, with each color it's drawn in. Only one of them has to stand out. */
export const shapePaints = (all: Element[]): Paint[][] => all.filter(e => e.matches(BORDERED) || e.closest("[data-view]") && !e.matches("[data-decoration]")).flatMap((item): Paint[][] => {
  const style = getComputedStyle(item), paints: Property[] = [];
  if (item.matches(BORDERED)) {
    if (parseFloat(style.borderTopWidth) > 0 && readColor(style.borderTopColor)?.alpha !== 0) paints.push("borderTopColor");
  } else if (item instanceof SVGGeometryElement) {
    if (style.stroke !== "none" && parseFloat(style.strokeWidth) > 0) paints.push("stroke");
    if (style.fill !== "none") paints.push("fill");
  } else if (item instanceof HTMLElement && !item.childElementCount && !hasWords(item) && readColor(style.backgroundColor)?.alpha !== 0) {
    paints.push("backgroundColor");
    // Like the line around a shape, a border can be what makes a pale bar stand out.
    if (parseFloat(style.borderTopWidth) > 0 && readColor(style.borderTopColor)?.alpha !== 0) paints.push("borderTopColor");
  }
  return paints.length ? [paints.map(property => ({ item, property, least: SHAPE }))] : [];
});

/** A line thinner than this, in pixels, looks paler than its color. */
const HAIR = 0.5;
export const isHair = ({ item, property }: Paint) => property === "stroke" && parseFloat(getComputedStyle(item).strokeWidth) < HAIR;

/** How thick a line around letters has to be to count as what's behind them. Half of it shows. */
const HALO = 3;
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
  /** The filled shapes in each picture. Looking for the fill first skips long lines, which are slow to measure. */
  const filled = new Map<SVGSVGElement, { shape: SVGGeometryElement; box: DOMRect }[]>();
  const shapesIn = (picture: SVGSVGElement) => {
    if (!filled.has(picture)) filled.set(picture, [...picture.querySelectorAll<SVGGeometryElement>(":is(path, rect, circle, ellipse, polygon):not(.texture)")].filter(s => getComputedStyle(s).fill !== "none" && isShown(s)).map(shape => ({ shape, box: shape.getBoundingClientRect() })));
    return filled.get(picture)!;
  };
  /** What's under a piece of SVG text, or one line of it, at three points along it, counting the filled shapes drawn before it. */
  const under = (text: SVGTextContentElement, page: RGB): (RGB | undefined)[] => {
    // Most shapes on a map are nowhere near, and their boxes say so quickly.
    const box = lettersOf(text), shapes = shapesIn(text.ownerSVGElement!).filter(({ shape: s, box: b }) => b.left <= box.right && b.right >= box.left && b.top <= box.bottom && b.bottom >= box.top && s.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).map(({ shape }) => shape);
    if (!shapes.length) return [page];
    return [0.1, 0.5, 0.9].map(part => shapes.reduce<RGB | undefined>((back, shape) => {
      const color = readColor(getComputedStyle(shape).fill), place = shape.getScreenCTM();
      // While a shape grows from nothing, nothing is on it, and it has no way back to its own places.
      if (!back || !place || !(place.a * place.d - place.b * place.c) || !shape.isPointInFill(new DOMPoint(box.left + box.width * part, box.top + box.height / 2).matrixTransform(place.inverse()))) return back;
      return color && over(color.rgb, color.alpha * fade(shape), back);
    }, page));
  };
  return (paint: Paint): Measured => {
    const { item, property } = paint, color = readColor(getComputedStyle(item)[property]), faded = fade(item);
    const page = behind(property === "backgroundColor" || property === "borderTopColor" ? parentOf(item) : item);
    const { paintOrder, stroke, strokeWidth } = getComputedStyle(item), halo = paintOrder.startsWith("stroke") && parseFloat(strokeWidth) >= HALO ? readColor(stroke) : undefined;
    // A line around the letters, drawn before them, is what they stand on, whatever it covers.
    const backs = halo?.alpha === 1 ? [halo.rgb] : page && item instanceof SVGTextContentElement ? under(item, page) : [page];
    if (!color || !backs.every(b => b !== undefined)) return { ...paint, seen: [0, 0, 0], behind: [0, 0, 0], solid: false };
    const all = backs.map(back => { const seen = over(color.rgb, color.alpha * faded, back); return { ratio: contrast(seen, back), seen, behind: back }; });
    // Text that crosses two colors is judged by the worse one, and no single new color is sure to fix it.
    return { ...paint, ...all.reduce((a, b) => b.ratio < a.ratio ? b : a), solid: faded === 1 && new Set(backs.map(String)).size === 1 };
  };
}

export function readColor(css: string): { rgb: RGB; alpha: number } | undefined {
  const parts = /^rgba?\(([^)]+)\)$/.exec(css)?.[1]!.split(/[\s,/]+/).map(Number);
  return parts && parts.length >= 3 && !parts.some(Number.isNaN) ? { rgb: parts.slice(0, 3) as RGB, alpha: parts[3] ?? 1 } : undefined;
}
const over = (top: RGB, alpha: number, under: RGB) => top.map((v, i) => v * alpha + under[i]! * (1 - alpha)) as RGB;
