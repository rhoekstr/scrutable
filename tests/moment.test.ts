import assert from "node:assert/strict";
import { test } from "node:test";
import { Answers, isOthers, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import type { Filter } from "../src/data/filter.ts";
import { table } from "../src/data/table.ts";
import { madeUp, spec } from "./made-up.ts";

const input = madeUp(20_000, { dates: 24 });
const questions: Question[] = [
  { value: "hires", eachDate: true }, { value: "hires", by: "department", most: 4 }, { value: "averagePay", earlier: true },
  { value: "hires", by: "job" }, { value: "hires", stages: ["department", "job"], most: 4 }, { value: "pay", by: "job", most: 3, shape: {} }, { value: "employees", also: [{ value: "hires" }] },
  { value: "hires", stages: ["job", "area"], most: 6 }, { value: "pay", by: "job", shape: {} },
];
const byName = ({ items, values }: Answer) => Object.fromEntries(items.map((item, k) => [isOthers(item) ? "Others" : item.name, values[k]]));
const load = (hide?: { below: number }) => new Answers(table({ ...spec, ...(hide && { hide }) }, input), questions, ["area"]);
const at = "2026-03", one = { kind: "dates", from: at, to: at } as const, all = { kind: "dates", from: "2025-01", to: "2026-12" } as const;

test("a moment has the same numbers as choosing that one date", () => {
  const steps = load(), picked = load();
  steps.all(); picked.all();
  const now = steps.filter({ kind: "moment", at }), same = picked.filter(one), [trend, , rate, jobs, , , both] = now;
  assert.equal(trend, null, "a chart over time doesn't change");
  assert.deepEqual(byName(jobs!), byName(same[3]!));
  for (const [a, b] of [[rate, same[2]], [both, same[6]]]) { assert.deepEqual(a!.values, b!.values); assert.deepEqual(a!.covers, b!.covers); }
  assert.equal(rate!.earlier!.from, "2025-03");
  assert.deepEqual(rate!.earlier, same[2]!.earlier);
  // Every name fits in the last two, so only their order could differ.
  const links = ({ flow }: Answer) => flow!.links.map(({ stage, from, to, value }) => [flow!.stages[stage]!.items[from], flow!.stages[stage + 1]!.items[to], value].map(x => JSON.stringify(x)).join()).sort();
  assert.deepEqual(links(now[7]!), links(same[7]!), "a Sankey chart is counted for the date");
  const curves = ({ items, spread }: Answer) => Object.fromEntries(items.map((item, k) => [JSON.stringify(item), [...spread!.steps.subarray(k * spread!.steps.length / items.length, (k + 1) * spread!.steps.length / items.length)]]));
  assert.deepEqual(curves(now[8]!), curves(same[8]!), "and so is a distribution");
});

test("names and their order stay the same from date to date, in every kind of answer", () => {
  const answers = load(), first = answers.all();
  for (const date of ["2025-01", "2025-09", "2026-12"]) {
    const now = answers.filter({ kind: "moment", at: date });
    for (const i of [1, 3, 5]) assert.deepEqual(now[i]!.items, first[i]!.items);
    now[4]!.flow!.stages.forEach((stage, s) => assert.deepEqual(stage.items, first[4]!.flow!.stages[s]!.items));
  }
});

test("the extent holds every date's numbers, and what they're compared with", () => {
  const answers = load(), [, bars, , , , shape, both] = (answers.all(), answers.filter({ kind: "moment", at: "2025-01" }));
  assert.equal(bars!.extent!.gaps.size, 0);
  let low = Infinity, high = -Infinity, apart = 0;
  for (const date of answers.dates) {
    const now = answers.filter({ kind: "moment", at: date });
    assert.deepEqual(now[1]!.extent, bars!.extent, "it's the same on every date");
    low = Math.min(low, ...now[1]!.values); high = Math.max(high, ...now[1]!.values);
    apart = Math.max(apart, Math.abs(now[6]!.values[0]! - now[6]!.also[0]!.values[0]!));
  }
  assert.deepEqual([bars!.extent!.low, bars!.extent!.high, both!.extent!.apart], [low, high, apart]);
  assert.equal(shape!.extent, undefined);
});

test("leaving a moment brings back the whole range, whatever was filtered meanwhile", () => {
  const steps = load(), plain = load(), first = steps.all();
  plain.all();
  steps.filter({ kind: "moment", at });
  steps.filter({ kind: "moment", at: undefined }).forEach((answer, i) => { if (i) assert.deepEqual(answer, first[i]); else assert.equal(answer, null); });

  const own = { kind: "keep", column: "job", names: ["Field"] } satisfies Filter, other = { kind: "keep", column: "area", names: ["East"] } satisfies Filter;
  steps.filter({ kind: "moment", at });
  const during = steps.filter(own, other), wanted = plain.filter(own, other);
  assert.deepEqual(during[0], wanted[0], "a chart over time is filtered as usual");
  const after = steps.filter({ kind: "moment" });
  after.forEach((answer, i) => { if (i) assert.deepEqual(answer, wanted[i]); });
});

test("a name that's gone by the last date still shows on the dates it has", () => {
  const month = ["2026-01", "2026-01", "2026-02", "2026-02", "2026-02", "2026-03"], team = ["Closed", "A", "Closed", "A", "B", "A"], people = [50, 10, 60, 11, 5, 12];
  const small = { ...spec, columns: { month: spec.columns.month!, team: { type: "category" as const, label: "Team" }, area: { type: "category" as const, label: "Area" }, people: { ...spec.columns.employees! } }, rates: {} };
  const load = (most: number) => { const a = new Answers(table(small, { month, team, area: team.map(() => "East"), people }), [{ value: "people", by: "team", most }, { value: "people", stages: ["team", "area"], most }, { value: "people", eachDate: true }]); a.all(); return a; };
  const all = load(5), [bars, flow] = all.filter({ kind: "moment", at: "2026-01" });
  assert.deepEqual(byName(bars!), { A: 10, Closed: 50, B: NaN });
  assert.equal(flow!.values[0], 60);
  assert.deepEqual([...bars!.extent!.gaps], [STATUS.noRows]);
  assert.deepEqual(flow!.flow!.stages[0]!.items.map(i => isOthers(i) ? "" : i.name).sort(), ["A", "B", "Closed"]);
  assert.deepEqual(byName(all.filter({ kind: "moment", at: "2026-02" })[0]!), { A: 11, Closed: 60, B: 5 });
  assert.deepEqual(byName(all.filter({ kind: "moment" })[0]!), { A: 12 }, "and it's gone again with all of the dates");
  assert.deepEqual(byName(load(2).filter({ kind: "moment", at: "2026-02" })[0]!), { A: 11, Others: 65 }, "there's no room for more, so they're added up");
});

test("too many dates and names go without one scale, instead of freezing the page", () => {
  const days = 2500, month = Array.from({ length: days }, (_, d) => new Date(Date.UTC(2019, 0, 1 + d)).toISOString().slice(0, 10)), team = month.map((_, i) => `Team ${i % 900}`);
  const small = { ...spec, columns: { month: spec.columns.month!, team: { type: "category" as const, label: "Team" }, people: { ...spec.columns.employees! } }, rates: {} };
  const answers = new Answers(table(small, { month, team, people: month.map((_, i) => i) }), [{ value: "people", by: "team", most: 12 }]), [all] = answers.all(), [now] = answers.filter({ kind: "moment", at: month[5]! });
  assert.ok(all);
  assert.equal(now!.extent, undefined);
  assert.equal(now!.values.reduce((sum, v) => sum + (v || 0), 0), 5);
});

test("dates that leave a moment out end it, and a wrong date is refused", () => {
  const answers = load(), plain = load();
  answers.all(); plain.all();
  answers.filter({ kind: "moment", at });
  const range = { kind: "dates", from: "2025-01", to: "2025-06" } as const;
  assert.deepEqual(answers.filter(range), plain.filter(range));
  assert.throws(() => answers.filter({ kind: "moment", at: "2020-01" }), /isn't one of the table's dates/);
  assert.deepEqual(answers.filter(all).map(a => a && byName(a)), plain.filter(all).map(a => a && byName(a)));
});

test("a moment hides the same small counts as choosing that one date", () => {
  const steps = load({ below: 5 }), picked = load({ below: 5 });
  steps.all(); picked.all();
  for (const date of ["2025-02", "2026-03"]) {
    const now = steps.filter({ kind: "moment", at: date }), same = picked.filter({ kind: "dates", from: date, to: date });
    assert.deepEqual(byName(now[3]!), byName(same[3]!));
    const { extent, values } = now[1]!;
    for (const v of values) if (!Number.isNaN(v)) assert.ok(v >= extent!.low && v <= extent!.high);
  }
});
