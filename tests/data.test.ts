import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, STATUS, type Answer } from "../src/data/answer.ts";
import { format, readDate } from "../src/data/format.ts";
import { table, type Input, type TableSpec } from "../src/data/table.ts";
import { madeUp, spec } from "./made-up.ts";

const people = { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } as const;
const small: TableSpec = {
  source: "Test", asOf: "2026-02-28", date: "month",
  columns: {
    month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" },
    spare: { type: "category", label: "Spare" }, topics: { type: "groups", label: "Topics" }, people,
  },
};
const input = {
  month: ["2026-02", "2026-01", "2026-01", "2026-02", "2026-02"], team: ["B", "A", "A", "A", "C"], spare: ["x", "y", "z", "x", "y"],
  topics: [["Wages", "Safety"], ["Safety"], ["Safety"], [], ["Safety", "Wages"]], people: [5, 2, 3, null, 1],
};
const names = (a: Answer) => a.items.map(i => "name" in i ? i.name : `others ${i.others}`);
const total = (a: Answer) => a.values.reduce((x, y) => x + y);

test("matching rows are added up, and unused columns are dropped", () => {
  const { small: kept } = new Answers(table(small, input), [{ value: "people", by: "team" }]);
  assert.equal(kept.rows, 4);
  assert.deepEqual(Object.keys(kept.coded), ["team"]);
  assert.deepEqual([...kept.starts], [0, 1, 4]);
});

test("missing is never zero, and an answer says why a number is absent", () => {
  const answers = new Answers(table(small, input), [{ value: "people", by: "team" }, { value: "people" }], ["spare"]);
  const [byTeam, all] = answers.all();
  assert.deepEqual(names(byTeam!), ["B", "C", "A"]);
  assert.deepEqual([...byTeam!.values], [5, 1, NaN]);
  assert.deepEqual([...byTeam!.status], [STATUS.known, STATUS.known, STATUS.missing]);
  assert.deepEqual([...all!.status], [STATUS.partial]);
  assert.deepEqual([...answers.filter({ kind: "keep", column: "spare", names: ["z"] })[1]!.status], [STATUS.noRows]);
});

test("a rate divided by zero says so", () => {
  const rated = { ...small, columns: { ...small.columns, budget: { ...people, label: "Budget" } }, rates: { each: { label: "Each", format: ",.0f", divide: ["budget", "people"] as [string, string] } } };
  const [answer] = new Answers(table(rated, { ...input, people: [0, 0, 0, 0, 0], budget: [1, 1, 1, 1, 1] }), [{ value: "each" }]).all();
  assert.deepEqual([...answer!.status], [STATUS.dividedByZero]);
});

test("one group, one intersection and everyone in a group are different choices", () => {
  const answers = new Answers(table(small, { ...input, people: [5, 2, 3, 7, 1], topics: [["Wages", "Safety"], ["Safety"], ["Safety"], [], ["Safety"]] }), [{ value: "people" }], ["topics"]);
  const pick = (...chosen: string[]) => answers.filter({ kind: "keep", column: "topics", names: chosen })[0]!.values[0];
  assert.equal(pick("Safety"), 6);
  assert.equal(pick("Safety only"), 1);
  assert.equal(pick("Safety + Wages"), 5);
  assert.equal(pick("None of these"), 7);
});

test("groups with awkward names never merge", () => {
  const load = (topics: string[][]) => new Answers(table(small, { ...input, topics }), [{ value: "people", by: "topics" }]);
  assert.equal(load([["Health and Safety"], ["Health", "Safety"], [], [], ["Health"]]).small.coded.topics!.names.length, 4);
  assert.throws(() => load([["A + B"], ["A", "B"], [], [], []].map(t => t[0] === "A + B" ? ["A + B", "C"] : t.length ? ["A", "B + C"] : t)), /would both read/);
});

test("a rate says why it's empty, and dates have to exist", () => {
  const rated: TableSpec = { ...small, columns: { month: small.columns.month!, team: small.columns.team!, people: { ...people, overTime: "sum" }, budget: { ...people, label: "Budget", overTime: "last" } }, rates: { share: { label: "Share", format: ".1%", divide: ["people", "budget"] } } };
  const answers = new Answers(table(rated, { month: ["2026-01", "2026-02"], team: ["A", "B"], people: [1, 2], budget: [3, 4] }), [{ value: "share" }], ["team"]);
  assert.equal(answers.filter({ kind: "keep", column: "team", names: ["A"] })[0]!.status[0], STATUS.noRows, "nothing is missing, there are just no rows for A on the last date");
  assert.throws(() => table(small, { ...input, month: ["2026-02-27", "2026-02-31", "2026-03-01", "2026-03-01", "2026-03-01"] }), /2026-02-31/);
  assert.ok(table(small, { ...input, month: Array(5).fill("2028-02-29") }));
});

