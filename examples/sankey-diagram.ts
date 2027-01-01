// A Sankey diagram of how people move from one step to the next, from a count for each path.
import "@awrylabs/scrutable/sankey";
import { dashboard, table } from "@awrylabs/scrutable";

const paths = [
  { heard: "Search", plan: "Free", after: "Stayed", people: 420 }, { heard: "Search", plan: "Free", after: "Left", people: 310 }, { heard: "Search", plan: "Paid", after: "Stayed", people: 190 },
  { heard: "Friend", plan: "Free", after: "Stayed", people: 150 }, { heard: "Friend", plan: "Paid", after: "Stayed", people: 240 }, { heard: "Friend", plan: "Paid", after: "Left", people: 35 },
  { heard: "Event", plan: "Free", after: "Left", people: 120 }, { heard: "Event", plan: "Paid", after: "Stayed", people: 60 },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "From hearing about us to staying",
  table: table({
    source: "Sign-ups", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      heard: { type: "category", label: "Heard from" },
      plan: { type: "category", label: "Plan" },
      after: { type: "category", label: "After 90 days" },
      people: { type: "number", label: "People", format: ",.0f", overTime: "sum" },
    },
  }, paths.map(path => ({ ...path, month: "2026-12" }))), // Every row needs a date, even when there's only one.
  views: [
    { kind: "sankey", title: "Where people came from, and who stayed", value: "people", stages: ["heard", "plan", "after"], width: "full" }, // A column for each step, and a name in every row.
    { kind: "bars", title: "People by plan", value: "people", by: "plan", width: "full" },
  ],
});
