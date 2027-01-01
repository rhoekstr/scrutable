// From a list of actions to how long each item was in each phase, and numbers that count each item once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, MOST, STATUS, type Question } from "../src/data/answer.ts";
import { phasesFrom, type PhaseSpec } from "../src/data/phases.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { unitFor } from "../src/draw/bubbles.ts";
import { layOut, leftAndCame, waysOf } from "../src/draw/process.ts";
import { lower } from "../src/draw/words.ts";

/** A goes back to review once, B is still in review, C is finished, and D has only arrived. */
const ACTIONS = [
  ["A", "Intake", "2026-01-01"], ["B", "Intake", "2026-01-02"], ["A", "Review", "2026-01-03"], ["C", "Intake", "2026-01-03"], ["A", "Fixes", "2026-01-08"], ["A", "Review", "2026-01-10"], ["B", "Review", "2026-01-12"],
  ["A", "Closed", "2026-01-13"], ["C", "Review", "2026-01-04"], ["C", "Closed", "2026-01-24"], ["D", "Intake", "2026-01-30"],
];
const read = (rows = ACTIONS, more: Partial<PhaseSpec> = {}) => phasesFrom({ item: rows.map(r => r[0]!), phase: rows.map(r => r[1]!), time: rows.map(r => r[2]!) }, { asOf: "2026-01-31", done: ["Closed"], ...more });
const rowsOf = ({ data }: ReturnType<typeof phasesFrom>) => (data.item as string[]).map((item, i) => [item, (data.phase as string[])[i], (data.time as number[])[i], (data.here as number[])[i], (data.started as string[])[i]]);
const build = (questions: Question[], more: Partial<TableSpec> = {}, rows = ACTIONS) => { const { data, ...spec } = read(rows); return new Answers(table({ source: "Test", asOf: "2026-01-31", ...spec, ...more }, data), questions, ["phase"]); };
const each: Question = { value: "time", shape: { per: "item" } };
/** How many there are, and the lowest and highest places that have any. */
const total = (answer: ReturnType<Answers["all"]>[number]) => answer.values[0];

test("an item leaves a phase when it arrives in the next one, and times it came back are added up", () => {
  assert.deepEqual(rowsOf(read()), [
    ["A", "Intake", 2, 0, "2026-01-01"], ["A", "Review", 8, 0, "2026-01-01"], ["A", "Fixes", 2, 0, "2026-01-01"],
    ["B", "Intake", 10, 0, "2026-01-02"], ["B", "Review", NaN, 1, "2026-01-02"],
    ["C", "Intake", 1, 0, "2026-01-03"], ["C", "Review", 20, 0, "2026-01-03"], ["D", "Intake", NaN, 1, "2026-01-30"],
  ]);
  const hours = read([["A", "Intake", "2026-01-01T09:00"], ["A", "Review", "2026-01-01T17:30Z"], ["A", "Closed", "2026-01-02T00:30:00.5+02:00"]], { unit: "hours" });
  assert.deepEqual(rowsOf(hours).map(r => Math.round(Number(r[2]) * 1000) / 1000), [8.5, 5]); assert.equal(hours.columns.time!.label, "Hours");
  // Someone who went back to a phase and is still there has no time for it yet, whatever the first visit took.
  assert.deepEqual(rowsOf(read([["A", "Review", "2026-01-01"], ["A", "Fixes", "2026-01-05"], ["A", "Review", "2026-01-06"]])).map(r => [r[1], r[2], r[3]]), [["Review", NaN, 1], ["Fixes", 1, 0]]);
  const also = read(ACTIONS, { also: { office: { label: "Office", names: ACTIONS.map((_, i) => i < 4 ? "North" : "South") } } });
  assert.deepEqual([also.data.office, also.columns.office], [["North", "North", "North", "North", "North", "North", "North", "South"], { type: "category", label: "Office" }]);
});

