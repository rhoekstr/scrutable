// Whether a scale includes zero. An app can say, and otherwise the numbers decide.
import type { Settled } from "./view.ts";

/** On a scale with zero, lines have to use at least this much of the height. With less, their changes look flat. */
export const FLAT = 1 / 5;
/** The lowest and highest of some numbers. Without any, the lowest is above the highest. */
export function lowHigh(values: Iterable<number>): [low: number, high: number] {
  let low = Infinity, high = -Infinity;
  for (const v of values) { if (v < low) low = v; if (v > high) high = v; }
  return [low, high];
}
/** How much of a scale with zero these numbers use. It's 1 when they reach zero or are on both sides of it, and when they're all the same, because then there's no change to see. NaN without any. */
export function usedOf(values: Iterable<number>) {
  const [low, high] = lowHigh(values);
  if (low > high) return NaN;
  const used = low > 0 || high < 0 ? (high - low) / Math.max(Math.abs(low), Math.abs(high)) : 1;
  return used > 1e-9 ? used : 1;
}

/** Decides the first time there are numbers, when all of them are showing, and keeps to it. Otherwise zero would come and go as people filter. `isFar` says whether zero is too far away, or nothing when it can't tell yet. */
export function decider(zero: boolean | undefined, isFar: (now: Settled) => boolean | undefined) {
  let floats = zero === undefined ? undefined : !zero;
  return (now: Settled) => (floats ??= isFar(now)) ?? false;
}
/** Whether a scale, as its round numbers, leaves zero out. */
export const isOff = (ticks: number[]) => ticks[0]! > 0 || ticks.at(-1)! < 0;
/** Whether these numbers touch zero, or are on both sides of it. */
export const reachesZero = (values: Iterable<number>) => { const [low, high] = lowHigh(values); return low <= 0 && high >= 0; };
/** What a chart says when `off` of its scales leave zero out. `name` is for the one that does. */
export const sayOff = (off: number, all = 1, name = "") => !off ? "" : `${all === 1 ? "The scale doesn't" : off === all ? "The scales don't" : off > 1 ? "Some of the scales don't" : name ? `The scale for ${name} doesn't` : "One of the scales doesn't"} start at zero.`;
/** What Info says, with the reason it matters. */
export const whyOff = (said: string) => said && `${said.slice(0, -1)}, so changes look larger than they would if ${said.includes("don't") ? "they" : "it"} did.`;
