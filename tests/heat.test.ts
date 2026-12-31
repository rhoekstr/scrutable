// Heat tables, against a slow and simple version of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, joinDates, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import type { Each } from "../src/data/periods.ts";
import { format as formatter } from "../src/data/format.ts";
import { shadeOf, shadingFor } from "../src/draw/shades.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { months, random, solved } from "./made-up.ts";

type Row = { month: string; team: string; job: string; office: string; n: number | null; h: number | null };
const next = random(47), pick = (n: number) => Math.floor(next() * n), MONTHS = months(18);
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: {
  month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, job: { type: "category", label: "Job" }, office: { type: "category", label: "Office" },
  n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" }, h: { type: "number", label: "Hours", format: ",.0f", across: "sum", overTime: "sum" } },
  rates: { r: { label: "Hours for each", divide: ["h", "n"], format: ".1f" } } };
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
  const each = (many: number, asked?: Each) => { const { each, columns } = joinDates(months(many), asked); return [each, columns.length]; };
  assert.deepEqual([each(1), each(13), each(14), each(39), each(40), each(240)], [["date", 1], ["date", 13], ["quarter", 5], ["quarter", 13], ["year", 4], ["year", 20]]);
  assert.deepEqual([each(12, "quarter"), each(5, "year"), each(26, "month"), each(27, "month")], [["quarter", 4], ["year", 1], ["month", 26], ["quarter", 9]], "asking for one gets longer ones when those are too many");
  const { columns, places } = joinDates(["2025-02", "2025-03", "2025-04", "2025-05", "2025-06"], "quarter");
  assert.deepEqual(columns.map(c => [c.name, c.from, c.to, c.isPart]), [["2025-Q1", "2025-02", "2025-03", true], ["2025-Q2", "2025-04", "2025-06", false]]);
  assert.deepEqual(places, [0, 0, 1, 1, 1]);
  // How far apart the dates usually are says whether any are missing.
  const short = (dates: string[], asked: "month" | "quarter" | "year", from = 0, to = dates.length) => joinDates(dates.slice(from, to), asked, dates).columns.filter(c => c.isPart).map(c => c.name);
  const quarters = ["2024", "2025"].flatMap(year => ["03", "06", "09", "12"].map(month => `${year}-${month}`)), days = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)), workdays = days.filter(day => new Date(day).getUTCDay() % 6);
  assert.deepEqual([short(quarters, "year"), short(quarters, "year", 1), short(quarters, "year", 0, 7), short(quarters.map(q => q.replace(/\d\d$/, m => String(Number(m) - 2).padStart(2, "0"))), "year")], [[], ["2024"], ["2025"], []]);
  assert.deepEqual([short(days, "month"), short(days, "month", 14), short(workdays, "month"), short(workdays, "month", 0, 50)], [[], ["2026-01"], [], ["2026-03"]]);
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

