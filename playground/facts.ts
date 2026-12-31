// The Technical info tab: Scrutable's own sizes and speeds, drawn with Scrutable.
import { dashboard, table, type Dashboard, type Look, type Table } from "scrutable";
import measured from "./measured.json" with { type: "json" };
import { category } from "./samples/shared.ts";

const { on, version, computer, browser, sizes, loads, filters } = measured as unknown as { on: string; version: string; computer: string; browser: string; sizes: Record<string, number>; loads: [rows: number, charts: string, ms: number, mb: number][]; filters: [rows: number, charts: string, what: string, ms: number][] };
const at = (id: string) => document.getElementById(id)!, date = { type: "date", label: "Measured" } as const;
const added = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const, each = (label: string, format = ",.0f") => ({ type: "number", label, format, across: "none", overTime: "last" }) as const;
/** What each filter took, whether it was measured before or on this device. */
const TIMES = { ms: each("Milliseconds for each filter", ",.1f"), wait: added("Milliseconds, added up"), filtered: added("Filters changed") }, FILTER = { label: "Milliseconds for a filter", format: ",.0f", divide: ["wait", "filtered"] as [string, string] };
const ROWS: Record<number, string> = { 1e5: "100,000 rows", 1e6: "1 million rows", 5e6: "5 million rows" };
const CHARTS: Record<string, string> = { linked: "Bars and Trend", shapes: "Distribution and Density", flows: "Sankey", heats: "Heat Table", maps: "Maps" };
/** What people see for each import, and which group it's in. */
const NAMES: Record<string, string> = { index: "The main import", inter: "The Inter font", density: "Density", sankey: "Sankey", overlap: "Overlap", table: "Chart Table, Small Multiples", survey: "Survey", change: "Before/After", heat: "Heat Table", process: "Process Map", distribution: "Distribution", gauge: "Gauge", level: "Level", map: "Maps and map stacks", "us-states": "US states", "us-counties": "US counties", "us-metro-areas": "US metro areas", "us-congress": "US House districts" };
const nameOf = (id: string) => NAMES[id] ?? id;
/** The main import, the font and the shapes. Everything else is a chart. */
const isChart = (id: string) => id !== "index" && id !== "inter" && !id.startsWith("us-");

/** What each chart adds, or what everything else does. Tables and small multiples share their code, so they count once, and `all` is the rest of them together. */
function sizeTable(isCharts: boolean): Table {
  const ids = Object.keys(sizes).filter(id => id !== "all" && id !== "multiples" && isChart(id) === isCharts);
  return table({ source: `Scrutable ${version}, minified and zipped as an app's own build would`, asOf: on, date: "day", columns: { day: date, part: category("Import"), size: { ...added("Size, in KB"), format: ",.1f" } } },
    { day: ids.map(() => on), part: ids.map(nameOf), size: ids.map(id => sizes[id]!) });
}
/** A row for each filter that was changed, and one for each time the charts were drawn. */
function speedTable(): Table {
  const all = [...filters.map(([rows, charts, what, ms]) => ({ rows, charts, what, ms, load: 0, memory: 0, isFilter: 1 })), ...loads.map(([rows, charts, load, memory]) => ({ rows, charts, what: "Drawing them", ms: 0, load, memory, isFilter: 0 }))];
  const of = <T>(read: (row: typeof all[number]) => T) => all.map(read);
  return table({
    source: `Scrutable ${version} in ${browser}, on an ${computer}`, asOf: on, date: "day",
    columns: { day: date, rows: category("Rows"), charts: category("Charts"), ...TIMES, load: added("Milliseconds to draw, added up"), memory: added("Megabytes, added up"), drawn: added("Times drawn") },
    rates: { filter: FILTER, first: { label: "Milliseconds to draw", format: ",.0f", divide: ["load", "drawn"] }, held: { label: "Megabytes held", format: ",.0f", divide: ["memory", "drawn"] } },
  }, { day: of(() => on), rows: of(r => ROWS[r.rows]!), charts: of(r => CHARTS[r.charts]!), ms: of(r => r.ms), wait: of(r => r.ms), filtered: of(r => r.isFilter), load: of(r => r.load), memory: of(r => r.memory), drawn: of(r => 1 - r.isFilter) });
}

