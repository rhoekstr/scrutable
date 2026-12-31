// Times a filter change from the choice to the new charts on screen.
import { dashboard, table, type DashboardSpec, type TableSpec } from "../src/parts/all.ts";
import { usCounties } from "../src/places/us-counties.ts";
import { usStates } from "../src/places/us-states.ts";
import { COURSES, DEPARTMENTS, months, random } from "../tests/made-up.ts";

const JOBS = Array.from({ length: 400 }, (_, i) => `Job ${i + 1}`), STATES = usStates.places.map(p => p.name), AGES = Array.from({ length: 10 }, (_, i) => `Age group ${i + 1}`);
const label = (text: string) => ({ type: "category" as const, label: text });
const spec: TableSpec = {
  source: "Made-up data", asOf: "2026-12-31", date: "month",
  columns: {
    month: { type: "date", label: "Month" }, department: label("Department"), job: label("Job"), place: label("Place"), age: label("Age"), courses: { type: "groups", label: "Courses" },
    people: { type: "number", label: "People", format: ",.0f thousands", across: "sum", overTime: "last" },
    hires: { type: "number", label: "Hires", format: ",.0f thousands", across: "sum", overTime: "sum" },
    pay: { type: "number", label: "Pay", format: "$,.1f billions", across: "sum", overTime: "last" },
    ...Object.fromEntries(["goal", "guess", "low80", "high80", "low95", "high95"].map(name => [name, { type: "number", label: name, format: ",.0f thousands", across: "sum", overTime: name === "goal" ? "sum" : "last" } as const])),
    ...Object.fromEntries(["years", "wage"].map(name => [name, { type: "number", label: name, format: ",.1f", across: "none", overTime: "all" } as const])),
  },
  rates: { average: { label: "Average pay", format: "$,.0f", divide: ["pay", "people"] } },
};

/** "spread" gives every row its own mix, so nothing can be added up. "typical" repeats mixes, as real records do. "missing" is spread, with 1 number in 10 left out. */
type Kind = "spread" | "typical" | "missing";
/** "bars" is eight bar charts with a target from a column, and "hidden" also hides small counts. "extras" has targets, a gauge, a comparison, and projections with two ranges for the last 12 months. "shapes" has distributions and density fields of every row. "flows" has four Sankey charts, and "hiddenFlows" also hides small counts. "dots" has four maps with 400 dots each. "levels" has two maps that go from states to counties to 400 dots. "leaders" has four maps colored by category, and "hiddenLeaders" also hides small counts. "many" has 100 simple charts. */
type Charts = "many" | "linked" | "bars" | "hidden" | "extras" | "shapes" | "flows" | "hiddenFlows" | "surveys" | "changes" | "heats" | "maps" | "dots" | "levels" | "leaders" | "hiddenLeaders";
function make(rows: number, kind: Kind, charts: Charts) {
  const next = random(11), dates = 250, column = <T>(make: () => T, into: { [i: number]: T }) => { for (let i = 0; i < rows; i++) into[i] = make(); };
  const pick = (n: number) => () => Math.floor(next() * n), few = kind === "typical";
  const month = new Uint8Array(rows), department = new Uint8Array(rows), job = new Uint16Array(rows), place = new Uint8Array(rows), age = new Uint8Array(rows), courses = new Uint8Array(rows);
  column(pick(dates), month); column(pick(DEPARTMENTS.length), department); column(pick(few ? 12 : 400), job); column(pick(few ? 4 : 56), place); column(pick(agesIn(kind, charts).length), age); column(pick(few ? 3 : 8), courses);
  const people = new Float64Array(rows), hires = new Float64Array(rows), pay = new Float64Array(rows);
  for (let i = 0; i < rows; i++) { people[i] = 1 + Math.floor(next() * 50); hires[i] = Math.floor(next() * 3); pay[i] = people[i]! * 90000; }
  if (kind === "missing") for (const numbers of [people, hires, pay]) for (let i = 0; i < rows; i++) if (next() < 0.1) numbers[i] = NaN;
  // The rest of the columns are only there for charts that use them. Otherwise they'd count as memory that Scrutable needs.
  const more: Record<string, Float64Array> = {}, asked = JSON.stringify(VIEWS[charts], (key, value) => key === "places" || key === "levels" ? undefined : value), all = Object.entries(spec.columns);
  for (const [name] of all.slice(9)) if (asked.includes(`"${name}"`)) more[name] = new Float64Array(rows);
  const own = { ...spec, columns: Object.fromEntries(all.filter(([name], i) => i < 9 || more[name])) };
  if (charts === "shapes") for (let i = 0; i < rows; i++) { const years = more.years![i] = (next() + next() + next()) * 10; more.wage![i] = 40 + years * 2 + (next() + next()) * 20; }
  // Every job gets a place of its own in the United States. These two columns stand in for its latitude and longitude.
  else if (charts === "dots" || charts === "levels") for (let i = 0; i < rows; i++) { more.years![i] = 31 + job[i]! % 20 * 0.8; more.wage![i] = -120 + Math.floor(job[i]! / 20) * 2; }
  else if (more.goal) for (let i = 0; i < rows; i++) {
    const isAhead = charts === "extras" && month[i]! >= dates - 12;
    more.goal[i] = isAhead ? NaN : 1;
    for (const [name, part] of [["guess", 1], ["low80", 0.9], ["high80", 1.1], ["low95", 0.8], ["high95", 1.2]] as const) if (more[name]) more[name][i] = isAhead ? people[i]! * part : NaN;
    if (isAhead) people[i] = hires[i] = pay[i] = NaN;
  }
  return table(charts === "extras" ? { ...own, asOf: `${months(dates)[dates - 13]}-28` } : charts.startsWith("hidden") ? { ...own, hide: { below: 5 } } : own, {
    month: { codes: month, names: months(dates) }, department: { codes: department, names: DEPARTMENTS }, job: { codes: job, names: JOBS }, place: { codes: place, names: STATES },
    age: { codes: age, names: agesIn(kind, charts) }, courses: { codes: courses, names: COURSES }, people, hires, pay, ...more,
  });
}

