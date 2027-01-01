// A dumbbell chart of averages before and after a change, from two totals for each time.
import "@awrylabs/scrutable/change";
import { dashboard, table } from "@awrylabs/scrutable";

const counters = [
  { counter: "Passports", visitors: 1240, minutes: 22320, visitorsBefore: 1180, minutesBefore: 49560 },
  { counter: "Permits", visitors: 610, minutes: 17690, visitorsBefore: 655, minutesBefore: 22925 },
  { counter: "Licenses", visitors: 1905, minutes: 22860, visitorsBefore: 1820, minutesBefore: 49140 },
  { counter: "Records", visitors: 340, minutes: 5780, visitorsBefore: 360, minutesBefore: 5400 },
];

const many = (label: string) => ({ type: "number", label, format: ",.0f", overTime: "sum" }) as const;
export const show = (element: HTMLElement) => dashboard(element, {
  title: "Waiting times, before and after online booking",
  table: table({
    source: "Front desk", asOf: "2026-06-30", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      counter: { type: "category", label: "Counter" },
      visitors: many("Visitors"), minutes: many("Minutes waited"), visitorsBefore: many("Visitors before"), minutesBefore: many("Minutes waited before"),
    },
    // Send the two totals, and not the average. Then a filter can add up any of the counters.
    rates: {
      now: { label: "Average wait", format: ",.0f", divide: ["minutes", "visitors"] },
      before: { label: "Average wait before", format: ",.0f", divide: ["minutesBefore", "visitorsBefore"] },
    },
  }, counters.map(counter => ({ ...counter, month: "2026-06" }))),
  views: [
    { kind: "change", title: "Minutes waiting", value: "now", compare: "before", by: "counter" },
    { kind: "bars", title: "Visitors", value: "visitors", by: "counter" },
  ],
});
