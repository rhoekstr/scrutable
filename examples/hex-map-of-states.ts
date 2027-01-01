// A hex map of a percent for each state, and a map colored by the largest category, from state names or codes.
import "@awrylabs/scrutable/heat";
import "@awrylabs/scrutable/map";
import { dashboard, table } from "@awrylabs/scrutable";
import { usStates } from "@awrylabs/scrutable/us-states";

const planted = [ // "NC", "North Carolina" and "37" all work. People read the one you send. Use the same one for each state.
  { state: "NC", tree: "Oak", planted: 5200, alive: 4580 }, { state: "NC", tree: "Pine", planted: 7100, alive: 5890 },
  { state: "SC", tree: "Oak", planted: 2300, alive: 1700 }, { state: "SC", tree: "Pine", planted: 6400, alive: 5310 },
  { state: "VA", tree: "Oak", planted: 6100, alive: 5670 }, { state: "VA", tree: "Maple", planted: 2900, alive: 2410 },
  { state: "TN", tree: "Oak", planted: 3900, alive: 3390 }, { state: "TN", tree: "Maple", planted: 4200, alive: 3820 },
  { state: "GA", tree: "Pine", planted: 8800, alive: 6950 }, { state: "GA", tree: "Oak", planted: 1900, alive: 1480 },
];

const trees = (label: string) => ({ type: "number", label, format: ",.0f", overTime: "sum" }) as const;
export const show = (element: HTMLElement) => dashboard(element, {
  title: "Trees planted",
  filters: ["state", "tree"],
  table: table({
    source: "Planting crews", asOf: "2026-12-31", date: "month",
    columns: { month: { type: "date", label: "Month" }, state: { type: "category", label: "State" }, tree: { type: "category", label: "Tree" }, planted: trees("Trees planted"), alive: trees("Still alive") },
    rates: { share: { label: "Share still alive", format: ".0%", divide: ["alive", "planted"] } },
  }, planted.map(row => ({ ...row, month: "2026-12" }))),
  views: [
    { kind: "map", title: "Share still alive", value: "share", by: "state", places: usStates, tiles: "hexagons" }, // Leave out tiles for a choropleth map.
    { kind: "map", title: "Tree planted most", value: "planted", by: "state", across: "tree", places: usStates },
    { kind: "heat", title: "Trees in each state", value: "planted", by: "state", across: "tree", width: "full" },
  ],
});
