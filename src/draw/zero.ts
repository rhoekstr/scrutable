// Whether a scale includes zero. An app can say, and otherwise the numbers decide.
import type { Settled } from "./view.ts";

/** On a scale with zero, lines have to use at least this much of the height. With less, their changes look flat. */
export const FLAT = 1 / 5;
/** How much of a scale with zero these numbers use. It's 1 when they reach zero or are on both sides of it, and when they're all the same, because then there's no change to see. NaN without any. */
export function usedOf(values: Iterable<number>) {
  let low = Infinity, high = -Infinity;
  for (const v of values) { if (v < low) low = v; if (v > high) high = v; }
  if (low > high) return NaN;
  const used = low > 0 || high < 0 ? (high - low) / Math.max(Math.abs(low), Math.abs(high)) : 1;
  return used > 1e-9 ? used : 1;
}
export const middleOf = (all: number[]) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)];

/** Decides the first time there are numbers, when all of them are showing, and keeps to it. Otherwise zero would come and go as people filter. `isFar` says whether zero is too far away, or nothing when it can't tell yet. */
export function decider(zero: boolean | undefined, isFar: (now: Settled) => boolean | undefined) {
  let floats = zero === undefined ? undefined : !zero;
  return (now: Settled) => (floats ??= isFar(now)) ?? false;
}
/** Whether a scale, as its round numbers, leaves zero out. */
export const isOff = (ticks: number[]) => ticks[0]! > 0 || ticks.at(-1)! < 0;
/** What a chart says then, and what Info adds. */
export const sayOff = (isMany = false) => `The scale${isMany ? "s don't" : " doesn't"} start at zero.`;
export const WHY_OFF = "The scale doesn't start at zero, so changes look larger than they would if it did.";
