// The overlap donut's geometry: every piece's area matches its number, whatever the numbers are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { layOut, placeLabels, ringSize } from "../src/draw/overlap.ts";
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

test("labels never cover each other or a piece, leave the picture, or cut a number short", () => {
  const next = random(8), rem = 16, width = (text: string, size: number) => text.length * size * rem * 0.62, seen = { names: 0, left: 0 };
  for (let i = 0; i < 4000; i++) {
    const groups = i % 2 ? 2 : 3, all = 2 ** groups - 1, wide = 160 + next() * 500, high = 272;
    const names = [["Safety", "Training", "Wages"], ["Occupational Safety", "Workforce Training", "Wage Enforcement"]][i % 4 > 1 ? 1 : 0]!.slice(0, groups);
    const amounts = Array.from({ length: all + 1 }, (_, set) => !set || next() < 0.35 ? 0 : Math.ceil(10 ** (next() * 7)));
    if (!amounts.some(Boolean)) continue;
    const space = { wide, high, rem, width }, radius = ringSize(names, space);
    const layout = layOut(amounts, groups, radius), { hole, pieces } = layout;
    const amount = (set: number) => amounts[set]!.toLocaleString("en"), name = (set: number) => names[Math.log2(set)] ?? "";
    const labels = placeLabels(layout, { name, amount, gap: () => "none alone", color: () => "ink" }, radius, space);
    const boxes = labels.map(l => { const w = width(l.text, l.size), left = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - w : l.x - w / 2, h = l.size * rem / 2; return { ...l, left, right: left + w, top: l.y - h, bottom: l.y + h }; });
    const about = `${amounts.slice(1)} at ${wide.toFixed(0)}: ${labels.map(l => l.text)}`, whole = new Set(amounts.map((_, set) => amount(set)));
    labels.forEach((l, k) => { if (l.bold && l.color === "ink") assert.match(labels.slice(k + 1, k + 3).map(next => next.text).join(" "), /^([\d,]+ )?alone\b/, `a group's own piece never looks like the whole group. ${about}`); });
    for (const [k, a] of boxes.entries()) {
      assert.ok(a.left >= -wide / 2 - 0.01 && a.right <= wide / 2 + 0.01 && Math.abs(a.y) <= high / 2, `"${a.text}" leaves the picture. ${about}`);
      for (const b of boxes.slice(k + 1)) assert.ok(a.left >= b.right || b.left >= a.right || a.top >= b.bottom - 0.01 || b.top >= a.bottom - 0.01, `"${a.text}" covers "${b.text}". ${about}`);
      if (/^\d/.test(a.text)) assert.ok(whole.has(a.text.replace(" alone", "")), `${a.text} isn't a number from the data. ${about}`);
      if (!["ink", "soft"].includes(a.color)) continue;
      for (let x = a.left; x <= a.right; x += 4) for (const y of [a.top, a.y, a.bottom]) {
        const far = Math.hypot(x, y), turn = (angle: number) => (angle % (2 * Math.PI) + 4 * Math.PI) % (2 * Math.PI);
        assert.ok(far >= hole && !pieces.some(p => far < p.outer && turn(Math.atan2(y, x) - p.from) < p.to - p.from), `"${a.text}" covers a piece. ${about}`);
      }
    }
    // With plenty of room, only groups with a sliver or nothing of their own may lose their names. Their buttons still have them.
    const total = amounts.reduce((sum, v) => sum + v, 0);
    if (wide > 530) names.forEach((n, k) => { if (amounts[1 << k]! / total > 0.02) { seen.names++; if (!labels.some(l => l.text === n)) seen.left++; } });
  }
  assert.ok(seen.names > 500 && seen.left / seen.names < 0.005, `${seen.left} of ${seen.names} names were left out or shortened, with plenty of room`);
});
