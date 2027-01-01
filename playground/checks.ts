// The 508 tab's own charts, to check on the spot.
import { dashboard, type Dashboard, type Look, type Table } from "scrutable";
import { usStates } from "scrutable/us-states";

/** Draws the tab's charts. */
export async function showChecked(boards: Map<string, Dashboard>, table: Table, look: () => Look) {
  const board = await dashboard(document.getElementById("checked")!, {
    title: "Four charts to check", table, look: look(), menu: { setup: true }, worker: "scrutable-worker.js",
    views: [
      { kind: "gauge", title: "Jobs filled now", value: "filled", target: { min: 0.9 } },
      { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
      { kind: "trend", title: "Employees over time", value: "employees", by: "department", width: "full" },
      { kind: "map", title: "Where employees grew up", value: "employees", by: "state", places: usStates, width: "full" },
    ],
  });
  boards.set("checked", board);
  document.getElementById("recheck")!.addEventListener("click", () => board.showCheck());
}
