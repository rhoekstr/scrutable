// A builder's level. The bubble sits between the lines when the number is where it should be, and drifts away as it misses.
import type { Format } from "../data/format.ts";
import { endLabels, keyList, limit, markIcon, marked, marksOf, pointer, px, roundUp, sayMark } from "./dial.ts";
import { html, measure, remOf, svg } from "./dom.ts";
import { distance, judge, showChange } from "./extras.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { figure } from "./number.ts";
import { inInk } from "./texture.ts";
import { findMark } from "./tip.ts";
import type { Chart, Settled } from "./view.ts";

/** In rem: the widest it gets, the tube, the bubble, and the room above and below for marks and its two ends. */
const WIDEST = 40, TALL = 2, BUBBLE = 0.6875, ABOVE = 1, BELOW = 1.5;

/** How far each end is past the target. The two are the same, so the target is in the middle, and every number fits. */
export function pastOf(numbers: number[], [low, high]: [number, number], reach: number | undefined, format: Format) {
  const most = Math.max(low - Math.min(...numbers), Math.max(...numbers) - high), noise = 1e-9 * Math.max(...[...numbers, low, high].map(Math.abs));
  const usual = Math.max(reach ?? roundUp(Math.max(Math.abs(low + high) / 20, (high - low) / 4), format), noise);
  return most > usual + noise ? roundUp(most * 1.1, format) : usual;
}

/** What it's held up against, when there's something. */
export function targetOf({ extras: { min, max, compare } }: Settled, k: number): [number, number] | undefined {
  const least = (min ?? max ?? compare?.at)?.(k) ?? NaN, most = (max ?? min ?? compare?.at)?.(k) ?? NaN;
  return least <= most ? [least, most] : undefined;
}

/** The same, for one name's numbers. While one date shows at a time, the two ends are as far apart on every one. A target from the data moves, and a set one doesn't. */
export function pastFor(shown: Settled, k: number, [least, most]: [number, number], reach: number | undefined, extent = shown.answer.extent) {
  const { answer, extras: { compare, before }, format } = shown, isMoving = answer.also.length > 0 || !!compare && compare === before;
  const others = !extent ? [] : isMoving ? [least - extent.apart, most + extent.apart] : [extent.low, extent.high], steady = extent && isMoving ? roundUp(Math.max(Math.abs(extent.low), Math.abs(extent.high)) / 10, format) : undefined;
  return pastOf([answer.values[k]!, ...marksOf(shown, k).map(m => m.at), ...others].filter(v => !Number.isNaN(v)), [least, most], reach ?? steady, format);
}
/** Where the bubble's center goes. Any miss crosses the line, even one that's too small to see at this size. */
export function bubbleAt({ answer: { values }, extras }: Settled, k: number, [least, most]: [number, number], place: (v: number) => number, gap: number, r: number) {
  const value = values[k]!, verdict = judge(value, extras, k);
  return verdict === "below" ? Math.min(place(value), place(least) - gap + r / 2) : verdict === "above" ? Math.max(place(value), place(most) + gap - r / 2) : place(value);
}

export function level({ reach }: { reach?: number }): Chart {
  const picture = svg("svg", { "aria-hidden": "true" }), key = keyList();
  const { element: words, draw: write } = figure(({ answer, extras, format, isRate }) => {
    if (extras.compare && extras.compare === extras.before) return showChange(answer.values[0]!, extras, format, isRate);
    const far = distance(answer.values[0]!, extras, 0);
    return far === undefined ? "" : far ? format.gap(far) : "Level";
  });
  const element = html("div", { class: "dial level" }, words, picture);
  /** Where the bubble is now, to move from. */
  let now: { bubble: Element; x: number } | undefined;
  return {
    element, key: key.list,
    fitsWidth: true,
    pointed: { find: findMark },
    draw(shown, moves) {
      const { answer, format, extras: { min, max } } = shown, value = answer.values[0] ?? NaN, marks = marksOf(shown);
      write(shown);
      const target = Number.isNaN(value) ? undefined : targetOf(shown, 0), was = now;
      key.draw(target ? marks.map(m => ({ words: sayMark(m, format), icon: markIcon(m.isBefore) })) : []);
      picture.toggleAttribute("hidden", !target);
      now = undefined;
      if (!target) return;
      const [least, most] = target;

      const rem = remOf(), wide = Math.min(Math.max(element.clientWidth, 160), WIDEST * Math.max(1, shown.tall) * rem), big = Math.max(Math.min(1, shown.tall), Math.min(shown.tall, wide / WIDEST / rem * 2)), tall = TALL * big * rem, r = BUBBLE * big * rem, round = tall / 2, left = round + 1, right = wide - left;
      const past = pastFor(shown, 0, target, reach), first = least - past, last = most + past, place = (v: number) => left + (v - first) / (last - first) * (right - left);
      const before = marks.find(m => m.isBefore), start = before ? place(before.at) : wide / 2, gap = r + 3;
      const x = bubbleAt(shown, 0, target, place, gap, r);
      /** The tube, or part of it. Without a side, it goes all the way to that round end. */
      const tube = (from?: number, to?: number) => `M${px(from ?? left)} 0H${px(to ?? right)}${to === undefined ? `A${px(round)} ${px(round)} 0 0 1 ${px(right)} ${px(tall)}` : `V${px(tall)}`}H${px(from ?? left)}${from === undefined ? `A${px(round)} ${px(round)} 0 0 1 ${px(left)} 0` : ""}Z`;
      const dot = `M${px(x - r)} ${px(round)}a${px(r)} ${px(r)} 0 1 1 ${px(2 * r)} 0a${px(r)} ${px(r)} 0 1 1 ${px(-2 * r)} 0Z`;
      const bubble = svg("g", { "data-grow": "slide", "data-by": px(start - x) }, ...inInk(shown.ink(answer.items[0]!), dot));
      // With only a minimum, everything to its right is fine, so there's no line on that side.
      const low = min || !max ? place(least) - gap : undefined, high = max || !min ? place(most) + gap : undefined, sides = ([[low, min ? "min" : "compare"], [high, max ? "max" : "compare"]] as const).filter(([side]) => side !== undefined);
      const { labels, more } = endLabels([format.gap(-past), format.gap(past)], 0, wide, tall + 1.1 * rem, rem, measure(element));
      picture.setAttribute("viewBox", `0 ${px(-ABOVE * rem)} ${px(wide)} ${px((ABOVE + BELOW) * rem + tall + more)}`);
      picture.style.width = `${px(wide)}px`; words.style.setProperty("--big", String(big));
      picture.replaceChildren(svg("path", { class: "inside", d: tube(), "data-decoration": true }), ...(min || max ? [svg("path", { class: "good", d: tube(low, high), "data-decoration": true })] : []), svg("path", { class: "tube", d: tube() }), ...sides.map(([side, from]) => marked(from, limit(side!, 0, side!, tall))), bubble,
        ...(before ? [marked(before.from, [pointer(`translate(${px(place(before.at))} 0)`)])] : []),
        ...labels);
      now = { bubble, x };

      if (!moves) return;
      const midway = was && moves.midway(was.bubble, "transform"), from = was ? was.x + (midway ? new DOMMatrixReadOnly(midway).e : 0) : start;
      if (px(from) !== px(x)) moves.add(() => () => moveFrom(bubble, { transform: `translateX(${px(from - x)}px)` }, was ? SHIFT : GROW));
    },
  };
}
