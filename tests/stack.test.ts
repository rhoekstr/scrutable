import assert from "node:assert/strict";
import { test } from "node:test";
import { aboveOf } from "../src/draw/stack.ts";

test("a county in two districts keeps the one people are in, and otherwise brings both", () => {
  const homes = (pairs: [string, string][]) => new Map(pairs.map(([place, name]) => [place, { name }])), layer = (column: string, pairs: [string, string][]) => ({ column, homes: homes(pairs) });
  const areas = { layers: [layer("state", [["Katy", "Texas"], ["Spring", "Texas"]]), layer("district", [["Katy", "District 7"], ["Spring", "District 18"]]), layer("county", [["Katy", "Harris"], ["Spring", "Harris"]])] };
  const steps = [{ zoom: { areas } }, {}, {}, {}] as unknown as Parameters<typeof aboveOf>[0], chosen = (names: string[]) => new Map([["district", new Set(names)]]);
  assert.deepEqual(aboveOf(steps, 2, ["Harris"], chosen([])), [["state", ["Texas"]], ["district", ["District 7", "District 18"]]]);
  assert.deepEqual(aboveOf(steps, 2, ["Harris"], chosen(["District 18"])), [["state", ["Texas"]], ["district", ["District 18"]]]);
});
