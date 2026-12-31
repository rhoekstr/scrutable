// Which category is the largest in each place, against a slow version of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, STATUS, type Answer } from "../src/data/answer.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { leaderOf, sayLeaders, winsIn } from "../src/draw/leaders.ts";
import type { Settled, ViewSpec } from "../src/draw/view.ts";
import type { Places } from "../src/data/places.ts";
import { random } from "./made-up.ts";

type Row = [place: string, kind: string, n: number | null];
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, place: { type: "category", label: "Place" }, kind: { type: "category", label: "Kind" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "sum" } } };
const ask = (rows: Row[], below?: number): Answer => new Answers(table({ ...spec, ...(below && { hide: { below, count: "n" } }) }, { month: rows.map(() => "2026-12"), place: rows.map(r => r[0]), kind: rows.map(r => r[1]), n: rows.map(r => r[2]) }), [{ value: "n", by: "place", across: "kind", grid: {} }], []).all()[0]!;
const read = (answer: Answer) => Object.fromEntries(answer.items.map((item, k) => { const leader = leaderOf({ answer, isRate: false }, k); return [(item as { name: string }).name, "name" in leader ? leader.name : leader.why]; }));

test("the largest category is the one a slow version finds", () => {
  const next = random(91), rows: Row[] = Array.from({ length: 600 }, () => [`P${Math.floor(next() * 20)}`, "abcd"[Math.floor(next() * 4)]!, Math.floor(next() * 30) - 5]), found = read(ask(rows));
  for (const place of Object.keys(found)) {
    const sums = [..."abcd"].flatMap(kind => { const own = rows.filter(r => r[0] === place && r[1] === kind); return own.length ? [{ kind, sum: own.reduce((sum, r) => sum + r[2]!, 0) }] : []; }), most = Math.max(...sums.map(s => s.sum)), first = sums.filter(s => s.sum === most);
    assert.equal(found[place], first.length > 1 ? "tied" : first[0]!.kind);
  }
});

test("a tie, a place with no numbers, and all numbers below zero", () => {
  assert.deepEqual(read(ask([["A", "x", 5], ["A", "y", 5], ["A", "z", 1], ["B", "x", null], ["C", "x", -3], ["C", "y", -9], ["D", "z", 0]])), { A: "tied", B: "none", C: "x", D: "z" });
});

test("a hidden category only leaves out the largest when it could be the largest", () => {
  // In B, x is 9 and the hidden ones add up to 5, so neither of them can be more. In C, they add up to 8, and x is only 6.
  const answer = ask([["A", "x", 90], ["A", "y", 80], ["A", "z", 70], ["B", "x", 9], ["B", "y", 2], ["B", "z", 3], ["C", "x", 6], ["C", "y", 4], ["C", "z", 4]], 5), found = read(answer), { columns, status, values } = answer.grid!;
  assert.equal(found.A, "x");
  answer.items.forEach((item, k) => {
    const cells = columns.map((_, a) => k * columns.length + a), hidden = cells.filter(at => status[at] === STATUS.hidden), shown = cells.filter(at => status[at] === STATUS.known).map(at => values[at]!);
    if (!hidden.length) return;
    const left = answer.values[k]! - shown.reduce((a, b) => a + b, 0), name = (item as { name: string }).name;
    assert.equal(found[name] === "hidden", !(left < Math.max(...shown)), name);
  });
  assert.equal(found.B, "x"); assert.equal(found.C, "hidden");
});

test("with a number below zero anywhere, what's hidden can't be ruled out", () => {
  const rows: Row[] = [["A", "x", 90], ["A", "y", 80], ["A", "z", 70], ["B", "x", 9], ["B", "y", 2], ["B", "z", 3]];
  assert.equal(read(ask(rows, 5)).B, "x"); assert.equal(read(ask([...rows, ["C", "x", -40], ["C", "y", 60], ["C", "z", 50]], 5)).B, "hidden");
});

test("the share is of the place's total, and only where that has a meaning", () => {
  const share = (answer: Answer, isRate = false) => answer.items.map((_, k) => { const leader = leaderOf({ answer, isRate }, k); return "name" in leader ? leader.share : leader.why; });
  assert.deepEqual(share(ask([["A", "x", 60], ["A", "y", 40]])), [0.6]); assert.deepEqual(share(ask([["A", "x", 60], ["A", "y", 40]]), true), [undefined]);
  assert.deepEqual(share(ask([["A", "x", 60], ["A", "y", -40]])), [undefined]); assert.deepEqual(share(ask([["A", "x", 0]])), [undefined]);
});

test("the summary counts places, and says when there are ties", () => {
  const answer = ask([["A", "x", 5], ["A", "y", 1], ["B", "x", 5], ["C", "y", 5], ["D", "x", 2], ["D", "y", 2]]), now = { answer, isRate: false } as Settled;
  assert.deepEqual(winsIn(now), [["x", 2], ["y", 1]]);
  assert.equal(sayLeaders(now), "Largest in the most places: x, in 2 of 4. Then y, in 1. Tied in 1.");
});

// TypeScript checks these. The messages for them are tested in the browser.
const MAP = { kind: "map", title: "M", value: "n", by: "place", places: {} as Places } as const, at = { latitude: "lat", longitude: "lon" };
export const FINE: ViewSpec[] = [MAP, { ...MAP, scale: { from: 0 } }, { ...MAP, across: "kind" }, { ...MAP, at, shade: "share", scale: { from: 0 } }];
// @ts-expect-error Dots can't be colored by category.
export const MIXED: ViewSpec = { ...MAP, at, across: "kind" };
// @ts-expect-error Only dots have a second number.
export const FILLED: ViewSpec = { ...MAP, shade: "share" };
// @ts-expect-error The colors of categories have no scale.
export const SCALED: ViewSpec = { ...MAP, across: "kind", scale: { from: 0 } };
