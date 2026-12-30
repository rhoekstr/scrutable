// Times a filter change from the choice to the new charts on screen.
import { dashboard, table, type TableSpec } from "../src/index.ts";
import { COURSES, DEPARTMENTS, months, random } from "../tests/made-up.ts";

const JOBS = Array.from({ length: 400 }, (_, i) => `Job ${i + 1}`), STATES = Array.from({ length: 56 }, (_, i) => `Place ${i + 1}`), AGES = Array.from({ length: 10 }, (_, i) => `Age group ${i + 1}`);
const label = (text: string) => ({ type: "category" as const, label: text });
const spec: TableSpec = {
  source: "Made-up data", asOf: "2026-12-31", date: "month",
  columns: {
    month: { type: "date", label: "Month" }, department: label("Department"), job: label("Job"), place: label("Place"), age: label("Age"), courses: { type: "groups", label: "Courses" },
    people: { type: "number", label: "People", format: ",.0f thousands", across: "sum", overTime: "last" },
    hires: { type: "number", label: "Hires", format: ",.0f thousands", across: "sum", overTime: "sum" },
    pay: { type: "number", label: "Pay", format: "$,.1f billions", across: "sum", overTime: "last" },
  },
  rates: { average: { label: "Average pay", format: "$,.0f", divide: ["pay", "people"] } },
};

/** "spread" gives every row its own mix, so nothing can be added up. "typical" repeats mixes, as real records do. "missing" is spread, with 1 number in 10 left out. */
type Kind = "spread" | "typical" | "missing";
function make(rows: number, kind: Kind) {
  const next = random(11), dates = 250, column = <T>(make: () => T, into: { [i: number]: T }) => { for (let i = 0; i < rows; i++) into[i] = make(); };
  const pick = (n: number) => () => Math.floor(next() * n), few = kind === "typical";
  const month = new Uint8Array(rows), department = new Uint8Array(rows), job = new Uint16Array(rows), place = new Uint8Array(rows), age = new Uint8Array(rows), courses = new Uint8Array(rows);
  column(pick(dates), month); column(pick(DEPARTMENTS.length), department); column(pick(few ? 12 : 400), job); column(pick(few ? 4 : 56), place); column(pick(few ? 5 : 10), age); column(pick(few ? 3 : 8), courses);
  const people = new Float64Array(rows), hires = new Float64Array(rows), pay = new Float64Array(rows);
  for (let i = 0; i < rows; i++) { people[i] = 1 + Math.floor(next() * 50); hires[i] = Math.floor(next() * 3); pay[i] = people[i]! * 90000; }
  if (kind === "missing") for (const numbers of [people, hires, pay]) for (let i = 0; i < rows; i++) if (next() < 0.1) numbers[i] = NaN;
  return table(spec, {
    month: { codes: month, names: months(dates) }, department: { codes: department, names: DEPARTMENTS }, job: { codes: job, names: JOBS }, place: { codes: place, names: STATES },
    age: { codes: age, names: AGES }, courses: { codes: courses, names: COURSES }, people, hires, pay,
  });
}

const at = (list: number[], share: number) => list.toSorted((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))]!;

async function measure(rows: number, kind: Kind) {
  const few = kind === "typical", jobs = JOBS.slice(0, few ? 12 : 400), ages = AGES.slice(0, few ? 5 : 10);
  const made = make(rows, kind), started = performance.now();
  const board = await dashboard(document.getElementById("charts")!, {
    title: "Speed", table: made, worker: "/scrutable-worker.js",
    views: [
      { kind: "trend", title: "People over time", value: "people", by: "department" }, { kind: "trend", title: "Pay over time", value: "average" },
      { kind: "bars", title: "Hires by department", value: "hires", by: "department" }, { kind: "bars", title: "Hires by place", value: "hires", by: "place" },
      { kind: "bars", title: "Hires by job", value: "hires", by: "job" }, { kind: "bars", title: "Hires by age", value: "hires", by: "age" },
      { kind: "bars", title: "Hires by courses", value: "hires", by: "courses" }, { kind: "number", title: "People", value: "people" },
    ],
  });
  const load = performance.now() - started, all = months(250), times: { what: string; ms: number }[] = [];
  const half = (names: string[]) => names.filter((_, i) => i % 2 === 0);
  const steps: [string, () => Promise<void>][] = [
    ["department", () => board.filter("department", half(DEPARTMENTS))], ["dates, half", () => board.dates(all[125]!, all[249]!)], ["place, a few", () => board.filter("place", STATES.slice(0, 2))],
    ["place, all", () => board.filter("place", [])], ["job, half", () => board.filter("job", half(jobs))], ["dates, all", () => board.dates(all[0]!, all[249]!)],
    ["department, all", () => board.filter("department", [])], ["age, half", () => board.filter("age", half(ages))], ["courses", () => board.filter("courses", ["Safety"])],
    ["job, all", () => board.filter("job", [])], ["age, all", () => board.filter("age", [])], ["everything", () => board.clear()],
  ];
  for (let round = 0; round < 4; round++) for (const [what, act] of steps) {
    const start = performance.now();
    await act();
    document.body.getBoundingClientRect(); // Makes the browser finish the layout before the clock stops.
    if (round) times.push({ what, ms: performance.now() - start }); // The first round only warms up.
  }
  const ms = times.map(t => t.ms), slowest = times.reduce((a, b) => b.ms > a.ms ? b : a);
  board.remove();
  return { rows, kind, kept: board.rows.kept, load, middle: at(ms, 0.5), most: at(ms, 0.95), best: Math.max(...steps.map(([w]) => Math.min(...times.filter(t => t.what === w).map(t => t.ms)))), slowest };
}

export async function run(tests: [number, Kind][] = [[1e5, "spread"], [1e6, "spread"], [5e6, "typical"], [5e6, "spread"], [5e6, "missing"]]) {
  const results = [];
  for (const [rows, kind] of tests) {
    const r = await measure(rows, kind); results.push(r);
    const line = document.createElement("p");
    line.textContent = `${rows.toLocaleString()} rows, ${kind}: kept ${r.kept.toLocaleString()}. Loaded in ${(r.load / 1000).toFixed(1)} s. Filters: middle ${r.middle.toFixed(0)} ms, 95 of 100 within ${r.most.toFixed(0)} ms, slowest ${r.slowest.ms.toFixed(0)} ms (${r.slowest.what}).`;
    document.getElementById("results")!.append(line);
    await new Promise(done => setTimeout(done, 50));
  }
  return results;
}
Object.assign(window, { run });
document.getElementById("run")!.addEventListener("click", event => { const button = event.currentTarget as HTMLButtonElement; button.disabled = true; void run().finally(() => { button.disabled = false; }); });
