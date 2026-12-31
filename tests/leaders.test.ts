// Which category is the largest in each place, against a slow version of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, STATUS, type Answer } from "../src/data/answer.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { format } from "../src/data/format.ts";
import type { Places } from "../src/data/places.ts";
import { WHOLE } from "../src/draw/distribution.ts";
import { leaderOf, leadersOf, LED, onlyLed, sayLeaders, winsIn } from "../src/draw/leaders.ts";
import type { Settled, ViewSpec } from "../src/draw/view.ts";
import { random } from "./made-up.ts";

type Row = [place: string, kind: string, n: number | null];
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, place: { type: "category", label: "Place" }, kind: { type: "category", label: "Kind" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "sum" } } };
const ask = (rows: Row[], below?: number): Answer => new Answers(table({ ...spec, ...(below && { hide: { below, count: "n" } }) }, { month: rows.map(() => "2026-12"), place: rows.map(r => r[0]), kind: rows.map(r => r[1]), n: rows.map(r => r[2]) }), [{ value: "n", by: "place", across: "kind", grid: {} }], []).all()[0]!;
const read = (answer: Answer) => Object.fromEntries(answer.items.map((item, k) => { const leader = leaderOf({ answer, isRate: false }, k); return [(item as { name: string }).name, leader.why ?? leader.name]; }));

test("the largest category is the one a slow version finds", () => {
  const next = random(91), rows: Row[] = Array.from({ length: 600 }, () => [`P${Math.floor(next() * 20)}`, "abcd"[Math.floor(next() * 4)]!, Math.floor(next() * 30) - 5]), found = read(ask(rows));
  for (const place of Object.keys(found)) {
    const sums = [..."abcd"].flatMap(kind => { const own = rows.filter(r => r[0] === place && r[1] === kind); return own.length ? [{ kind, sum: own.reduce((sum, r) => sum + r[2]!, 0) }] : []; }), most = Math.max(...sums.map(s => s.sum)), first = sums.filter(s => s.sum === most);
    assert.equal(found[place], first.length > 1 ? "tied" : first[0]!.kind);
  }
});

test("a tie, a place with no numbers, and all numbers below zero", () => {
  assert.deepEqual(read(ask([["A", "x", 5], ["A", "y", 5], ["A", "z", 1], ["B", "x", null], ["C", "x", -3], ["C", "y", -9], ["D", "z", 0]])), { A: "tied", B: "empty", C: "x", D: "z" });
});

test("a hidden category only leaves out the largest when it could be the largest", () => {
  // In B, x is 9 and the hidden ones add up to 5, so neither of them can be more. In C, they add up to 8, and x is only 6.
  const answer = ask([["A", "x", 90], ["A", "y", 80], ["A", "z", 70], ["B", "x", 9], ["B", "y", 2], ["B", "z", 3], ["C", "x", 6], ["C", "y", 4], ["C", "z", 4]], 5), found = read(answer), { columns, status, values } = answer.grid!;
  assert.equal(found.A, "x");
  answer.items.forEach((item, k) => {
    const cells = columns.map((_, a) => k * columns.length + a), hidden = cells.filter(at => status[at] === STATUS.hidden), shown = cells.filter(at => status[at] === STATUS.known).map(at => values[at]!);
    if (!hidden.length) return;
    const left = answer.values[k]! - shown.reduce((a, b) => a + b, 0), name = (item as { name: string }).name;
    assert.equal(found[name] === "gone", !(left < Math.max(...shown)), name);
  });
  assert.equal(found.B, "x"); assert.equal(found.C, "gone");
});

test("with a number below zero anywhere, what's hidden can't be ruled out", () => {
  const rows: Row[] = [["A", "x", 90], ["A", "y", 80], ["A", "z", 70], ["B", "x", 9], ["B", "y", 2], ["B", "z", 3]];
  assert.equal(read(ask(rows, 5)).B, "x"); assert.equal(read(ask([...rows, ["C", "x", -40], ["C", "y", 60], ["C", "z", 50]], 5)).B, "gone");
});

test("the share is of the place's total, and only where that has a meaning", () => {
  const share = (answer: Answer, isRate = false) => leadersOf({ answer, isRate }).map(l => l.why ?? l.share);
  assert.deepEqual(share(ask([["A", "x", 60], ["A", "y", 40]])), [0.6]); assert.deepEqual(share(ask([["A", "x", 60], ["A", "y", 40]]), true), [undefined]);
  assert.deepEqual(share(ask([["A", "x", 60], ["A", "y", -40]])), [undefined]); assert.deepEqual(share(ask([["A", "x", 0]])), [undefined]);
});

