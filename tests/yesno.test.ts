// Yes or no columns: true, false, or nothing when nobody knows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers } from "../src/data/answer.ts";
import { table, type ColumnSpec, type TableSpec } from "../src/data/table.ts";

const spec = (passed: object = {}): TableSpec => ({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, rule: { type: "category", label: "Rule" }, passed: { type: "yesno", label: "Result", yes: "Pass", no: "Fail", ...passed } as ColumnSpec } });
const DATA = { month: ["2026-01", "2026-02", "2026-02", "2026-02", "2026-02"], rule: ["Zoom", "Zoom", "Zoom", "Alt text", "Contrast"], passed: [false, true, false, true, null] };
const made = (given: object = {}, data: Record<string, unknown> = {}) => table(spec(given), { ...DATA, ...data } as never);

test("a yes or no column becomes the share of the known ones that are yes, and counts of all three", () => {
  const { spec } = made(), rate = spec.rates!.passed!, [yes, known] = rate.divide;
  assert.deepEqual([rate.label, rate.answer!.yes, rate.answer!.no], ["Result", "Pass", "Fail"]);
  const ask = (given: object, eachDate = false) => new Answers(made(given), [{ value: "passed", by: "rule", eachDate, also: [yes, known, rate.answer!.unknown].map(value => ({ value })) }]).all()[0]!;
  const now = ask({}), at = (name: string) => { const k = now.items.findIndex(item => "name" in item && item.name === name); return [now.values[k], ...now.also.map(a => a.values[k])]; };
  assert.deepEqual([at("Zoom"), at("Alt text"), at("Contrast")], [[0.5, 1, 2, 0], [1, 1, 1, 0], [NaN, NaN, 0, 1]], "only the latest date counts, and nobody knowing isn't a no");
  const all = ask({ overTime: "sum" });
  assert.deepEqual(all.also[1]!.values[all.items.findIndex(item => "name" in item && item.name === "Zoom")], 3);
});

test("a gap from pandas, which is NaN, is one that nobody knows", () => {
  const { numbers, spec } = made({}, { passed: [true, NaN, undefined, null, false] });
  assert.deepEqual([...numbers[spec.rates!.passed!.answer!.unknown]!], [0, 1, 1, 1, 0]);
});

test("anything that isn't true, false or nothing is refused", () => {
  assert.throws(() => made({}, { passed: [1, 0, 1, 0, 1] }), /"passed" has 1 in row 1\. Send true or false, or null/);
  assert.throws(() => made({}, { passed: ["yes", "no", "yes", "no", "yes"] }), /Send true or false/);
  assert.throws(() => made({}, { passed: [true] }), /^SpecError: Column "passed" has 1 rows/);
  const { rule: _, ...rest } = DATA;
  assert.throws(() => table(spec(), rest as never), /Data came for: month, passed\./, "the counts behind it are never listed");
  assert.throws(() => made({ yes: "Pass", no: " Pass " }), /two different words/);
  assert.throws(() => made({ yes: "" }), /two different words/);
  assert.throws(() => made({ overTime: "all" }), /Say which dates count/);
  assert.throws(() => made({ format: "," }), /format/);
  assert.throws(() => new Answers(made(), [{ value: "nothing" }]), error => !String(error).includes("\0"), "the counts behind it are never listed");
});
