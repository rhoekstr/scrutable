// What share of the total each one is: one bar split by category, and one that stands up with its names in order.
import "@awrylabs/scrutable/stacked";
import { dashboard, table } from "@awrylabs/scrutable";

const people = [
  { team: "Support", hours: "Full time", age: "Under 30", people: 24 },
  { team: "Support", hours: "Full time", age: "30 to 49", people: 31 },
  { team: "Support", hours: "Part time", age: "Under 30", people: 18 },
  { team: "Support", hours: "Not known", age: "50 and over", people: 3 },
  { team: "Field", hours: "Full time", age: "30 to 49", people: 52 },
  { team: "Field", hours: "Full time", age: "50 and over", people: 38 },
  { team: "Field", hours: "Part time", age: "50 and over", people: 9 },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Who works here",
  table: table({
    source: "Staff list", asOf: "2026-12-31",
    columns: {
      team: { type: "category", label: "Team" },
      hours: { type: "category", label: "Hours" },
      age: { type: "category", label: "Age" },
      people: { type: "number", label: "Employees", format: ",.0f" },
    },
  }, people),
  views: [
    { kind: "stacked", title: "Full time or part time", value: "people", by: "hours" },
    // Ages have an order of their own. Without it, the largest would be first.
    { kind: "stacked", title: "Ages", value: "people", by: "age", upright: true, order: ["Under 30", "30 to 49", "50 and over"] },
    { kind: "bars", title: "Employees in each team", value: "people", by: "team", width: "full" },
  ],
});