test("a group can't read the same as an intersection", () => {
  const load = (topics: string[][]) => table(small, { ...input, topics: [...topics, ...Array(5 - topics.length).fill(["Z"])] });
  assert.throws(() => load([[], ["None of these"]]), /the group "None of these" reads the same as \[\]/);
  assert.throws(() => load([["Health", "Safety"], ["Health + Safety"]]), /reads the same as \["Health","Safety"\]/);
  assert.throws(() => load([["Safety"], ["Safety only", "Wages"]]), /reads the same as \["Safety"\]/);
});

test("a chart keeps what was chosen in it, and adds up the rest", () => {
  const answers = new Answers(table(spec, madeUp(5000, { missing: 0 })), [{ value: "employees", by: "department", most: 3 }, { value: "employees" }]);
  const [first, all] = answers.all(), smallest = "Water";
  assert.equal(names(first!).at(-1), "others 7");
  assert.equal(total(first!), all!.values[0]);
  const [after] = answers.filter({ kind: "keep", column: "department", names: [smallest] });
  assert.ok(names(after!).includes(smallest));
  assert.equal(total(after!), all!.values[0]);
});

test("a bad filter changes nothing, even beside a good one", () => {
  const answers = new Answers(table(small, input), [{ value: "people", by: "team", eachDate: true, most: 5 }, { value: "people" }]);
  const before = JSON.stringify(answers.all());
  const bad = (column: string, wanted: string[], says: RegExp) => assert.throws(() => answers.filter({ kind: "dates", from: "2026-02", to: "2026-02" }, { kind: "keep", column, names: wanted }), says);
  bad("nope", ["x"], /can't be filtered on this dashboard. These can: team/);
  bad("spare", ["x"], /can't be filtered/);
  bad("constructor", ["x"], /can't be filtered/);
  bad("team", ["Aa"], /has no "Aa"/);
  assert.equal(JSON.stringify(answers.all()), before);
  // The totals reused for a chart's own filter must be from the dates showing now.
  answers.filter({ kind: "dates", from: "2026-02", to: "2026-02" });
  assert.deepEqual(answers.filter({ kind: "keep", column: "team", names: ["A"] })[0]!.dates, ["2026-02"]);
});

test("dates outside the table move to the nearest ones in it", () => {
  const answers = new Answers(table(small, input), [{ value: "people", eachDate: true }]);
  assert.deepEqual(answers.filter({ kind: "dates", from: "2020-01", to: "2026-01" })[0]!.dates, ["2026-01"]);
  assert.throws(() => answers.filter({ kind: "dates", from: "2027-01", to: "2027-02" }), /no data from/);
  assert.throws(() => answers.filter({ kind: "dates", from: "2026-01-15", to: "2026-02" }), /isn't a date like the ones/);
});

test("a view says which dates each part of its number covers", () => {
  const hires = { ...people, label: "Hires", overTime: "sum" } as const;
  const both: TableSpec = { ...small, columns: { ...small.columns, hires }, rates: { rate: { label: "Rate", format: ".1%", divide: ["hires", "people"] } } };
  const [answer] = new Answers(table(both, { ...input, hires: [1, 1, 1, 1, 1] }), [{ value: "rate" }]).all();
  assert.deepEqual(answer!.covers, [{ column: "hires", from: "2026-01", to: "2026-02" }, { column: "people", from: "2026-02", to: "2026-02" }]);
});

test("names no row uses are dropped, so an empty later month isn't the latest", () => {
  const { dates } = new Answers(table(small, { ...input, month: { codes: [1, 0, 0, 1, 1], names: ["2026-01", "2026-02", "2026-03"] } }), [{ value: "people" }]).small;
  assert.deepEqual(dates, ["2026-01", "2026-02"]);
});

test("problems are explained to the person building the page", () => {
  const bad = (change: object, data: object, says: RegExp) => assert.throws(() => table({ ...small, ...change } as TableSpec, { ...input, ...data } as Input), says);
  const column = (name: string, change: object) => ({ columns: { ...small.columns, [name]: { ...small.columns[name], ...change } } });
  bad({ source: "" }, {}, /where the data comes from/);
  bad({ asOf: "last week" }, {}, /asOf/);
  bad({ columns: undefined }, {}, /Describe the table's columns/);
  bad({ colour: "red" }, {}, /"colour", which isn't a setting/);
  bad(column("people", { type: "numbr" }), {}, /Column "people" has type "numbr"/);
  bad(column("people", { format: "0.0" }), {}, /Column "people": "0.0" isn't a number format/);
  bad(column("people", { overTime: undefined }), {}, /Say how "people" adds up/);
  bad({ rates: { r: { label: "R", format: ",.0f", divide: ["people"] } } }, {}, /needs divide/);
  bad({ rates: { r: { label: "R", format: ",.0f" } } }, {}, /needs divide/);
  bad({ rates: { r: { label: "R", format: ",.0f", divide: ["people", "team"] } } }, {}, /"team", which isn't a number column/);
  bad({}, { people: [1, 2, "3", 4, 5] }, /"3" in row 3/);
  bad({}, { people: [1, 2] }, /2 rows/);
  bad({}, { people: { length: 1e9 } }, /must be a list/);
  bad({}, { month: ["2026-01", "Jan", "2026-01", "2026-02", "2026-02"] }, /"Jan"/);
  bad({}, { month: ["2026-01-05", "2026-01", "2026-01", "2026-02", "2026-02"] }, /mixes months and days/);
  bad({}, { team: ["A", "", "A", "A", "A"] }, /empty/);
  bad({}, { people: [1, 2, 1.7e308, 4, 5] }, /in row 3/);
  bad({}, { people: Float64Array.of(1, 2, -Infinity, 4, 5) }, /too large to add up in row 3/);
  bad({}, { people: BigInt64Array.of(1n, 2n, 3n, 4n, 5n) }, /has 1n in row 1/);
  for (const code of [2, -1, 0.5, NaN, "length", "__proto__", 1n]) bad({}, { team: { codes: [0, 1, code, 0, 0], names: ["A", "B"] } }, /only 2 names/);
  assert.throws(() => table({ ...small, columns: JSON.parse('{"month":{"type":"date","label":"M"},"__proto__":{"type":"category","label":"P"}}') }, input), /__proto__/);
  assert.throws(() => new Answers(table(small, input), [{ value: "team" }]), /Choose one of: people/);
  assert.throws(() => new Answers(table(small, input), [{ value: "constructor" }]), /Choose one of: people/);
  assert.throws(() => new Answers(table(small, input), [{ value: "people", by: "month" }]), /can't split/);
});

test("a table made to overload the counting is refused or stays fast", () => {
  const rows = 6000, days = Array.from({ length: rows }, (_, i) => `${1000 + Math.floor(i / 336)}-${String(Math.floor(i / 28) % 12 + 1).padStart(2, "0")}-${String(i % 28 + 1).padStart(2, "0")}`);
  const wide: TableSpec = { ...small, columns: { month: small.columns.month!, team: small.columns.team!, people } };
  const each = { month: days, team: days.map((_, i) => `T${i}`), people: days.map(() => 1) };
  assert.throws(() => new Answers(table(wide, each), [{ value: "people", by: "team", eachDate: true }]).all(), /too much to chart/);
  // Several charts together count toward the same limit.
  const some = 3000, four = Array.from({ length: 4 }, () => ({ value: "people", by: "team", eachDate: true, most: 5 }));
  const part = { month: days.slice(0, some), team: each.team.slice(0, some), people: each.people.slice(0, some) };
  assert.equal(new Answers(table(wide, part), four.slice(0, 1)).all().length, 1);
  assert.throws(() => new Answers(table(wide, part), four).all(), /too much to chart/);

  // Evenly spaced keys used to pile up in one place and take minutes.
  const n = 40000, two: TableSpec = { ...wide, columns: { ...wide.columns, spare: { type: "category", label: "Spare" } } }, teams = Array.from({ length: 65536 }, (_, i) => `T${i}`);
  const even = { month: { codes: new Uint8Array(n), names: ["2026-01"] }, team: { codes: Uint32Array.from({ length: n }, (_, i) => i), names: teams }, spare: { codes: Uint32Array.from({ length: n }, (_, i) => i * 7919 % 128), names: teams.slice(0, 128) }, people: new Float64Array(n).fill(1) };
  const started = performance.now();
  assert.equal(new Answers(table(two, even), [{ value: "people", by: "team", most: 12 }], ["spare"]).small.rows, n);
  assert.ok(performance.now() - started < 5000);
});

test("numbers read the same way everywhere", () => {
  const money = format("$,.1f millions");
  assert.equal(money.short(4230000), "$4.2M");
  assert.equal(money.spoken(4230000), "4.2 million dollars");
  assert.equal(money.short(30000), "less than $0.1M");
  assert.equal(money.short(0), "$0.0M");
  assert.equal(money.short(-4230000), "−$4.2M");
  assert.equal(money.unit, "millions of dollars");
  assert.equal(money.step, 100000);
  assert.equal(format(".1%").short(0.1236), "12.4%");
  assert.equal(format(".1%").spoken(0.1236), "12.4 percent");
  assert.equal(format(".1%").step, 0.001);
  assert.equal(format(",.0f").short(NaN), "No data");
  assert.throws(() => format("0.0"), /isn't a number format/);
  assert.equal(readDate("2026-10"), "Oct 2026");
  assert.equal(readDate("2026-10-31"), "Oct 31, 2026");
});

test("other columns are added up with the same filters, and ranges are left out where rows mix", () => {
  const extra: TableSpec = { ...small, columns: { ...small.columns, goal: { ...people, label: "Goal" }, low: { ...people, label: "Low" } } };
  const answers = new Answers(table(extra, { ...input, goal: [10, 20, 30, 40, 50], low: [1, null, 3, 4, 5] }), [
    { value: "people", by: "team", eachDate: true, also: [{ value: "goal" }, { value: "low", alone: true }] }, { value: "people", eachDate: true, also: [{ value: "goal" }, { value: "low", alone: true }] }]);
  const [split, whole] = answers.all() as [Answer, Answer], sum = (all: Iterable<number>) => [...all].reduce((a, b) => a + (Number.isNaN(b) ? 0 : b), 0);
  assert.equal(sum(split.also[0]!.values), 150);
  assert.equal(sum(whole.also[0]!.values), 150);
  whole.dates.forEach((date, d) => {
    const rows = input.month.map((m, i) => ({ m, low: [1, null, 3, 4, 5][i] })).filter(r => r.m === date && r.low !== null);
    if (rows.length > 1) { assert.ok(Number.isNaN(whole.also[1]!.values[d]!)); assert.equal(whole.also[1]!.status[d], STATUS.mixed); }
    else assert.equal(whole.also[1]!.values[d], rows[0]?.low ?? NaN);
  });
});

test("projections come after the day the data describes, and only the views that ask see them", () => {
  const extra: TableSpec = { ...small, asOf: "2026-02-28", columns: { month: small.columns.month!, team: small.columns.team!, people, guess: { ...people, label: "Guess" } } };
  const data = { month: ["2026-01", "2026-02", "2026-03", "2026-04", "2026-04"], team: ["A", "A", "A", "A", "B"], people: [5, 6, null, null, null], guess: [99, 99, 7, 8, 1] };
  const answers = new Answers(table(extra, data), [{ value: "people", eachDate: true, ahead: "guess" }, { value: "people" }, { value: "people", eachDate: true }], ["team"]);
  const [ahead, now, plain] = answers.all() as [Answer, Answer, Answer];
  assert.deepEqual(answers.dates, ["2026-01", "2026-02"]);
  assert.deepEqual([[...ahead.values], ahead.projected, ahead.dates.length], [[5, 6, 7, 9], 2, 4]);
  assert.deepEqual([[...now.values], now.dates], [[6], ["2026-02"]]);
  assert.deepEqual([...plain.values], [5, 6]);
  // A filter reaches the projections too, and an earlier end date hides them.
  assert.deepEqual([...answers.filter({ kind: "keep", column: "team", names: ["A"] })[0]!.values], [5, 6, 7, 8]);
  const [early] = answers.filter({ kind: "dates", from: "2026-01", to: "2026-01" }) as [Answer];
  assert.deepEqual([[...early.values], early.projected], [[5], 1]);
  assert.throws(() => new Answers(table({ ...extra, asOf: "2025-12-31" }, { ...data, people: data.people.map(() => null) }), [{ value: "people", eachDate: true, ahead: "guess" }]), /nothing but projections/);
});

test("later dates without a real number are left off, even when nothing shows a projection", () => {
  const data = { month: ["2026-01", "2026-02", "2026-03"], team: ["A", "A", "A"], spare: ["x", "x", "x"], topics: [[], [], []] };
  const datesOf = (people: (number | null)[]) => new Answers(table(small, { ...data, people }), [{ value: "people", eachDate: true }]).dates.length;
  assert.equal(datesOf([1, 2, null]), 2);
  assert.equal(datesOf([1, 2, 3]), 3, "a real number is never hidden");
  assert.equal(datesOf([1, null, null]), 2, "a gap before the data ends is still shown");
});

test("with projections, real numbers after the data's own date still show", () => {
  const extra: TableSpec = { ...small, columns: { month: small.columns.month!, people, guess: { ...people, label: "Guess" }, plan: { ...people, label: "Plan" } } };
  const answers = new Answers(table(extra, { month: ["2026-02", "2026-03", "2026-04"], people: [5, 6, null], guess: [null, null, 7], plan: [1, 2, 3] }), [{ value: "people", eachDate: true, ahead: "guess" }, { value: "plan", eachDate: true }]);
  assert.deepEqual(answers.dates, ["2026-02", "2026-03"], "a plan doesn't make a date real");
  assert.deepEqual([...answers.all()[0]!.values], [5, 6, 7]);
});

test("a column can't have a name that Scrutable uses for itself", () => {
  assert.throws(() => table({ ...small, columns: { ...small.columns, "\0people": people } }, { ...input, "\0people": [1, 2, 3, 4, 5] }), /null character/);
});
