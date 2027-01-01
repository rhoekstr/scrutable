// A dashboard can join its dates into weeks, months, quarters or years. Every number is checked against one added up by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import { rangesIn } from "../src/data/find.ts";
import { readDate } from "../src/data/format.ts";
import { readNotes } from "../src/data/notes.ts";
import { endOf, lengthOf, periodOf, startOf, type Joined } from "../src/data/periods.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { random, solved } from "./made-up.ts";

const JOINED: Joined[] = ["week", "month", "quarter", "year"];
type Row = { day: string; team: string; made?: number | null; staff?: number | null; plan?: number | null; why?: string };
const number = (label: string, overTime: "sum" | "last") => ({ type: "number", label, format: ",.0f", across: "sum", overTime }) as const;
const make = (rows: Row[], more: Partial<TableSpec> = {}) => table({
  source: "Test", asOf: "2030-01-01", date: "day", ...more,
  columns: { day: { type: "date", label: "Day" }, team: { type: "category", label: "Team" }, why: { type: "text", label: "Why" }, made: number("Made", "sum"), staff: number("Staff", "last"), plan: number("Plan", "sum") }, rates: { each: { label: "Each", format: ".2f", divide: ["made", "staff"] } },
}, { day: rows.map(r => r.day), team: rows.map(r => r.team), why: rows.map(r => r.why ?? ""), made: rows.map(r => r.made ?? null), staff: rows.map(r => r.staff ?? null), plan: rows.map(r => r.plan ?? null) });
const days = (from: string, many: number, step = 1) => Array.from({ length: many }, (_, i) => new Date(Date.parse(from) + i * step * 864e5).toISOString().slice(0, 10));
const cells = ({ dates, items, values }: Answer) => dates.map((date, d) => [date, ...items.map((_, k) => Number.isNaN(values[d * items.length + k]!) ? null : values[d * items.length + k]!)]);

test("a day is in one week, month, quarter and year, and each knows its first and last day", () => {
  assert.deepEqual(JOINED.map(each => periodOf("2026-12-31", each)), ["2026-12-28w", "2026-12", "2026-Q4", "2026"]);
  assert.deepEqual(["2026-12-28w", "2024-02", "2026-Q1", "2026", "2026-05-06"].map(d => [startOf(d), endOf(d)]), [["2026-12-28", "2027-01-03"], ["2024-02-01", "2024-02-29"], ["2026-01-01", "2026-03-31"], ["2026-01-01", "2026-12-31"], ["2026-05-06", "2026-05-06"]]);
  assert.deepEqual(["2026-12-28w", "2026-Q4", "2026", "2026-12", "2026-12-05"].map(readDate), ["Week of Dec 28, 2026", "Q4 2026", "2026", "Dec 2026", "Dec 5, 2026"]);
  for (const day of days("2019-12-20", 1500)) for (const each of JOINED) { const p = periodOf(day, each); assert.ok(startOf(p) <= day && day <= endOf(p) && lengthOf(p) === each); assert.equal(periodOf(startOf(p), each), p); assert.equal(periodOf(endOf(p), each), p); }
});

test("weeks that start in year 0 have nothing earlier to compare with, and don't look forever", () => {
  const [answer] = new Answers(make([{ day: "0000-01-01", team: "A", made: 1 }, { day: "2026-06-01", team: "A", made: 2 }]), [{ value: "made", earlier: true }], [], "week").all();
  assert.equal(answer!.earlier, null);
});

