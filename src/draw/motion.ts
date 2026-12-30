// How charts move. The page always holds the finished chart, and motion is only laid over it for a moment.
// So screen readers, pictures and the 508 checker never meet a chart that's half drawn.

/** Milliseconds for a chart to grow when it first shows, and to shift when its numbers change. WCAG asks for a way to pause anything that moves for more than 5 seconds. */
export const GROW = 700, SHIFT = 450;
/** Growing picks up speed and then slows down. Shifting starts right away, because someone just asked for it. */
const GROWING = "cubic-bezier(.45, .05, .25, 1)", SHIFTING = "cubic-bezier(.2, .7, .2, 1)";
/** Marks what Scrutable moves, apart from anything a page adds. */
const OURS = "scrutable";

const ours = (animations: Animation[]) => animations.filter(a => a.id === OURS);
const running = new WeakMap<Element, Animation>();

/** Collects what should move, then starts it all just before the browser paints. */
export class Moves {
  /** Where everything that's still moving is right now. It's read once, because asking about each part makes the browser lay out the page again each time. */
  private places: Map<Element, Record<string, string>>;
  private waiting: (() => void | (() => void))[] = [];
  constructor(root: DocumentOrShadowRoot) {
    this.places = new Map(ours(root.getAnimations()).map(a => {
      const { target, getKeyframes } = a.effect as KeyframeEffect, style = getComputedStyle(target!);
      return [target!, Object.fromEntries(Object.keys(getKeyframes.call(a.effect)[0]!).map(name => [name, style[name as "width"]]))];
    }));
  }
  midway(element: Element, property: string) { return this.places.get(element)?.[property]; }
  /** What `act` returns runs after every `act`. So all of the measuring comes before anything changes. */
  add(act: () => void | (() => void)) { this.waiting.push(act); }
  start() { for (const move of this.waiting.map(act => act())) move?.(); }
}

/** Starts an element from these values, and lets it settle where it really is. More frames can come between. */
export function moveFrom(element: Element, from: Keyframe | Keyframe[], duration: number) {
  running.get(element)?.cancel();
  running.set(element, element.animate(Array.isArray(from) ? from : [{ offset: 0, ...from }], { id: OURS, duration, easing: duration === GROW ? GROWING : SHIFTING }));
}
/** When a new element takes the place of one that's still moving, it carries on from there. */
export function carryOn(old: Element, next: Element) {
  const was = running.get(old);
  if (was?.playState !== "running") return;
  const carried = next.animate((was.effect as KeyframeEffect).getKeyframes(), { ...was.effect!.getTiming(), id: OURS });
  carried.currentTime = was.currentTime;
  running.set(next, carried);
}
/** Puts everything where it's going. */
export const settle = (root: DocumentOrShadowRoot) => { for (const a of ours(root.getAnimations())) if (lasts(a) < Infinity) a.finish(); };
/** How many milliseconds it runs for, in all. */
export const lasts = (a: Animation) => Number(a.effect?.getComputedTiming().endTime ?? 0);

/** Two lines can turn into each other only when they have the same steps. */
const steps = (d: string) => d.replace(/[^A-Za-z]+/g, "");
export const canTurnInto = (from: string, to: string) => steps(from) === steps(to);
