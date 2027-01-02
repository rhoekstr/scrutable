// What an app that installs the package would write. It only has to pass the type check, against the package's own types.
import "@awrylabs/scrutable/gauge";
import "@awrylabs/scrutable/inter";
import "@awrylabs/scrutable/multiples";
import "@awrylabs/scrutable/table";
import { builder, type Builder, type SavedDashboard } from "@awrylabs/scrutable/builder";
import { dashboard, PALETTES, SpecError, table, type Dashboard, type Look, type Result, type SmallSpec, type Table, type ViewSpec } from "@awrylabs/scrutable";
import * as all from "@awrylabs/scrutable/all";
import { placesFrom, readShapefile } from "@awrylabs/scrutable/map";
import { phasesFrom } from "@awrylabs/scrutable/process";
import { fromSaved, readRows, type ReadSpec, type Row } from "@awrylabs/scrutable/read";
import { usCongress } from "@awrylabs/scrutable/us-congress";
import { usCounties } from "@awrylabs/scrutable/us-counties";
import { usMetroAreas } from "@awrylabs/scrutable/us-metro-areas";
import { usStates } from "@awrylabs/scrutable/us-states";

const small: SmallSpec = { kind: "gauge", value: "employees", target: { min: 40 } }, look: Look = { font: "Source Sans 3", palette: [...PALETTES.navy.light] };
const views: ViewSpec[] = [
  { kind: "trend", title: "Employees over time", value: "employees", by: "department", width: "full" },
  { kind: "table", title: "Every department", by: "department", columns: [small, { kind: "number", value: "employees" }] },
  { kind: "multiples", title: "Each department", by: "department", chart: { kind: "trend", value: "employees" } },
  { kind: "map", title: "By state", value: "employees", by: "department", places: usStates, apart: ["Alaska"] },
  { kind: "map", title: "From states to sites", value: "employees", by: "department", at: { latitude: "lat", longitude: "lon" }, levels: [usStates, usCounties] },
  ...[usMetroAreas, usCongress].map((places): ViewSpec => ({ kind: "map", title: places.what, value: "employees", by: "department", places })),
];
const city: Table = table({
  source: "City payroll", asOf: "2026-12-31", date: "month",
  columns: { month: { type: "date", label: "Month" }, department: { type: "category", label: "Department" }, employees: { type: "number", label: "Employees", format: ",.0f", across: "sum", overTime: "last" } },
}, { month: ["2026-12", "2026-12"], department: ["Parks", "Water"], employees: [42, null] });

export const own = async (zip: ArrayBuffer) => placesFrom({ data: await readShapefile(zip), name: "NAME", source: "The city", what: "ward" });

try {
  const board: Dashboard = await dashboard(document.body, { title: "City", table: city, views, look, worker: "/scrutable-worker.js" }), results: Result[] = board.check();
  await board.filter("department", ["Parks"]);
  console.log(results);
} catch (error) { if (error instanceof SpecError) console.error(error.message); }

/** A dashboard that someone built, in a page that builds them and in one that only shows them. */
export const built = async (text: string, dayFirst: ReadSpec): Promise<Row[]> => {
  const made: Builder = await builder(document.body, { data: text, places: { usStates }, onChange: (saved: SavedDashboard) => console.log(saved.views.length) });
  if (made.setup && await made.open(made.setup)) await dashboard(document.body, fromSaved(made.setup, text, { usStates }));
  return readRows(text, { month: { type: "date", label: "Month" } }, dayFirst);
};

/** The one with everything has the same things as the others. */
export const same: [typeof dashboard, typeof placesFrom, typeof phasesFrom] = [all.dashboard, all.placesFrom, all.phasesFrom];

// @ts-expect-error A pie chart isn't a kind.
export const pie: ViewSpec = { kind: "pie", title: "No", value: "employees" };
// @ts-expect-error A plain number has nothing to draw, so it can't be repeated.
export const plain: ViewSpec = { kind: "multiples", title: "No", by: "department", chart: { kind: "number", value: "employees" } };
// @ts-expect-error How numbers are stored isn't part of the promise.
export const stored = city.numbers;
