// Heat tables, against a slow and simple version of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, joinDates, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { random, solved } from "./made-up.ts";

type Row = { month: string; team: string; job: string; office: string; n: number | null; h: number | null };
const next = random(47), pick = (n: number) => Math.floor(next() * n), MONTHS = Array.from({ length: 18 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);
const spec: TableSpec = { source: "Test", asOf: "2026-06-30", date: "month", columns: {
  month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, job: { type: "category", label: "Job" }, office: { type: "category", label: "Office" },
  n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" }, h: { type: "number", label: "Hours", format: ",.0f", across: "sum", overTime: "sum" } },
  rates: { r: { label: "Hours for each", divide: ["h", "n"], format: ".1f" }, twice: { label: "Hours again", divide: ["h", "h"], format: ".1f" } } };
const make = (list: Row[], hide?: TableSpec["hide"]) => table({ ...spec, ...(hide && { hide }) }, Object.fromEntries(Object.keys(spec.columns).map(name => [name, list.map(r => r[name as keyof Row])])));
const row = (more: Partial<Row>): Row => ({ month: MONTHS.at(-1)!, team: "A", job: "x", office: "1", n: 1, h: 1, ...more });
const namesOf = ({ items }: Answer) => items.map(i => (i as { name: string }).name);
const quarterOf = (month: string) => `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5)) / 3)}`;
/** The grid as rows of numbers. */
const read = ({ items, grid }: Answer) => items.map((_, k) => [...grid!.values.slice(k * grid!.columns.length, (k + 1) * grid!.columns.length)]);

test("every cell counts the same rows as a slow version, whatever the filters are", () => {
  const list = Array.from({ length: 4000 }, () => row({ month: MONTHS[pick(18)]!, team: `T${1 + pick(6)}`, job: "xyz"[pick(3)]!, office: "123"[pick(3)]!, n: 1 + pick(5), h: 1 + pick(9) }));
  const asked: Question[] = ["n", "h", "r"].flatMap(value => [{ value, by: "team", across: "job", grid: {} }, { value, by: "team", eachDate: true, grid: { each: "quarter" as const } }]);
  const answers = new Answers(make(list), asked, ["office"]), chosen: Record<string, string[]> = {};
  let now = answers.all() as Answer[], from = 0, to = 17;
  const verify = () => asked.forEach(({ value, across }, q) => {
    const { grid } = now[q]!, cells = read(now[q]!);
    // Its own filters keep every row and column.
    const isIn = (column: "office" | "job", r: Row) => !chosen[column]?.length || chosen[column].includes(r[column]), kept = list.filter(r => r.month >= MONTHS[from]! && r.month <= MONTHS[to]! && isIn("office", r) && (across || isIn("job", r)));
    const add = (some: Row[], part: "n" | "h") => some.reduce((sum, r) => sum + r[part]!, 0);
    namesOf(now[q]!).forEach((team, k) => grid!.columns.forEach(({ name }, a) => {
      const months = MONTHS.slice(from, to + 1).filter(m => across || quarterOf(m) === name), some = kept.filter(r => r.team === team && months.includes(r.month) && (!across || r.job === name));
      const lastOnly = some.filter(r => r.month === months.at(-1)), wanted = value === "r" ? add(some, "h") / add(lastOnly, "n") : value === "n" ? add(lastOnly, "n") : add(some, "h");
      // Someone counted at a moment who isn't there on the last date is no data, and not zero.
      if (!(value === "h" ? some : lastOnly).length) assert.ok(Number.isNaN(cells[k]![a]));
      else assert.ok(Math.abs(cells[k]![a]! - wanted) < 1e-9, `${value} ${team} ${name}: ${cells[k]![a]} and not ${wanted}`);
    }));
  });
  verify();
  for (let i = 0; i < 30; i++) {
    const column = ["team", "job", "office", "dates"][pick(4)]!;
    if (column === "dates") { from = pick(18); to = from + pick(18 - from); } else chosen[column] = pick(3) ? [{ team: "T3", job: "x", office: "2" }[column]!] : [];
    now = answers.filter(column === "dates" ? { kind: "dates", from: MONTHS[from]!, to: MONTHS[to]! } : { kind: "keep", column, names: chosen[column]! }).map((a, q) => a ?? now[q]!) as Answer[];
    verify();
  }
});

test("dates join only as much as it takes to fit", () => {
  const each = (many: number, asked?: "date" | "month" | "quarter" | "year") => { const { each, columns } = joinDates(Array.from({ length: many }, (_, i) => `${2020 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`), asked); return [each, columns.length]; };
  assert.deepEqual([each(1), each(13), each(14), each(39), each(40), each(240)], [["date", 1], ["date", 13], ["quarter", 5], ["quarter", 13], ["year", 4], ["year", 20]]);
  assert.deepEqual([each(12, "quarter"), each(5, "year"), each(26, "month"), each(27, "month")], [["quarter", 4], ["year", 1], ["month", 26], ["quarter", 9]], "asking for one gets longer ones when those are too many");
  const { columns, places } = joinDates(["2025-02", "2025-03", "2025-04", "2025-05", "2025-06"], "quarter");
  assert.deepEqual(columns.map(c => [c.name, c.from, c.to, c.isPart]), [["2025-Q1", "2025-02", "2025-03", true], ["2025-Q2", "2025-04", "2025-06", false]]);
  assert.deepEqual(places, [0, 0, 1, 1, 1]);
  assert.deepEqual(joinDates(["2026-01-05", "2026-01-12", "2026-02-02"], "month").columns.map(c => c.name), ["2026-01", "2026-02"]);
});

test("a chosen order picks the columns, and says how many it leaves out", () => {
  const list = ["x", "y", "z", "w"].map((job, i) => row({ job, h: i + 1 })), [some, all] = new Answers(make(list), [{ value: "h", by: "team", across: "job", grid: { order: ["z", "x"] } }, { value: "h", by: "team", across: "job", grid: {} }]).all() as [Answer, Answer];
  assert.deepEqual([some.grid!.columns.map(c => c.name), read(some), some.grid!.leftOut, some.values[0]], [["z", "x"], [[3, 1]], 2, 10]);
  assert.deepEqual([all.grid!.columns.map(c => c.name), read(all)], [["w", "x", "y", "z"], [[4, 1, 2, 3]]]);
});

test("a missing number isn't zero, and one with no rows is empty", () => {
  const { grid } = new Answers(make([row({ job: "x", h: null }), row({ job: "y", h: 4 }), row({ job: "y", h: null }), row({ team: "B", job: "x", h: 0 })]), [{ value: "h", by: "team", across: "job", grid: {} }]).all()[0]!;
  assert.deepEqual([[...grid!.status], [...grid!.values]], [[STATUS.missing, STATUS.partial, STATUS.known, STATUS.noRows], [NaN, 4, 0, NaN]]);
});

test("small counts can't be worked out from the rows, the columns, or other charts of them", () => {
  let hidden = 0, all = 0;
  for (let t = 0; t < 300; t++) {
    const many = 6, wide = 4, counts = Array.from({ length: many * wide }, () => next() < 0.05 ? 0 : next() < 0.2 ? 1 + pick(4) : 5 + pick(40));
    const list = counts.flatMap((n, i) => Array.from({ length: n }, () => row({ team: `T${Math.floor(i / wide)}`, job: "wxyz"[i % wide]!, h: 1 + pick(3) }))), asks = (value: string, by: string, across?: string): Question => ({ value, by, ...(across ? { across, grid: {} } : { most: 12 }) });
    const [heat, back, teams, jobs, rate] = new Answers(make(list, { below: 5 }), [asks("n", "team", "job"), asks("n", "job", "team"), asks("n", "team"), asks("n", "job"), asks("r", "team", "job")]).all() as Answer[];
    const where = (a: Answer, isBack = false) => namesOf(a).flatMap((name, k) => a.grid!.columns.flatMap((c, i) => a.grid!.status[k * a.grid!.columns.length + i] !== STATUS.hidden ? [] : [isBack ? Number(c.name.slice(1)) * wide + "wxyz".indexOf(name) : Number(name.slice(1)) * wide + "wxyz".indexOf(c.name)])).sort((a, b) => a - b), gone = where(heat!);
    counts.forEach((n, cell) => { if (n && n < 5) assert.ok(gone.includes(cell)); });
    assert.deepEqual(where(back!, true), gone, "turned around, it hides the same ones");
    assert.deepEqual(where(rate!), gone);
    const shown = (a: Answer, cells: (name: string) => number[]) => namesOf(a).flatMap((name, k) => a.status[k] === STATUS.hidden ? [] : [cells(name)]);
    const sums = [...shown(teams!, name => Array.from({ length: wide }, (_, a) => Number(name.slice(1)) * wide + a)), ...shown(jobs!, name => Array.from({ length: many }, (_, q) => q * wide + "wxyz".indexOf(name)))];
    assert.deepEqual(solved(gone, sums), [], JSON.stringify(counts));
    hidden += gone.length; all += counts.length;
  }
  assert.ok(hidden > 500 && hidden < all * 0.6, `${hidden} of ${all}`);
});

test("a quarter hides when it would give away a date that a trend hides", () => {
  let hidden = 0;
  for (let t = 0; t < 300; t++) {
    const months = MONTHS.slice(0, 6), counts = Array.from({ length: 5 * 6 }, () => next() < 0.12 ? 1 + pick(4) : 5 + pick(40)), list = counts.flatMap((n, i) => Array.from({ length: n }, () => row({ team: `T${Math.floor(i / 6)}`, month: months[i % 6]! })));
    const [trend, heat] = new Answers(make(list, { below: 5 }), [{ value: "h", by: "team", eachDate: true, most: 5 }, { value: "h", by: "team", eachDate: true, grid: { each: "quarter" } }]).all() as [Answer, Answer];
    const wide = trend.items.length, gone = trend.dates.flatMap((_, d) => namesOf(trend).flatMap((name, k) => trend.status[d * wide + k] === STATUS.hidden ? [Number(name.slice(1)) * 6 + d] : []));
    const quarters = namesOf(heat).flatMap((name, k) => [0, 1].flatMap(q => heat.grid!.status[k * 2 + q] === STATUS.hidden ? [] : [[0, 1, 2].map(m => Number(name.slice(1)) * 6 + q * 3 + m)]));
    assert.deepEqual(solved(gone, quarters), [], JSON.stringify(counts));
    hidden += gone.length;
  }
  assert.ok(hidden > 300);
});
