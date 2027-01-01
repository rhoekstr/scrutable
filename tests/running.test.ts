// A number that adds up everything since the first date, such as how many are waiting. Every one is checked against one added up by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, MOST, STATUS, type Question } from "../src/data/answer.ts";
import { fitted, format } from "../src/data/format.ts";
import { endOf, startOf, type Joined } from "../src/data/periods.ts";
import { phasesFrom } from "../src/data/phases.ts";
import { table, type NumberSpec, type TableSpec } from "../src/data/table.ts";
import { random } from "./made-up.ts";

type Row = [day: string, team: string, here: number];
const make = (rows: Row[], hide?: TableSpec["hide"]) => table({ source: "Test", asOf: "2030-01-01", date: "day", hide, columns: { day: { type: "date", label: "Day" }, team: { type: "category", label: "Team" }, here: { type: "number", label: "Here", format: ",.0f", across: "sum", overTime: "running" }, came: { type: "number", label: "Came", format: ",.0f", across: "sum", overTime: "sum" } }, rates: { per: { label: "Per arrival", format: ".2f", divide: ["here", "came"] } } }, { day: rows.map(r => r[0]), team: rows.map(r => r[1]), here: rows.map(r => r[2]), came: rows.map(r => Number(r[2] > 0)) });
const day = (n: number) => new Date(Date.parse("2024-11-01") + n * 864e5).toISOString().slice(0, 10);
const near = (now: Iterable<number>, want: number[], what: string) => assert.deepEqual([...now], want, what);

test("a running number adds up everything until the last date showing, whatever filters are on", () => {
  const next = random(8), rows = Array.from({ length: 900 }, (_, i): Row => [day(Math.floor(i / 2)), "ABC"[Math.floor(next() * 3)]!, next() < 0.55 ? 1 : -1]);
  const upTo = (date: string, team = "ABC") => rows.reduce((sum, [d, t, n]) => sum + (d <= endOf(date) && team.includes(t) ? n : 0), 0);
  const questions: Question[] = [{ value: "here" }, { value: "here", by: "team", order: ["A", "B", "C"] }, { value: "here", eachDate: true, earlier: true }, { value: "here", by: "team", eachDate: true }, { value: "here", by: "team", eachDate: true, grid: { each: "quarter" } }, { value: "here", earlier: true }];
  for (const each of [undefined, "week", "month", "quarter", "year"] as (Joined | undefined)[]) {
    const answers = new Answers(make(rows), questions, ["team"], each), { dates } = answers;
    const check = (from: string, to: string, what: string, at = to) => {
      const [all, by, line, lines, grid, one] = answers.filter({ kind: "moment", at: at === to ? undefined : at }).map((a, i) => a ?? answers.all()[i]!), shown = dates.filter(d => from <= d && d <= to);
      near(all!.values, [upTo(at)], `${what} total`); near(by!.values, ["A", "B", "C"].map(t => upTo(at, t)), `${what} by team`);
      near(line!.values, shown.map(d => upTo(d)), `${what} line`);
      shown.forEach((d, i) => lines!.items.forEach((item, k) => assert.equal(lines!.values[i * lines!.items.length + k], upTo(d, (item as { name: string }).name), `${what} lines`)));
      grid!.grid!.columns.forEach((c, j) => grid!.items.forEach((item, k) => assert.equal(grid!.grid!.values[k * grid!.grid!.columns.length + j], upTo(c.to!, (item as { name: string }).name), `${what} grid ${c.name}`)));
      if (one!.earlier) near(one!.earlier.values, [upTo(one!.earlier.to)], `${what} earlier`);
      return one!.earlier;
    };
    check(dates[0]!, dates.at(-1)!, `${each}`);
    const from = dates[Math.floor(dates.length / 2)]!, to = dates.at(-1)!;
    answers.filter({ kind: "dates", from, to }); check(from, to, `${each} later`);
    if (dates.length > 3) check(from, to, `${each} one date`, dates[Math.floor(dates.length * 0.7)]);
    assert.ok(startOf(from) > "2024-11-01");
  }
});

