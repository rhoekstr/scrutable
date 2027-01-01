// How charts move. The page always holds the finished chart, and motion is only laid over it for a moment.
// So screen readers, pictures and the 508 checker never meet a chart that's half drawn.

/** Milliseconds for a chart to grow when it first shows, and to shift when its numbers change. WCAG asks for a way to pause anything that moves for more than 5 seconds. */
export const GROW = 700, SHIFT = 450;
/** With more rows or small charts than this, they don't move, because the movement would stutter. */
export const MOST_MOVING = 120;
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
  /** While dates play, how many milliseconds there are until the next one. */
  readonly pace: number | undefined;
  constructor(root: DocumentOrShadowRoot, pace?: number) {
    this.pace = pace;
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
export function moveFrom(element: Element, from: Keyframe | Keyframe[], duration: number, easing = duration === GROW ? GROWING : SHIFTING) {
  running.get(element)?.cancel();
  const animation = element.animate(Array.isArray(from) ? from : [{ offset: 0, ...from }], { id: OURS, duration, easing });
  running.set(element, animation);
  return animation;
}
/** When a new element takes the place of one that's still moving, it carries on from there. */
function carryOn(old: Element, next: Element) {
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
/** Uncovers something from left to right. The edges leave room for thick lines. Browsers can't blend this with having no edges, so it needs both ends. */
export const REVEAL = [{ clipPath: "inset(-9px 100% -9px -9px)" }, { clipPath: "inset(-9px)" }];

/** Grows something out of its floor, this far down the picture. */
export const riseFrom = (floor: number) => growFrom("scaleY(0)", `0 ${floor}px`);
/** Grows something out of this point. */
export const openFrom = (x: number, y: number) => growFrom("scale(0)", `${x}px ${y}px`);
const growFrom = (transform: string, transformOrigin: string): Keyframe[] => [{ transform, transformOrigin }, { transform: "none", transformOrigin }];

/** Moves a chart whose parts have names. The same names shift to their new places. Anything else is a new picture, so it's drawn from left to right.
 * When a chart says how its groups grow, each part is on its own instead: those that were there shift, and new ones grow. */
export function partsThatMove() {
  let groups: SVGElement[] = [], parts = new Map<string, SVGElement>();
  /** Call it before the old parts go, because what was halfway somewhere starts from there. */
  return (moves?: Moves, canShift = true) => {
    const place = (part: SVGElement) => Object.fromEntries((part.tagName === "path" ? ["d"] : ["cx", "cy"]).map(p => [p, moves?.midway(part, p) || (p === "d" ? `path("${part.getAttribute(p)}")` : `${part.getAttribute(p)}px`)]));
    const before = groups, was = new Map([...moves && canShift ? parts : []].map(([name, part]) => [name, place(part)]));
    parts = new Map();
    return {
      named<E extends SVGElement>(name: string, part: E) { parts.set(name, part); return part; },
      /** Call it when the new ones are in the page. */
      go(now: SVGElement[], grows?: Keyframe[][]) {
        groups = now;
        if (!moves) { before.forEach((old, i) => { if (now[i]) carryOn(old, now[i]); }); return; }
        const isLike = (name: string, part: SVGElement) => { const old = was.get(name); return !!old && (!old.d || steps(old.d) === steps(place(part).d!)); };
        const isSame = was.size > 0 && was.size === parts.size && [...parts].every(([name, part]) => isLike(name, part));
        if (grows && was.size) before.forEach((old, i) => { if (now[i]) carryOn(old, now[i]); });
        else if (!isSame) { moves.add(() => () => { now.forEach((group, i) => moveFrom(group, grows?.[i] ?? REVEAL, GROW)); }); return; }
        for (const [name, part] of parts) if (!isLike(name, part)) moves.add(() => () => moveFrom(part, grows![now.findIndex(g => g.contains(part))]!, SHIFT));
        else { const from = was.get(name)!, to = place(part); if (Object.keys(from).some(p => from[p] !== to[p])) moves.add(() => () => moveFrom(part, from, SHIFT)); }
      },
    };
  };
}
