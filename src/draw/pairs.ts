// Two numbers for each name, such as before and after.
import { isOthers } from "../data/answer.ts";
import { gap } from "./extras.ts";
import type { Settled } from "./view.ts";
import { isHidden } from "./words.ts";

/** The numbers of one name. Without both, there's no difference. */
export function pairOf({ answer: { values }, extras: { compare } }: Settled, k: number) {
  const now = values[k]!, was = compare?.at(k) ?? NaN;
  return { now, was, difference: gap(now, was) };
}
/** The names that have a row. "Others" adds up many, and its two numbers would stretch the scale for the rest. */
export const placesWithRow = ({ answer: { items } }: Settled) => items.flatMap((item, k) => isOthers(item) ? [] : [k]);
/** The names that rose and fell the most. There's more than one when they tie. */
export function extremes(shown: Settled) {
  const { items, leftOut } = shown.answer, places = placesWithRow(shown), known = places.filter(k => !Number.isNaN(pairOf(shown, k).difference)), sizes = known.map(k => pairOf(shown, k).difference);
  const at = (most: number) => most ? known.filter((_, i) => Math.abs(sizes[i]! - most) <= Math.abs(most) * 1e-9) : [];
  return {
    known, rises: at(Math.max(0, ...sizes)), falls: at(Math.min(0, ...sizes)),
    /** Not every name can be compared. */
    isPart: known.length < items.length || !!leftOut,
    /** A number that's hidden or not showing could be larger. One that's missing can't, because there's nothing to know. */
    couldBeLarger: places.some(k => isHidden(shown.answer, k)) || items.some(isOthers) || !!leftOut,
  };
}