test("a rate can use one, and a phase that nobody is in has zero", () => {
  const rows: Row[] = [["2026-01-01", "A", 1], ["2026-01-01", "A", 1], ["2026-01-02", "A", -1], ["2026-01-03", "B", 1]];
  const answers = new Answers(make(rows), [{ value: "per" }, { value: "here", by: "team", order: ["A", "B"] }], ["team"]);
  assert.equal(answers.all()[0]!.values[0], 2 / 3);
  const [, first] = answers.filter({ kind: "moment", at: "2026-01-02" }); assert.deepEqual([[...first!.values], [...first!.status]], [[1, 0], [STATUS.known, STATUS.known]]);
});

test("with small counts hidden, it goes by every row up to that date", () => {
  const rows = Array.from({ length: 12 }, (_, i): Row => [day(i), "A", 1]), [line, one] = new Answers(make(rows, { below: 5 }), [{ value: "here", eachDate: true }, { value: "here" }], []).all();
  assert.deepEqual([...line!.values].map(v => Number.isNaN(v)), Array.from({ length: 12 }, (_, i) => i < 4)); assert.equal(one!.values[0], 12);
  const [each] = new Answers(make(rows, { below: 5 }), [{ value: "here", eachDate: true }], [], "week").all(); assert.deepEqual([...each!.values], [NaN, 10, 12]);
});

test("the most at once, how much it changed, and every move match ones counted by hand", () => {
  const next = random(21), phases = ["In", "Check", "Fix"], actions = { item: [] as string[], phase: [] as string[], time: [] as string[] }, stays: { item: number; phase: string; from: number; to: number; next?: string }[] = [], END = 120;
  for (let i = 0; i < 160; i++) {
    let at = Math.floor(next() * 90), k = 0, last: string | undefined;
    for (let n = 0; n < 6; n++) {
      const name = [...phases, "Done"][k]!; if (at >= END) break;
      if (name !== last) { actions.item.push(`I${i}`); actions.phase.push(name); actions.time.push(day(at)); const was = stays.at(-1); if (last) { was!.to = at; was!.next = name; } if (name !== "Done") stays.push({ item: i, phase: name, from: at, to: Infinity }); }
      if (k === 3) break;
      last = name; at += 1 + Math.floor(next() * 20); k = next() < 0.2 && k ? k - 1 : k + 1;
    }
  }
  const { data, ...spec } = phasesFrom(actions, { asOf: day(END - 1), dates: "moved", done: ["Done"] }), here = spec.columns.here as NumberSpec, ready = table({ source: "Test", asOf: day(END - 1), ...spec, columns: { ...spec.columns, change: { ...here, overTime: "sum" } } }, { ...data, change: data.here! });
  const made = { ...ready, spec: { ...ready.spec, columns: { ...ready.spec.columns, [`${MOST}here`]: here } }, numbers: { ...ready.numbers, [`${MOST}here`]: ready.numbers.here! } };
  const now = (name: string, at: number) => stays.filter(s => s.phase === name && s.from <= at && s.to > at).length, number = (date: string) => Math.round((Date.parse(date) - Date.parse(day(0))) / 864e5);
  for (const each of [undefined, "week", "month"] as (Joined | undefined)[]) {
    const answers = new Answers(made, [{ value: "here", by: "phase", order: phases, isCompared: true, also: [{ value: `${MOST}here` }, { value: "change" }, { value: "arrived" }, { value: "left" }, { value: "average" }] }, { value: "left", stages: ["phase", "next"], isMoves: true }], ["phase"], each); answers.all();
    let high = 0;
    for (const at of answers.dates) {
      const [main, moves] = answers.filter({ kind: "moment", at }), last = Math.min(END - 1, number(endOf(at))), first = Math.max(0, number(startOf(at)));
      phases.forEach((name, k) => {
        const own = stays.filter(s => s.phase === name), left = own.filter(s => s.to >= first && s.to <= last), came = own.filter(s => s.from >= first && s.from <= last), days = left.reduce((sum, s) => sum + s.to - s.from, 0);
        const most = Math.max(...Array.from({ length: last + 1 }, (_, d) => now(name, d))), want = [now(name, last), most, came.length - left.length, came.length, left.length, left.length ? days / new Set(left.map(s => s.item)).size : NaN];
        [main!.values, ...main!.also.map(a => a.values)].forEach((v, i) => { if (i === 5) assert.ok(Object.is(v[k], want[i]) || Math.abs(v[k]! - want[i]!) < 1e-9); else assert.equal(v[k] || 0, want[i], `${each} ${at} ${name} ${i}`); });
      });
      const { stages: [from, to], links } = moves!.flow!, nameOf = (item: unknown) => (item as { name: string }).name;
      for (const link of links) {
        const a = nameOf(from!.items[link.from]), b = nameOf(to!.items[link.to]); if (a === b) continue;
        const want = stays.filter(s => s.phase === a && s.next === b && s.to >= first && s.to <= last).length; assert.equal(link.value || 0, want, `${each} ${at} ${a} to ${b}`); high = Math.max(high, want);
      }
      assert.ok(moves!.extent!.high >= high);
    }
    assert.equal(answers.filter({ kind: "moment", at: answers.dates[0]! })[1]!.extent!.high, high);
  }
});

