// The playground's sample dashboards. All of the data is made up, and the same every time.
import type { DashboardSpec, Input, TableSpec } from "scrutable";
import { madeUp, months, random, spec as city } from "../tests/made-up.ts";

export type Sample = { name: string; title: string; spec: TableSpec; data(): Input; filters: string[]; views: DashboardSpec["views"]; ideas: string[] };

/** One row for each combination of these, in every month. */
function* every(dates: string[], ...lists: string[][]): Generator<[date: number, ...names: number[]]> {
  const count = lists.reduce((n, l) => n * l.length, 1);
  for (let d = 0; d < dates.length; d++) for (let i = 0; i < count; i++) {
    let left = i;
    yield [d, ...lists.map(l => { const at = left % l.length; left = Math.floor(left / l.length); return at; })];
  }
}

const BRANCHES = ["Downtown", "Eastside", "Hill Street", "Lakeview", "Riverside", "West End"], TIMES = ["Morning", "Afternoon", "Evening"];
function libraries(): Input {
  const dates = months(48), next = random(11), rows = [...every(dates, BRANCHES, TIMES)];
  const visits = rows.map(([d, branch, time]) => {
    if (branch === 3 && d >= 30 && d <= 33) return null; // Nobody counted at Lakeview while it was being repaired.
    const summer = 1 + 0.25 * Math.sin((d % 12 - 3) / 12 * 2 * Math.PI), growth = 1 + d * [0.002, 0.012, -0.004, 0.006, 0.003, 0.009][branch!]!;
    return Math.round([5200, 2100, 2600, 1800, 1500, 1100][branch!]! * [0.8, 1.3, 0.6][time!]! * summer * growth * (0.93 + next() * 0.14));
  });
  return {
    month: rows.map(r => dates[r[0]]!), branch: rows.map(r => BRANCHES[r[1]!]!), time: rows.map(r => TIMES[r[2]!]!), visits,
    loans: visits.map(v => v === null ? null : Math.round(v * (0.5 + next() * 0.2))),
    hours: rows.map(([, branch, time]) => time === 2 ? [80, 40, 40, 20, 20, 20][branch!]! : 100),
  };
}

const TRAILS = ["Bear Creek", "Fern Loop", "Granite Pass", "Mill Road", "Old Quarry", "Pine Ridge", "Summit"], REASONS = [["Safety"], ["Drainage"], ["Access"], ["Safety", "Drainage"], ["Safety", "Access"], ["Safety", "Drainage", "Access"], []];
function trails(): Input {
  const dates = months(36), next = random(5), rows = [...every(dates, TRAILS, REASONS.map(String))];
  const open = rows.map(([d, trail, reason]) => Math.round((3 + trail! * 1.5) * [1.6, 1.2, 0.7, 0.9, 0.5, 0.3, 0.6][reason!]! * (1.4 - d / 60) * (0.6 + next() * 0.8)));
  const finished = open.map(n => Math.round(n * (0.2 + next() * 0.4)));
  return {
    month: rows.map(r => dates[r[0]]!), trail: rows.map(r => TRAILS[r[1]!]!), reasons: rows.map(r => REASONS[r[2]!]!), open, finished,
    cost: finished.map(n => Math.round(n * (400 + next() * 1500))),
  };
}

const month = { type: "date", label: "Month" } as const, sums = { type: "number", across: "sum", overTime: "sum" } as const;
export const SAMPLES: Sample[] = [
  {
    name: "City jobs", title: "Who works for the city", spec: city, data: () => madeUp(200_000, { missing: 0 }), filters: ["job", "courses"],
    views: [
      { kind: "number", title: "Employees now", value: "employees" },
      { kind: "number", title: "Average pay now", value: "averagePay" },
      { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
      { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
    ],
    ideas: ["Choose a department in either chart. The other one marks it, and both numbers change.", "Choose a second department to compare them, then choose it again to let it go.",
      "Open Info, the i beside Average pay now, to see how it was worked out."],
  },
  {
    name: "Library visits", title: "How the libraries are used", data: libraries, filters: ["time"],
    spec: {
      source: "Made-up library data", asOf: "2026-12-31", date: "month",
      columns: { month, branch: { type: "category", label: "Branch" }, time: { type: "category", label: "Time of day" }, visits: { ...sums, label: "Visits", format: ",.0f" }, loans: { ...sums, label: "Loans", format: ",.0f" }, hours: { ...sums, label: "Hours open", format: ",.0f" } },
      rates: { busy: { label: "Visits for each open hour", format: ",.1f", divide: ["visits", "hours"] } },
    },
    views: [
      { kind: "number", title: "Visits", value: "visits" },
      { kind: "trend", title: "Visits each month", value: "visits", by: "branch" },
      { kind: "bars", title: "Busiest branches", value: "busy", by: "branch" },
      { kind: "bars", title: "Loans by time of day", value: "loans", by: "time" },
    ],
    ideas: ["Choose Lakeview. Its line has a gap, because nobody counted during repairs. A missing number is never shown as zero.", "Set From and To to 2026. Every total then covers only those months, and says so.",
      "Pick Evening from the Time of day menu, and see which branch gets busier."],
  },
  {
    name: "Trail repairs", title: "Trail repairs", data: trails, filters: ["reasons"],
    spec: {
      source: "Made-up trail data", asOf: "2026-12-31", date: "month",
      columns: { month, trail: { type: "category", label: "Trail" }, reasons: { type: "groups", label: "Reasons" }, open: { type: "number", across: "sum", overTime: "last", label: "Open repairs", format: ",.0f" }, finished: { ...sums, label: "Finished repairs", format: ",.0f" }, cost: { ...sums, label: "Cost", format: "$,.0f thousands" } },
      rates: { each: { label: "Cost of each repair", format: "$,.0f", divide: ["cost", "finished"] } },
    },
    views: [
      { kind: "number", title: "Open repairs now", value: "open" },
      { kind: "number", title: "Cost of each repair", value: "each" },
      { kind: "overlap", title: "Why repairs are open", value: "open", by: "reasons" },
      { kind: "trend", title: "Open repairs over time", value: "open", by: "trail" },
    ],
    ideas: ["One repair can have several reasons. Pick Safety from the Reasons menu to keep every repair that includes it.", "Set Reasons back to All, then choose Safety only in the donut, for repairs with no other reason.",
      "Choose a trail, open the Menu on a chart, and download it. The file says which filters were on."],
  },
];