test("a stronger shade always means a larger number, and the same one from date to date", () => {
  const format = formatter(",.0f"), shade = (values: number[], shading: ReturnType<typeof shadingFor>) => values.map(v => shadeOf(v, shading!)), number = (names: string[]) => names.map(name => Number(name.at(-1)));
  const some = [10, 20, 30, 40, 60], plain = shadingFor(Float64Array.from(some), format)!, order = number(shade(some, plain));
  assert.deepEqual(order, order.toSorted()); assert.equal(plain.isLog, false);
  const far = [1, 2, 3, 10, 20, 100, 1000, 100000], log = shadingFor(Float64Array.from(far), format)!;
  assert.equal(log.isLog, true); assert.deepEqual(number(shade([1, 10, 100, 1000, 100000], log)), [1, 2, 3, 5, 7]);
  // A later date with a shorter range keeps the longer one.
  const later = shadingFor(Float64Array.of(20, 30), format, undefined, plain)!;
  assert.deepEqual([later.low, later.high], [plain.low, plain.high]); assert.deepEqual(shade([20, 30], later), shade([20, 30], plain));
  const both = shadingFor(Float64Array.of(-10, 0, 40), format)!;
  assert.equal(both.low, -both.high); assert.deepEqual(shade([-10, 0, 10], both).map(s => s.slice(0, 7)), ["shade-2", "", "shade-1"]); assert.equal(number(shade([-10], both))[0], number(shade([10], both))[0], "as far from zero on either side");
  const under = shadingFor(Float64Array.of(-50, -20, -5), format)!, below = number(shade([-5, -20, -50], under));
  assert.deepEqual(below, below.toSorted()); assert.ok(shade([-50], under)[0]!.startsWith("shade-2"));
  assert.deepEqual(shadingFor(Float64Array.of(1, 50), format, { to: 30 })!.isCut, [false, true]);
  assert.equal(shadingFor(Float64Array.of(NaN), format), undefined);
  // One number alone has no range, unless an app gave the scale.
  const alone = shadingFor(Float64Array.of(31, NaN), format)!;
  assert.deepEqual([alone.low, alone.high, shadeOf(31, alone), shadeOf(-5, shadingFor(Float64Array.of(-5), format))], [31, 31, "shade-1-4", "shade-2-4"]);
  assert.deepEqual([shadingFor(Float64Array.of(31), format, { to: 60 })!.high, shadingFor(Float64Array.of(40), format, undefined, alone)], [60, { low: 31, high: 40, isLog: false, isCut: [false, false] }]);
});

test("a quarter doesn't give away a date that a chart split another way, or not at all, hides", () => {
  const months = MONTHS.slice(0, 6), counts: Record<string, number[]> = { A: [20, 21, 22, 23, 3, 24], B: [30, 31, 32, 33, 34, 35], C: [40, 41, 42, 43, 44, 45] };
  const list = Object.entries(counts).flatMap(([team, all]) => all.map((h, i) => row({ team, month: months[i]!, h })));
  const answers = new Answers(table({ ...spec, hide: { below: 5, count: "h" } }, Object.fromEntries(Object.keys(spec.columns).map(name => [name, list.map(r => r[name as keyof Row])]))), [{ value: "h", by: "team", eachDate: true, grid: { each: "quarter" } }, { value: "h", eachDate: true }]);
  answers.all();
  const now = answers.filter({ kind: "keep", column: "team", names: ["A"] })[1]!, gone = [...now.status].flatMap((s, d) => s === STATUS.hidden ? [d] : []);
  assert.ok(gone.includes(4) && gone.filter(d => d > 2).length > 1, `hides ${gone}`);
  // The same with made-up tables, where the quarters of every team add up to the dates of every job.
  for (let t = 0; t < 200; t++) {
    const cells = Array.from({ length: 3 * 6 }, () => next() < 0.15 ? 1 + pick(4) : 5 + pick(20)), some = cells.flatMap((n, i) => Array.from({ length: n }, () => row({ team: `T${Math.floor(i / 6)}`, month: months[i % 6]! })));
    const [heat, line] = new Answers(make(some, { below: 5 }), [{ value: "h", by: "team", eachDate: true, grid: { each: "quarter" } }, { value: "h", eachDate: true }]).all() as [Answer, Answer];
    const hidden = [...line.status].flatMap((s, d) => s === STATUS.hidden ? [d] : []), whole = [0, 1].filter(q => namesOf(heat).every((_, k) => heat.grid!.status[k * 2 + q] !== STATUS.hidden)).map(q => [0, 1, 2].map(m => q * 3 + m));
    assert.deepEqual(solved(hidden, whole), []);
  }
});

test("a small month doesn't hide a quarter that only shows its last month", () => {
  const list = [3, 20, 20, 30].flatMap((n, i) => ["A", "B"].flatMap(team => Array.from({ length: team === "A" ? n : 40 }, () => row({ team, month: MONTHS[i]! }))));
  const [heat] = new Answers(make(list, { below: 5 }), [{ value: "n", by: "team", eachDate: true, grid: { each: "quarter" } }, { value: "n", by: "team", eachDate: true, most: 5 }]).all() as [Answer];
  assert.deepEqual(read(heat)[namesOf(heat).indexOf("A")], [20, 30]);
});