test("with per, a count leaves out whatever it adds up to nothing for", () => {
  const { data, ...spec } = phasesFrom({ item: ["a", "a", "b", "b", "c"], phase: ["In", "Done", "In", "Done", "In"], time: ["2026-01-02", "2026-01-05", "2026-01-03", "2026-02-07", "2026-01-09"] }, { asOf: "2026-02-28", dates: "moved", done: ["Done"] });
  const ask = (only?: string) => { const answers = new Answers(table({ source: "Test", asOf: "2026-02-28", ...spec }, data), [{ value: "time", shape: { per: "item", only } }], [], "month"); answers.all(); return answers.filter({ kind: "moment", at: "2026-01" })[0]!; };
  assert.deepEqual([ask().values[0], ask("left").values[0], ask("left").spread!.missing], [2, 1, 1]);
});

test("a format with a plus says which way a change went", () => {
  const f = format("+$,.1f millions"), whole = format("+,.0f");
  assert.deepEqual([f.short(4.2e6), f.short(-4.2e6), f.short(0), f.short(1), f.spoken(4.2e6), f.gap(3e6)], ["+$4.2M", "−$4.2M", "$0.0M", "less than $0.1M", "plus 4.2 million dollars", "+$3.0M"]);
  assert.equal(fitted(whole, [12345678901]).short(12345678901), "+12.3B".replace("12.3", fitted(format(",.0f"), [12345678901]).short(12345678901).slice(0, -1))); assert.equal(whole.short(NaN), "No data");
});

test("the scale for every date is the same as looking at each date on its own", () => {
  const next = random(21), rows = Array.from({ length: 500 }, (_, i): Row => [day(Math.floor(i / 3) + (i > 200 ? 9 : 0)), "ABCD"[Math.floor(next() * (i < 100 ? 2 : 4))]!, next() < 0.55 ? 1 : -1]), top = `${MOST}here`;
  for (const hide of [undefined, { below: 6 }]) for (const each of [undefined, "week", "month"] as (Joined | undefined)[]) {
    const made = make(rows, hide), all = { ...made, spec: { ...made.spec, columns: { ...made.spec.columns, [top]: made.spec.columns.here! } }, numbers: { ...made.numbers, [top]: made.numbers.here! } };
    const answers = new Answers(all, [{ value: "here", by: "team", also: [{ value: top }] }, { value: top }], ["team"], each), { dates } = answers; answers.all();
    for (const from of [dates[0]!, dates[Math.floor(dates.length / 3)]!]) {
      answers.filter({ kind: "dates", from, to: dates.at(-1)! });
      const shown = dates.filter(d => d >= from), steps = shown.map(at => answers.filter({ kind: "moment", at }) as NonNullable<ReturnType<typeof answers.all>[number]>[]), { highs, lows } = steps[0]![0]!.extent!;
      answers.filter({ kind: "moment", at: undefined });
      [(a: typeof steps[number]) => a[0]!.values, (a: typeof steps[number]) => a[0]!.also[0]!.values].forEach((read, i) => { const seen = steps.flatMap(a => [...read(a)]).filter(n => !Number.isNaN(n)); assert.deepEqual([highs[i], lows[i]], [Math.max(...seen), Math.min(...seen)], `${each} ${from} ${i}`); });
      const one = steps.map(a => a[1]!.values[0]!).filter(n => !Number.isNaN(n)); assert.equal(steps[0]![1]!.extent!.highs[0], Math.max(...one));
      one.forEach((n, i) => assert.ok(!i || n >= one[i - 1]!, "the most so far never gets smaller"));
    }
  }
});
