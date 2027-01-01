import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, isOthers, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import { fitted, format, readDate } from "../src/data/format.ts";
import { readValue, whyEmpty } from "../src/draw/words.ts";
import { table, type Input, type TableSpec } from "../src/data/table.ts";
import { madeUp, random, spec } from "./made-up.ts";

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
  const [nothing] = new Answers(table(rated, { ...input, people: [0, 0, 0, 0, 0], budget: [0, 0, 0, 0, 0] }), [{ value: "each" }]).all();
  assert.deepEqual([...nothing!.status], [STATUS.nothing], "a line still breaks there");
  assert.equal(readValue(nothing!, 0, format(",.0f")), "No data"); assert.equal(whyEmpty(nothing!, true), "There's nothing to work this out from yet.");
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

test("choosing names in a chart leaves only those in it, and in the others", () => {
  const answers = new Answers(table(spec, madeUp(5000, { missing: 0 })), [{ value: "employees", by: "department", most: 3 }, { value: "employees" }]);
  const [first, all] = answers.all(), smallest = "Water";
  assert.equal(names(first!).at(-1), "others 8", "all others take one of the three places");
  assert.equal(total(first!), all!.values[0]);
  const [after, sum] = answers.filter({ kind: "keep", column: "department", names: [smallest] });
  assert.deepEqual(names(after!), [smallest]);
  assert.ok(total(after!) < all!.values[0]!); assert.equal(total(after!), sum!.values[0]);
  const four = answers.filter({ kind: "keep", column: "department", names: [smallest, "Fire", "Health", "Parks"] })[0]!;
  assert.equal(names(four).at(-1), "others 2", "more than it has room for are still added up");
});

test("a chart can show more names and then fewer, without changing what it counted or the other charts", () => {
  const start = () => new Answers(table(spec, madeUp(5000, { missing: 0 })), [{ value: "employees" }, { value: "employees", by: "department", most: 3 }, { value: "averagePay", by: "department", most: 3 }], ["area"]), answers = start();
  const [, before] = answers.all(), show = (most: number) => answers.filter({ kind: "most", question: 1, most });
  const [all, more, other] = show(53);
  assert.deepEqual([all, other], [null, null], "only the one that asked has a new answer");
  assert.equal(more!.items.length, 10); assert.ok(!more!.items.some(isOthers));
  assert.equal(total(more!), total(before!)); assert.deepEqual(names(more!).slice(0, 2), names(before!).slice(0, 2));
  assert.equal(names(show(5)[1]!).at(-1), "others 6");
  // Another filter, or one date at a time, keeps how many it shows.
  show(53);
  const isWhole = ({ items }: Answer) => items.length > 3 && !items.some(isOthers);
  assert.ok(isWhole(answers.filter({ kind: "keep", column: "area", names: ["North"] })[1]!));
  const at = answers.dates.at(-2)!;
  assert.ok(isWhole(answers.filter({ kind: "moment", at })[1]!));
  // Fewer names while one date shows is the same as choosing that date after.
  const one = show(3)[1]!, fresh = start(); fresh.all(); fresh.filter({ kind: "keep", column: "area", names: ["North"] });
  assert.deepEqual(one, fresh.filter({ kind: "moment", at })[1]);
  assert.deepEqual(answers.filter({ kind: "moment" }, { kind: "keep", column: "area", names: [] })[1], before);
});

test("a chart that compares keeps every name, and always has room for the chosen one", () => {
  const answers = new Answers(table(spec, madeUp(5000, { missing: 0 })), [{ value: "employees", by: "department", isCompared: true, most: 3 }, { value: "employees" }]), [before, all] = answers.all();
  const largest = names(before!)[0]!, choose = (chosen: string[]) => answers.filter({ kind: "keep", column: "department", names: chosen });
  const [after, sum] = choose(["Water"]);
  assert.deepEqual(names(after!).slice(0, 2), [largest, "Water"], "in order of size");
  assert.equal(total(after!), all!.values[0], "the rest are still counted");
  assert.equal(after!.values[1], sum!.values[0]);
  assert.equal(after!.largerInOthers, false);
  assert.ok(choose(["Water", "Transit"])[0]!.largerInOthers, "the chosen ones took the places of larger ones");
  assert.deepEqual(choose([])[0], before);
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
  // An answer has to be from the dates showing now.
  answers.filter({ kind: "dates", from: "2026-02", to: "2026-02" });
  assert.deepEqual(answers.filter({ kind: "keep", column: "team", names: ["A"] })[0]!.dates, ["2026-02"]);
});

