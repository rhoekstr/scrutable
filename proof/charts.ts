import { dashboard, table } from "../src/parts/all.ts";
import { madeUp, spec } from "../tests/made-up.ts";

const query = new URLSearchParams(location.search), accent = query.get("accent");
const board = await dashboard(document.getElementById("charts")!, {
  title: "Who works for the city",
  table: table(spec, madeUp(Number(query.get("rows") ?? 20000))),
  worker: query.has("noworker") ? undefined : "/scrutable-worker.js",
  look: accent ? { accent: `#${accent}` } : undefined,
  filters: ["job", "courses"],
  views: [
    { kind: "number", title: "Employees now", value: "employees" },
    { kind: "number", title: "Average pay now", value: "averagePay" },
    { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
    { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
    { kind: "bars", title: "Hires by area", value: "hires", by: "area" },
    { kind: "bars", title: "Average pay by department", value: "averagePay", by: "department" },
  ],
});
Object.assign(window, { board });

document.getElementById("check")!.addEventListener("click", () => {
  const words = { failed: "Failed", unknown: "Not known", fixed: "Fixed", included: "Included", passed: "Passed" }, order = Object.keys(words);
  const results = board.check().sort((a, b) => order.indexOf(a.result) - order.indexOf(b.result));
  const line = (tag: "td" | "th", cells: string[]) => { const row = document.createElement("tr"); row.append(...cells.map(c => { const cell = document.createElement(tag); cell.textContent = c; if (tag === "th") cell.scope = "col"; return cell; })); return row; };
  const list = document.createElement("table");
  list.append(line("th", ["Result", "What", "WCAG 2.2", "Details"]), ...results.map(r => line("td", [words[r.result], r.rule, r.standard, r.detail])));
  document.getElementById("results")!.replaceChildren(list);
});
