// What Setup code keeps while a dashboard shows.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { setupPart } from "../src/draw/parts.ts";
import { table } from "../src/data/table.ts";
import "../src/parts/setup.ts";

test("setup code lets the table go, so its unused columns don't stay in memory", async () => {
  setFlagsFromString("--expose_gc");
  const collect = runInNewContext("gc") as () => void;
  const make = () => {
    const made = table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", overTime: "last" } } }, [{ month: "2026-12", team: "North", people: 1 }]);
    return { kept: setupPart()!.make({ table: made, views: [{ kind: "bars", title: "People", value: "people", by: "team" }], inside: [undefined] }), table: new WeakRef(made) };
  };
  const { kept, table: made } = make();
  for (let i = 0; i < 5 && made.deref(); i++) { await new Promise(done => setTimeout(done)); collect(); }
  assert.equal(made.deref(), undefined);
  assert.equal(typeof kept, "function");
});
