// What an app that installs the package would write. It only has to pass the type check, against the package's own types.
import { dashboard, PALETTES, SpecError, table, type Dashboard, type Look, type Result, type SmallSpec, type Table, type ViewSpec } from "@awrylabs/scrutable";
import { usStates } from "@awrylabs/scrutable/us-states";

const small: SmallSpec = { kind: "gauge", value: "employees", target: { min: 40 } }, look: Look = { font: "Source Sans 3", palette: [...PALETTES.navy.light] };
const views: ViewSpec[] = [
  { kind: "trend", title: "Employees over time", value: "employees", by: "department", width: "full" },
  { kind: "table", title: "Every department", by: "department", columns: [small, { kind: "number", value: "employees" }] },
  { kind: "multiples", title: "Each department", by: "department", chart: { kind: "trend", value: "employees" } },
  { kind: "map", title: "By state", value: "employees", by: "department", places: usStates, apart: ["Alaska"] },
];
const city: Table = table({
  source: "City payroll", asOf: "2026-12-31", date: "month",
  columns: { month: { type: "date", label: "Month" }, department: { type: "category", label: "Department" }, employees: { type: "number", label: "Employees", format: ",.0f", across: "sum", overTime: "last" } },
}, { month: ["2026-12", "2026-12"], department: ["Parks", "Water"], employees: [42, null] });

try {
  const board: Dashboard = await dashboard(document.body, { title: "City", table: city, views, look, worker: "/scrutable-worker.js" }), results: Result[] = board.check();
  await board.filter("department", ["Parks"]);
  console.log(results);
} catch (error) { if (error instanceof SpecError) console.error(error.message); }

// @ts-expect-error A pie chart isn't a kind.
export const pie: ViewSpec = { kind: "pie", title: "No", value: "employees" };
// @ts-expect-error A plain number has nothing to draw, so it can't be repeated.
export const plain: ViewSpec = { kind: "multiples", title: "No", by: "department", chart: { kind: "number", value: "employees" } };
// @ts-expect-error How numbers are stored isn't part of the promise.
export const stored = city.numbers;
