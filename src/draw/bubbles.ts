// The bubbles of a process that plays. For the date that's showing, they're on the way between two phases, and the next date takes them into the second one.
import { svg } from "./dom.ts";
import { GROW, moveFrom, SHIFT, type Moves } from "./motion.ts";

/** Sizes in rem: how far a bubble reaches from its middle, the space from one to the next, the room between two boxes, and the room over and under the boxes. In one column, that's on both sides, and `row` is how tall it is. */
export const BUBBLE = { r: 0.28, apart: 0.68, gap: 2.5, lane: 2.25, side: 1.5, row: 3 };
/** With more than this on one way, they'd be a crowd and not a number people can see. */
const MOST = 30;

/** How many things one bubble stands for: the least of 1, 2, 5, 10, 20, 50 and so on that lets the largest number fit in this many bubbles. */
export function unitFor(highest: number, fits: number) {
  for (let ten = 1; ; ten *= 10) for (const unit of [ten, 2 * ten, 5 * ten]) if (!(Math.ceil(highest / unit) > Math.max(1, fits))) return unit;
}
/** How many fit in a space of this size, in pixels. */
export const fitIn = (wide: number, tall: number, rem: number) => Math.min(MOST, Math.max(1, Math.floor(wide / (BUBBLE.apart * rem))) * Math.max(1, Math.floor(tall / (BUBBLE.apart * rem))));

/** One way that things went. Without `from`, they're new, and without `to`, they left for good. */
export type Way = { from?: number | undefined; to?: number | undefined; many: number;
  /** Where the bubbles wait, from the middle of the track of the phase at `home`, as styles. */
  home: number; left: string; top: string;
  /** The room there, in pixels. */
  wide: number; tall: number };

/** The bubbles for one way, around their middle. The last one is smaller when it stands for less. */
function cluster({ many, wide, tall }: Way, unit: number, rem: number) {
  const count = Math.ceil(many / unit - 1e-9), step = BUBBLE.apart * rem, rows = Math.max(1, Math.floor(tall / step)), across = Math.max(Math.ceil(count / rows), Math.min(Math.floor(wide / step), Math.ceil(Math.sqrt(count)))), down = Math.ceil(count / across), rest = many / unit - (count - 1);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / across), inRow = Math.min(across, count - row * across);
    return svg("circle", { "data-decoration": true, cx: ((i % across - (inRow - 1) / 2) * step).toFixed(1), cy: ((row - (down - 1) / 2) * step).toFixed(1), r: (BUBBLE.r * rem * (i === count - 1 ? Math.max(0.45, Math.sqrt(Math.min(1, rest))) : 1)).toFixed(1) });
  });
}

type Group = { way: Way; element: SVGElement };
export function bubbles() {
  let groups: Group[] = [], leaving: Element[] = [], last = 0;
  const middle = (e: Element) => { const { x, y, width, height } = e.getBoundingClientRect(); return { x: x + width / 2, y: y + height / 2 }; };
  return {
    /** `boxes` has each phase's box, and `skies` where its bubbles go. */
    draw(ways: Way[], unit: number, boxes: Element[], skies: Element[], rem: number, moves?: Moves) {
      const before = groups, now = performance.now(), long = now - last < 1.2 * GROW ? SHIFT * 0.75 : GROW;
      last = now;
      for (const element of leaving) element.remove();
      leaving = [];
      groups = ways.filter(way => way.many > 0).map(way => {
        const element = svg("svg", { class: "bubbles", "data-decoration": true, "aria-hidden": "true" }, ...cluster(way, unit, rem));
        element.style.left = way.left; element.style.top = way.top;
        skies[way.home]!.append(element);
        return { way, element };
      });
      if (!moves) { for (const { element } of before) element.remove(); return; }
      leaving = before.map(g => g.element);
      // From a box to the place between, and from there into the next one.
      const goes = (element: SVGElement, end: number | undefined, isNew: boolean) => moves.add(() => {
        if (!element.isConnected) return;
        const box = end === undefined ? undefined : boxes[end], here = element.getBoundingClientRect(), there = box?.isConnected ? middle(box) : { x: here.x, y: here.y - rem };
        const far: Keyframe = { transform: `translate(${(there.x - here.x).toFixed(1)}px, ${(there.y - here.y).toFixed(1)}px) scale(.4)`, opacity: 0 }, rest: Keyframe = { transform: "none", opacity: 1 };
        return () => {
          const going = moveFrom(element, isNew ? [far, { ...rest, offset: 0.9 }, rest] : [rest, { ...far, opacity: 1, offset: 0.8 }, far], long);
          if (!isNew) going.onfinish = () => element.remove(); // Asking the element for its animations would make the browser work out its styles again, once for each.
        };
      });
      for (const { way, element } of before) goes(element, way.to, false);
      for (const { way, element } of groups) goes(element, way.from, true);
    },
  };
}
/** One bubble, for the key. */
export const bubbleIcon = () => svg("svg", { class: "bubble", "aria-hidden": "true", viewBox: "-7 -7 14 14" }, svg("circle", { "data-decoration": true, r: 5 }));
