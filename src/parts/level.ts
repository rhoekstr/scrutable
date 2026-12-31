// Levels.
import { STATUS } from "../data/answer.ts";
import { fail } from "../data/error.ts";
import { isUsable } from "../data/table.ts";
import { circleAt, px } from "../draw/dial.ts";
import { svg } from "../draw/dom.ts";
import { distance } from "../draw/extras.ts";
import { bubbleAt, level, pastFor, targetOf } from "../draw/level.ts";
import { EDGE, filled, rangeOf, round, tickAt, type Small } from "../draw/mini.ts";
import { addPart } from "../draw/parts.ts";
import { readValue } from "../draw/words.ts";
import { DIALS } from "../look/dials.ts";

const small: Small = {
  ends(shown, k, { reach }) { const target = targetOf(shown, k); return [0, target && !Number.isNaN(shown.answer.values[k]!) ? pastFor(shown, k, target, reach, rangeOf(shown, k)) : 0]; },
  draw(spot) {
    const { shown, k, wide, high, rem, ends: [, past] } = spot, target = targetOf(shown, k), tall = Math.min(1.25 * rem, high - 2 * EDGE), r = tall / 2 - 3, y = (high - tall) / 2, left = EDGE + tall / 2, right = wide - left;
    if (!target || Number.isNaN(shown.answer.values[k]!) || !past) return [];
    const [least, most] = target, first = least - past, place = (v: number) => left + (v - first) / (most + past - first) * (right - left), gap = r + 2, tube = round(EDGE, y, wide - 2 * EDGE, tall, tall / 2), x = bubbleAt(shown, k, target, place, gap, r), { min, max } = shown.extras;
    return [svg("path", { class: "inside", d: tube, "data-decoration": true }), svg("path", { class: "tube", d: tube }),
      ...filled(spot, circleAt(x, high / 2, r)),
      ...[min || !max ? place(least) - gap : undefined, max || !min ? place(most) + gap : undefined].flatMap(side => side === undefined ? [] : tickAt(`M${px(side)} ${px(y)}V${px(y + tall)}`))];
  },
  amount({ answer, extras, format }, k) { const far = answer.status[k] === STATUS.hidden ? undefined : distance(answer.values[k]!, extras, k); return far === undefined ? readValue(answer, k, format) : far ? format.gap(far) : "Level"; },
  what: () => "Distance to target",
};

addPart("level", {
  styles: [DIALS], make: level, small,
  check({ title, reach, target, compare, earlier }) {
    if (reach !== undefined && !(isUsable(reach) && reach > 0)) fail(`"${title}" has the reach "${reach}". Use a number above zero.`);
    if (!target && compare === undefined && !earlier) fail(`"${title}" is a level, so it needs something to be level with. Add a target, compare or earlier.`);
  },
});