/** Draws the tab's charts. */
export async function showFacts(boards: Map<string, Dashboard>, jobs: Table, look: () => Look) {
  boards.set("sizes", await dashboard(at("sizes"), {
    title: "How large it is", table: sizeTable(false), look: look(),
    views: [
      { kind: "bars", title: "Main import, font and shapes, in KB", value: "size", by: "part", width: "full" },
    ],
  }));
  boards.set("added", await dashboard(at("added"), {
    title: "What each chart adds", table: sizeTable(true), look: look(),
    views: [{ kind: "bars", title: "Each chart's import, in KB", value: "size", by: "part", width: "full" }],
  }));
  boards.set("speeds", await dashboard(at("speeds"), {
    title: "How fast it is", table: speedTable(), look: look(), filters: ["rows", "charts"],
    views: [
      { kind: "bars", title: "Milliseconds for a filter, on average", value: "filter", by: "rows", width: "half" },
      { kind: "distribution", title: "Every filter that was timed, in milliseconds", value: "ms", by: "rows", count: "filtered", width: "half" },
      { kind: "heat", title: "Milliseconds for a filter, by kind of chart", value: "filter", by: "charts", across: "rows", order: Object.values(ROWS), width: "full" },
      { kind: "bars", title: "Milliseconds to draw them the first time", value: "first", by: "rows", width: "half" },
      { kind: "bars", title: "Memory for the charts and their data, in megabytes", value: "held", by: "rows", width: "half" },
    ],
  }));
  const most = filters.filter(([rows]) => rows === 5e6).map(([, , , ms]) => ms).sort((a, b) => a - b);
  at("most").textContent = `With 5 million rows, 95 of 100 took ${Math.ceil(most[Math.ceil(most.length * 0.95) - 1]!)} milliseconds or less.`;
  at("time").addEventListener("click", () => { void timeHere(boards, jobs, look); });
}

/** Times this device, with the City jobs sample. The clock stops once the browser has the new charts laid out. */
async function timeHere(boards: Map<string, Dashboard>, jobs: Table, look: () => Look) {
  const button = at("time"), said = at("timing"), place = at("timed");
  if (button.ariaDisabled === "true") return;
  button.ariaDisabled = "true"; said.textContent = "Timing it.";
  try {
    const start = performance.now(), board = await dashboard(place, {
      title: "Charts to time", table: jobs, look: { ...look(), motion: "reduced" }, filters: ["hours", "before", "state"], worker: "scrutable-worker.js",
      views: [{ kind: "number", title: "Employees", value: "employees" }, { kind: "trend", title: "Employees over time", value: "employees", by: "department" }, { kind: "bars", title: "Largest departments", value: "employees", by: "department" }, { kind: "bars", title: "Employees by area", value: "employees", by: "area" }, { kind: "heat", title: "Average pay", value: "averagePay", by: "department", across: "area" }, { kind: "distribution", title: "Years worked", value: "years", count: "employees" }],
    });
    boards.set("timed", board);
    place.getBoundingClientRect();
    const drawn = performance.now() - start, times: number[] = [];
    const steps = [["department", ["Fire"]], ["department", ["Fire", "Health"]], ["hours", ["Full time"]], ["department", []], ["before", ["The military", "A company"]], ["hours", []], ["state", ["Ohio", "Texas"]], ["before", []], ["department", ["Parks"]], ["state", []], ["hours", ["Seasonal"]], ["hours", []]] as [string, string[]][];
    for (let round = 0; round < 2; round++) for (const [column, names] of steps) {
      // A tab that's hidden draws nothing, so it would look faster than it is.
      if (document.hidden || !place.checkVisibility()) { board.remove(); boards.delete("timed"); said.textContent = "It stopped, because this tab was closed. Time it again."; return; }
      const from = performance.now();
      await board.filter(column, names);
      place.getBoundingClientRect();
      times.push(performance.now() - from);
    }
    const day = new Date().toISOString().slice(0, 10), total = times.reduce((a, b) => a + b, 0);
    boards.set("timed", await dashboard(place, {
      title: "This device", look: look(),
      table: table({ source: "Timed on this device just now", asOf: day, date: "day", columns: { day: date, ...TIMES, drawn: added("Milliseconds to draw") }, rates: { filter: FILTER } },
        { day: times.map(() => day), ms: times, wait: times, filtered: times.map(() => 1), drawn: times.map((_, i) => i ? 0 : drawn) }),
      views: [{ kind: "number", title: "Milliseconds for a filter, on average", value: "filter" }, { kind: "number", title: "Milliseconds to draw the first time", value: "drawn" }, { kind: "distribution", title: "Every filter, in milliseconds", value: "ms", width: "full" }],
    }));
    said.textContent = `On this device, a filter took ${(total / times.length).toFixed(0)} milliseconds on average, and the first drawing took ${drawn.toFixed(0)}.`;
  } catch (error) {
    if ((error as Error).name !== "AbortError") said.textContent = "It couldn't be timed. Reload the page to try again.";
  } finally { button.ariaDisabled = null; }
}
