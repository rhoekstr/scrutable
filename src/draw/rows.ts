// What charts with a row for each name share: numbers on both sides of the marks, in columns that line up, or one under the other when there's no room.
import { html, measure, remOf, widthOf, write } from "./dom.ts";
import type { Ink } from "./inks.ts";
import type { Settled } from "./view.ts";
import { GROW, moveFrom, SHIFT, type Moves } from "./motion.ts";

/** Sizes in rem: the least room for a name and for its marks, the space between columns, and the letters over them. */
export const ROOM = { name: 9, track: 9, gap: 0.75, small: 0.875 };

/** One number in a row, with what it is. In columns, that's only for screen readers, because it's the heading of the column. */
export type Piece = { element: HTMLElement; what: HTMLElement; amount: HTMLElement };
export const piece = (...children: Node[]): Piece => { const what = html("span", { class: "what" }), amount = html("strong"); return { element: html("div", { class: "part" }, what, ...children, amount), what, amount }; };

/** Gives a bar its color and its pattern. */
export function paint(bar: HTMLElement, { color, texture, isReused }: Ink) {
  bar.style.backgroundColor = `var(--${color})`; bar.style.borderColor = `var(--rim-${color})`; bar.dataset.texture = texture; bar.classList.toggle("reused", !!isReused);
}

/** The least width of each column, in pixels, for its heading and its longest number. */
export function widthsFor(element: Element, heads: string[], amounts: string[][], size = 1) {
  const rem = remOf(), pen = measure(element);
  return heads.map((head, i) => 1 + Math.ceil(Math.max(longest(head, word => pen(word, ROOM.small * rem, 600)), ...[...new Set(amounts.map(a => a[i]!.replace(/\d/g, "0")))].map(text => pen(text, size * rem, 600)))));
}
/** How wide the longest word is. */
const longest = (text: string, wide: (word: string) => number) => text.split(" ").reduce((most, word) => Math.max(most, wide(word)), 0);
/** The least room for a column of names, in pixels: `shortest`, in rem, or more when one has a long word. The words have padding on both sides. */
export function roomFor(element: Element, names: string[], shortest: number) {
  const rem = remOf(), pen = measure(element);
  return Math.ceil(Math.max(shortest * rem, Math.min(ROOM.name * rem, longest(names.join(" "), word => pen(word, rem, 500)) + rem)));
}
export const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
/** The first number goes before the marks, and the others after. `isStacked` says there isn't room for that. `shortest` is the least room for a name, in rem, and a name with a long word gets more. */
export function columnsBeside(element: Element, names: string[], heads: string[], amounts: string[][], shortest = ROOM.name) {
  const rem = remOf(), pen = measure(element, false), least = widthsFor(element, heads, amounts), name = roomFor(element, names, shortest), px = (n: number) => `${n}px`;
  const wide = widthOf(element), rest = wide - sum(least) - (heads.length + 1) * ROOM.gap * rem, isStacked = rest < name + ROOM.track * rem;
  // The names get what the longest one needs, with its check mark, so the marks are close to them. Long names wrap instead of taking the room from the marks, and so do names whose letters a reader spaces out.
  const named = Math.ceil(Math.max(name, Math.min(rest / 2.75, Math.max(0, ...names.map(text => pen(text, rem, 500))) + 2.25 * rem)));
  return { isStacked, /** How wide the marks' column is. */ marks: isStacked ? wide : rest - named, columns: `${px(named)} ${px(least[0]!)} minmax(0, 1fr) ${least.slice(1).map(px).join(" ")}` };
}
/** Every row says what its numbers are, so these are only to look at. */
export function headBeside(heads: Element, [first, ...rest]: string[]) {
  if (heads.children.length === rest.length + 3) { [first, ...rest].forEach((text, i) => write(heads.children[i ? i + 2 : 1]!, text!)); return; }
  heads.setAttribute("aria-hidden", "true");
  heads.replaceChildren(html("span"), html("span", {}, first), html("span"), ...rest.map(text => html("span", {}, text)));
}

/** Rows that trade places slide to their new ones. */
export function trader(within: HTMLElement) {
  const places = new WeakMap<HTMLElement, { x: number; y: number; wide: number }>();
  /** It may be somewhere else by the next time it moves. */
  const forget = (item: HTMLElement) => { places.delete(item); };
  return { forget, trade(item: HTMLElement, moves?: Moves) {
    if (moves) moves.add(() => {
      const now = { x: item.offsetLeft - within.offsetLeft, y: item.offsetTop - within.offsetTop, wide: within.offsetWidth }, was = places.get(item);
      places.set(item, now);
      if (was?.wide === now.wide && (was.x !== now.x || was.y !== now.y)) return () => moveFrom(item, { transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, SHIFT);
    });
    else forget(item);
  } };
}
/** Says whether a scale has to stay as it was, or only get longer. That's while people go from date to date with the same filters, so they can follow the marks. */
export function steadier() {
  let was: string | undefined;
  return ({ moment, within }: Pick<Settled, "moment" | "within">) => { const now = moment === undefined ? undefined : within, isSame = now !== undefined && now === was; was = now; return isSame; };
}
type Place = Record<string, string>;
/** Moves parts from where they were. New ones start from `none`. */
export function mover() {
  const ends = new WeakMap<Element, Place>();
  return {
    /** With `isLive`, it takes the whole time until the next date, at one speed, while dates play. */
    move(part: HTMLElement, goal: Place, none: Place, moves?: Moves, isLive = false) {
      const was = ends.get(part), from = was ? Object.fromEntries(Object.entries(was).map(([side, at]) => [side, moves?.midway(part, side) || at])) : none;
      Object.assign(part.style, goal); ends.set(part, goal);
      if (!was || Object.entries(goal).some(([side, at]) => was[side] !== at)) { const live = isLive && was ? moves?.pace : undefined; moves?.add(() => () => moveFrom(part, from, live ?? (was ? SHIFT : GROW), live ? "linear" : undefined)); }
    },
    /** For parts that can't get to their new shape from the old one. All the asking comes before any change, or the browser would lay out the page again for each part. */
    forget(parts: HTMLElement[]) {
      for (const a of parts.flatMap(part => part.getAnimations())) a.cancel();
      for (const part of parts) { part.removeAttribute("style"); ends.delete(part); }
    },
  };
}
