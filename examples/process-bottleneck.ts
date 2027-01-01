// A process map that shows where requests wait and how long each step takes, from a log of when each one reached each step.
import "@awrylabs/scrutable/distribution";
import { phasesFrom } from "@awrylabs/scrutable/process";
import { dashboard } from "@awrylabs/scrutable";

const log = [
  { request: "R-201", step: "Reported", at: "2026-11-02" }, { request: "R-201", step: "Inspected", at: "2026-11-04" }, { request: "R-201", step: "Repaired", at: "2026-11-10" }, { request: "R-201", step: "Closed", at: "2026-11-11" },
  { request: "R-202", step: "Reported", at: "2026-11-03" }, { request: "R-202", step: "Inspected", at: "2026-11-12" }, { request: "R-202", step: "Repaired", at: "2026-11-20" }, { request: "R-202", step: "Closed", at: "2026-11-22" },
  { request: "R-203", step: "Reported", at: "2026-11-09" }, { request: "R-203", step: "Inspected", at: "2026-11-10" }, { request: "R-203", step: "Reported", at: "2026-11-13" }, { request: "R-203", step: "Inspected", at: "2026-11-19" }, { request: "R-203", step: "Repaired", at: "2026-11-25" }, { request: "R-203", step: "Closed", at: "2026-11-26" },
  { request: "R-204", step: "Reported", at: "2026-11-18" },
  { request: "R-205", step: "Reported", at: "2026-11-21" }, { request: "R-205", step: "Inspected", at: "2026-11-24" },
];

// If your data has a row for each request and a column for each step's date, turn it into a log first:
// requests.flatMap(r => ["Reported", "Inspected"].filter(step => r[step]).map(step => ({ request: r.id, step, at: r[step] })))

// It works out how long each request was in each step, and makes the dates, columns, rates and data for the table.
const phases = phasesFrom(log, { item: "request", phase: "step", time: "at", asOf: "2026-11-30", dates: "moved", done: ["Closed"], labels: { item: "Request", phase: "Step" } });

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Repair requests",
  each: "week",
  table: { source: "Repair desk", asOf: "2026-11-30", ...phases },
  views: [
    { kind: "process", title: "Where requests are", by: "phase", order: ["Reported", "Inspected", "Repaired"], width: "full" },
    { kind: "distribution", title: "Days for each request", value: "time", per: "item", count: "left" }, // "left" counts only the visits that ended.
    { kind: "bars", title: "Average days in each step", value: "average", by: "phase" },
  ],
});
