// Charts of data that has no dates: how programs to help people find work compare. Nothing here needs a date column.
import "@awrylabs/scrutable/change";
import { dashboard, table } from "@awrylabs/scrutable";

const programs = [
  { program: "Apprenticeships", area: "City", started: 420, working: 336, goal: 320 },
  { program: "Apprenticeships", area: "County", started: 180, working: 129, goal: 140 },
  { program: "Coaching", area: "City", started: 610, working: 372, goal: 400 },
  { program: "Coaching", area: "County", started: 240, working: 151, goal: 150 },
  { program: "Short courses", area: "City", started: 850, working: 442, goal: 500 },
  { program: "Short courses", area: "County", started: 390, working: 191, goal: 210 },
  { program: "Work trials", area: "City", started: 300, working: 207, goal: 180 },
  { program: "Work trials", area: "County", started: 110, working: 70, goal: null },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Which programs help people find work",
  filters: ["area"],
  table: table({
    source: "Program records", asOf: "2026-12-31", // No date: "...", because there's no date column.
    columns: {
      program: { type: "category", label: "Program" },
      area: { type: "category", label: "Area" },
      started: { type: "number", label: "People who started", format: ",.0f" },
      working: { type: "number", label: "People now working", format: ",.0f" },
      goal: { type: "number", label: "Goal", format: ",.0f" },
    },
    rates: { share: { label: "Now working", format: ".0%", divide: ["working", "started"] } },
  }, programs),
  views: [
    { kind: "number", title: "People now working", value: "working" },
    { kind: "bars", title: "Share now working", value: "share", by: "program", target: { min: 0.6 } },
    { kind: "change", title: "Working, against the goal", value: "working", by: "program", compare: "goal", width: "full" },
  ],
});
