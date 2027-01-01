// A dashboard with a dual-axis line chart, bars, a heat table and a table of sparklines, from a CSV file.
import "@awrylabs/scrutable/heat";
import "@awrylabs/scrutable/table";
import { dashboard, table } from "@awrylabs/scrutable";

const file = `month,building,electricity_kwh,gas_therms,cost
2026-01,Library,18400,920,3105.20
2026-01,Pool,31200,2210,6240.75
2026-01,City Hall,22900,1105,4010.00
2026-02,Library,17100,880,2950.10
2026-02,Pool,30100,2155,6015.30
2026-02,City Hall,21800,,3820.45
2026-03,Library,15900,610,2480.00
2026-03,Pool,29800,1870,5702.90
2026-03,City Hall,20100,790,3390.60`;

// This is enough for a file with no quotes in it. Use a CSV library for any other.
// If the file writes dates like 12/31/2026, turn each one into 2026-12-31 here.
// Spreadsheets can add a hidden mark at the start (\ufeff), end lines with \r\n, and leave an empty line at the end.
const [header = [], ...lines] = file.replace(/^\ufeff/, "").split(/\r?\n/).filter(Boolean).map(line => line.split(","));
const rows = lines.map(line => Object.fromEntries(header.map((name, i) => {
  const text = line[i]!;
  if (name === "month" || name === "building") return [name, text];
  return [name, text === "" ? null : Number(text)]; // Number("") is 0, which would say that nothing was used.
})));

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Energy in city buildings",
  table: table({
    source: "Utility bills", asOf: "2026-03-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      building: { type: "category", label: "Building" },
      electricity_kwh: { type: "number", label: "Electricity (kWh)", format: ",.0f", overTime: "sum" },
      gas_therms: { type: "number", label: "Gas (therms)", format: ",.0f", overTime: "sum" },
      cost: { type: "number", label: "Cost", format: "$,.0f", overTime: "sum" },
    },
    // An average is one total divided by another, so it's right for any building and any month.
    rates: { price: { label: "Cost for each kWh", format: "$,.2f", divide: ["cost", "electricity_kwh"] } },
  }, rows),
  views: [
    { kind: "dual", title: "Electricity and cost over time", values: ["electricity_kwh", "cost"] },
    { kind: "bars", title: "Cost by building", value: "cost", by: "building" },
    { kind: "heat", title: "Gas used, by month", value: "gas_therms", by: "building" },
    { kind: "table", title: "Every building", by: "building", columns: [{ kind: "trend", value: "electricity_kwh" }, { kind: "number", value: "cost" }, { kind: "number", value: "price" }] },
  ],
});