const at = (list: number[], share: number) => list.toSorted((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))]!;

const bar = (value: string, by: string) => ({ kind: "bars" as const, title: `${value} by ${by}`, value, by, target: { min: "goal" } });
/** Ages stand in for answers, with one that's off the scale. */
const answers = { column: "age", order: AGES.slice(0, 5), none: AGES.slice(5, 6) };
const agesIn = (kind: Kind, charts: Charts) => AGES.slice(0, charts === "surveys" ? 6 : kind === "typical" ? 5 : 10);
const VIEWS: Record<Charts, DashboardSpec["views"]> = {
  many: [],
  linked: [
    { kind: "trend", title: "People over time", value: "people", by: "department" }, { kind: "trend", title: "Pay over time", value: "average" },
    { kind: "bars", title: "Hires by department", value: "hires", by: "department" }, { kind: "bars", title: "Hires by place", value: "hires", by: "place" },
    { kind: "bars", title: "Hires by job", value: "hires", by: "job" }, { kind: "bars", title: "Hires by age", value: "hires", by: "age" },
    { kind: "bars", title: "Hires by courses", value: "hires", by: "courses" }, { kind: "number", title: "People", value: "people" },
  ],
  bars: ["department", "place", "job", "age", "courses", "department", "place", "job"].map(by => bar("hires", by)), hidden: [],
  extras: [
    { kind: "trend", title: "Against the goal", value: "hires", compare: "goal" },
    { kind: "trend", title: "Expected", value: "people", projection: { value: "guess", ranges: [{ level: 80, low: "low80", high: "high80" }, { level: 95, low: "low95", high: "high95" }] } },
    ...["department", "place", "job", "age", "courses"].map(by => bar("hires", by)), { kind: "gauge", title: "Hires", value: "hires", compare: "goal" },
  ],
  flows: [
    ...[["department", "place"], ["department", "age", "courses"], ["job", "department", "place", "age"], ["courses", "job"]].map(stages => ({ kind: "sankey" as const, title: stages.join(" to "), value: "hires", stages })),
    { kind: "trend", title: "People over time", value: "people", by: "department" }, ...["place", "job"].map(by => ({ kind: "bars" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "number", title: "People", value: "people" },
  ],
  hiddenFlows: [], hiddenLeaders: [],
  surveys: [
    ...["department", "place", "job"].flatMap(by => [false, true].map(sides => ({ kind: "survey" as const, title: `${sides ? "Sides" : "Answers"} by ${by}`, value: "hires", by, answers, sides }))),
    { kind: "bars", title: "Hires by courses", value: "hires", by: "courses" }, { kind: "table", title: "Small", by: "place", columns: [{ kind: "survey", title: "Answers", value: "hires", answers }] },
  ],
  changes: [
    ...["department", "place", "job", "courses", "age"].map(by => ({ kind: "change" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "change", title: "Hires and the goal", value: "hires", by: "department", compare: "goal" },
    { kind: "trend", title: "People over time", value: "people", by: "department" }, { kind: "number", title: "People", value: "people" }, { kind: "table", title: "Small", by: "place", columns: [{ kind: "change", title: "Hires", value: "hires" }] },
  ],
  heats: [
    ...["department", "place", "job", "age"].map(by => ({ kind: "heat" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "heat", title: "Pay", value: "average", by: "department", across: "age" }, { kind: "heat", title: "Hires by place and course", value: "hires", by: "place", across: "courses" },
    { kind: "trend", title: "People over time", value: "people", by: "department" }, { kind: "number", title: "People", value: "people" },
  ],
  maps: [
    ...["hires", "people", "pay", "average"].map(value => ({ kind: "map" as const, title: `${value} by state`, value, by: "place", places: usStates })),
    ...["age", "job", "courses"].map(by => ({ kind: "bars" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "trend", title: "People over time", value: "people", by: "department" },
  ],
  leaders: [
    ...["hires", "people", "pay", "average"].map(value => ({ kind: "map" as const, title: `Most ${value} by state`, value, by: "place", across: "department", places: usStates })),
    ...["age", "job", "courses"].map(by => ({ kind: "bars" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "trend", title: "People over time", value: "people", by: "department" },
  ],
  dots: [
    ...["hires", "people", "pay", "average"].map(value => ({ kind: "map" as const, title: `${value} by job`, value, by: "job", at: { latitude: "years", longitude: "wage" }, places: usStates })),
    ...["age", "place", "courses"].map(by => ({ kind: "bars" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "trend", title: "People over time", value: "people", by: "department" },
  ],
  levels: [
    ...["hires", "average"].map(value => ({ kind: "map" as const, title: `${value} by job`, value, by: "job", at: { latitude: "years", longitude: "wage" }, levels: [usStates, usCounties] })),
    ...["age", "place", "courses"].map(by => ({ kind: "bars" as const, title: `Hires by ${by}`, value: "hires", by })), { kind: "trend", title: "People over time", value: "people", by: "department" }, { kind: "number", title: "People", value: "people" },
  ],
  shapes: [
    { kind: "distribution", title: "Years", value: "years" }, { kind: "distribution", title: "Wages by department", value: "wage", by: "department" }, { kind: "distribution", title: "Years by age", value: "years", by: "age" }, { kind: "distribution", title: "Years by place", value: "years", by: "place" },
    { kind: "density", title: "Wages and years", value: "wage", along: "years" }, { kind: "density", title: "Wages and years by department", value: "wage", along: "years", by: "department" },
    ...["job", "courses"].map(by => ({ kind: "bars" as const, title: `Hires by ${by}`, value: "hires", by })),
  ],
};

VIEWS.many = Array.from({ length: 100 }, (_, i) => { const view = VIEWS.linked[i % VIEWS.linked.length]!; return { ...view, title: `${view.title} ${i + 1}` }; }); VIEWS.hidden = VIEWS.bars; VIEWS.hiddenFlows = VIEWS.flows; VIEWS.hiddenLeaders = VIEWS.leaders;

/** How much memory the page and its worker hold, in megabytes. Browsers only say so to a page that's kept apart from every other. */
async function memory(): Promise<number> {
  const { crossOriginIsolated, performance } = window as unknown as { crossOriginIsolated: boolean; performance: { measureUserAgentSpecificMemory?(): Promise<{ bytes: number }> } };
  return crossOriginIsolated && performance.measureUserAgentSpecificMemory ? (await performance.measureUserAgentSpecificMemory()).bytes / 1e6 : NaN;
}

async function measure(rows: number, kind: Kind, charts: Charts, withMemory: boolean) {
  const few = kind === "typical", jobs = JOBS.slice(0, few ? 12 : 400), ages = agesIn(kind, charts);
  const held = () => withMemory ? memory() : NaN, empty = await held(), made = make(rows, kind, charts), started = performance.now();
  const board = await dashboard(document.getElementById("charts")!, {
    title: "Speed", table: made, worker: "/scrutable-worker.js",
    views: VIEWS[charts],
  });
  const load = performance.now() - started, used = await held() - empty, all = months(250), times: { what: string; ms: number }[] = [];
  const half = (names: string[]) => names.filter((_, i) => i % 2 === 0);
  const steps: [string, () => Promise<void>][] = [
    ["department", () => board.filter("department", half(DEPARTMENTS))], ["dates, half", () => board.dates(all[125]!, all[249]!)], ["place, a few", () => board.filter("place", STATES.slice(0, 2))],
    ["place, all", () => board.filter("place", [])], ["job, half", () => board.filter("job", half(jobs))], ["dates, all", () => board.dates(all[0]!, all[249]!)],
    ["department, all", () => board.filter("department", [])], ["age, half", () => board.filter("age", half(ages))], ["courses", () => board.filter("courses", ["Safety"])],
    ["job, all", () => board.filter("job", [])], ["age, all", () => board.filter("age", [])], ["everything", () => board.clear()],
  ];
  // These are the columns that a map with levels makes for itself.
  if (charts === "levels") steps.splice(1, 0, ["into a state", () => board.filter("\0area0 state", ["Texas"])], ["dates, in a state", () => board.dates(all[50]!, all[249]!)], ["out again", () => board.filter("\0area0 state", [])]);
  for (let round = 0; round < 4; round++) for (const [what, act] of steps) {
    const start = performance.now();
    await act();
    document.body.getBoundingClientRect(); // Makes the browser finish the layout before the clock stops.
    if (round) times.push({ what, ms: performance.now() - start }); // The first round only warms up.
  }
  const ms = times.map(t => t.ms), slowest = times.reduce((a, b) => b.ms > a.ms ? b : a);
  board.remove();
  return { rows, kind, charts, kept: board.rows.kept, load, middle: at(ms, 0.5), most: at(ms, 0.95), best: Math.max(...steps.map(([w]) => Math.min(...times.filter(t => t.what === w).map(t => t.ms)))), slowest, used, times };
}

/** Memory is only measured when it's asked for. Without the settings in proof/measure.ts, a browser refuses, or takes 20 seconds each time. */
export async function run(tests: [number, Kind, Charts?][] = [[1e5, "spread"], [1e5, "spread", "surveys"], [1e5, "spread", "changes"], [1e5, "spread", "heats"], [1e5, "spread", "maps"], [1e5, "spread", "dots"], [1e5, "spread", "levels"], [1e5, "spread", "leaders"], [1e6, "spread"], [1e6, "spread", "many"], [5e6, "typical"], [5e6, "spread"], [5e6, "missing"], [5e6, "spread", "bars"], [5e6, "spread", "hidden"], [5e6, "spread", "extras"], [5e6, "spread", "shapes"], [5e6, "spread", "surveys"], [5e6, "spread", "changes"], [5e6, "spread", "heats"], [5e6, "spread", "maps"], [5e6, "spread", "dots"], [5e6, "spread", "levels"], [5e6, "spread", "leaders"], [5e6, "spread", "flows"], [5e6, "spread", "hiddenFlows"]], withMemory = false) {
  const results = [];
  for (const [rows, kind, charts = "linked"] of tests) {
    const r = await measure(rows, kind, charts, withMemory); results.push(r);
    const line = document.createElement("p");
    line.textContent = `${rows.toLocaleString()} rows, ${kind}, ${charts} charts: kept ${r.kept.toLocaleString()}. Loaded in ${(r.load / 1000).toFixed(1)} s. Filters: middle ${r.middle.toFixed(0)} ms, 95 of 100 within ${r.most.toFixed(0)} ms, slowest ${r.slowest.ms.toFixed(0)} ms (${r.slowest.what}).`;
    document.getElementById("results")!.append(line);
    await new Promise(done => setTimeout(done, 50));
  }
  return results;
}
Object.assign(window, { run });
document.getElementById("run")!.addEventListener("click", event => { const button = event.currentTarget as HTMLButtonElement; button.disabled = true; void run().finally(() => { button.disabled = false; }); });
