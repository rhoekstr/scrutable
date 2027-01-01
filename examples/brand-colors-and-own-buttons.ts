// A dashboard in your own colors and font, with filters that your own buttons control, from a list for each column.
import { dashboard, table } from "@awrylabs/scrutable";

export async function show(element: HTMLElement) {
  const board = await dashboard(element, {
    title: "Library loans",
    look: {
      palette: ["#0f6e56", "#286ea9"], // Up to five. One that's too pale to see is adjusted, and the console says so.
      colors: { kind: { Books: "#8a3ffc" } }, // The same color for a name in every chart.
      font: "Georgia", // A font the page already has.
      mode: "light", // "auto", without this, follows the reader's device.
    },
    menu: { downloads: false }, // Leaves the downloads out of every chart's Menu.
    table: table({
      source: "Library system", asOf: "2026-12-31", date: "month",
      columns: {
        month: { type: "date", label: "Month" },
        kind: { type: "category", label: "Kind" },
        loans: { type: "number", label: "Loans", format: ",.0f", overTime: "sum" },
      },
    }, { month: ["2026-11", "2026-11", "2026-11", "2026-12", "2026-12", "2026-12"], kind: ["Books", "Films", "Music", "Books", "Films", "Music"], loans: [5210, 1480, 640, 4890, 1720, 590] }),
    views: [
      { kind: "trend", title: "Loans over time", value: "loans", by: "kind" },
      { kind: "bars", title: "Loans by kind", value: "loans", by: "kind" },
    ],
  });
  const add = (words: string, act: () => Promise<void>) => { const button = document.createElement("button"); button.textContent = words; button.onclick = act; element.before(button); };
  add("Only books", () => board.filter("kind", ["Books"]));
  add("December", () => board.dates("2026-12", "2026-12"));
  add("Everything", () => board.clear());
  return board;
}
