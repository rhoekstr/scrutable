// What charts with a row for each name share: numbers on both sides of the marks, in columns that line up, or one under the other when there's no room.
import { html, measure, remOf } from "./dom.ts";
import { GROW, moveFrom, SHIFT, type Moves } from "./motion.ts";

/** Sizes in rem: the least room for a name and for its marks, the space between columns, and the letters over them. */
export const ROOM = { name: 9, track: 9, gap: 0.75, small: 0.875 };

/** One number in a row, with what it is. Over 34rem or so, that's only for screen readers, because it's the heading of the column. */
export type Piece = { element: HTMLElement; what: HTMLElement; amount: HTMLElement };
export const piece = (...children: Node[]): Piece => { const what = html("span", { class: "what" }), amount = html("strong"); return { element: html("div", { class: "part" }, what, ...children, amount), what, amount }; };

/** The least width of each column, in pixels, for its heading and its longest number. */
export function widthsFor(element: Element, heads: string[], amounts: string[][]) {
  const rem = remOf(), pen = measure(element);
  return heads.map((head, i) => 1 + Math.ceil(Math.max(...head.split(" ").map(word => pen(word, ROOM.small * rem, 600)), ...amounts.map(a => pen(a[i]!.replace(/\d/g, "0"), rem, 600)))));
}
export const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
/** The first number goes before the marks, and the others after. `isStacked` says there isn't room for that, with `room` for the name and the marks. */
export function columnsBeside(element: Element, heads: string[], amounts: string[][], room = ROOM.name + ROOM.track) {
  const rem = remOf(), least = widthsFor(element, heads, amounts), px = (n: number) => `${n}px`;
  return { isStacked: element.clientWidth < sum(least) + ((heads.length + 1) * ROOM.gap + room) * rem, columns: `minmax(0, 1fr) ${px(least[0]!)} minmax(0, 1.75fr) ${least.slice(1).map(px).join(" ")}` };
}
/** Every row says what its numbers are, so these are only to look at. */
export function headBeside(heads: Element, [first, ...rest]: string[]) {
  heads.setAttribute("aria-hidden", "true");
  heads.replaceChildren(html("span"), html("span", {}, first), html("span"), ...rest.map(text => html("span", {}, text)));
}

/** Rows that trade places slide to their new ones. */
export function trader(within: HTMLElement) {
  const places = new WeakMap<HTMLElement, { x: number; y: number; wide: number }>();
  return (item: HTMLElement, moves?: Moves) => {
    if (!moves) { places.delete(item); return; } // It may be somewhere else by the next time it moves.
    moves.add(() => {
      const now = { x: item.offsetLeft - within.offsetLeft, y: item.offsetTop - within.offsetTop, wide: within.offsetWidth }, was = places.get(item);
      places.set(item, now);
      if (was?.wide === now.wide && (was.x !== now.x || was.y !== now.y)) return () => moveFrom(item, { transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, SHIFT);
    });
  };
}
type Place = Record<string, string>;
/** Moves parts from where they were. New ones start from `none`. */
export function mover() {
  const ends = new WeakMap<Element, Place>();
  return {
    move(part: HTMLElement, goal: Place, none: Place, moves?: Moves) {
      const was = ends.get(part), from = was ? Object.fromEntries(Object.entries(was).map(([side, at]) => [side, moves?.midway(part, side) || at])) : none;
      Object.assign(part.style, goal); ends.set(part, goal);
      if (!was || Object.entries(goal).some(([side, at]) => was[side] !== at)) moves?.add(() => () => moveFrom(part, from, was ? SHIFT : GROW));
    },
    /** For parts that can't get to their new shape from the old one. */
    forget(part: HTMLElement) { for (const a of part.getAnimations()) a.cancel(); part.removeAttribute("style"); ends.delete(part); },
  };
}
