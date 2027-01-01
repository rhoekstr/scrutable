// A flow map with arrows between states, from rows that say where each move started and ended.
import "@awrylabs/scrutable/map";
import { dashboard, table } from "@awrylabs/scrutable";
import { usStates } from "@awrylabs/scrutable/us-states";

const moves = [
  { from: "CA", to: "TX", people: 1020 }, { from: "TX", to: "CA", people: 430 }, { from: "NY", to: "FL", people: 910 }, { from: "FL", to: "NY", people: 260 },
  { from: "NY", to: "NJ", people: 750 }, { from: "CA", to: "AZ", people: 590 }, { from: "IL", to: "TX", people: 380 }, { from: "FL", to: "GA", people: 440 },
  { from: "GA", to: "NC", people: 310 }, { from: "NC", to: "SC", people: 350 }, { from: "CA", to: "CA", people: 2900 }, // A move inside one place isn't an arrow.
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Where people moved",
  table: table({
    source: "Address changes", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      from: { type: "category", label: "Moved from" },
      to: { type: "category", label: "Moved to" },
      people: { type: "number", label: "People", format: ",.0f", overTime: "sum" },
    },
  }, moves.map(move => ({ ...move, month: "2026-12" }))),
  views: [
    { kind: "map", title: "Largest moves", value: "people", by: "from", to: "to", places: usStates, width: "full" }, // Each state is shaded by who came in, minus who left.
    { kind: "bars", title: "Where people left", value: "people", by: "from" },
    { kind: "bars", title: "Where people went", value: "people", by: "to" },
  ],
});
