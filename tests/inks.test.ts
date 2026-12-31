// One name, one look: which names get which colors, marks and patterns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Inks } from "../src/draw/inks.ts";
import { random } from "./made-up.ts";
import { contrast, distance, readHex } from "../src/look/color.ts";
import { makeTheme, SHAPE } from "../src/look/theme.ts";

const look = (inks: Inks, name: string) => inks.of({ name }).color;

test("a name keeps its look while others come and go, and gets it back", () => {
  const inks = new Inks();
  inks.update([["A", "B", "C"]]);
  assert.deepEqual(["A", "B", "C", "D"].map(n => look(inks, n)), ["series-1", "series-2", "series-3", "others"]);
  inks.update([["C", "D"]]);
  assert.deepEqual([look(inks, "C"), look(inks, "D")], ["series-3", "series-4"], "a new name leaves A's color for A");
  inks.update([["A", "D"]]);
  assert.deepEqual([look(inks, "A"), look(inks, "D")], ["series-1", "series-4"]);
  inks.update([["C", "B"]]);
  assert.equal(look(inks, "B"), "series-2");
  assert.equal(inks.of({ others: 4 }).color, "others");
});

test("after a filter lets go, every name has its own color again, even if another had it for a while", () => {
  const inks = new Inks(), all = [..."ABCDE"], was = () => all.map(n => look(inks, n));
  inks.update([all]);
  const first = was();
  inks.update([["F"]]); const alone = look(inks, "F");
  inks.update([["A", "F"]]);
  assert.equal(look(inks, "F"), alone, "a chosen name keeps its color when another joins it"); assert.notEqual(look(inks, "A"), alone);
  inks.update([all]); assert.deepEqual(was(), first);
});

test("names in one chart never share a look, even when two charts show more names than there are looks", () => {
  const inks = new Inks(), charts = [["A", "B", "C", "D"], ["E", "F", "G", "A"]];
  inks.update(charts);
  for (const chart of charts) assert.equal(new Set(chart.map(n => inks.of({ name: n }).inside)).size, chart.length);
  const all = [..."ABCDEFG"].map(name => inks.of({ name }));
  assert.equal(new Set(all.map(i => i.color + i.inside)).size, 7, "a color that's used again has another pattern");
  assert.deepEqual(all.map(i => !!i.isReused), [false, false, false, false, false, true, true]);
});

test("a sixth name in one chart has a color and pattern together that no other has", () => {
  const inks = new Inks(), names = [..."ABCDEF"];
  inks.update([names]);
  const all = names.map(name => inks.of({ name }));
  assert.equal(new Set(all.map(i => i.color + i.texture)).size, 6);
  assert.deepEqual(all.map(i => !!i.isReused), [false, false, false, false, false, true]);
  inks.update([names.toReversed()]);
  assert.deepEqual(names.map(name => inks.of({ name })), all);
});

test("whatever the charts show, names beside each other differ, and names that stay don't change", () => {
  let seed = 3; const pick = (n: number) => (seed = Math.imul(seed, 48271) >>> 0) % n;
  const inks = new Inks(), letters = [..."ABCDEFGHIJKL"];
  let before: string[][] = [];
  for (let t = 0; t < 2000; t++) {
    const charts = Array.from({ length: 1 + pick(2) }, () => letters.toSorted(() => pick(3) - 1).slice(0, 1 + pick(5))), old = new Map(before.flat().map(name => [name, inks.of({ name })]));
    inks.update(charts);
    for (const chart of charts) assert.equal(new Set(chart.map(name => inks.of({ name }).inside)).size, chart.length, `${chart}`);
    if (charts.length === 1 && before.length === 1) for (const name of charts[0]!) if (old.has(name) && charts[0]!.every(n => old.has(n))) assert.deepEqual(inks.of({ name }), old.get(name));
    before = charts;
  }
});

test("where the same looks can't work in every chart, they still differ in each one", () => {
  const inks = new Inks(), charts = [[..."abcde"], [], [..."abcdf"], ["e", "f"]];
  for (const all of [charts, charts.toReversed()]) {
    inks.update(all);
    all.forEach((chart, i) => assert.equal(new Set(chart.map(name => inks.of({ name }, i).inside)).size, chart.length, `${chart}`));
  }
});

test("one color is enough when no chart tells names apart by color", () => {
  const inks = new Inks();
  inks.update([]);
  assert.equal(look(inks, "A"), "series-1");
  inks.own = { colors: { A: "own-0-0" }, near: [] };
  assert.deepEqual([look(inks, "A"), look(inks, "B")], ["own-0-0", "others"]);
  assert.equal(inks.of({ name: "A only", groups: ["A"] }).color, "own-0-0", "a group's color goes to its own piece");
});

test("an app's colors are adjusted until they're easy to see and tell apart, and it says so", () => {
  for (const mode of ["light", "dark"] as const) {
    const { colors, fixes, own } = makeTheme({ colors: { area: { North: "#b3261e", South: "#b5281f", East: "#ffe680", West: "#30323f", Same: "#b3261e" } } }, mode);
    const { North, South, East, West, Same } = own.area!.colors, all = [North, South, East, West].map(id => colors[id!]!);
    for (const color of all) assert.ok(contrast(readHex(color), readHex(colors.background!)) >= SHAPE && contrast(readHex(color), readHex(colors.track!)) >= SHAPE);
    all.forEach((a, i) => all.slice(i + 1).forEach(b => assert.ok(distance(a, b) >= 0.08, `${a} and ${b}`)));
    assert.equal(colors[Same!], colors[North!], "the same color twice is on purpose");
    assert.ok(fixes.some(f => /for "South" became .* to look different from "North"/.test(f.detail)));
  }
  assert.throws(() => makeTheme({ colors: { area: { North: "red" } } }, "light"), /isn't a color/);
});

test("names without a color of their own stay away from the ones an app chose", () => {
  const inks = new Inks();
  inks.own = makeTheme({ colors: { area: { South: "#4b3fa6" } } }, "light").own.area!; // The palette's first color.
  inks.update([["North", "South"]]);
  assert.equal(look(inks, "North"), "series-2");
  assert.equal(look(inks, "South"), "own-0-0");
});

test("a name that gets another look in one chart never looks like another name there", () => {
  const next = random(17), names = Array.from({ length: 9 }, (_, i) => `N${i}`);
  for (let round = 0; round < 60; round++) {
    const inks = new Inks();
    for (let step = 0; step < 4; step++) {
      const lists = [0, 1, 2].map(i => names.filter(() => next() < 0.7).slice(...(i ? [0, 5] : [-5])));
      inks.update(lists);
      lists.forEach((all, i) => { const looks = all.map(name => inks.of({ name }, i)).map(({ color, texture }) => `${color} ${texture}`); assert.equal(new Set(looks).size, looks.length, `${JSON.stringify(lists)} ${i}: ${looks}`); });
    }
  }
});
