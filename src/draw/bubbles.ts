// The bubbles of a process that plays. While the dates play, they leave one box and go into the next, as the boxes empty and fill. On a date that's stopped at, they wait halfway.
import { svg } from "./dom.ts";
import type { Moves } from "./motion.ts";

/** Sizes in rem: how far a bubble reaches from its middle, the space from one to the next, the room between two boxes, and the room over and under the boxes. In one column, that's on both sides, and `row` is how tall it is. */
export const BUBBLE = { r: 0.28, apart: 0.68, gap: 2.5, lane: 2.25, side: 1.5, row: 3 };
/** With more than this on one way, they'd be a crowd and not a number people can see. */
const MOST = 24;

/** How many things one bubble stands for: the least of 1, 2, 5, 10, 20, 50 and so on that lets the largest number fit in this many bubbles. */
export function unitFor(highest: number, fits: number) {
  for (let ten = 1; ; ten *= 10) for (const unit of [ten, 2 * ten, 5 * ten]) if (!(Math.ceil(highest / unit) > Math.max(1, fits))) return unit;
}
/** How many fit in a space of this size, in pixels. */
export const fitIn = (wide: number, tall: number, rem: number) => Math.min(MOST, Math.max(1, Math.floor(wide / (BUBBLE.apart * rem))) * Math.max(1, Math.floor(tall / (BUBBLE.apart * rem))));

/** One way that things went. Without `from`, they're new, and without `to`, they left for good. */
export type Way = { from?: number | undefined; to?: number | undefined; many: number;
  /** Where the bubbles wait, from the middle of the track of the phase at `home`, as styles. */
  home: number; left: string; top: string; color: string;
  /** The room there, in pixels. */
  wide: number; tall: number };

/** How many bubbles there are, and how far each one reaches from its middle. The last one is smaller when it stands for less. */
function sizesOf(many: number, unit: number, rem: number) {
  const count = Math.ceil(many / unit - 1e-9), rest = many / unit - (count - 1);
  return Array.from({ length: count }, (_, i) => (BUBBLE.r * rem * (i === count - 1 ? Math.max(0.45, Math.sqrt(Math.min(1, rest))) : 1)).toFixed(1));
}
/** The bubbles for one way, around their middle. */
function cluster({ many, wide, tall }: Way, unit: number, rem: number) {
  const sizes = sizesOf(many, unit, rem), count = sizes.length, step = BUBBLE.apart * rem, rows = Math.max(1, Math.floor(tall / step)), across = Math.max(Math.ceil(count / rows), Math.min(Math.floor(wide / step), Math.ceil(Math.sqrt(count)))), down = Math.ceil(count / across);
  return sizes.map((r, i) => {
    const row = Math.floor(i / across), inRow = Math.min(across, count - row * across);
    return svg("circle", { "data-decoration": true, cx: ((i % across - (inRow - 1) / 2) * step).toFixed(1), cy: ((row - (down - 1) / 2) * step).toFixed(1), r });
  });
}

/** A place, in pixels from the corner of the process. */
export type Spot = [x: number, y: number];
/** Where the bubbles of one way go, from the middle of one box to the middle of the next. `spread` is how far apart they can be. What's new fades in, and what's gone for good fades out. */
export type Route = { isNew: boolean; isGone: boolean; many: number; color: string; path: Spot[]; spread: Spot };

/** How much of the time until the next date one bubble is on its way. They leave one after another for the rest of it. */
const FLIGHT = 0.6;
/** Where a bubble is among the others, from -0.5 to 0.5. It's the same every time, and looks scattered. */
const scatter = (i: number, by: number) => (i * by) % 1 - 0.5;

export function bubbles() {
  /** Counts every change, since flying starts a moment later, and Pause can come first. */
  let waiting: Element[] = [], flying: Element | undefined, turn = 0;
  return {
    /** Stops at a date: the bubbles wait halfway, in `skies`, which has the place for each phase's. */
    wait(ways: Way[], unit: number, skies: Element[], rem: number) {
      turn++;
      for (const element of [...waiting, flying]) element?.remove();
      waiting = ways.filter(way => way.many > 0).map(way => {
        const element = svg("svg", { class: "bubbles", "data-decoration": true, "aria-hidden": "true" }, ...cluster(way, unit, rem));
        element.style.left = way.left; element.style.top = way.top; element.style.fill = way.color;
        skies[way.home]!.append(element);
        return element;
      });
    },
    /** Goes on to a date: everything that moved on it leaves one box and goes into the next. `routes` is asked once everything has its new place, and `pace` is how long they have. */
    fly(routes: () => Route[], unit: number, home: HTMLElement, rem: number, moves: Moves, pace: number) {
      const layer = svg("svg", { class: "bubbles live", "data-decoration": true, "data-aside": true, "aria-hidden": "true" }), own = ++turn; // A picture would catch them halfway.
      moves.add(() => {
        const all = routes();
        return () => {
          if (own !== turn) return;
          for (const element of [...waiting, flying]) element?.remove();
          waiting = []; flying = layer;
          if (!home.isConnected) return;
          home.append(layer);
          const right = home.offsetWidth - 2 * BUBBLE.r * rem, starts = all.flatMap(({ isNew, isGone, many, color, path, spread: [wide, tall] }) => {
            const sizes = sizesOf(many, unit, rem), lengths = path.map(([x, y], i) => i ? Math.hypot(x - path[i - 1]![0], y - path[i - 1]![1]) : 0), whole = lengths.reduce((a, b) => a + b, 0) || 1;
            return sizes.map((r, i) => {
              const bubble = svg("circle", { "data-decoration": true, r }), [dx, dy] = [scatter(i, 0.618) * wide, scatter(i, 0.382) * tall];
              bubble.style.fill = color;
              layer.append(bubble);
              let gone = 0;
              const frames = path.map(([x, y], k): Keyframe => ({ offset: Math.min(1, (gone += lengths[k]!) / whole), opacity: k ? Number(!isGone || k < path.length - 1) : Number(!isNew), transform: `translate(${Math.min(right, Math.max(2 * BUBBLE.r * rem, x + dx)).toFixed(1)}px, ${(y + (k && k < path.length - 1 ? dy : 0)).toFixed(1)}px)` }));
              return () => { bubble.animate(frames, { duration: pace * FLIGHT, delay: pace * (1 - FLIGHT) * (sizes.length > 1 ? i / (sizes.length - 1) : 0.5), easing: "ease-in-out", fill: "backwards" }).onfinish = () => bubble.remove(); };
            });
          });
          // They all start together, and each is gone when it's in its box.
          for (const start of starts) start();
        };
      });
    },
  };
}
/** One bubble, for the key. */
export const bubbleIcon = () => svg("svg", { class: "bubble", "aria-hidden": "true", viewBox: "-7 -7 14 14" }, svg("circle", { "data-decoration": true, r: 5 }));