test("the summary counts places, and says when there are ties", () => {
  const answer = ask([["A", "x", 5], ["A", "y", 1], ["B", "x", 5], ["C", "y", 5], ["D", "x", 2], ["D", "y", 2]]), now = { answer, isRate: false, splits: [{ kept: new Set() }, { kept: new Set() }] } as unknown as Settled;
  assert.deepEqual(winsIn(leadersOf(now)), [["x", 2], ["y", 1]]);
  assert.equal(sayLeaders(now), "Largest in the most places: x, in 2 of 4. Then y, in 1. Tied in 1.");
  // With one chosen, only its places are left, and its share is still of everything there.
  const only = onlyLed(now, new Set(["x"])), chosen = { ...now, answer: only, splits: [{ kept: new Set() }, { kept: new Set(["x"]) }] } as unknown as Settled;
  assert.deepEqual(only.items.map(i => (i as { name: string }).name), ["A", "B"]); assert.equal(leaderOf(chosen, 0).share, 5 / 6);
  assert.equal(sayLeaders(chosen), "Largest in 2 places: x.");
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

test("a map of categories says nothing about hidden numbers that its totals and shown numbers don't", () => {
  const next = random(17), pick = (n: number) => Math.floor(next() * n), number = { type: "number", format: ",.0f", across: "sum", overTime: "sum" } as const;
  const hiding: TableSpec = { ...spec, hide: { below: 5, count: "people" }, columns: { ...spec.columns, n: { ...number, label: "Trees" }, people: { ...number, label: "People" } } };
  type Cell = { month: string; place: string; kind: string; n: number; people: number };
  const read = (rows: Cell[]) => {
    const answers = new Answers(table(hiding, Object.fromEntries((["month", "place", "kind", "n", "people"] as const).map(name => [name, rows.map(r => r[name])]))), [{ value: "n", by: "place", across: "kind", grid: {} }], []);
    answers.all();
    const answer = answers.filter({ kind: "dates", from: "2026-12", to: "2026-12" })[0]!, now = { answer, isRate: false, format: format(",.0f"), label: "Trees", splits: [{ label: "Place", kept: new Set() }, { label: "Kind", kept: new Set() }] } as unknown as Settled;
    return { answer, said: [LED.rows(now, true), LED.rows(now, false), answer.items.map((_, k) => LED.read(now, { d: WHOLE, k, shape: [] })), sayLeaders(now)], found: answer.items.map((_, k) => leaderOf(now, k)) };
  };
  let led = 0, moved = 0;
  for (let t = 0; t < 1500; t++) {
    // In half of them, some number in another month is below zero. Then nothing hidden can be ruled out, whichever dates show.
    const isSigned = t % 2 > 0, rows = Array.from({ length: 12 }, (_, i): Cell => ({ month: "2026-12", place: `P${Math.floor(i / 4)}`, kind: "abcd"[i % 4]!, n: pick(12), people: next() < 0.25 ? 1 + pick(4) : 5 + pick(20) }));
    const all = [...rows, { ...rows[0]!, month: "2026-11", n: isSigned ? -1 : 1 }], was = read(all), wide = was.answer.grid!.columns.length;
    const other = all.map(r => ({ ...r }));
    was.answer.items.forEach((item, k) => {
      const { name } = item as { name: string }, own = other.filter(r => r.month === "2026-12" && r.place === name), leader = was.found[k]!, most = Math.max(...own.map(r => r.n)), first = own.filter(r => r.n === most), gone = own.filter((_, a) => was.answer.grid!.status[k * wide + a] === STATUS.hidden);
      if (!leader.why) assert.deepEqual(first.map(r => r.kind), [leader.name]); else if (leader.why === "tied") assert.ok(first.length > 1);
      if (!gone.length) return;
      if (!leader.why) led++;
      // The same total, split another way between the hidden ones.
      const by = isSigned ? 1 + pick(20) : pick(gone[1]!.n + 1);
      gone[0]!.n += by; gone[1]!.n -= by; if (by) moved++;
    });
    assert.deepEqual(read(other).said, was.said, JSON.stringify(rows));
  }
  assert.ok(led > 100 && moved > 1000, `${led} and ${moved}`);
});

test("noise from adding up decimals doesn't make a leader", () => {
  assert.deepEqual(read(ask([["A", "x", 0.1], ["A", "x", 0.2], ["A", "y", 0.3]])), { A: "tied" });
  // The hidden ones add up to 0.9, the same as z.
  const [m, below] = [[0.1, 0.9, 0.9, 0], 5], number = { type: "number", format: ".1f", across: "sum", overTime: "sum" } as const;
  const answer = new Answers(table({ ...spec, hide: { below, count: "people" }, columns: { ...spec.columns, n: { ...number, label: "Acres" }, people: { ...number, label: "People" } } }, { month: m.map(() => "2026-12"), place: m.map(() => "B"), kind: ["w", "x", "z", "y"], n: m, people: [21, 5, 23, 1] }), [{ value: "n", by: "place", across: "kind", grid: {} }], []).all()[0]!;
  assert.equal(answer.grid!.status.filter(s => s === STATUS.hidden).length, 2); assert.deepEqual(read(answer), { B: "gone" });
});

test("a rate that shades dots doesn't give away the other number in it", () => {
  // Someone who knows how large a dot is and its rate knows both numbers. S has no size, and only a total beside the others would give its hours away.
  const number = { type: "number", format: ",.0f", across: "sum", overTime: "sum" } as const, hiding: TableSpec = { ...spec, hide: { below: 5, count: "people" }, columns: { ...spec.columns, n: { ...number, label: "Visits" }, hours: { ...number, label: "Hours" }, people: { ...number, label: "People" } }, rates: { r: { label: "Hours for each", format: ".1f", divide: ["hours", "n"] } } };
  const [plain] = new Answers(table(hiding, { month: Array(3).fill("2026-12"), place: ["S", "T", "U"], kind: Array(3).fill("x"), n: [null, 20, 30], hours: [7, 40, 90], people: [2, 10, 20] }), [{ value: "n", by: "place", also: [{ value: "r" }] }], []).all() as [Answer];
  const gone = plain.items.flatMap((item, k) => plain.status[k] === STATUS.hidden ? [(item as { name: string }).name] : []);
  assert.deepEqual(gone.sort(), ["S", "T"]); assert.deepEqual(plain.also[0]!.status, plain.status);
});
