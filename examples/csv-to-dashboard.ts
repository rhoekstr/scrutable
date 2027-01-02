// A dashboard with a dual-axis line chart, bars, a heat table and a table of sparklines, from a CSV file.
import "@awrylabs/scrutable/heat";
import "@awrylabs/scrutable/table";
import { dashboard, table, type TableSpec } from "@awrylabs/scrutable";
import { readRows } from "@awrylabs/scrutable/read";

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

// What each column is. readRows() reads the file with these, so a number is a number and an empty cell is missing, not zero.
// It knows quotes, other separators, amounts such as $1,234, and dates such as 12/31/2026.
const columns: TableSpec["columns"] = {
  month: { type: "date", label: "Month" },
  building: { type: "category", label: "Building" },
  electricity_kwh: { type: "number", label: "Electricity (kWh)", format: ",.0f", overTime: "sum" },
  gas_therms: { type: "number", label: "Gas (therms)", format: ",.0f", overTime: "sum" },
  cost: { type: "number", label: "Cost", format: "$,.0f", overTime: "sum" },
};

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Energy in city buildings",
  table: table({
    source: "Utility bills", asOf: "2026-03-31", date: "month",
    columns,
    // An average is one total divided by another, so it's right for any building and any month.
    rates: { price: { label: "Cost for each kWh", format: "$,.2f", divide: ["cost", "electricity_kwh"] } },
  }, readRows(file, columns)),
  views: [
    { kind: "dual", title: "Electricity and cost over time", values: ["electricity_kwh", "cost"] },
    { kind: "bars", title: "Cost by building", value: "cost", by: "building" },
    { kind: "heat", title: "Gas used, by month", value: "gas_therms", by: "building" },
    { kind: "table", title: "Every building", by: "building", columns: [{ kind: "trend", value: "electricity_kwh" }, { kind: "number", value: "cost" }, { kind: "number", value: "price" }] },
  ],
});