test("numbers over time match ones added up by hand, for sums, the last date, and rates", () => {
  const next = random(5);
  for (let round = 0; round < 60; round++) {
    const list = days("2025-11-10", 40 + Math.floor(next() * 500), 1 + Math.floor(next() * 9)).filter(() => next() > .2), rows = list.flatMap(day => ["A", "B"].filter(() => next() > .15).map((team): Row => ({ day, team, made: Math.floor(next() * 20), staff: 1 + Math.floor(next() * 9) })));
    if (!rows.length) continue;
    const each = JOINED[round % 4]!, groups = new Map<string, Row[]>(), answers = new Answers(make(rows), [...["made", "staff", "each"].map((value): Question => ({ value, by: "team", eachDate: true, order: undefined })), { value: "staff" }, { value: "made", by: "team" }], ["team"], each), all = answers.all();
    for (const r of rows) { const name = periodOf(r.day, each); groups.set(name, [...groups.get(name) ?? [], r]); }
    const check = (answers: (Answer | null)[], from: string, to: string) => {
      const names = [...new Set(rows.map(r => periodOf(r.day, each)))].filter(n => n >= from && n <= to).sort(), inside = (name: string) => groups.get(name)!, lastOf = (name: string) => inside(name).map(r => r.day).sort().at(-1);
      for (const [q, value] of ["made", "staff", "each"].entries()) {
        const a = answers[q]!; assert.deepEqual(a.dates, names);
        a.items.forEach((item, k) => names.forEach((name, d) => {
          const own = inside(name).filter(r => "name" in item && r.team === item.name), last = own.filter(r => r.day === lastOf(name)), sum = (all: Row[], of: "made" | "staff") => all.length ? all.reduce((n, r) => n + r[of]!, 0) : NaN, made = sum(own, "made"), staff = sum(last, "staff");
          assert.equal(a.values[d * a.items.length + k], value === "made" ? made : value === "staff" ? staff : made / staff, `${each} ${name} ${value}`);
        }));
      }
      const last = rows.filter(r => r.day === lastOf(names.at(-1)!)); assert.equal(answers[3]!.values[0], last.reduce((n, r) => n + r.staff!, 0));
    };
    check(all, "", "~");
    const [from, to] = [answers.dates[Math.floor(next() * answers.dates.length)]!, answers.dates[Math.floor(next() * answers.dates.length)]!].sort() as [string, string];
    check(answers.filter({ kind: "dates", from, to }), from, to);
    // One date at a time, everything that isn't over time has only that one's rows.
    const at = answers.dates.find(d => d >= from)!, now = answers.filter({ kind: "moment", at })[4]!, own = rows.filter(r => periodOf(r.day, each) === at);
    now.items.forEach((item, k) => { const mine = own.filter(r => "name" in item && r.team === item.name); assert.equal(now.values[k], mine.length ? mine.reduce((n, r) => n + r.made!, 0) : NaN); });
  }
});