test("dates outside the table move to the nearest ones in it", () => {
  const answers = new Answers(table(small, input), [{ value: "people", eachDate: true }]);
  assert.deepEqual(answers.filter({ kind: "dates", from: "2020-01", to: "2026-01" })[0]!.dates, ["2026-01"]);
  assert.throws(() => answers.filter({ kind: "dates", from: "2027-01", to: "2027-02" }), /no data from/);
  assert.deepEqual(answers.filter({ kind: "dates", from: "2026-02-15", to: "2026-03-10" })[0]!.dates, ["2026-02"], "a day is in its month");
  assert.throws(() => answers.filter({ kind: "dates", from: "soon", to: "2026-02" }), /isn't a date\. Use/);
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

/** One row for each month and team. */
const monthly = (hide: TableSpec["hide"], rows: [month: string, team: string, people: number | null][], overTime: "last" | "sum" = "sum") => table(
  { ...small, columns: { month: small.columns.month!, team: small.columns.team!, people: { ...people, overTime } }, hide },
  { month: rows.map(r => r[0]), team: rows.map(r => r[1]), people: rows.map(r => r[2]) });

test("a number from too few is hidden, and so is the one that would give it away", () => {
  const rows = [["2026-01", "A", 90], ["2026-01", "B", 40], ["2026-01", "C", 3], ["2026-01", "D", 0]] as [string, string, number][];
  const ask = (hide: TableSpec["hide"], from = rows) => { const [a] = new Answers(monthly(hide, from), [{ value: "people", by: "team" }]).all(); return names(a!).map((name, k) => [name, a!.status[k] === STATUS.hidden ? "hidden" : a!.values[k]]); };
  assert.deepEqual(ask({ below: 5, count: "people" }), [["A", 90], ["B", "hidden"], ["C", "hidden"], ["D", "hidden"]], "a zero is hidden too, and 3 and 0 are still too few together");
  assert.deepEqual(ask({ below: 5, count: "people" }, [...rows, ["2026-01", "0", 4]]), [["A", 90], ["B", 40], ["0", "hidden"], ["C", "hidden"], ["D", "hidden"]], "7 together is enough, and hidden names are in order of name, not size");
  assert.deepEqual(ask({ below: 5, count: "people" }, rows.slice(0, 3)), [["A", 90], ["B", "hidden"], ["C", "hidden"]], "with one small number, the total minus the others would give it away");
  assert.deepEqual(ask({ below: 2 }, [...rows.slice(0, 3), ...rows.slice(0, 3), ...rows.slice(0, 2)]), [["A", 270], ["B", 120], ["C", 6]], "without a column, it counts the rows sent");
  assert.deepEqual(ask({ below: 3 }, [...rows.slice(0, 3), ...rows.slice(0, 3), ...rows.slice(0, 2), rows[0]!]), [["A", 360], ["B", "hidden"], ["C", "hidden"]]);
});

test("two numbers in one chart are each safe, and both decide which dates it has", () => {
  const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"], number = { ...people, overTime: "sum" as const };
  const make = (staff: number[], a: (number | null)[], c: (number | null)[], more: Partial<TableSpec> = {}) => table({ ...small, asOf: "2026-06-30", columns: { month: small.columns.month!, staff: number, a: { ...number, label: "A" }, c: { ...number, label: "C" } }, ...more }, { month: months.slice(0, staff.length), staff, a, c });
  // January is hidden. It has no A, so A alone would think that nothing can be worked out, but the total of C would give it away. That hides February, and then A needs March too.
  const hidden = make([3, 9, 20, 20], [null, 5, 5, 5], [111, 500, 700, 800], { asOf: "2026-04-30", hide: { below: 5, count: "staff" } });
  for (const [value, other] of [["a", "c"], ["c", "a"]] as const) {
    const [pair] = new Answers(hidden, [{ value, eachDate: true, also: [{ value: other, isDrawn: true }] }, { value: "c" }]).all(), both = value === "c" ? pair! : pair!.also[0]!;
    assert.deepEqual([...both.status].map(s => s === STATUS.hidden), [true, true, true, false], value);
  }
  // C goes on after A stops, and the order they're in makes no difference. A target doesn't add dates.
  const later = make([9, 9, 9, 9, 9, 9], [1, 2, 3, 4, null, null], [1, 2, 3, 4, 5, 6], { asOf: "2026-04-30" }), last = (q: Question) => new Answers(later, [q]).all()[0]!.dates.at(-1);
  assert.deepEqual([last({ value: "a", eachDate: true, also: [{ value: "c", isDrawn: true }] }), last({ value: "c", eachDate: true, also: [{ value: "a", isDrawn: true }] }), last({ value: "a", eachDate: true, also: [{ value: "c" }] })], ["2026-06", "2026-06", "2026-04"]);
});

test("small counts hide everything that goes with them", () => {
  const spec: TableSpec = { ...small, columns: { month: small.columns.month!, people, pay: { ...people, label: "Pay" } }, rates: { each: { label: "Each", format: ",.0f", divide: ["pay", "people"] } }, hide: { below: 5, count: "people" } };
  const [each, both] = new Answers(table(spec, { month: ["2025-01", "2026-01"], people: [4, 9], pay: [400, 990] }), [{ value: "each", earlier: true }, { value: "pay", eachDate: true, also: [{ value: "each" }] }]).all();
  assert.equal(each!.values[0], 110);
  assert.deepEqual([each!.earlier!.values[0], each!.earlier!.status[0]], [NaN, STATUS.hidden]);
  assert.deepEqual([[...both!.values], [...both!.also[0]!.values]], [[NaN, 990], [NaN, 110]]);
});

test("a total of the dates in a trend doesn't give a hidden one away, even as a target or comparison", () => {
  const t = table({ ...small, asOf: "2026-04-30", hide: { below: 5, count: "people" }, columns: { month: small.columns.month!, people: { ...people, overTime: "sum" }, other: { ...people, label: "Other", overTime: "sum" } } }, { month: ["2026-01", "2026-02", "2026-03", "2026-04"], people: [40, 3, 50, 60], other: [40, 40, 40, 40] });
  const hidden = (trend: Question, total: Question) => [...new Answers(t, [{ ...trend, eachDate: true }, total]).all()[0]!.status].filter(s => s === STATUS.hidden).length;
  assert.equal(hidden({ value: "people" }, { value: "other" }), 1);
  assert.equal(hidden({ value: "people" }, { value: "people" }), 2);
  assert.equal(hidden({ value: "people" }, { value: "other", also: [{ value: "people" }] }), 2);
  assert.equal(hidden({ value: "other", also: [{ value: "people" }] }, { value: "people" }), 2);
});

test("a rule for hiding is checked", () => {
  const rows = [["2026-01", "A", 9]] as [string, string, number][];
  assert.throws(() => monthly({ below: 1 }, rows), /whole number of 2 or more/);
  assert.throws(() => monthly({ below: 5, count: "team" }, rows), /"team", which isn't a number column/);
  assert.throws(() => monthly({ below: 5, least: 1 } as object as TableSpec["hide"], rows), /least/);
});

test("an earlier period is the same part of the year, and never overlaps", () => {
  const months = ["2023", "2024", "2025", "2026"].flatMap(y => Array.from({ length: 12 }, (_, m) => `${y}-${String(m + 1).padStart(2, "0")}`)).slice(0, 40); // To April 2026.
  const rows = months.map((m, i): [string, string, number] => [m, "A", i + 1]);
  const ask = (from: string, to: string, overTime: "last" | "sum" = "sum", eachDate = false) => new Answers(monthly(undefined, rows, overTime), [{ value: "people", earlier: true, eachDate }]).filter({ kind: "dates", from, to })[0]!.earlier;
  const sum = (from: number, to: number) => (from + to) * (to - from + 1) / 2;
  const { status: _, ...partial } = ask("2026-01", "2026-04")!;
  assert.deepEqual(partial, { values: Float64Array.of(sum(25, 28)), years: 1, from: "2025-01", to: "2025-04" }, "four months are compared with four months");
  assert.deepEqual([ask("2025-01", "2026-04")!.years, ask("2025-01", "2026-04")!.from], [2, "2023-01"], "more than a year goes back two");
  assert.equal(ask("2023-05", "2024-04"), null, "part of an earlier period isn't enough");
  assert.deepEqual([...ask("2023-01", "2026-04", "last")!.values], [28], "a count at one moment is compared with one moment");
  assert.deepEqual([...ask("2024-01", "2024-03", "sum", true)!.values], [1, 2, 3]);
});

test("a day that isn't there is compared with the last one in the week before it", () => {
  const ask = (days: string[], to: string) => { const [a] = new Answers(monthly(undefined, days.map((d, i) => [d, "A", i + 1]), "last"), [{ value: "people", earlier: true }]).filter({ kind: "dates", from: days[0]!, to }); return a!.earlier && [a!.earlier.values[0], a!.earlier.to]; };
  assert.deepEqual(ask(["2025-01-10", "2025-01-13", "2026-01-12"], "2026-01-12"), [1, "2025-01-12"], "January 12, 2025 was a Sunday");
  assert.equal(ask(["2025-01-02", "2026-01-12"], "2026-01-12"), null);
  assert.deepEqual(ask(["2027-02-28", "2028-02-29"], "2028-02-29"), [1, "2027-02-28"], "February 29 becomes 28");
});

/** Whether someone could work out a hidden small number from everything on the screen, by adding and subtracting. */
function givenAway(equations: number[][], isSmall: (cell: number) => boolean) {
  const width = equations[0]?.length ?? 0;
  let done = 0;
  for (let c = 0; c < width; c++) {
    const at = equations.findIndex((row, i) => i >= done && Math.abs(row[c]!) > 1e-9);
    if (at < 0) continue;
    [equations[done], equations[at]] = [equations[at]!, equations[done]!];
    const top = equations[done]!.map(x => x / equations[done]![c]!);
    equations = equations.map((row, i) => i === done ? top : row.map((x, j) => x - row[c]! * top[j]!));
    done++;
  }
  return equations.slice(0, done).some(row => { const left = row.flatMap((x, c) => Math.abs(x) > 1e-9 ? [c] : []); return left.length === 1 && isSmall(left[0]!); });
}
test("no screen gives a hidden small number away, with several charts and a chart's own filter", () => {
  let seed = 11, screens = 0, hidden = 0;
  const random = () => (seed = Math.imul(seed, 48271) >>> 0) / 2 ** 32, upTo = (n: number) => Math.floor(random() * n);
  for (let round = 0; round < 800; round++) {
    const teams = Array.from({ length: 2 + upTo(14) }, (_, i) => `Team ${String.fromCharCode(65 + i)}`), months = ["2026-01", "2026-02"], share = random() / 2;
    const cells = months.flatMap(() => teams.map(() => random() < 0.1 ? -1 : random() < share ? upTo(5) : 5 + upTo(60))), last = months.length - 1;
    const rows = cells.flatMap((n, i) => n < 0 ? [] : [[months[Math.floor(i / teams.length)]!, teams[i % teams.length]!, n] as [string, string, number]]);
    if (!rows.some(([month]) => month === months[last])) continue;
    const views = [{ value: "people" }, { value: "people", by: "team", most: 12 }, { value: "people", by: "team", most: 5, eachDate: true }, { value: "people", eachDate: true }];
    const answers = new Answers(monthly({ below: 5, count: "people" }, rows, "last"), views);
    let now = answers.all();
    const attack = (chosen: string[]) => {
      const equations = now.flatMap((a, v) => a.values.length ? [...a.values].flatMap((value, i) => {
        if (a.status[i] === STATUS.hidden) hidden++;
        if (Number.isNaN(value)) return [];
        const item = a.items[i % a.items.length]!, shown = names(a), d = views[v]!.eachDate ? months.indexOf(a.dates[Math.floor(i / a.items.length)]!) : last;
        const who = "others" in item ? teams.filter(t => !shown.includes(t)) : item.name ? [item.name] : teams.filter(t => !chosen.length || chosen.includes(t));
        return [cells.map((n, c) => n >= 0 && Math.floor(c / teams.length) === d && who.includes(teams[c % teams.length]!) ? 1 : 0)];
      }) : []);
      screens++;
      assert.ok(!givenAway(equations, c => cells[c]! < 5), JSON.stringify({ cells, chosen }));
    };
    attack([]);
    const chosen = teams.filter(t => random() < 0.4 && rows.some(([, team]) => team === t));
    if (chosen.length) { now = answers.filter({ kind: "keep", column: "team", names: chosen }).map((a, i) => a ?? now[i]!); attack(chosen); }
  }
  assert.ok(screens > 1000 && hidden > 5000);
});

test("a projection is hidden with the number it follows", () => {
  const plan = { ...people, label: "Expected" }, t = table({ ...small, asOf: "2026-02-28", hide: { below: 5, count: "people" }, columns: { month: small.columns.month!, team: small.columns.team!, people, plan } },
    { month: ["2026-02", "2026-02", "2026-02", "2026-03", "2026-03", "2026-03"], team: ["A", "B", "C", "A", "B", "C"], people: [90, 40, 3, null, null, null], plan: [null, null, null, 91, 42, 2] });
  const [a] = new Answers(t, [{ value: "people", by: "team", eachDate: true, ahead: "plan" }]).all();
  assert.deepEqual([...a!.values], [90, NaN, NaN, 91, NaN, NaN]);
  assert.equal(a!.status[5], STATUS.hidden);
});

test("more names don't give a hidden number away, when another hidden one has no place in the chart", () => {
  const jobs = Array.from({ length: 14 }, (_, i) => `T${i + 10}`), row = (month: string, team: string, people: number): [string, string, number] => [month, team, people];
  const rows = [...jobs.flatMap((job, i) => [row("2026-01", job, i === 13 ? 6 : 99 - i), row("2026-02", job, 99 - i)]), row("2026-01", "Gone", 3)]; // It has no rows by the latest month.
  const answers = new Answers(monthly({ below: 5, count: "people" }, rows, "last"), [{ value: "people", by: "team", isCompared: true, most: 12 }]);
  answers.all();
  const [few] = answers.filter({ kind: "keep", column: "team", names: ["T10"] }, { kind: "moment", at: answers.dates[0]! }), [all] = answers.filter({ kind: "most", question: 0, most: 62 });
  assert.equal(names(few!).at(-1), "others 3"); assert.equal(few!.status.at(-1), STATUS.hidden, "two of the three show in the longer list, so their total would give the third away");
  assert.deepEqual(names(all!).filter((_, k) => all!.status[k] === STATUS.hidden), ["T23"]);
});

test("a missing number doesn't cover for a hidden one", () => {
  const amounts = (counts: number[], pays: (number | null)[], most?: number) => new Answers(table({ ...small, hide: { below: 5, count: "people" }, columns: { month: small.columns.month!, team: small.columns.team!, people, pay: { ...people, label: "Pay" } } },
    { month: counts.map(() => "2026-01"), team: counts.map((_, i) => `T${i}`), people: counts, pay: pays }), [{ value: "pay", by: "team", most }]).all()[0]!;
  assert.deepEqual([...amounts([2, 6, 50, 60], [70, null, 500, 600]).values], [600, NaN, NaN, NaN]);
  // Two are left for "Others": the hidden one and the missing one.
  assert.equal(amounts([50, 60, 70, 2, 6], [500, 600, 700, 70, null], 4).status.at(-1), STATUS.hidden);
});

test("long numbers are shortened as little as it takes, and one chart writes them all the same way", () => {
  for (const [code, numbers, reads] of [
    ["$,.2f", [25159.25, 80.5], "$25,159.25 $80.50"], // Short enough already.
    ["$,.2f", [125159.25, 80], "$125,159 $80"], // Cents go first.
    ["$,.2f", [5989204113.27, 86e6], "$5,989M $86M"], ["$,.2f", [12345678.12, 45000], "$12.35M $0.05M"], ["$,.2f", [5989204113.27, 4500], "$5,989M less than $1M"],
    ["$,.0f", [-12345678], "−$12.3M"], [",.0f", [1234567890, -88e6], "1,235M −88M"], ["$,.0f", [3.4e15], "$3,400T"], ["$,.1f millions", [5989.2e6], "$5,989.2M"], [".1%", [123456], "12345600.0%"],
  ] as const) {
    const short = fitted(format(code), numbers);
    assert.equal(numbers.map(short.short).join(" "), reads);
  }
  assert.equal(fitted(format("$,.2f"), [0, NaN]).code, "$,.2f");
  // Any size, with any limit a chart uses.
  for (let power = 0; power < 15; power += 0.25) for (const code of [",.0f", "$,.2f", ",.1f thousands"]) for (const longest of [6, 10]) {
    const value = 1.2345 * 10 ** power, usual = format(code), short = fitted(usual, [value], longest), text = short.short(value);
    if (usual.short(value).length <= longest) assert.equal(short, usual); else if (!text.startsWith("less")) assert.ok(text.length <= longest, `${usual.short(value)} became ${text}`);
    const read = Number(text.replace(/[$,KMBT]/g, "")) * { thousands: 1e3, millions: 1e6, billions: 1e9, trillions: 1e12, "": 1 }[short.unit.split(" ")[0]!]!;
    if (!text.startsWith("less")) assert.ok(Math.abs(read / value - 1) < 0.06 || Math.abs(read - value) <= usual.step, `${value} became ${text}`);
  }
});

test("with numbers below zero, both ends show, and the ones closest to zero are joined", () => {
  const change = { A: 19, B: 11, C: 3, D: 1, E: -2, F: -14, G: -27 }, columns = { month: small.columns.month!, team: small.columns.team!, people: { ...people, label: "Change" } };
  const [answer] = new Answers(table({ ...small, columns }, { month: Object.keys(change).map(() => "2026-10"), team: Object.keys(change), people: Object.values(change) }), [{ value: "people", by: "team", most: 5 }]).all();
  assert.deepEqual([answer!.items.map(item => "name" in item ? item.name : item.others), [...answer!.values], answer!.largerInOthers], [["A", "B", "F", "G", 3], [19, 11, -14, -27, 2], false]);
});

test("a card's open row counts exactly what a filter on its name does, and only for the charts in the card", () => {
  const within = { key: "\0row 0", by: "team" }, other = { key: "\0row 1", by: "spare" }, ask = (within?: Question["within"]): Question[] => [{ value: "people", by: "spare", ...(within && { within }) }, { value: "people", eachDate: true, ...(within && { within }) }];
  const t = table(small, input), rows = new Answers(t, [...ask(within), ...ask(), ...ask(other)], ["team"]), plain = new Answers(t, ask(), ["team"]), say = (all: (Answer | null)[]) => all.map(a => a && [a.items.map(item => isOthers(item) ? "" : item.name), [...a.values], [...a.status]]);
  const whole = rows.all(); plain.all();
  for (const name of ["A", "B", "A"]) {
    const found = rows.filter({ kind: "keep", column: within.key, names: [name] });
    assert.deepEqual(say(found.slice(0, 2)), say(plain.filter({ kind: "keep", column: "team", names: [name] })));
    assert.deepEqual(found.slice(2), [null, null, null, null]);
  }
  // A filter still reaches all of them, and the row stays open.
  const both = rows.filter({ kind: "keep", column: "team", names: ["A", "B"] });
  assert.deepEqual(say(both.slice(0, 2)), say(plain.filter({ kind: "keep", column: "team", names: ["A"] }))); assert.notDeepEqual(say(both.slice(2, 4)), say(whole.slice(2, 4)));
  assert.throws(() => new Answers(t, Array.from({ length: 31 }, (_, i): Question => ({ value: "people", within: { key: `\0row ${i}`, by: "team" } }))), /room for 31 filters/);
});

test("with small counts hidden, a card's open row and the charts outside it have the same ranges", () => {
  for (let seed = 1; seed < 60; seed++) {
    const next = random(seed), pick = (many: number) => Math.floor(next() * many), many = 60 + pick(200), column = (names: string) => Array.from({ length: many }, () => names[Math.floor(next() ** 1.2 * 3)]!);
    const t = table({ source: "Test", asOf: "2026-12-31", hide: { below: 5 }, columns: { clinic: { type: "category", label: "Clinic" }, role: { type: "category", label: "Role" }, pay: { type: "number", label: "Pay", format: ",.0f", across: "none" } } }, { clinic: column("ABC"), role: column("xyz"), pay: Array.from({ length: many }, () => pick(100)) });
    const within = { key: "\0row 0", by: "clinic" }, answers = new Answers(t, [{ value: "pay", by: "clinic", shape: {} }, { value: "pay", by: "role", shape: {}, within }], ["clinic"]);
    let all: (Answer | null)[] = answers.all();
    for (const name of "ABC") { all = answers.filter({ kind: "keep", column: within.key, names: [name] }).map((a, i) => a ?? all[i]!); assert.deepEqual([...all[0]!.spread!.starts], [...all[1]!.spread!.starts], `${seed} ${name}`); }
  }
});
