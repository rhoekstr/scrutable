// This year against last year, and a forecast with a confidence range, from monthly totals and a forecast you already have.
import { dashboard, table } from "@awrylabs/scrutable";

const month = (i: number) => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`;
const riders = [410, 398, 441, 460, 472, 455, 430, 428, 466, 481, 452, 420, 431, 425, 470, 492, 501, 488, 462, 455, 498, 515, 487, 449]; // In thousands, from January 2025 to December 2026.
const known = riders.map((n, i) => ({ month: month(i), riders: n * 1000, forecast: null, low: null, high: null }));
// Later months have a row each, with null for what hasn't happened. Scrutable shows a forecast, and doesn't make one.
const later = [[458, 440, 476], [451, 428, 474], [497, 468, 526]].map(([middle, low, high], i) => ({ month: month(24 + i), riders: null, forecast: middle! * 1000, low: low! * 1000, high: high! * 1000 }));

const total = (label: string) => ({ type: "number", label, format: ",.0f", overTime: "sum" }) as const;
export async function show(element: HTMLElement) {
  const board = await dashboard(element, {
    title: "Bus riders",
    table: table({
      source: "Fare boxes", asOf: "2026-12-31", date: "month", // The last day with real numbers, and not the end of the forecast.
      columns: { month: { type: "date", label: "Month" }, riders: total("Riders"), forecast: total("Forecast"), low: total("Lowest likely"), high: total("Highest likely") },
    }, [...known, ...later]),
    views: [
      { kind: "number", title: "Riders {dates}", value: "riders", earlier: true }, // earlier compares with the same dates a year before.
      { kind: "trend", title: "Each month, and the year before", value: "riders", earlier: true },
      { kind: "trend", title: "What's next", value: "riders", projection: { value: "forecast", ranges: [{ level: 95, low: "low", high: "high" }] }, width: "full" },
    ],
  });
  await board.dates("2026-01", "2026-12"); // A dashboard starts with every date, and then there's no earlier year to compare with.
  return board;
}
