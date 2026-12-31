// Whether a scale includes zero.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitted, format } from "../src/data/format.ts";
import { axisFor } from "../src/data/shape.ts";
import { inStep, scale } from "../src/draw/trend.ts";
import type { Settled, ViewSpec } from "../src/draw/view.ts";
import { decider, reachesZero, sayOff, usedOf } from "../src/draw/zero.ts";

const whole = format(",.0f");

test("how much of a scale with zero some numbers use", () => {
  assert.equal(usedOf([75, 100]), 0.25); assert.equal(usedOf([-100, -75]), 0.25);
  assert.deepEqual([usedOf([0, 5]), usedOf([-1, 99])], [1, 1], "they reach zero already");
  assert.deepEqual([usedOf([7, NaN, 7]), usedOf([0.1 + 0.2, 0.3])], [1, 1], "nothing changes, so there's nothing to see better");
  assert.deepEqual([usedOf([]), usedOf([NaN])], [NaN, NaN]);
});

test("a number that never changes doesn't reach zero, unless it is zero", () => {
  assert.deepEqual([[7, 7], [-7], [], [NaN]].map(reachesZero), [false, false, false, false]);
  assert.deepEqual([[0, 0], [-1, 1], [0, 5], [-5, 0]].map(reachesZero), [true, true, true, true]);
});

test("the words say how many scales leave zero out", () => {
  assert.deepEqual([sayOff(0, 2), sayOff(1), sayOff(2, 2), sayOff(1, 2), sayOff(2, 3)], ["", "The scale doesn't start at zero.", "The scales don't start at zero.", "One of the scales doesn't start at zero.", "Some of the scales don't start at zero."]);
});

test("two scales get longer toward zero, and never past it", () => {
  const long = [100, 101, 102, 103, 104, 105];
  assert.deepEqual(inStep([long, [2, 4, 6]])[1], [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(inStep([long, [-6, -4, -2]])[1], [-10, -8, -6, -4, -2, 0]);
});

test("a short format keeps a difference that has to show", () => {
  const short = (difference?: number) => fitted(whole, [158_100_000, 158_400_000], undefined, difference).short(158_100_000);
  assert.deepEqual([short(), short(75_000), short(300_000), short(5_000_000)], ["158M", "158.10M", "158.1M", "158M"]);
});

test("the choice is made once, when there's something to choose from", () => {
  const now = {} as Settled; let far: boolean | undefined;
  const floats = decider(undefined, () => far);
  assert.equal(floats(now), false); far = true; assert.equal(floats(now), true); far = false; assert.equal(floats(now), true);
  assert.deepEqual([decider(true, () => true)(now), decider(false, () => false)(now)], [false, true], "an app's own choice wins");
});

test("a scale without zero has round ends near its numbers", () => {
  const of = (all: number[], hasZero?: boolean) => scale(Float64Array.from(all), whole, hasZero);
  assert.deepEqual(of([101, 118], false), [100, 105, 110, 115, 120]);
  assert.deepEqual(of([-118, -101], false), [-120, -115, -110, -105, -100]);
  assert.equal(of([101, 118])[0], 0);
  assert.deepEqual([of([7, 7], false), of([7.4], false), of([-0.4], false)], [[6, 7, 8], [7, 8], [-1, 0]], "one number gets round ends too");
  assert.ok(of([2, 90], false).includes(0), "a round step can still land on zero");
  assert.deepEqual([of([NaN], false), of([], false)], [[0, 1], [0, 1]]);
  for (const n of [1e20, -1e290]) { const [low, middle, high] = of([n, n], false); assert.ok(low! < n && middle === n && high! > n, `there's room around ${n}`); }
});

test("a distribution reaches zero when it's asked to, and isn't logarithmic then", () => {
  const ends = (all: number[], zero?: boolean) => { const { edges, isLog } = axisFor(all, whole, zero ? { zero } : {}); return [edges[0], edges.at(-1), isLog]; }, ages = Array.from({ length: 61 }, (_, i) => 40 + i / 2);
  assert.deepEqual([ends(ages), ends(ages, true)], [[40, 70, false], [0, 70, false]]);
  assert.deepEqual(ends(ages.map(a => -a), true), [-70, 0, false]);
  const wide = Array.from({ length: 500 }, (_, i) => Math.exp(i / 50));
  assert.equal(ends(wide)[2], true); assert.deepEqual([ends(wide, true)[0], ends(wide, true)[2]], [0, false]);
});

// TypeScript checks these. The messages for them are tested in the browser.
export const FINE: ViewSpec[] = [{ kind: "trend", title: "T", value: "n", zero: false }, { kind: "dual", title: "T", values: ["n", "m"], zero: true }, { kind: "change", title: "T", value: "n", by: "a", zero: true }, { kind: "multiples", title: "T", by: "a", chart: { kind: "trend", value: "n", zero: false } }];
// @ts-expect-error Bars always start at zero.
export const BARS: ViewSpec = { kind: "bars", title: "T", value: "n", by: "a", zero: false };
