// Lines that go along a number in place of dates: how three ways to sort mail do as they learn from more letters.
import "@awrylabs/scrutable/curve";
import { dashboard, table } from "@awrylabs/scrutable";

// The counts are powers of ten, so the chart gives each of them the same room.
const letters = [100, 300, 1_000, 3_000, 10_000, 30_000, 100_000];
// Each one has its share of letters sorted correctly. A line can skip a number, and then it goes straight to its next one.
const scores: Record<string, (number | null)[]> = {
  "Word list": [0.61, 0.63, 0.64, 0.65, 0.65, 0.65, 0.65],
  "Small model": [0.42, 0.55, 0.68, 0.76, 0.81, 0.83, 0.84],
  "Large model": [0.21, null, 0.49, 0.7, 0.86, 0.93, 0.96],
};
const rows = Object.entries(scores).flatMap(([method, all]) => all.flatMap((score, i) => score === null ? [] : [{ method, letters: letters[i]!, score }]));

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Which way of sorting mail learns best",
  table: table({
    source: "Test on 5,000 letters", asOf: "2026-12-31",
    columns: {
      method: { type: "category", label: "Method" },
      // "none" is for a number that means nothing when it's added up. There can be one row for each point.
      letters: { type: "number", label: "Letters it learned from", format: ",.0f", across: "none" },
      score: { type: "number", label: "Sorted correctly", format: ".0%", across: "none" },
    },
  }, rows),
  views: [
    { kind: "curve", title: "Sorted correctly, by how many letters it learned from", value: "score", along: "letters", by: "method", alongScale: { log: true }, width: "full" }, // value goes up, and along goes across.
  ],
});