test("mistakes in a list of actions say which action, and what to do", () => {
  assert.throws(() => read([["A", "Intake", "2026-02-01"]]), /after 2026-01-31/);
  assert.throws(() => read([["A", "Intake", "2026-02-31"]]), /Action 1 has the time "2026-02-31"/);
  assert.throws(() => read([["A", "Intake", "2026-01-01"], ["A", "Review", "2026-02-31"], ["B", "Intake", "2026-02-31"]]), /Action 2 has the time "2026-02-31"/);
  assert.throws(() => read([["A", "", "2026-01-01"]]), /Action 1 has no phase/);
  assert.throws(() => read([["A", "Closed", "2026-01-01"]]), /no phases to show/);
  assert.throws(() => read([]), /no actions/);
  assert.throws(() => read(ACTIONS, { also: { time: { label: "Time", names: ACTIONS.map(() => "") } } }), /names are taken/);
  assert.throws(() => read(ACTIONS, { also: { office: { label: "Office", names: ["North"] } } }), /must match/);
  assert.throws(() => read(ACTIONS, { dones: ["Closed"] } as never), /"dones", which isn't a setting\. Did you mean "done"\? It can have: asOf, done, /);
  assert.throws(() => read(ACTIONS, { done: "Closed" } as never), /Use a list, such as done: \["Closed"\]/);
  assert.throws(() => read(ACTIONS, { labels: { items: "Permit" } } as never), /"items", which isn't a setting\. Did you mean "item"\? It can have: item, phase/);
  assert.throws(() => read(ACTIONS, { also: { office: { label: "Office" } } } as never), /11 items and 0 of "office"/);
  assert.throws(() => phasesFrom({ item: ["A"], phase: ["Intake"] } as never, { asOf: "2026-01-31" }), /1 items and 0 of "time"/);
  assert.throws(() => read(ACTIONS, { unit: "weeks" } as never), /Use days or hours/);
});

test("a distribution with per adds up each item's own rows, so each one counts once, and follows the filters", () => {
  const answers = build([each, { value: "here", by: "phase", isCompared: true, order: ["Intake", "Review", "Fixes"], also: [{ value: "average" }] }]), [whole, map] = answers.all() as [ReturnType<Answers["all"]>[number], ReturnType<Answers["all"]>[number]];
  // A took 12 days and C took 21. B and D aren't done, so they have no total.
  assert.equal(total(whole), 2); assert.equal(whole.spread!.missing, 2);
  const { edges } = whole.spread!.axis;
  assert.ok(edges[0]! <= 12 && edges.at(-1)! >= 21 && edges[0]! > 5, String(edges));
  assert.deepEqual([map.items, [...map.values], [...map.also[0]!.values]], [[{ name: "Intake" }, { name: "Review" }, { name: "Fixes" }], [1, 1, 0], [13 / 3, 14, 2]]);
  const [review, still] = answers.filter({ kind: "keep", column: "phase", names: ["Review"] });
  assert.equal(total(review!), 2); assert.equal(review!.spread!.missing, 1);
  assert.ok(review!.spread!.axis.edges[0]! <= 8 && review!.spread!.axis.edges.at(-1)! >= 20);
  assert.deepEqual([...still!.values], [1, 1, 0], "every phase stays, to compare with");
  const [back] = answers.filter({ kind: "keep", column: "phase", names: [] });
  assert.deepEqual([total(back!), back!.spread!.axis], [2, whole.spread!.axis]);
});

test("totals match ones worked out by hand, with names, ranges of dates and random filters", () => {
  let seed = 5;
  const next = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296, many = 4000, item: string[] = [], phase: string[] = [], office: string[] = [], month: string[] = [], time: number[] = [];
  for (let i = 0; i < many; i++) { const own = Math.floor(next() * 700); item.push(`i${own}`); phase.push(`p${Math.floor(next() * 4)}`); office.push(`o${own % 3}`); month.push(`2026-0${1 + own % 6}`); time.push(next() < 0.02 ? NaN : Math.round(next() * 200) / 10); }
  const category = (label: string) => ({ type: "category", label }) as const, data = table({ source: "Test", asOf: "2026-06-30", date: "month", columns: { month: { type: "date", label: "Month" }, item: category("Item"), phase: category("Phase"), office: category("Office"), time: { type: "number", label: "Time", format: ",.1f", across: "sum", overTime: "sum" } } }, { month, item, phase, office, time });
  const answers = new Answers(data, [each, { value: "time", by: "office", shape: { per: "item" } }], ["phase"]);
  answers.all();
  for (const [names, from, to] of [[["p1"], "2026-01", "2026-06"], [["p0", "p3"], "2026-02", "2026-04"], [[], "2026-03", "2026-03"], [["p2"], "2026-01", "2026-05"]] as const) {
    const [one, split] = answers.filter({ kind: "keep", column: "phase", names: [...names] }, { kind: "dates", from, to }), sums = new Map<string, number>();
    item.forEach((name, i) => { if ((!names.length || names.includes(phase[i] as never)) && month[i]! >= from && month[i]! <= to) sums.set(name, (sums.get(name) ?? 0) + time[i]!); });
    const known = [...sums].filter(([, n]) => !Number.isNaN(n)), { spread } = one!, inside = spread!.steps.reduce((a, b) => a + b, 0) + spread!.below[0]! + spread!.above[0]!;
    assert.deepEqual([total(one!), inside, spread!.missing], [known.length, known.length, sums.size - known.length]);
    // The first half of them are under the middle step.
    const { edges, parts } = spread!.axis; let step = 0;
    parts.forEach((size, i) => { const there = spread!.steps.slice(step, step += size).reduce((a, b) => a + b, 0), last = i === parts.length - 1; assert.equal(there, known.filter(([, n]) => n >= edges[i]! && (last ? n <= edges[i + 1]! : n < edges[i + 1]!)).length); });
    const offices = split!.items.map(i => (i as { name: string }).name);
    offices.forEach((name, k) => assert.equal(split!.values[k], known.filter(([own]) => `o${Number(own.slice(1)) % 3}` === name).length));
  }
});

test("a scale stays linear or logarithmic after a filter, holds still from date to date, and reports what's past its ends", () => {
  const rows: string[][] = [];
  const buildAt = (asOf: string) => { const { data, ...spec } = read(rows, { asOf }); return new Answers(table({ source: "Test", asOf, ...spec }, data), [each], ["phase"]); };
  for (let i = 0; i < 300; i++) { const start = Date.UTC(2025, i % 10, 1 + i % 20), on = (days: number) => new Date(start + days * 864e5).toISOString().slice(0, 10), long = 10 + i % 21; rows.push([`x${i}`, "One", on(0)], [`x${i}`, "Two", on(1 + i % 3)], [`x${i}`, "Closed", on(i === 7 ? 390 : long)]); }
  const answers = buildAt("2026-12-31"), [whole] = answers.all();
  assert.equal(whole!.spread!.axis.isLog, false); assert.deepEqual([whole!.spread!.above, whole!.spread!.highest], [[1], [390]]);
  const [two] = answers.filter({ kind: "keep", column: "phase", names: ["Two"] });
  assert.equal(two!.spread!.axis.isLog, false);
  const [one] = answers.filter({ kind: "keep", column: "phase", names: ["One"] });
  assert.ok(one!.spread!.axis.edges.at(-1)! <= 10, "it's made again for the smaller numbers");
  const [day] = answers.filter({ kind: "moment", at: "2025-01-01" });
  assert.deepEqual(day!.spread!.axis, one!.spread!.axis);
});

test("with names and a scale of its own, each name has the ends of its totals past the scale, and units without rows are left out", () => {
  const rows = [["A", "2026-01-31"], ["B", "2026-01-03"], ["C", "2026-01-11"], ["D", "2026-01-21"], ["E", "2026-01-02"]].flatMap(([item, end]) => [[item!, "One", "2026-01-01"], [item!, "Closed", end!]]);
  const { data, ...spec } = read(rows, { also: { office: { label: "Office", names: rows.map(r => "ABE".includes(r[0]!) ? "North" : "South") } } });
  // A took 30 days, B 2, C 10, D 20 and E 1.
  const answers = new Answers(table({ source: "Test", asOf: "2026-01-31", ...spec }, data), [{ value: "time", by: "office", shape: { per: "item", scale: { from: 5, to: 15 } } }], ["office"]), ends = ({ spread }: ReturnType<Answers["all"]>[number]) => [spread!.below, spread!.above, spread!.lowest, spread!.highest];
  const [all] = answers.all();
  assert.deepEqual(all!.items, [{ name: "North" }, { name: "South" }]);
  assert.deepEqual(ends(all!), [[2, 0], [1, 1], [1, Infinity], [30, 20]]);
  const [south] = answers.filter({ kind: "keep", column: "office", names: ["South"] });
  assert.deepEqual([south!.items, ends(south!), south!.spread!.missing], [[{ name: "South" }], [[0], [1], [Infinity], [20]], 0]);
});

test("small counts are hidden by how many items are behind them, and a mistake is refused", () => {
  const answers = build([each], { hide: { below: 3 } });
  assert.equal(answers.all()[0]!.status[0], STATUS.hidden);
  assert.throws(() => build([{ value: "average", shape: { per: "item" } }]), /is a rate/);
  assert.throws(() => build([{ value: "time", shape: { per: "time" } }]), /isn't a category/);
  assert.throws(() => build([{ value: "time", by: "item", shape: { per: "item" } }]), /two different columns/);
  assert.throws(() => build([each], { hide: { below: 3, count: "here" } }), /Leave out count/);
});

/** Items with a phase, an office and a time, with small counts hidden. */
const hiding = (rows: [item: string, phase: string, office: string, time: number][], questions: Question[]) => {
  const category = (label: string) => ({ type: "category", label }) as const;
  return new Answers(table({ source: "Test", asOf: "2026-06-30", date: "month", hide: { below: 5 }, columns: { month: { type: "date", label: "Month" }, item: category("Item"), phase: category("Phase"), office: category("Office"), time: { type: "number", label: "Time", format: ",.0f", across: "sum", overTime: "sum" } } },
    { month: rows.map(() => "2026-01"), item: rows.map(r => r[0]), phase: rows.map(r => r[1]), office: rows.map(r => r[2]), time: rows.map(r => r[3]) }), questions, ["phase", "office"]);
};

test("a scale's ends don't say where a hidden name's items are", () => {
  const rows = [...Array.from({ length: 60 }, (_, i): [string, string, string, number] => [`a${i}`, "One", i % 2 ? "North" : "West", 10 + i % 10]), ...[31, 32, 33].map((n): [string, string, string, number] => [`s${n}`, "One", "South", n])];
  const [split] = hiding(rows, [{ ...each, by: "office" }]).all();
  assert.ok(split!.status.includes(STATUS.hidden)); assert.ok(split!.spread!.axis.edges.at(-1)! <= 20, String(split!.spread!.axis.edges)); assert.deepEqual(split!.spread!.isOpen, [false, false]);
  const answers = hiding(rows, [each]), [whole] = answers.all(), [south] = answers.filter({ kind: "keep", column: "office", names: ["South"] });
  assert.equal(south!.status[0], STATUS.hidden); assert.deepEqual(south!.spread!.axis, whole!.spread!.axis, "it keeps the scale it had");
  // "Others" has two names with too few, and their items are past the end.
  const some = [...rows.slice(0, 60), ...["A", "B"].flatMap(office => [31, 32, 33].map((n): [string, string, string, number] => [office + n, "One", office, n]))], [most] = hiding(some, [{ ...each, by: "office", most: 3 }]).all();
  assert.deepEqual([most!.values.at(-1), most!.spread!.isOpen], [6, [false, true]]);
});

test("with small counts hidden, two distributions with per each join their own ranges", () => {
  const rows = Array.from({ length: 100 }, (_, i) => [["One", 1 + i % 7], ["Two", 30 + i % 23], ["Three", 3 + i % 3]].map(([phase, time]) => [`i${i}`, phase, "North", time] as [string, string, string, number])).flat(), split = { ...each, by: "phase" };
  const [whole, phases] = hiding(rows, [each, split]).all();
  assert.deepEqual([whole, phases], [hiding(rows, [each]).all()[0], hiding(rows, [split]).all()[0]]);
  assert.equal(whole!.spread!.starts.at(-1), whole!.spread!.axis.parts.reduce((a, b) => a + b, 0));
});

test("nobody can filter by what's only added up, and a mistake doesn't list its names", () => {
  assert.throws(() => build([each]).filter({ kind: "keep", column: "item", names: ["Z"] }), (error: Error) => /can't be filtered/.test(error.message) && !/\bA\b/.test(error.message));
});

/** Rows of an item, a phase, an office and a number, with a total for each item. */
const sumsOf = (rows: [string, string, string, number][], more: Partial<TableSpec> = {}, questions = [{ ...each }], across: "sum" | "none" = "sum") => {
  const category = (label: string) => ({ type: "category", label }) as const;
  return new Answers(table({ source: "Test", asOf: "2026-06-30", date: "day", columns: { day: { type: "date", label: "Day" }, item: category("Item"), phase: category("Phase"), office: category("Office"), time: { type: "number", label: "Time", format: ",.1f", across, overTime: across === "sum" ? "sum" : "all" } }, ...more },
    { day: rows.map(() => "2026-06-01"), item: rows.map(r => r[0]), phase: rows.map(r => r[1]), office: rows.map(r => r[2]), time: rows.map(r => r[3]) }), questions, ["phase", "office"]);
};

test("a total stays on its scale when adding decimals leaves noise, and a phase that takes no time doesn't change the scale for good", () => {
  // In a computer, 0.1 + 0.2 is a little more than 0.3, and 0.7 + 0.1 is a little less than 0.8.
  for (const rows of [[["a", "One", "x", 0.1], ["a", "Two", "x", 0.2], ["b", "One", "x", 0.05]], [["a", "One", "x", 0.7], ["a", "Two", "x", 0.1], ["b", "One", "x", 3]]] as [string, string, string, number][][]) {
    const { spread } = sumsOf(rows).all()[0]!;
    assert.deepEqual([spread!.below, spread!.above], [[0], [0]]);
  }
  const answers = sumsOf(Array.from({ length: 400 }, (_, i) => [[`i${i}`, "Long", "x", 10 ** (i % 40 / 8)], [`i${i}`, "None", "x", 0]] as [string, string, string, number][]).flat()), [whole] = answers.all();
  assert.equal(whole!.spread!.axis.isLog, true);
  answers.filter({ kind: "keep", column: "phase", names: ["None"] });
  assert.deepEqual(answers.filter({ kind: "keep", column: "phase", names: [] })[0]!.spread!.axis, whole!.spread!.axis);
  assert.throws(() => sumsOf([["a", "One", "x", 40]], {}, [{ ...each }], "none"), /can't be added up/);
});

test("while dates play, the height and the width each have a range of their own", () => {
  const answers = build([{ value: "here", by: "phase", isCompared: true, order: ["Intake", "Review", "Fixes"], also: [{ value: "average" }] }]);
  answers.all();
  assert.deepEqual(answers.filter({ kind: "moment", at: "2026-01-03" })[0]!.extent!.highs, [1, 20]);
});

test("boxes share one scale, and each gets at least the room its words need", () => {
  const { scale, widths } = layOut([1, 0.5, 0.01], [40, 40, 60], 400, 1000);
  assert.ok(Math.abs(widths.reduce((a, b) => a + b) - 400) < 0.01); assert.ok(Math.abs(widths[0]! - scale) < 1e-6 && Math.abs(widths[1]! - scale / 2) < 1e-6); assert.equal(widths[2], 60);
  assert.deepEqual(layOut([1, 1], [10, 10], 900, 100), { scale: 100, widths: [100, 100] });
});

test("a process map has no bubbles for new arrivals where a hidden number of moves would show through", () => {
  const item = (name: string) => ({ name }), stages = [{ column: "phase", items: [item("In"), item("Check")] }, { column: "next", items: [item("Check"), item("Done")] }].map(s => ({ ...s, values: new Float64Array(2), status: new Uint8Array(2) }));
  const flow = (status: number) => ({ stages, links: [{ stage: 0, from: 0, to: 0, value: status ? NaN : 4, status }, { stage: 0, from: 1, to: 1, value: 9, status: 0 }] });
  assert.deepEqual(waysOf(flow(0), ["In", "Check"], [6, 7]), [{ from: 0, to: 1, many: 4 }, { from: 1, to: undefined, many: 9 }, { from: undefined, to: 0, many: 6 }, { from: undefined, to: 1, many: 3 }]);
  assert.deepEqual(waysOf(flow(STATUS.hidden), ["In", "Check"], [6, 7]), [{ from: 1, to: undefined, many: 9 }, { from: undefined, to: 0, many: 6 }]);
});

test("a bubble stands for the least round number that fits", () => {
  assert.deepEqual([[9, 10], [11, 10], [21, 10], [117, 24], [2e9, 30], [0.4, 10], [5, 0]].map(([most, fits]) => unitFor(most!, fits!)), [1, 2, 5, 5, 1e8, 1, 5]);
});

test("each way to date the phases keeps only its own names", () => {
  const also = (name: string, dates: "started" | "moved") => () => phasesFrom({ item: ["a"], phase: ["In"], time: ["2026-01-01"] }, { asOf: "2026-01-31", dates, also: { [name]: { label: "X", names: ["y"] } } });
  also("day", "started")(); also("next", "started")(); also("started", "moved")();
  for (const name of ["day", "next", "arrived", "here"]) assert.throws(also(name, "moved"), /taken/);
});

test("a small number that arrived or left is hidden with everything that gives it away", () => {
  const act = (rows: [item: string, phase: string, time?: string][]) => ({ item: rows.map(r => r[0]), phase: rows.map(r => r[1]), time: rows.map(r => r[2] ?? "2026-01-01") }), many = (n: number, phase: string, next = "", moved = 0) => Array.from({ length: n }, (_, i): [string, string, string?][] => [[`${phase}${i}`, phase], ...(i < moved ? [[`${phase}${i}`, next, "2026-01-10"] as [string, string, string]] : [])]).flat();
  const read = (rows: [string, string, string?][], hide?: TableSpec["hide"]) => {
    const { data, ...spec } = phasesFrom(act(rows), { asOf: "2026-01-31", dates: "moved" }), order = ["A", "B"], zeros = ["here", "left", "arrived"];
    const [phases, moves] = new Answers(table({ source: "Test", asOf: "2026-01-31", hide, ...spec }, data), [{ value: "here", by: "phase", also: ["average", "left", "arrived"].map(value => ({ value })), order, zeros }, { value: "left", stages: ["phase", "next"], isMoves: true }]).all();
    const [left, came] = leftAndCame({ ...phases!, more: [moves!] });
    return { left: [...left.values], came: [...came!.values], ways: waysOf(moves!.flow!, order, came!.values) };
  };
  // 20 of the 23 that arrived in A came from B, so the last 3 came from outside.
  const rows = [...many(3, "A"), ...many(30, "B", "A", 20)];
  assert.deepEqual(read(rows), { left: [0, 20], came: [23, 30], ways: [{ from: 1, to: 0, many: 20 }, { from: undefined, to: 0, many: 3 }, { from: undefined, to: 1, many: 30 }] });
  assert.deepEqual(read(rows, { below: 5 }), { left: [NaN, 20], came: [NaN, 30], ways: [{ from: 1, to: 0, many: 20 }, { from: undefined, to: 1, many: 30 }] });
  // Arrivals are rows too, and they don't make 20 moves a small number.
  assert.deepEqual(read([...many(3, "B"), ...many(30, "A", "B", 20)], { below: 5 }).ways, [{ from: 0, to: 1, many: 20 }, { from: undefined, to: 0, many: 30 }]);
});

test("where rows went next is right with hundreds of names, and a map refuses that many", () => {
  const names = Array.from({ length: 300 }, (_, i) => `N${String(i).padStart(3, "0")}`), phase = names.map(() => "A");
  const all = table({ source: "Test", asOf: "2026-01-31", date: "day", columns: { day: { type: "date", label: "Day" }, phase: { type: "category", label: "Phase" }, next: { type: "category", label: "Next" }, left: { type: "number", label: "Left", format: ",.0f", across: "sum", overTime: "sum" } } }, { day: names.map(() => "2026-01-01"), phase, next: names, left: names.map((_, i) => i + 1) });
  const { stages, links } = new Answers(all, [{ value: "left", stages: ["phase", "next"], isMoves: true }]).all()[0]!.flow!;
  for (const { to, value } of links) assert.equal((stages[1]!.items[to] as { name: string }).name, names[value - 1]);
  assert.equal(links.length, 300);
});

test("words in the middle of a sentence start with a small letter, and names and dates keep theirs", () => {
  assert.deepEqual(["Average days", "Jan 2026 has only Jan 5", "New York", "GDP", "May 2026", "Maybe 3"].map(lower), ["average days", "Jan 2026 has only Jan 5", "New York", "GDP", "May 2026", "maybe 3"]);
});

/** Two weeks after each other: 8 go from In to Check in one, and 14 from Check to four ways to finish in the next. */
const playing = (hide?: TableSpec["hide"], filters: string[] = ["phase"]) => {
  const rows: [string, string, string][] = [], go = (many: number, name: string, ...steps: [phase: string, time: string][]) => { for (let i = 0; i < many; i++) for (const [phase, time] of steps) rows.push([name + i, phase === "End" ? `End ${i % 4}` : phase, time]); };
  go(8, "a", ["In", "2026-01-06"], ["Check", "2026-01-14"]); go(14, "b", ["Check", "2026-01-07"], ["End", "2026-01-21"]);
  const { data, ...spec } = phasesFrom({ item: rows.map(r => r[0]), phase: rows.map(r => r[1]), time: rows.map(r => r[2]) }, { asOf: "2026-01-31", dates: "moved", done: ["End 0", "End 1", "End 2", "End 3"] });
  const made = table({ source: "Test", asOf: "2026-01-31", hide, ...spec }, data), top = `${MOST}here`;
  const all = { ...made, spec: { ...made.spec, columns: { ...made.spec.columns, [top]: made.spec.columns.here! } }, numbers: { ...made.numbers, [top]: made.numbers.here! } };
  const answers = new Answers(all, [
    { value: "here", by: "phase", isCompared: true, order: ["In", "Check"], also: ["average", "left", "arrived"].map(value => ({ value })), zeros: ["here", "left", "arrived"] }, { value: "left", stages: ["phase", "next"], isMoves: true }, { value: top }, { value: "here", by: "next" },
  ], filters, "week");
  answers.all();
  return answers;
};

test("choosing a phase doesn't change where everything went", () => {
  const answers = playing(), go = () => { const [, moves] = answers.all(); return waysOf(moves!.flow!, ["In", "Check"]); }, whole = go();
  assert.deepEqual(whole, [{ from: 0, to: 1, many: 8 }, { from: 1, to: undefined, many: 14 }]);
  answers.filter({ kind: "keep", column: "phase", names: ["Check"] }); assert.deepEqual(go(), whole);
  const [, moves] = answers.filter({ kind: "moment", at: "2026-01-12w" }); assert.deepEqual(waysOf(moves!.flow!, ["In", "Check"]), [{ from: 0, to: 1, many: 8 }]);
});

test("what a bubble stands for comes from every date, with all the ways to finish together", () => {
  const [, moves] = playing().filter({ kind: "moment", at: "2026-01-05w" }), { high, ways } = moves!.extent!;
  assert.equal(high, 14); assert.deepEqual([...ways!.values()].sort(), [["Check", "End 0"], ["Check", "End 1"], ["Check", "End 2"], ["Check", "End 3"], ["In", "Check"]]);
});

test("with small counts hidden, a phase where nothing moved is judged by everyone who has been there", () => {
  const answers = playing({ below: 5 }), at = (date: string) => { const [phases, moves] = answers.filter({ kind: "moment", at: date }), [left] = leftAndCame({ ...phases!, more: [moves!] }); return [[...phases!.values], [...left.values]]; };
  assert.deepEqual(at("2026-01-12w"), [[0, 22], [8, 0]]);
  assert.deepEqual(at("2026-01-19w"), [[0, 8], [0, 14]]);
});

test("the most at once has what was there before a week's first row, and a name nobody has reached yet has zero", () => {
  const answers = playing(undefined, []); answers.filter({ kind: "dates", from: "2026-01-19w", to: "2026-01-19w" });
  assert.equal(answers.all()[2]!.values[0], 22); // 8 by the end of it.
  const [, , , next] = playing().filter({ kind: "moment", at: "2026-01-05w" }); // Nobody has gone to the end yet.
  next!.items.forEach((item, k) => { if ((item as { name: string }).name.startsWith("End")) assert.equal(next!.values[k], 0); });
});
