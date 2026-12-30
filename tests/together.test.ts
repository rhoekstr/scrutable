// What a density field says about its outline: how much is inside, and which way the two numbers go together.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Axis } from "../src/data/shape.ts";
import { insideOf, trendIn } from "../src/data/together.ts";
import { random } from "./made-up.ts";

const next = random(41), bell = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
const axis = (to: number, steps = 80, isLog = false): Axis => ({ edges: [isLog ? 1 : 0, to], parts: [steps], isLog, isCut: [false, false] });
const x = axis(40), y = axis(80_000), many = 80;
/** Puts points in cells, and leaves out what's off the scale. */
function cellsOf(points: [number, number][]) {
  const cells = new Float64Array(many * many);
  for (const [a, b] of points) { const at = [a / 40, b / 80_000].map(v => Math.floor(v * many)) as [number, number]; if (at.every(v => v >= 0 && v < many)) cells[at[0] * many + at[1]]!++; }
  return cells;
}

test("what's inside an outline is counted, holes and half cells included", () => {
  const cells = new Float64Array(100).fill(1), square = (from: number, to: number): [number, number][] => [[from, from], [to, from], [to, to], [from, to]];
  assert.ok(Math.abs(insideOf(cells, 10, 10, [square(2, 6)]) - 16) < 1e-9);
  assert.ok(Math.abs(insideOf(cells, 10, 10, [square(2.5, 6)]) - 12.25) < 1e-9);
  assert.ok(Math.abs(insideOf(cells, 10, 10, [square(1, 9), square(3, 5)]) - 60) < 1e-9);
  assert.equal(insideOf(cells, 10, 10, []), 0);
  // Against every point on its own, inside a circle.
  const points = Array.from({ length: 20_000 }, (): [number, number] => [20 + bell() * 6, 40_000 + bell() * 9000]);
  const circle = Array.from({ length: 60 }, (_, i): [number, number] => [40 + 14 * Math.cos(i / 60 * 2 * Math.PI), 40 + 14 * Math.sin(i / 60 * 2 * Math.PI)]);
  const real = points.filter(([a, b]) => Math.hypot(a / 40 * many - 40, b / 80_000 * many - 40) < 14).length;
  assert.ok(Math.abs(insideOf(cellsOf(points), many, many, [circle]) / real - 1) < 0.01);
});

test("a slope is close to the real one, and a few far points don't pull it", () => {
  for (const slope of [1200, 500, -800]) for (let t = 0; t < 10; t++) {
    const points = Array.from({ length: 1500 }, (_, i): [number, number] => { const a = 20 + bell() * 6; return i < 20 ? [38, slope > 0 ? 500 : 79_000] : [a, 40_000 + slope * (a - 20) + bell() * 4000]; });
    const found = trendIn(cellsOf(points), many, many, x, y);
    assert.ok(found.kind === "steady" && Math.abs(found.slope! / slope - 1) < 0.2, `${slope}: ${JSON.stringify(found)}`);
  }
});

test("without one slope, it says why", () => {
  const kinds = (make: () => [number, number], length = 1500) => Array.from({ length: 40 }, () => trendIn(cellsOf(Array.from({ length }, make)), many, many, x, y).kind);
  assert.ok(kinds(() => [20 + bell() * 6, 40_000 + bell() * 9000]).filter(k => k !== "none").length <= 2, "a round crowd has no trend");
  assert.ok(kinds(() => { const a = 40 * next(); return [a, 10_000 + (a - 20) ** 2 * 120 + bell() * 3000]; }).every(k => k === "curved"), "down and then up");
  assert.ok(kinds(() => { const a = 40 * next(); return [a, 20_000 + Math.min(a, 15) * 2500 + bell() * 3000]; }).every(k => k === "curved"), "up and then level");
  assert.ok(kinds(() => { const a = 20 + bell() * 6; return [a, 20_000 + a * 900 + bell() * 6000]; }).filter(k => k !== "steady").length <= 2, "a straight one isn't a curve");
  assert.ok(kinds(() => [20 + bell() * 6, 40_000 + bell() * 9000], 6).every(k => k === "few"));
});

test("on a logarithmic scale, only the way it goes is said", () => {
  const found = trendIn(cellsOf(Array.from({ length: 1500 }, () => { const a = 20 + bell() * 6; return [a, a * 2000 + bell() * 3000]; })), many, many, axis(40, 80, true), y);
  assert.ok(found.kind === "steady" && found.isUp && found.slope === undefined);
});
