// Whether a scale includes zero.
import { test } from "node:test";
import assert from "node:assert/strict";
import { format } from "../src/data/format.ts";
import { axisFor } from "../src/data/shape.ts";
import { scale } from "../src/draw/trend.ts";
import type { Settled, ViewSpec } from "../src/draw/view.ts";
import { decider, usedOf } from "../src/draw/zero.ts";

const whole = format(",.0f");

test("how much of a scale with zero some numbers use", () => {
  assert.equal(usedOf([75, 100]), 0.25); assert.equal(usedOf([-100, -75]), 0.25);
  assert.deepEqual([usedOf([0, 5]), usedOf([-1, 99])], [1, 1], "they reach zero already");
  assert.deepEqual([usedOf([7, NaN, 7]), usedOf([0.1 + 0.2, 0.3])], [1, 1], "nothing changes, so there's nothing to see better");
  assert.deepEqual([usedOf([]), usedOf([NaN])], [NaN, NaN]);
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
  assert.ok(of([2, 90], false).includes(0), "a round step can still land on zero");
  assert.deepEqual([of([NaN], false), of([], false)], [[0, 1], [0, 1]]);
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
