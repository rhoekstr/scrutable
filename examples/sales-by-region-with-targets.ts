// Sales by region against a target, from monthly rows with a target for each region.
import "@awrylabs/scrutable/level";
import { dashboard, table } from "@awrylabs/scrutable";

const sales = [
  { month: "2026-10", region: "North", sales: 128400, target: 120000, costs: 88100 }, { month: "2026-10", region: "South", sales: 91200, target: 100000, costs: 70300 }, { month: "2026-10", region: "West", sales: 76900, target: 70000, costs: 51200 },
  { month: "2026-11", region: "North", sales: 131900, target: 125000, costs: 90400 }, { month: "2026-11", region: "South", sales: 97500, target: 100000, costs: 74800 }, { month: "2026-11", region: "West", sales: 73100, target: 75000, costs: 50900 },
  { month: "2026-12", region: "North", sales: 149300, target: 140000, costs: 99700 }, { month: "2026-12", region: "South", sales: 112800, target: 110000, costs: 81500 }, { month: "2026-12", region: "West", sales: 88600, target: 85000, costs: 58300 },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Sales: {region}", // It follows the filter: "All regions", then "North".
  filters: ["region"],
  table: table({
    source: "Order system", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      region: { type: "category", label: "Region" },
      sales: { type: "number", label: "Sales", format: "$,.0f", overTime: "sum" },
      target: { type: "number", label: "Target", format: "$,.0f", overTime: "sum" },
      costs: { type: "number", label: "Costs", format: "$,.0f", overTime: "sum" },
    },
  }, sales),
  views: [
    { kind: "number", title: "Sales so far", value: "sales", target: { min: "target" } }, // The name of a column. It adds up with the filters, and a fixed number can't.
    { kind: "level", title: "How far from the target", value: "sales", target: { min: "target" } },
    { kind: "bars", title: "Sales by region", value: "sales", by: "region", target: { min: "target" }, upright: true },
    { kind: "trend", title: "Sales and target each month", value: "sales", target: { min: "target" } }, // With by, a line for each region, a target has to be one number.
    { kind: "lines", title: "Sales and costs", values: ["sales", "costs"], width: "full" }, // Several numbers in the same unit. For two units, use dual.
  ],
});
