// The ways to send data that save people a step: an object for each row, and a whole dashboard as JSON.
import assert from "node:assert/strict";
import { test } from "node:test";
import { phasesFrom } from "../src/data/phases.ts";
import { table, type TableSpec } from "../src/data/table.ts";

const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, sales: { type: "number", label: "Sales", format: "$,.0f", overTime: "sum" } } };
const rows = [{ month: "2026-11", team: "North", sales: 10, extra: true }, { month: "2026-12", team: "South", sales: null }];

test("an object for each row is the same as a list for each column", () => {
  assert.deepEqual(table(spec, rows), table(spec, { month: ["2026-11", "2026-12"], team: ["North", "South"], sales: [10, null] }));
  assert.throws(() => table({ ...spec, columns: { ...spec.columns, region: { type: "category", label: "Region" } } }, rows), /Column "region" is described, and no row has it\. The first row has: month, team, sales, extra\.$/);
  assert.throws(() => table(spec, rows.map(({ sales, ...row }) => ({ ...row, "sales\r": sales }))), /no row has it\..* That one has a hidden character, such as a line ending\. Trim the names\.$/s);
});

test("numbers add up unless they're percents, which have to say", () => {
  assert.equal((table(spec, rows).spec.columns.sales as { across: string }).across, "sum");
  const share = { type: "number", label: "Share", format: ".1%", overTime: "last" } as const;
  assert.throws(() => table({ ...spec, columns: { ...spec.columns, sales: share } }, rows), /"sales" is a percent, and percents can't be added up\. Send its two halves as number columns, and divide them in rates\./);
  assert.ok(table({ ...spec, columns: { ...spec.columns, sales: { ...share, across: "none" } } }, rows));
});

test("a log with an object for each action gives the same phases", () => {
  const log = [{ request: "1", step: "Review", at: "2026-03-01", office: "East" }, { request: "1", step: "Issued", at: "2026-03-04", office: "East" }, { request: "2", step: "Review", at: "2026-03-02", office: "West" }], of = (name: keyof typeof log[number]) => log.map(row => row[name]);
  for (const dates of ["started", "moved"] as const) {
    const more = { asOf: "2026-03-31", done: ["Issued"], dates }, made = phasesFrom(log, { ...more, item: "request", phase: "step", time: "at", also: { office: { label: "Office" } } });
    assert.deepEqual(made, phasesFrom({ item: of("request"), phase: of("step"), time: of("at") }, { ...more, also: { office: { label: "Office", names: of("office") } } }));
    const { data, ...described } = made;
    assert.ok(table({ source: "Test", asOf: "2026-03-31", ...described }, data));
  }
  assert.throws(() => phasesFrom(log, { asOf: "2026-03-31", item: "id", phase: "step", time: "at" }), /Say which name in each row has the item.*It's "id", and the first row has: request, step, at, office\./);
});

test("a number or text where a date, or an ID, should be says what to send", () => {
  const with_ = (over: object) => () => table(spec, [{ ...rows[0], ...over }]);
  assert.throws(with_({ month: "2026-11-01T09:00" }), /Write dates as text, 2026-10 or 2026-10-31, without the time\./);
  assert.throws(with_({ team: 7 }), /"team" has the number 7, and its type is "category"\. Send text, such as "7"\./);
});
