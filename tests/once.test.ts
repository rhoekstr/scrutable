// A rate that counts each item once in each phase, however many of its visits end on the dates showing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Answers, type Question } from "../src/data/answer.ts";
import { endOf, periodOf, type Joined } from "../src/data/periods.ts";
import { phasesFrom } from "../src/data/phases.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { random } from "./made-up.ts";

const PHASES = ["In", "Check", "Fix"], day = (n: number) => new Date(Date.UTC(2025, 10, 3) + n * 864e5).toISOString().slice(0, 10);
type Visit = { item: string; phase: string; kind: string; day: string; next: string; long: number };
/** Items that often go back, with every visit that ended. */
function made(hide?: TableSpec["hide"]) {
  const next = random(5), item: string[] = [], phase: string[] = [], time: string[] = [], kind: string[] = [], visits: Visit[] = [];
  for (let i = 0; i < 120; i++) for (let at = Math.floor(next() * 60), k = 0, was: Visit | undefined; at < 100; at += 1 + Math.floor(next() * 9), k = next() < 0.45 && k ? k - 1 : k + 1) {
    const name = [...PHASES, "Done"][k]!; item.push(`I${i}`); phase.push(name); time.push(day(at)); kind.push("XYZ"[i % 3]!);
    if (was) visits.push({ ...was, day: day(at), next: name, long: at - was.long });
    was = { item: `I${i}`, phase: name, kind: "XYZ"[i % 3]!, day: "", next: "", long: at };
    if (k === 3) break;
  }
  const { data, ...spec } = phasesFrom({ item, phase, time }, { asOf: day(99), dates: "moved", done: ["Done"], also: { kind: { label: "Kind", names: kind } } });
  return { visits, made: table({ source: "Test", asOf: day(99), ...(hide && { hide }), ...spec }, data) };
}
/** The average by hand: every visit that ended, divided by how many different items those were in each phase. */
const average = (visits: Visit[]) => visits.length ? visits.reduce((sum, v) => sum + v.long, 0) / new Set(visits.map(v => `${v.item} ${v.phase}`)).size : NaN;
const same = (got: number, want: number, what: string) => assert.ok(Object.is(got, want) || Math.abs(got - want) < 1e-9, `${what}: ${got}, and by hand it's ${want}`);

test("an item that goes back to a phase has its visits added up, in every kind of chart, with any filter", () => {
  const { visits, made: all } = made(), ask: Question[] = [{ value: "average" }, { value: "average", by: "phase" }, { value: "average", by: "next" }, { value: "average", eachDate: true }, { value: "average", by: "phase", eachDate: true }, { value: "average", by: "phase", across: "next", grid: {} }, { value: "average", by: "kind", eachDate: true, grid: { each: "month" } }];
  assert.ok(new Set(visits.map(v => `${v.item} ${v.phase}`)).size < visits.length * 0.8, "many go back");
  for (const each of [undefined, "week", "month"] as (Joined | undefined)[]) {
    const answers = new Answers(all, ask, ["kind"], each), { dates } = answers, nameOf = (day: string) => each ? periodOf(day, each) : day, kept: Partial<Visit>[] = [{}, { next: "Done" }, { kind: "Y" }, { kind: "Y", phase: "Check" }];
    const shown = answers.all();
    for (const from of [dates[0]!, dates[Math.floor(dates.length / 2)]!]) for (const keep of kept) {
      const now = answers.filter({ kind: "dates", from, to: dates.at(-1)! }, ...(["next", "kind", "phase"] as const).map(column => ({ kind: "keep" as const, column, names: keep[column] ? [keep[column]!] : [] })));
      now.forEach((answer, i) => { if (answer) shown[i] = answer; });
      const own = visits.filter(v => nameOf(v.day) >= from && Object.entries(keep).every(([name, value]) => v[name as "next"] === value)), what = `${each} ${from} ${JSON.stringify(keep)}`, name = (item: unknown) => (item as { name: string }).name;
      const [one, phases, next, line, lines, grid, months] = shown;
      same(one!.values[0]!, average(own), what);
      phases!.items.forEach((item, k) => same(phases!.values[k]!, average(own.filter(v => v.phase === name(item))), `${what} ${name(item)}`));
      next!.items.forEach((item, k) => same(next!.values[k]!, average(own.filter(v => v.next === name(item))), `${what} to ${name(item)}`));
      line!.dates.forEach((date, d) => { same(line!.values[d]!, average(own.filter(v => nameOf(v.day) === date)), `${what} ${date}`); lines!.items.forEach((item, k) => same(lines!.values[d * lines!.items.length + k]!, average(own.filter(v => nameOf(v.day) === date && v.phase === name(item))), `${what} ${date} ${name(item)}`)); });
      grid!.items.forEach((item, k) => { const row = own.filter(v => v.phase === name(item)); same(grid!.values[k]!, average(row), `${what} row ${name(item)}`); grid!.grid!.columns.forEach((c, a) => same(grid!.grid!.values[k * grid!.grid!.columns.length + a]!, average(row.filter(v => v.next === c.name)), `${what} ${name(item)} ${c.name}`)); });
      months!.items.forEach((item, k) => months!.grid!.columns.forEach((c, a) => same(months!.grid!.values[k * months!.grid!.columns.length + a]!, average(own.filter(v => v.kind === name(item) && v.day.startsWith(c.name))), `${what} ${name(item)} in ${c.name}`)));
    }
  }
});

