// Finding names and dates from what people type.
import assert from "node:assert/strict";
import { test } from "node:test";
import { findNames, rangesIn, readTyped } from "../src/data/find.ts";

const named = (...names: string[]) => names.map(name => ({ column: "place", name })), found = (typed: string, ...names: string[]) => findNames(typed, named(...names)).map(f => f.name);

test("names that start with the words come first, then ones with a word that does, then the rest", () => {
  assert.deepEqual(found("no", "Illinois", "North", "Not known", "Port North"), ["North", "Not known", "Port North", "Illinois"]);
  assert.deepEqual(found("dak n", "North Dakota", "South Dakota"), ["North Dakota"]);
  assert.deepEqual(found("", "B", "A"), ["B", "A"]); assert.deepEqual(found("  ", "B"), ["B"]);
});

test("capitals, accents and punctuation don't matter", () => {
  assert.deepEqual(found("CANON", "Cañon City"), ["Cañon City"]);
  assert.deepEqual(found("doña ana", "Dona Ana County, New Mexico"), ["Dona Ana County, New Mexico"]);
  assert.deepEqual(found("fire fighter", "Fire-fighter"), ["Fire-fighter"]);
  assert.deepEqual(found("?", "What?"), []); assert.deepEqual(found("zebra", "Fire"), []);
});

test("dates read the ways people write them", () => {
  for (const typed of ["Mar 2024", "march 2024", "3/2024", "03-2024", "2024-03", "2024/3", "March, 2024", "Mar. 2024"]) assert.equal(readTyped(typed, false, false), "2024-03", typed);
  for (const typed of ["Mar 5, 2024", "5 March 2024", "March 5th, 2024", "3/5/2024", "2024-03-05", "5th of March 2024"]) {
    assert.equal(readTyped(typed, true, true), "2024-03-05", typed);
    assert.equal(readTyped(typed, true, false), "2024-03", `${typed}, for a table of months`);
  }
});

test("a year, a quarter or a month starts on its first day and ends on its last", () => {
  const both = (typed: string, hasDays: boolean) => [readTyped(typed, false, hasDays), readTyped(typed, true, hasDays)];
  assert.deepEqual(both("2024", false), ["2024-01", "2024-12"]); assert.deepEqual(both("2024", true), ["2024-01-01", "2024-12-31"]);
  assert.deepEqual(both("Q1 2024", false), ["2024-01", "2024-03"]); assert.deepEqual(both("2024 q4", true), ["2024-10-01", "2024-12-31"]);
  assert.deepEqual(both("Feb 2024", true), ["2024-02-01", "2024-02-29"]); assert.deepEqual(both("Feb 2023", true), ["2023-02-01", "2023-02-28"]);
});

test("what isn't a date isn't guessed at", () => {
  for (const typed of ["", "soon", "March", "3/5", "3/5/24", "13/2024", "Feb 30, 2024", "25/12/2024", "Q5 2024", "Q0 2024", "2024 2025", "1 2 3 2024", "Fire 2024", "Ma 2024", "Mar Apr 2024"]) assert.equal(readTyped(typed, false, true), undefined, typed);
});

const months = (years: number) => Array.from({ length: years * 12 }, (_, i) => `${2020 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);
const days = (from: string, count: number) => Array.from({ length: count }, (_, i) => new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10));
test("the ranges with a button are shorter than the data, and end with its newest date", () => {
  assert.deepEqual(rangesIn(months(7)), [{ name: "Latest 3 months", from: "2026-10", to: "2026-12" }, { name: "Latest 12 months", from: "2026-01", to: "2026-12" }, { name: "Latest 5 years", from: "2022-01", to: "2026-12" }]);
  assert.deepEqual(rangesIn(months(1)).map(r => r.name), ["Latest 3 months"]);
  assert.deepEqual(rangesIn(days("2024-01-01", 1096)), [{ name: "Latest 30 days", from: "2026-12-02", to: "2026-12-31" }, { name: "Latest 3 months", from: "2026-10-01", to: "2026-12-31" }, { name: "Latest 12 months", from: "2026-01-01", to: "2026-12-31" }]);
  assert.deepEqual(rangesIn(days("2026-02-01", 28)), [{ name: "Latest 7 days", from: "2026-02-22", to: "2026-02-28" }]);
  assert.deepEqual(rangesIn(days("2025-12-01", 90)).map(r => [r.name, r.from]), [["Latest 7 days", "2026-02-22"], ["Latest 30 days", "2026-01-30"]]);
  assert.deepEqual(["2026-04-30", "2026-06-30", "2026-02-28", "2026-05-31", "2026-05-15"].map(end => rangesIn(days("2025-06-01", (Date.parse(end) - Date.parse("2025-06-01")) / 864e5 + 1)).find(r => r.name === "Latest 3 months")!.from), ["2026-02-01", "2026-04-01", "2025-12-01", "2026-03-01", "2026-02-16"], "whole months, when they end with one");
  // Once a year, so three months would be one date.
  assert.deepEqual(rangesIn(["2020-01", "2021-01", "2022-01", "2023-01", "2024-01", "2025-01", "2026-01"]).map(r => r.name), ["Latest 5 years"]);
  assert.deepEqual(rangesIn(["2026-01"]), []); assert.deepEqual(rangesIn(["2026-01", "2026-02"]), []);
});
