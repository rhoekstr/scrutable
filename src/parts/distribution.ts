// Distributions, with or without box plots.
import { STATUS } from "../data/answer.ts";
import { stepsIn } from "../data/shape.ts";
import { endsWith, smooth, widthFor } from "../data/smooth.ts";
import { px } from "../draw/dial.ts";
import { distribution, leastWidth, middleOf, middleStep } from "../draw/distribution.ts";
import { svg } from "../draw/dom.ts";
import { EDGE, type Small } from "../draw/mini.ts";
import { addPart } from "../draw/parts.ts";
import { lineOf, shade } from "../draw/trend.ts";

/** How wide the bar past an end of a small curve is. */
const TAIL = 6;
/** How many pieces a small curve has. */
const POINTS = 80;
const small: Small = {
  draw({ shown: { answer, step, format }, k, wide, high, ink, named }) {
    const { axis, steps, isEven, below, above } = answer.spread!, many = stepsIn(axis), mine = steps.subarray(k * many, (k + 1) * many), ends = endsWith(mine), look = { color: `var(--${ink.color})`, inside: "" };
    if (ends.first > ends.last || answer.status[k] === STATUS.hidden) return [];
    // Whatever is past an end of the scale gets a bar there, as in the whole chart. All of the names leave room for it, so their scales line up.
    const [before, after] = [below, above].map(counts => !isEven && counts.some(n => n > 0) ? TAIL + 3 : 0) as [number, number], left = EDGE + before, right = wide - EDGE - after;
    const all = smooth(mine, widthFor(mine, leastWidth(answer, step))), top = all.reduce((a, b) => Math.max(a, b)), floor = high - EDGE;
    const x = (step: number) => left + step / many * (right - left), y = (v: number) => floor - v / top * (high - 2 * EDGE), line = Array.from({ length: POINTS + 1 }, (_, i) => { const at = i / POINTS * (many - 1); return `${x(at + 0.5).toFixed(1)} ${y(all[Math.round(at)]!).toFixed(1)}`; }).join("L"), middle = middleStep(answer, k, format);
    return [named("area", shade("area", `M${x(0).toFixed(1)} ${floor}L${line}L${x(many).toFixed(1)} ${floor}Z`)), ...lineOf(look, `M${line}`, "path only").map((part, i) => named(`line ${i}`, part)),
      ...(!isEven && middle >= 0 ? lineOf(look, `M${x(middle).toFixed(1)} ${floor}V${y(all[Math.min(Math.floor(middle), many - 1)]!).toFixed(1)}`, "middle").map((part, i) => named(`middle ${i}`, part)) : []),
      ...([[below, EDGE], [above, wide - EDGE - TAIL]] as const).flatMap(([counts, at], i) => {
        if (isEven || !(counts[k]! > 0)) return [];
        // It takes up as much space for each one as the curve does, unless that's taller than the curve or too small to see.
        const tall = Math.max(3, Math.min(floor - y(top), floor - y(counts[k]! * (right - left) / TAIL / many))), d = `M${at} ${floor}V${px(floor - tall)}H${at + TAIL}V${floor}`;
        return [named(`end area ${i}`, shade("area", `${d}Z`)), ...lineOf(look, d, "path only").map((part, n) => named(`end ${i} ${n}`, part)), svg("path", { class: "base", d: `M${at} ${floor}h${TAIL}`, "data-decoration": true })];
      }),
      svg("path", { class: "base", d: `M${left} ${floor}H${right}`, "data-decoration": true })];
  },
  what: () => "Middle",
  middle: ({ answer, format }, k) => middleOf(answer, k, format),
};

addPart("distribution", { styles: [], make: distribution, small });
