// A page where people make a dashboard from their own file, and a page that shows what they saved.
import { dashboard, type Dashboard } from "@awrylabs/scrutable";
import "@awrylabs/scrutable/gauge";
import "@awrylabs/scrutable/map";
import { builder, type SavedDashboard } from "@awrylabs/scrutable/builder";
import { fromSaved } from "@awrylabs/scrutable/read";
import { usStates } from "@awrylabs/scrutable/us-states";

const file = `month,state,applications,approved
2026-11,Ohio,1840,1210
2026-11,Kentucky,930,702
2026-11,Tennessee,1275,801
2026-12,Ohio,1910,1344
2026-12,Kentucky,1005,741
2026-12,Tennessee,1190,866`;

// The builder offers the charts that this page imports: the ones in the main import, gauges and maps.
// It calls onChange when the data comes in and after each change, with everything but the rows. Keep that wherever your app keeps things,
// and send it back as `before` the next time, or a new dashboard takes its place.
export const edit = (element: HTMLElement, save: (saved: SavedDashboard) => void, before?: SavedDashboard) => builder(element, {
  data: file, file: "applications.csv", places: { usStates }, onChange: save, ...(before && { setup: before }),
});

// This is what the builder saves, as JSON.
const saved: SavedDashboard = {
  title: "Applications", source: "applications.csv", asOf: "2026-12", date: "month",
  columns: {
    month: { type: "date", label: "Month" },
    state: { type: "category", label: "State" },
    applications: { type: "number", label: "Applications", format: ",.0f", across: "sum", overTime: "sum" },
    approved: { type: "number", label: "Approved", format: ",.0f", across: "sum", overTime: "sum" },
  },
  rates: { share: { label: "Share approved", format: ".1%", divide: ["approved", "applications"] } },
  views: [
    { kind: "gauge", title: "Share approved", value: "share", target: { min: 0.7 } },
    { kind: "map", title: "Applications by state", value: "applications", by: "state", places: "usStates" },
    { kind: "trend", title: "Applications over time", value: "applications", by: "state", width: "full" },
  ],
};
// A page that only shows it doesn't need the builder.
export const show = (element: HTMLElement): Promise<Dashboard> => dashboard(element, fromSaved(saved, file, { usStates }));
