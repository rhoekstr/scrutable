import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers } from "../src/data/answer.ts";
import { format, readDate } from "../src/data/format.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { madeUp, spec } from "./made-up.ts";

const small: TableSpec = {
  source: "Test", asOf: "2026-02-28", date: "month",
  columns: {
    month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" },
    spare: { type: "category", label: "Spare" }, topics: { type: "groups", label: "Topics" },
    people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" },
  },
};
const input = {
  month: ["2026-02", "2026-01", "2026-01", "2026-02", "2026-02"], team: ["B", "A", "A", "A", "C"], spare: ["x", "y", "z", "x", "y"],
  topics: [["Wages", "Safety"], ["Safety"], ["Safety"], [], ["Safety", "Wages"]], people: [5, 2, 3, null, 1],
};

test("matching rows are added up, and unused columns are dropped", () => {
  const { small: kept, startedWith } = new Answers(table(small, input), [{ value: "people", by: "team" }]);
  assert.equal(startedWith, 5);
  assert.equal(kept.rows, 4);
  assert.deepEqual(Object.keys(kept.coded), ["team"]);
  assert.deepEqual([...kept.starts], [0, 1, 4]);
});

test("missing stays missing, and is never zero", () => {
  const [answer] = new Answers(table(small, input), [{ value: "people", by: "team" }]).all();
  assert.deepEqual([...answer!.values], [NaN, 5, 1]);
  assert.deepEqual([...answer!.partial], [1, 0, 0]);
});

test("choosing one group keeps every intersection with it", () => {
  const answers = new Answers(table(small, input), [{ value: "people" }], ["topics"]);
  assert.deepEqual([...answers.filter({ kind: "keep", column: "topics", names: ["Wages"] })[0]!.values], [6]);
  assert.deepEqual([...answers.filter({ kind: "keep", column: "topics", names: ["Safety and Wages"] })[0]!.values], [6]);
  assert.ok(Number.isNaN(answers.filter({ kind: "keep", column: "topics", names: ["None of these"] })[0]!.values[0]));
});

test("a chart keeps what was chosen in it, and adds up the rest", () => {
  const answers = new Answers(table(spec, madeUp(5000, { missing: 0 })), [{ value: "employees", by: "department", most: 3 }, { value: "employees" }]);
  const [first, total] = answers.all();
  assert.equal(first!.names.at(-1), "All others (7)");
  assert.equal(first!.values.reduce((a, b) => a + b), total!.values[0]);
  const [after] = answers.filter({ kind: "keep", column: "department", names: ["Water"] });
  assert.ok(after!.names.includes("Water"));
  assert.equal(after!.values.reduce((a, b) => a + b), total!.values[0]);
});

test("problems are explained to the person building the page", () => {
  const bad = (change: object, data: object = {}, says: RegExp) => assert.throws(() => table({ ...small, ...change }, { ...input, ...data }), says);
  bad({ source: "" }, {}, /where the data comes from/);
  bad({ asOf: "last week" }, {}, /asOf/);
  bad({}, { people: [1, 2, "3", 4, 5] }, /"3" in row 3/);
  bad({}, { people: [1, 2] }, /2 rows/);
  bad({}, { month: ["2026-01", "Jan", "2026-01", "2026-02", "2026-02"] }, /"Jan"/);
  bad({}, { month: ["2026-01-05", "2026-01", "2026-01", "2026-02", "2026-02"] }, /mixes months and days/);
  bad({}, { team: ["A", "", "A", "A", "A"] }, /empty/);
  bad({}, { team: { codes: [0, 1, 2, 0, 0], names: ["A", "B"] } }, /only 2 names/);
  bad({ rates: { r: { label: "R", format: ",.0f", divide: ["people", "team"] } } }, {}, /isn't a number column/);
  assert.throws(() => new Answers(table(small, input), [{ value: "team" }]), /Choose one of: people/);
  assert.throws(() => new Answers(table(small, input), [{ value: "people", by: "month" }]), /can't split/);
});

test("numbers read the same way everywhere", () => {
  const money = format("$,.1f millions");
  assert.equal(money.short(4230000), "$4.2M");
  assert.equal(money.spoken(4230000), "4.2 million dollars");
  assert.equal(money.short(30000), "less than $0.1M");
  assert.equal(money.short(0), "$0.0M");
  assert.equal(money.short(-4230000), "−$4.2M");
  assert.equal(money.unit, "millions of dollars");
  assert.equal(format(".1%").short(0.1236), "12.4%");
  assert.equal(format(".1%").spoken(0.1236), "12.4 percent");
  assert.equal(format(",.0f").short(NaN), "No data");
  assert.throws(() => format("0.0"), /isn't a number format/);
  assert.equal(readDate("2026-10"), "Oct 2026");
  assert.equal(readDate("2026-10-31"), "Oct 31, 2026");
});
