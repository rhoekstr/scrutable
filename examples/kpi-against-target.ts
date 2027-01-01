// A KPI gauge with a target, and the same percent for each day, from two counts a day.
import "@awrylabs/scrutable/gauge";
import { dashboard, table } from "@awrylabs/scrutable";

const days = [
  { day: "2026-12-28", calls: 412, answered: 371 },
  { day: "2026-12-29", calls: 388, answered: 330 },
  { day: "2026-12-30", calls: 405, answered: 351 },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Calls answered",
  table: table({
    source: "Phone system", asOf: "2026-12-30", date: "day",
    columns: {
      day: { type: "date", label: "Day" },
      calls: { type: "number", label: "Calls", format: ",.0f", overTime: "sum" },
      answered: { type: "number", label: "Answered within a minute", format: ",.0f", overTime: "sum" },
    },
    // A percent can't be added up, so send its two halves.
    rates: { share: { label: "Answered within a minute", format: ".1%", divide: ["answered", "calls"] } },
  }, days),
  views: [
    { kind: "gauge", title: "Answered within a minute", value: "share", target: { min: 0.9 } }, // At least 90%. { max: ... } is for at most.
    { kind: "trend", title: "Day by day", value: "share", target: { min: 0.9 } },
  ],
});