test("dates in a filter move to the ones they're in", () => {
  const answers = new Answers(make(days("2026-01-01", 365).map(day => ({ day, team: "A", made: 1 }))), [{ value: "made", eachDate: true }], [], "quarter"), ask = (from: string, to: string) => cells(answers.filter({ kind: "dates", from, to })[0]!);
  assert.deepEqual(answers.dates, ["2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4"]);
  assert.deepEqual(ask("2026-02-10", "2026-05"), [["2026-Q1", 90], ["2026-Q2", 91]]); assert.deepEqual(ask("2026-Q3", "2026-Q3"), [["2026-Q3", 92]]); assert.equal(ask("2020-01", "2030-01").length, 4);
  assert.deepEqual(ask("2020-Q1", "2026-Q1").map(c => c[0]), ["2026-Q1"], "its own names work outside the data too"); assert.equal(ask("2026", "2026").length, 4);
  for (const wrong of ["2026-Q5", "2026-12-29w", "soon", "2026-xQ1"]) assert.throws(() => ask(wrong, "2026"), /isn't a date\. Use/, wrong);
  assert.throws(() => ask("2027-01", "2027-02"), /no data from/); assert.throws(() => ask("2027-Q1", "2027-Q2"), /no data from/); assert.throws(() => answers.filter({ kind: "moment", at: "2026-01" }), /isn't one of the table's dates/);
});

test("one number and a chart over time compare one date with the same earlier one", () => {
  const isOpen = (day: string) => new Date(day).getUTCDay() % 6 > 0, rows = days("2022-01-03", 1780).filter(isOpen).map(day => ({ day, team: "A", made: 1, staff: Number(day.slice(8)) }));
  for (const each of JOINED) for (const value of ["made", "staff", "each"]) {
    const answers = new Answers(make(rows), [{ value, eachDate: true, earlier: true }, { value, earlier: true }], [], each);
    for (const at of answers.dates.filter((_, d) => d % 7 === 0 || d > answers.dates.length - 4)) {
      const [line, one] = answers.filter({ kind: "dates", from: at, to: at });
      assert.deepEqual([one!.values[0], one!.earlier?.values[0] ?? NaN], [line!.values[0], line!.earlier?.values[0] ?? NaN], `${value} in ${at}`);
      if (value === "made" && line!.earlier) assert.deepEqual([one!.earlier!.from, one!.earlier!.to], [line!.earlier.from, line!.earlier.to]);
    }
  }
});

test("a week that isn't over is noticed on any day, and compared with the same weekdays", () => {
  for (const [many, isOpen] of [[7, () => true], [5, (day: string) => new Date(day).getUTCDay() % 6 > 0]] as const) for (let has = 1; has <= many; has++) {
    const last = days("2026-12-14", 7)[has - 1]!, rows = days("2025-01-01", 800).filter(day => day <= last && isOpen(day)).map(day => ({ day, team: "A", made: 1 }));
    const answers = new Answers(make(rows), [{ value: "made", eachDate: true, earlier: true }], [], "week"), [week] = answers.filter({ kind: "dates", from: last, to: last }), { values, earlier, cut } = week!;
    assert.deepEqual([values[0], earlier!.values[0], cut], [has, has, has < many ? [{ name: "2026-12-14w", from: "2026-12-14", to: last }] : undefined], `${has} of ${many}`);
    assert.deepEqual([earlier!.from, earlier!.to], has < many ? ["2025-12-15", days("2025-12-15", 7)[has - 1]] : ["2025-12-15w", "2025-12-15w"]);
  }
});

test("only the first and last can be missing dates, and gaps between them are how the data is", () => {
  const cutOf = (all: string[], each: Joined) => new Answers(make(all.map(day => ({ day, team: "A", made: 1 }))), [{ value: "made", eachDate: true }], [], each).all()[0]!.cut?.map(c => c.name);
  assert.deepEqual(cutOf(days("2026-01-01", 86), "month"), ["2026-03"], "with weekends, March 27 isn't the end");
  assert.equal(cutOf(days("2026-01-01", 89).filter(day => new Date(day).getUTCDay() % 6), "month"), undefined, "without them, a holiday can be");
  assert.deepEqual(cutOf(days("2026-01-01", 365).filter(day => /-(15|28)$/.test(day)), "month")?.filter(name => !["2026-01", "2026-12"].includes(name)) ?? [], []);
});

test("one that isn't over says which days it has, and is compared with the same days a year earlier", () => {
  const rows = days("2024-01-01", 366 + 365 + 135).map(day => ({ day, team: "A", made: 1, staff: Number(day.slice(8)) })), ask = (each: Joined, value = "made") => new Answers(make(rows), [{ value, eachDate: true, earlier: true }, { value, earlier: true }], [], each);
  const answers = ask("year"), [line, one] = answers.all(), last = "2026-05-15";
  assert.deepEqual(line!.cut, [{ name: "2026", from: "2026-01-01", to: last }]); assert.equal(line!.until, last);
  assert.deepEqual(line!.covers.map(c => [c.from, c.to]), [["2024-01-01", last]]); assert.deepEqual(one!.covers.map(c => [c.from, c.to]), [["2024-01-01", last]]);
  assert.equal(one!.earlier, null);
  const [now, only] = answers.filter({ kind: "dates", from: "2026", to: "2026" });
  assert.deepEqual([now!.values[0], now!.earlier!.values[0], now!.earlier!.from, now!.earlier!.to], [135, 135, "2025-01-01", "2025-05-15"], "part of a year is compared with the same part");
  assert.deepEqual([only!.values[0], only!.earlier!.values[0]], [135, 135]);
  const [whole] = answers.filter({ kind: "dates", from: "2025", to: "2025" }); assert.deepEqual([whole!.values[0], whole!.earlier!.values[0], whole!.earlier!.from, whole!.cut], [365, 366, "2024", undefined]);
  const quarters = ask("quarter").filter({ kind: "dates", from: "2025-Q3", to: "2026-Q2" })[0]!; assert.deepEqual([[...quarters.values], [...quarters.earlier!.values]], [[92, 92, 90, 45], [92, 92, 90, 45]]); assert.deepEqual(quarters.earlier!.newest, { from: "2025-04-01", to: "2025-05-15" }, "the newest one's own comparison");
  const staff = ask("quarter", "staff").filter({ kind: "dates", from: "2026-Q1", to: "2026-Q2" })[0]!; assert.deepEqual([[...staff.values], [...staff.earlier!.values], staff.cut], [[31, 15], [31, 15], undefined]);
  // A week that starts before the data does has no comparison, even when the first week is whole.
  const weeks = new Answers(make(days("2024-01-08", 400).map(day => ({ day, team: "A", made: 1 }))), [{ value: "made", eachDate: true, earlier: true }], [], "week").filter({ kind: "dates", from: "2024-12-30", to: "2025-01-12" })[0]!; assert.deepEqual([...weeks.earlier!.values], [NaN, 7]);
  // The first one, when the data starts partway through it.
  const late = new Answers(make(days("2026-02-10", 200).map(day => ({ day, team: "A", made: 1 }))), [{ value: "made", eachDate: true }], [], "quarter").all()[0]!;
  assert.deepEqual(late.cut!.map(c => [c.name, c.from, c.to]), [["2026-Q1", "2026-02-10", "2026-03-31"], ["2026-Q3", "2026-07-01", "2026-08-28"]]);
});

test("projections start after the last real one, and a range is only for one row", () => {
  const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`), rows = months.map((day, i): Row => ({ day, team: "A", made: i < 5 ? 10 : null, plan: 7 }));
  const [line] = new Answers(make(rows, { asOf: "2026-05-31" }), [{ value: "made", eachDate: true, ahead: "plan", also: [{ value: "plan", alone: true }] }], [], "quarter").all();
  assert.deepEqual(cells(line!), [["2026-Q1", 30], ["2026-Q2", 20], ["2026-Q3", 21], ["2026-Q4", 21]]); assert.equal(line!.projected, 2);
  assert.deepEqual(line!.cut!.map(c => [c.from, c.to]), [["2026-04", "2026-05"]]);
  assert.ok([...line!.also[0]!.status].slice(2).every(s => s === STATUS.mixed));
});

test("small counts hide by what each joined date has, and for the last date only, by its own rows", () => {
  const rows = [...days("2026-01-01", 90).map((day): Row => ({ day, team: "A", made: 1, staff: 1 })), ...["2026-01-05", "2026-02-05", "2026-03-31"].map((day): Row => ({ day, team: "B", made: 1, staff: 1 })), ...days("2026-03-30", 2).flatMap(day => Array.from({ length: 6 }, (): Row => ({ day, team: "C", made: 1, staff: 1 }))), ...Array.from({ length: 8 }, (): Row => ({ day: "2026-03-31", team: "D", made: 1, staff: 1 }))];
  const ask = (value: string) => new Answers(make(rows, { hide: { below: 5 } }), [{ value, by: "team", eachDate: true }], [], "quarter").all()[0]!, by = (a: Answer) => Object.fromEntries(a.items.map((item, k) => ["name" in item ? item.name : "", a.status[k]]));
  assert.equal(by(ask("made")).B, STATUS.hidden); assert.equal(by(ask("made")).A, STATUS.known);
  assert.equal(by(ask("staff")).A, STATUS.hidden, "90 rows in the quarter, and one on its last day"); assert.equal(by(ask("staff")).D, STATUS.known);
});

test("a date in the play button goes when the filter leaves it out", () => {
  const answers = new Answers(make(days("2026-01-01", 365).map(day => ({ day, team: "A", made: 1 }))), [{ value: "made" }], [], "quarter");
  assert.equal(answers.filter({ kind: "moment", at: "2026-Q1" })[0]!.values[0], 90); assert.equal(answers.filter({ kind: "dates", from: "2026-Q3", to: "2026-Q4" })[0]!.values[0], 184);
});

test("what's hidden in one date can't be worked out from longer ones, or from charts split another way", () => {
  const next = random(9), pick = (n: number) => Math.floor(next() * n), quarters = 8, teams = 4; let hidden = 0;
  for (let t = 0; t < 200; t++) {
    const counts = Array.from({ length: teams * quarters }, () => next() < 0.12 ? 1 + pick(4) : 5 + pick(30)), rows = counts.flatMap((n, i) => Array.from({ length: n }, (): Row => ({ day: `${2025 + Math.floor(i % quarters / 4)}-${String(i % 4 * 3 + 1 + pick(3)).padStart(2, "0")}`, team: `T${Math.floor(i / quarters)}`, made: 1 + pick(3), staff: 1 })));
    const [trend, heat, line] = new Answers(make(rows, { hide: { below: 5 } }), [{ value: "made", by: "team", eachDate: true, most: 5 }, { value: "made", by: "team", eachDate: true, grid: { each: "year" } }, { value: "made", eachDate: true }], [], "quarter").all() as [Answer, Answer, Answer], teamOf = (a: Answer, k: number) => Number((a.items[k] as { name: string }).name.slice(1));
    const gone = trend.dates.flatMap((_, d) => trend.items.flatMap((_, k) => trend.status[d * teams + k] === STATUS.hidden ? [teamOf(trend, k) * quarters + d] : []));
    counts.forEach((n, cell) => { if (n < 5) assert.ok(gone.includes(cell)); });
    const years = heat.items.flatMap((_, k) => [0, 1].flatMap(y => heat.grid!.status[k * 2 + y] === STATUS.hidden ? [] : [[0, 1, 2, 3].map(q => teamOf(heat, k) * quarters + y * 4 + q)])), whole = [...line.status].flatMap((s, d) => s === STATUS.hidden ? [] : [Array.from({ length: teams }, (_, k) => k * quarters + d)]);
    assert.equal(heat.grid!.columns.length, 2); assert.deepEqual(solved(gone, [...years, ...whole]), [], JSON.stringify(counts));
    hidden += gone.length;
  }
  assert.ok(hidden > 300);
});

test("a week that crosses into another month doesn't give away a hidden one", () => {
  const next = random(12), pick = (n: number) => Math.floor(next() * n); let hidden = 0;
  for (const step of [7, 4]) for (let t = 0; t < 200; t++) {
    const own = days(step === 7 ? "2026-01-02" : `2026-01-0${1 + pick(9)}`, 126 / step, step), counts = own.map(() => next() < .15 ? 1 + pick(4) : 5 + pick(30)), rows = own.flatMap((day, d) => Array.from({ length: counts[d]! }, (_, i): Row => ({ day, team: "AB"[i % 2]!, made: 1, staff: 1 })));
    const [line, heat] = new Answers(make(rows, { hide: { below: 5 } }), [{ value: "made", eachDate: true }, { value: "made", by: "team", eachDate: true, grid: {} }], [], "week").all() as [Answer, Answer], wide = heat.grid!.columns.length;
    // Each week with rows in two months is two unknown numbers, unless it shows.
    const cells = own.map((_, d) => d), gone = cells.filter(d => line.status[line.dates.indexOf(periodOf(own[d]!, "week"))] === STATUS.hidden);
    const months = heat.grid!.columns.flatMap((c, a) => heat.items.every((_, k) => heat.grid!.status[k * wide + a] !== STATUS.hidden) ? [cells.filter(d => periodOf(own[d]!, heat.grid!.each as "month") === c.name)] : []), weeks = line.dates.flatMap((w, i) => line.status[i] === STATUS.hidden ? [] : [cells.filter(d => periodOf(own[d]!, "week") === w)]);
    assert.notEqual(heat.grid!.each, "week");
    const found = solved(cells, [...months, ...weeks]).filter(d => gone.includes(d) && line.dates.filter(w => periodOf(own[d]!, "week") === w).every(w => cells.filter(c => periodOf(own[c]!, "week") === w).length === 1));
    assert.deepEqual(found, [], `${step} ${JSON.stringify(counts)}`); hidden += gone.length;
  }
  assert.ok(hidden > 300);
});

test("a trend's comparison at a moment is checked by its own last day", () => {
  const rows = days("2026-05-01", 61).flatMap((day): Row[] => [{ day, team: "A", made: 1, staff: 1 }, { day, team: "A", made: 1, staff: 1 }]);
  const [line] = new Answers(make(rows, { hide: { below: 5 } }), [{ value: "made", eachDate: true, also: [{ value: "staff", isDrawn: true }] }], [], "month").all();
  assert.ok([...line!.also[0]!.status].every(s => s === STATUS.hidden));
  const [same] = new Answers(make(rows, { hide: { below: 5, count: "made" } }), [{ value: "made", eachDate: true, also: [{ value: "staff", isDrawn: true }] }], [], "month").all();
  assert.ok([...same!.also[0]!.status].every(s => s === STATUS.hidden), "also when what's counted is the number itself");
  // What's counted can be half of a rate, and that half still adds up.
  const [rate, total] = new Answers(make(days("2026-01-01", 90).map(day => ({ day, team: "A", made: 10, staff: 2 })), { hide: { below: 5, count: "made" } }), [{ value: "each", eachDate: true }, { value: "each" }], [], "quarter").all();
  assert.deepEqual([rate!.values[0], total!.values[0]], [450, 450]);
});

test("the last day there is doesn't break anything", () => {
  const answers = new Answers(make([...days("2026-11-01", 30), "9999-12-31"].map(day => ({ day, team: "A", made: 1 }))), [{ value: "made", eachDate: true }], [], "week");
  assert.equal(answers.filter({ kind: "dates", from: answers.dates[0]!, to: answers.dates.at(-1)! })[0]!.dates.length, 7);
  assert.equal(new Answers(make(["1900-01-01", "9999-12-31"].map(day => ({ day, team: "A", made: 1 }))), [{ value: "made", eachDate: true }], [], "week").all()[0]!.dates.length, 2);
});

test("a heat table joins dates at least as long as the dashboard's", () => {
  const t = make(days("2025-01-01", 730).map(day => ({ day, team: "A", made: 1 }))), ask = (each: Joined, own?: "month" | "quarter" | "year") => { const { columns, each: made } = new Answers(t, [{ value: "made", by: "team", eachDate: true, grid: { each: own } }], [], each).all()[0]!.grid!; return [made, columns.length]; };
  assert.deepEqual([ask("month"), ask("quarter"), ask("year"), ask("month", "quarter"), ask("week")], [["quarter", 8], ["quarter", 8], ["year", 2], ["quarter", 8], ["quarter", 8]]);
});

test("words come with a joined date only when all of its rows have the same ones", () => {
  const notes = readNotes(make([["2026-01-05", "Snow"], ["2026-02-05", "Snow"], ["2026-04-05", "Rain"], ["2026-05-05", "Heat"]].map(([day, why]) => ({ day: day!, team: "A", why: why! }))), "why", undefined, true, "quarter");
  assert.deepEqual(["2026-Q1", "2026-Q2"].map(d => notes.at("", d)), ["Snow", ""]);
});

test("the ranges with a button are in weeks, quarters or years", () => {
  const joined = (each: Joined, many = 3000) => rangesIn([...new Set(days("2018-10-15", many).map(d => periodOf(d, each)))]).map(r => [r.name, r.from]);
  assert.deepEqual(joined("quarter"), [["Latest 4 quarters", "2026-Q1"], ["Latest 8 quarters", "2025-Q1"], ["Latest 5 years", "2022-Q1"]]);
  assert.deepEqual(joined("year"), [["Latest 3 years", "2024"], ["Latest 5 years", "2022"]]);
  assert.deepEqual(joined("week", 300).map(r => r[0]), ["Latest 4 weeks", "Latest 13 weeks"]);
});
