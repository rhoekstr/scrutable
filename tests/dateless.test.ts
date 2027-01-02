// A table without dates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers } from "../src/data/answer.ts";
import { isDated, table, type ColumnSpec, type TableSpec } from "../src/data/table.ts";

const columns: Record<string, ColumnSpec> = { team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f" }, age: { type: "number", label: "Age", format: ",.0f", across: "none" }, passed: { type: "yesno", label: "Passed" } };
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", columns, rates: { each: { label: "People for each year of age", format: ",.1f", divide: ["people", "years"] } } };
const made = (change: Partial<TableSpec> = {}) => table({ ...spec, columns: { ...columns, years: { type: "number", label: "Years", format: ",.0f" } }, ...change }, { team: ["A", "A", "B"], people: [1, 2, 10], years: [1, 1, 5], age: [30, 40, 50], passed: [true, false, null] });

test("a rate can count something once without dates", () => {
  const made = table({ source: "Test", asOf: "2026-12-31", columns: { who: { type: "category", label: "Who" }, n: { type: "number", label: "N", format: ",.0f" }, one: { type: "number", label: "People", format: ",.0f" } }, rates: { each: { label: "N for each", format: ",.1f", divide: ["n", "one"], once: ["who"] } } }, [{ who: "A", n: 1, one: 1 }, { who: "A", n: 2, one: 1 }, { who: "B", n: 3, one: 1 }]);
  assert.equal(made.rows, 3);
});

test("a column nobody described doesn't set how many rows there are", () => {
  const spec = { source: "Test", asOf: "2026-12-31", columns: { name: { type: "category", label: "Name" }, n: { type: "number", label: "N", format: ",.0f" } } } as const;
  assert.equal(table(spec, { id: [1], name: ["A", "B"], n: [1, 2] } as never).rows, 2);
  for (const name of [{ length: 1e20 }, { codes: null }]) assert.throws(() => table(spec, { name, n: [1, 2] } as never), /"name" must be a list of values/);
});

test("every row counts, and nobody has to say how dates combine", () => {
  const sent = made(), [teams, each, passed] = new Answers(sent, [{ value: "people", by: "team" }, { value: "each" }, { value: "passed" }]).all();
  assert.equal(isDated(sent.spec), false);
  assert.deepEqual([...teams!.values], [10, 3]); assert.equal(each!.values[0], 13 / 7); assert.equal(passed!.values[0], 0.5);
});

test("it's the same with a list of rows, with codes, and with an overTime that says nothing", () => {
  const two = { team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", overTime: "running" } } as const;
  for (const data of [[{ team: "A", people: 4 }, { team: "B", people: 9 }], { team: { codes: [0, 1], names: ["A", "B"] }, people: [4, 9] }]) assert.deepEqual([...new Answers(table({ source: "Test", asOf: "2026-12", columns: two }, data), [{ value: "people", by: "team" }]).all()[0]!.values], [9, 4]);
});

test("a date column needs to be named, and a name needs a date column", () => {
  const month = { type: "date", label: "Month" } as const;
  assert.throws(() => table({ source: "Test", asOf: "2026-12-31", columns: { month, ...columns } }, {}), /"month" is a date column\. Add date: "month" to the table, or each: "month"/);
  assert.throws(() => made({ date: "month" }), /date: "month" must name a column with type "date"\. If the data has no dates, leave date out\./);
  assert.throws(() => table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { month, ...columns } }, {}), /must name a column with type "date"\.$/);
  assert.throws(() => table({ source: "Test", columns } as never, {}), /Add asOf/);
  assert.throws(() => table({ source: "Test", asOf: "2026-12-31", columns: { team: columns["team"]! } }, { team: [] }), /The table has no rows/);
});

test("with dates, a number still has to say how they combine", () => {
  assert.throws(() => table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, people: columns["people"]! } }, { month: ["2026-12"], people: [1] }), /Say how "people" adds up/);
});

test("a wrong length for a second date is named, and a rate can count by one", () => {
  const columns = { opened: { type: "date", label: "Opened" }, closed: { type: "date", label: "Closed", each: "month" }, cost: { type: "number", label: "Cost", format: ",.0f", overTime: "sum" }, cases: { type: "number", label: "Cases", format: ",.0f", overTime: "sum" } } as const;
  const rows = [{ opened: "2026-10", closed: "2026-11-02", cost: 10, cases: 1 }, { opened: "2026-10", closed: "2026-11-09", cost: 20, cases: 1 }, { opened: "2026-10", closed: "2026-12-01", cost: 30, cases: 1 }];
  assert.throws(() => table({ source: "Test", asOf: "2026-12", columns: { closed: { type: "date", label: "Closed", each: "months" as "month" }, cases: { type: "number", label: "Cases", format: ",.0f" } } }, rows), /"closed" has each: "months"\. Use .*month/);
  const made = table({ source: "Test", asOf: "2026-12", date: "opened", columns, rates: { each: { label: "Cost for each month", format: ",.0f", divide: ["cost", "cases"], once: ["closed"] } } }, rows);
  assert.equal(new Answers(made, [{ value: "each" }]).all()[0]!.values[0], 30, "60 over two months");
});

test("a second date keeps its order around a chosen month, and in a survey", () => {
  const months = Array.from({ length: 40 }, (_, i) => `${2023 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`), rows = months.flatMap((closed, i) => ["Yes", "No"].map(answer => ({ opened: "2026-10", closed, answer, n: i % 7 + 1 })));
  const made = table({ source: "Test", asOf: "2026-12", date: "opened", columns: { opened: { type: "date", label: "Opened" }, closed: { type: "date", label: "Closed", each: "month" }, answer: { type: "category", label: "Answer" }, n: { type: "number", label: "N", format: ",.0f", overTime: "sum" } } }, rows), all = made.coded.closed!.names;
  const answers = new Answers(made, [{ value: "n", by: "closed", most: 11, around: 10, isCompared: true }, { value: "n", by: "closed", answers: { column: "answer", order: ["No", "Yes"] } }], ["closed"]), places = (at: number) => answers.all()[at]!.items.flatMap(item => "name" in item && all.includes(item.name) ? [all.indexOf(item.name)] : []);
  const inOrder = (list: number[]) => { assert.ok(list.length > 5); assert.deepEqual(list, list.toSorted((a, b) => a - b)); };
  inOrder(places(0)); inOrder(places(1)); answers.filter({ kind: "keep", column: "closed", names: ["Mar 2024", "Apr 2024"] }); const near = places(0); inOrder(near); assert.ok(near.includes(14) && near.includes(15)); assert.equal(answers.all()[0]!.before, near[0], "how many are over them");
});
