// A builder's level. The bubble sits between the lines when the number is where it should be, and drifts away as it misses.
import type { Format } from "../data/format.ts";
import { endLabels, keyList, limit, markIcon, marked, marksOf, pointer, px, roundUp, sayMark } from "./dial.ts";
import { html, measure, remOf, svg } from "./dom.ts";
import { distance, judge, showChange } from "./extras.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { figure } from "./number.ts";
import { rim, textured } from "./texture.ts";
import { findMark } from "./tip.ts";
import type { Chart } from "./view.ts";

/** In rem: the widest it gets, the tube, the bubble, and the room above and below for marks and its two ends. */
const WIDEST = 40, TALL = 2, BUBBLE = 0.6875, ABOVE = 1, BELOW = 1.5;

/** How far each end is past the target. The two are the same, so the target is in the middle, and every number fits. */
export function pastOf(numbers: number[], [low, high]: [number, number], reach: number | undefined, format: Format) {
  const most = Math.max(low - Math.min(...numbers), Math.max(...numbers) - high), noise = 1e-9 * Math.max(...[...numbers, low, high].map(Math.abs));
  const usual = Math.max(reach ?? roundUp(Math.max(Math.abs(low + high) / 20, (high - low) / 4), format), noise);
  return most > usual + noise ? roundUp(most * 1.1, format) : usual;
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
      const { answer, format, extras: { min, max, compare } } = shown, value = answer.values[0] ?? NaN, marks = marksOf(shown);
      write(shown);
      const least = (min ?? max ?? compare?.at)?.(0) ?? NaN, most = (max ?? min ?? compare?.at)?.(0) ?? NaN, isDrawn = !Number.isNaN(value) && least <= most, was = now;
      key.draw(isDrawn ? marks.map(m => ({ words: sayMark(m, format), icon: markIcon(m.isBefore) })) : []);
      picture.toggleAttribute("hidden", !isDrawn);
      now = undefined;
      if (!isDrawn) return;

      const rem = remOf(), wide = Math.min(Math.max(element.clientWidth, 160), WIDEST * Math.max(1, shown.tall) * rem), big = Math.max(Math.min(1, shown.tall), Math.min(shown.tall, wide / WIDEST / rem * 2)), tall = TALL * big * rem, r = BUBBLE * big * rem, round = tall / 2, left = round + 1, right = wide - left;
      // One date at a time, the two ends are as far apart on every one. A target from the data moves, and a set one doesn't.
      const { extent } = answer, isMoving = answer.also.length > 0 || !!compare && compare === shown.extras.before, others = !extent ? [] : isMoving ? [least - extent.apart, most + extent.apart] : [extent.low, extent.high];
      const steady = extent && isMoving ? roundUp(Math.max(Math.abs(extent.low), Math.abs(extent.high)) / 10, format) : undefined;
      const past = pastOf([value, ...marks.map(m => m.at), ...others], [least, most], reach ?? steady, format), first = least - past, last = most + past, place = (v: number) => left + (v - first) / (last - first) * (right - left);
      const before = marks.find(m => m.isBefore), start = before ? place(before.at) : wide / 2, gap = r + 3;
      // Any miss crosses the line, even one that's too small to see at this size.
      const verdict = judge(value, shown.extras, 0), x = verdict === "below" ? Math.min(place(value), place(least) - gap + r / 2) : verdict === "above" ? Math.max(place(value), place(most) + gap - r / 2) : place(value);
      /** The tube, or part of it. Without a side, it goes all the way to that round end. */
      const tube = (from?: number, to?: number) => `M${px(from ?? left)} 0H${px(to ?? right)}${to === undefined ? `A${px(round)} ${px(round)} 0 0 1 ${px(right)} ${px(tall)}` : `V${px(tall)}`}H${px(from ?? left)}${from === undefined ? `A${px(round)} ${px(round)} 0 0 1 ${px(left)} 0` : ""}Z`;
      const dot = `M${px(x - r)} ${px(round)}a${px(r)} ${px(r)} 0 1 1 ${px(2 * r)} 0a${px(r)} ${px(r)} 0 1 1 ${px(-2 * r)} 0Z`;
      const bubble = svg("g", { "data-grow": "slide", "data-by": px(start - x) }, svg("path", { class: "value", d: dot }), textured("series-1", dot), rim("series-1", dot));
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
