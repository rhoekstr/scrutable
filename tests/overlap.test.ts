// The overlap donut's geometry: every piece's area matches its number, whatever the numbers are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { layOut } from "../src/draw/overlap.ts";
import { random } from "./made-up.ts";

const area = (from: number, to: number, outer: number, hole: number) => (to - from) / 2 * (outer ** 2 - hole ** 2);

test("every area matches its number, and nothing is outside the circle", () => {
  const next = random(3);
  for (let i = 0; i < 4000; i++) {
    const groups = i % 2 ? 2 : 3, all = 2 ** groups - 1;
    // About a third are zero, and the rest are of very different sizes.
    const amounts = Array.from({ length: all + 1 }, (_, set) => !set || next() < 0.35 ? 0 : 10 ** (next() * 5 - 1));
    const total = amounts.reduce((sum, v) => sum + v, 0);
    if (!total) continue;
    const { hole, pieces } = layOut(amounts, groups, 100), areas = new Map(pieces.map(p => [p.set, area(p.from, p.to, p.outer, hole)]));
    if (amounts[all]) areas.set(all, Math.PI * hole ** 2);
    const each = [...areas.values()].reduce((sum, a) => sum + a, 0) / total;
    amounts.forEach((v, set) => assert.ok(Math.abs((areas.get(set) ?? 0) - v * each) < 1e-6 * each * total, `${set} of ${amounts}`));
    assert.ok(Math.max(hole, ...pieces.map(p => p.outer)) <= 100 + 1e-9);
    const inOrder = pieces.toSorted((a, b) => a.from - b.from);
    inOrder.forEach((p, k) => assert.ok(!k || p.from >= inOrder[k - 1]!.to - 1e-9, "pieces don't cover each other"));
  }
});