test("while one date shows, it's each item that left on that date, with only the visits that ended then", () => {
  const { visits, made: all } = made();
  for (const each of [undefined, "week"] as (Joined | undefined)[]) {
    const answers = new Answers(all, [{ value: "average", by: "phase", order: PHASES }], [], each); answers.all();
    for (const at of answers.dates) PHASES.forEach((phase, k) => same(answers.filter({ kind: "moment", at })[0]!.values[k]!, average(visits.filter(v => v.phase === phase && (each ? v.day >= at.slice(0, 10) && v.day <= endOf(at) : v.day === at))), `${each} ${at} ${phase}`));
  }
});

test("with small counts hidden, what still shows is the same", () => {
  const { visits, made: all } = made({ below: 20 }), answers = new Answers(all, [{ value: "average", by: "phase" }, { value: "average", by: "phase", across: "next", grid: {} }, { value: "average", by: "kind", eachDate: true, grid: { each: "month" } }], []);
  const [phases, grid] = answers.all(), name = (item: unknown) => (item as { name: string }).name; let many = 0;
  phases!.items.forEach((item, k) => { if (!Number.isNaN(phases!.values[k]!)) many++, same(phases!.values[k]!, average(visits.filter(v => v.phase === name(item))), name(item)); });
  grid!.items.forEach((item, k) => grid!.grid!.columns.forEach((c, a) => { const got = grid!.grid!.values[k * grid!.grid!.columns.length + a]!; if (!Number.isNaN(got)) many++, same(got, average(visits.filter(v => v.phase === name(item) && v.next === c.name)), `${name(item)} ${c.name}`); }));
  assert.ok(many > 4);
});

test("once needs different category columns, and a bottom that adds up over dates", () => {
  const number = { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } as const;
  const make = (once: unknown, overTime: "sum" | "last" = "sum") => () => table({ source: "Test", asOf: "2026-01-31", date: "day", columns: { day: { type: "date", label: "Day" }, who: { type: "category", label: "Who" }, n: number, left: { ...number, overTime } }, rates: { r: { label: "R", format: ",.1f", divide: ["n", "left"], once: once as string[] } } }, { day: ["2026-01-01"], who: ["a"], n: [3], left: [1] });
  for (const wrong of ["who", [], ["who", "who"], ["day"], ["nobody"], [5]]) assert.throws(make(wrong), /once: .*Use a list of different category columns/);
  assert.throws(make(["who"], "last"), /needs overTime: "sum"/); assert.equal(make(["who"])().spec.columns[make(["who"])().spec.rates!.r!.divide[1]]!.label, "N, counting each who once");
});

test("an item under several of the names in Others counts once there", () => {
  const { visits, made: all } = made(), ask: Question[] = [{ value: "average", by: "next", most: 2 }, { value: "average", by: "next", most: 2, eachDate: true }];
  const [bars, lines] = new Answers(all, ask, [], "month").all(), others = (answer: typeof bars) => { const [first] = answer!.items as { name: string }[]; return visits.filter(v => v.next !== first!.name); };
  same(bars!.values[1]!, average(others(bars)), "bars");
  lines!.dates.forEach((date, d) => same(lines!.values[d * 2 + 1]!, average(others(lines).filter(v => v.day.startsWith(date))), date));
});

test("with small counts hidden, it hides the same dates as a rate without once", () => {
  const months = [10, 2, 12].flatMap((many, m) => Array<string>(many).fill(`2026-0${m + 1}`)), number = { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } as const;
  for (const once of [undefined, ["item"]]) {
    const all = table({ source: "Test", asOf: "2026-03-31", date: "month", hide: { below: 5 }, columns: { month: { type: "date", label: "Month" }, item: { type: "category", label: "Item" }, days: number, left: number }, rates: { average: { label: "Average", format: ",.1f", divide: ["days", "left"], ...(once && { once }) } } }, { month: months, item: months.map((_, i) => `I${i}`), days: months.map((_, i) => 3 + i % 4), left: months.map(() => 1) });
    // The total says how many left in February, unless another month is hidden too.
    assert.deepEqual([...new Answers(all, [{ value: "left" }, { value: "average", eachDate: true }]).all()[1]!.values], [NaN, NaN, 4.5]);
  }
});
