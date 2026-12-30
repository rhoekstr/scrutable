// An app's own sentences, with answers made by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { STATUS, type Answer } from "../src/data/answer.ts";
import { list } from "../src/data/error.ts";
import { format } from "../src/data/format.ts";
import { checkSentence, fillAll } from "../src/draw/sentence.ts";
import type { AnyView, Settled } from "../src/draw/view.ts";

const { ok, hidden } = { ok: 0, hidden: STATUS.hidden };
/** Two names on four dates, and the last one is projected. */
const LINES = { items: [{ name: "North" }, { name: "South" }], dates: ["2026-01", "2026-02", "2026-03", "2026-04"], projected: 3, values: [5, 1, 9, 4, 7, 2, 99, 99] };
const BARS = { items: [{ name: "North" }, { name: "South" }, { name: "East" }], dates: ["2026-03"], projected: 1, values: [5, 1, 3] };
const say = (sentence: string, answer: object, extras: object = {}) => {
  const { values, ...rest } = answer as { values: number[] }, whole = { status: values.map(() => ok), covers: [{ column: "n", from: "2026-01", to: "2026-03" }], also: [], ...rest, values } as unknown as Answer;
  return fillAll(sentence, whole.dates.length > 1, { shown: { answer: whole, extras, format: format(",.0f"), label: "Riders" } as unknown as Settled, labelOf: name => name });
};

test("each line says its own numbers, and projections don't count", () => {
  assert.equal(say("{name}: {value.earliest} to {value.latest}, {value.lowest} to {value.highest} in {date.highest}", LINES), "North: 5 to 7, 5 to 9 in Feb 2026. South: 1 to 2, 1 to 4 in Feb 2026.");
  assert.equal(say("{name} ends at {value.latest}!", { ...LINES, items: [{ name: "North" }, { others: 7 }] }), "North ends at 7! Others (7) ends at 2!");
});

test("a missing number is left out of the highest, and one that's asked for brings the built-in sentence back", () => {
  const gaps = { ...LINES, values: [5, 1, NaN, 4, 7, NaN, 99, 99] };
  assert.equal(say("{name}: {value.highest}.", gaps), "North: 7. South: 4.");
  assert.equal(say("{name}: {value.latest}.", gaps), "");
  assert.equal(say("{value.highest}", { ...LINES, status: [ok, ok, ok, hidden, ok, ok, ok, ok] }), "");
  assert.equal(say("{value.highest}", { ...BARS, values: [NaN, NaN, NaN] }), "");
  assert.equal(say("{value.highest}", { ...BARS, values: [5, NaN, NaN] }), "", "one bar has no highest");
  assert.equal(say("{date.latest}", gaps), ""); assert.equal(say("From {value.earliest}", { ...LINES, projected: 1 }), "");
});

test("bars say only what can't be wrong", () => {
  assert.equal(say("{name.highest}, {value.highest}, {name.lowest}, {value.lowest}", BARS), "North, 5, South, 1.");
  const others = { ...BARS, items: [{ name: "North" }, { name: "South" }, { others: 4 }] };
  assert.equal(say("{name.highest}", others), "North."); assert.equal(say("{name.lowest}", others), "");
  assert.equal(say("{name.highest}", { ...others, largerInOthers: true }), "");
  assert.equal(say("{name.highest}", { ...BARS, leftOut: 2 }), "");
  assert.equal(say("{name.highest}", { ...BARS, values: [5, 5, 3] }), "", "two bars tie");
  assert.equal(say("{value.highest}", { ...BARS, values: [5, 5, 3] }), "5.");
});

test("a target, a comparison or an earlier period is for the latest date, or isn't said", () => {
  const at = (k: number) => [0, 0, 0, 0, 40, 50][k]!;
  assert.equal(say("{name}: {earlier}, {compare}.", LINES, { before: { at }, compare: { at } }), "North: 40, 40. South: 50, 50.");
  assert.equal(say("{earlier}", LINES), ""); assert.equal(say("{target.min}", LINES), "");
});

test("what a sentence can have depends on the chart, and one that never changes is refused", () => {
  const check = (view: object) => { try { checkSentence({ kind: "trend", title: "T", value: "n", ...view } as AnyView); return ""; } catch (e) { return (e as Error).message; } };
  for (const sentence of [undefined, null, false]) assert.equal(check({ sentence }), "");
  assert.match(check({ sentence: "{name} goes up." }), /has only \{name\} in braces/);
  assert.match(check({ sentence: "Up." }), /has nothing in braces/);
  assert.equal(check({ sentence: "{earlier}", earlier: true }), ""); assert.match(check({ sentence: "{earlier}" }), /\{earlier\}, which this chart doesn't have/);
  assert.equal(check({ kind: "level", compare: "plan", sentence: "{value} of {compare}" }), ""); assert.match(check({ kind: "bars", sentence: "{value.latest}" }), /Use \{name\.highest\}/);
});

test("a message lists up to 15 things, and counts the rest", () => {
  const names = Array.from({ length: 16 }, (_, i) => `n${i + 1}`);
  assert.match(list(names.slice(0, 15)), /n15$/); assert.match(list(names), /n12, and 4 more$/);
});
