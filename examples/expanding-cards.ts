// A short page with the detail a click away: rows that open to sets of charts, in place or over the page, and a row for each clinic.
import "@awrylabs/scrutable/expand";
import "@awrylabs/scrutable/gauge";
import { dashboard, table } from "@awrylabs/scrutable";

const CLINICS = ["Downtown", "Eastside", "Lakeview"], REASONS = ["Checkup", "Illness", "Injury"];
const visits = Array.from({ length: 12 }, (_, m) => CLINICS.flatMap((clinic, c) => REASONS.map((reason, r) => {
  const count = 120 - 25 * c - 20 * r + (m * 7 + c * 5) % 23;
  return { month: `2026-${String(m + 1).padStart(2, "0")}`, clinic, reason, visits: count, onTime: Math.round(count * (0.78 + 0.01 * m - 0.05 * c)) };
}))).flat();

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Clinic visits",
  table: table({
    source: "Appointment system", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      clinic: { type: "category", label: "Clinic" },
      reason: { type: "category", label: "Reason" },
      visits: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" },
      onTime: { type: "number", label: "Visits that started on time", format: ",.0f", across: "sum", overTime: "sum" },
    },
    rates: { punctual: { label: "Started on time", format: ".0%", divide: ["onTime", "visits"] } },
  }, visits),
  filters: ["clinic"],
  views: [
    // Opens under the row and pushes the rest down.
    { kind: "expand", title: "Visits", text: "How many people came in, where and why.",
      columns: [{ kind: "number", value: "visits" }, { kind: "trend", title: "Each month", value: "visits" }],
      views: [
        { kind: "trend", title: "Visits over time", value: "visits", by: "clinic" },
        { kind: "bars", title: "Reasons for visits", value: "visits", by: "reason" },
      ] },
    // Opens over the page, and Escape goes back.
    { kind: "expand", title: "Waiting", text: "How often visits started on time.", opens: "popup",
      columns: [{ kind: "gauge", value: "punctual", target: { min: 0.8 } }],
      views: [
        { kind: "trend", title: "Started on time, by month", value: "punctual", target: { min: 0.8 } },
        { kind: "bars", title: "Started on time, by clinic", value: "punctual", by: "clinic" },
      ] },
    // A row for every clinic in the data. One is open at a time, and its charts are only about that clinic.
    { kind: "expand", title: "Each clinic", by: "clinic",
      columns: [{ kind: "trend", value: "visits" }, { kind: "number", value: "punctual" }],
      views: [
        { kind: "trend", title: "{clinic}, started on time", value: "punctual", target: { min: 0.8 } },
        { kind: "bars", title: "Why people came", value: "visits", by: "reason" },
      ] },
    // Only words in the row.
    { kind: "expand", title: "More about {clinic}", text: "Every chart follows the filters, open or closed.", views: [{ kind: "bars", title: "Visits by clinic", value: "visits", by: "clinic" }] },
  ],
});
