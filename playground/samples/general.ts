// Samples about anything that can be counted by group, over time or along a number.
import type { Input } from "scrutable";
import { usStates } from "../../src/places/us-states.ts";
import { madeUp, months, random, spec as city } from "../../tests/made-up.ts";
import { category, CITIES, cityFor, degrees, every, latest, month, STATES, sums, type Sample } from "./shared.ts";

const BRANCHES = ["Downtown", "Eastside", "Hill Street", "Lakeview", "Riverside", "West End"], TIMES = ["Morning", "Afternoon", "Evening"];
const ABOUT = ["The main library", "Has a children's room", "In the old post office", "On the lake path", "Shares a building with the pool", "The newest branch"];
function libraries(): Input {
  const dates = months(48), next = random(11), rows = [...every(dates, BRANCHES, TIMES)];
  // Nobody counted at Lakeview while it was being repaired.
  const isClosed = ([d, branch]: number[]) => branch === 3 && d! >= 30 && d! <= 33;
  const visits = rows.map(([d, branch, time]) => {
    if (isClosed([d, branch!])) return null;
    const summer = 1 + 0.25 * Math.sin((d % 12 - 3) / 12 * 2 * Math.PI), growth = 1 + d * [0.002, 0.012, -0.004, 0.006, 0.003, 0.009][branch!]!;
    return Math.round([5200, 2100, 2600, 1800, 1500, 1100][branch!]! * [0.8, 1.3, 0.6][time!]! * summer * growth * (0.93 + next() * 0.14));
  });
  return {
    month: rows.map(r => dates[r[0]]!), branch: rows.map(r => BRANCHES[r[1]!]!), time: rows.map(r => TIMES[r[2]!]!), visits,
    about: rows.map(r => ABOUT[r[1]!]!), note: rows.map(r => isClosed(r) ? "Closed for repairs" : null),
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

const ROUTES = ["Airport", "Crosstown", "Harbor", "University"], AHEAD = 12;
function buses(): Input {
  // The last 12 months are projections, so they have no real numbers yet.
  const past = months(36), dates = [...past, ...past.slice(-AHEAD).map(d => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`)], next = random(21), rows = [...every(dates, ROUTES)];
  const usual = (d: number, route: number) => [42, 88, 31, 60][route]! * 1000 * (1 + d * [0.006, 0.002, 0.009, 0.003][route]!) * (1 + 0.08 * Math.sin((d % 12 - 2) / 12 * 2 * Math.PI));
  const real = <T>(make: (d: number, route: number) => T) => rows.map(([d, route]) => d < past.length ? make(d, route!) : null), ahead = (make: (d: number, route: number) => number) => rows.map(([d, route]) => d < past.length ? null : Math.round(make(d, route!)));
  const trips = real((_, route) => [1200, 2600, 900, 1700][route]!), late = [0.05, 0.14, 0.08, 0.1];
  // Ranges get wider the further ahead they look.
  const spread = (d: number, route: number, times: number) => usual(d, route) * 0.025 * times * Math.sqrt(d - past.length + 1);
  return {
    month: rows.map(r => dates[r[0]]!), route: rows.map(r => ROUTES[r[1]!]!), trips,
    // Harbor's last inspection isn't in yet, and Crosstown failed its last one.
    inspected: rows.map(([d, route]) => d >= past.length || route === 2 && d === past.length - 1 ? null : !(route === 1 && d > past.length - 4)),
    onTime: real((d, route) => Math.round([1200, 2600, 900, 1700][route]! * (1 - late[route]! * (1.35 - d / 60) * (0.7 + next() * 0.6)))),
    riders: real((d, route) => Math.round(usual(d, route) * (0.94 + next() * 0.12))), plan: real((d, route) => Math.round([43, 90, 32, 62][route]! * 1000 * (1 + d * 0.0035))),
    expected: ahead(usual), low80: ahead((d, r) => usual(d, r) - spread(d, r, 1.28)), high80: ahead((d, r) => usual(d, r) + spread(d, r, 1.28)), low95: ahead((d, r) => usual(d, r) - spread(d, r, 1.96)), high95: ahead((d, r) => usual(d, r) + spread(d, r, 1.96)),
  };
}

/** Where people worked before each department hired them, and their hours. Each list is the share of 100 for each name. */
const BEFORE = ["Another city", "A company", "A school or college", "The military", "A nonprofit", "A hospital", "Self-employed"], HOURS = ["Full time", "Part time", "Seasonal"];
const CAME = [[30, 8, 6, 46, 4, 4, 2], [10, 14, 20, 4, 16, 34, 2], [26, 30, 12, 2, 24, 2, 4], [12, 12, 52, 1, 18, 1, 4], [18, 26, 28, 4, 10, 1, 13], [34, 10, 10, 38, 4, 2, 2], [30, 44, 8, 8, 2, 1, 7], [10, 8, 68, 2, 9, 1, 2], [34, 42, 6, 10, 2, 1, 5], [40, 36, 12, 6, 2, 1, 3]];
const WORKS = [[96, 3, 1], [76, 23, 1], [88, 11, 1], [48, 50, 2], [34, 18, 48], [95, 4, 1], [80, 5, 15], [62, 34, 4], [82, 16, 2], [92, 5, 3]];
const pickFrom = (shares: number[], at: number) => { let left = at * 100; return Math.max(0, shares.findIndex(share => (left -= share) < 0)); };
/** Where people grew up. Each department hires more from some states than others. */
function grewUp(departments: Uint8Array, many: number) {
  const next = random(29), size = STATES.map(() => 0.2 + 2.5 * next() ** 3), all = Array.from({ length: many }, (_, d) => { let sum = 0; return STATES.map((_, s) => sum += size[s]! * (0.15 + (next() < 0.12 + d * 0.02 ? 4 : 1) * next())); });
  return Uint8Array.from(departments, d => { const sums = all[d]!, at = next() * sums.at(-1)!; return sums.findIndex(sum => at < sum); });
}

/** How each job's pay compares with the average: Clerical, Field, Management, Professional and Technical. */
const PAID = [0.78, 0.88, 1.32, 1.12, 0.94];
/** The city's jobs, with how many are funded, what was set aside for pay, and how long each team has worked there. */
function jobs(): Input {
  const next = random(3), input = madeUp(200_000, { missing: 0 }), { employees, month, department, job, pay: base } = input as unknown as { employees: Float64Array; pay: Float64Array; month: { codes: Uint16Array }; department: { codes: Uint8Array }; job: { codes: Uint8Array } };
  const pay = base.map((n, i) => Math.round(n * PAID[job.codes[i]!]!));
  const codes = (shares: number[][]) => Uint8Array.from(department.codes, code => pickFrom(shares[code]!, next())), before = codes(CAME), hours = codes(WORKS), states = grewUp(department.codes, CAME.length);
  const homes = STATES.map(cityFor), cities = Object.keys(CITIES), cityAt = homes.map(([name]) => cities.indexOf(name));
  // Fewer jobs are empty each month.
  return { ...input, pay, before: { codes: before, names: BEFORE }, hours: { codes: hours, names: HOURS }, state: { codes: states, names: STATES }, city: { codes: states.map(s => cityAt[s]!), names: cities }, lat: Float64Array.from(states, s => homes[s]![1][0]), lon: Float64Array.from(states, s => homes[s]![1][1]), funded: employees.map((n, i) => n + Math.floor(next() * n * (0.6 - month.codes[i]! * 0.0075))), budget: pay.map(n => n * (0.93 + next() * 0.11)),
    // Teams with more years are paid more, apart from a few. People stay longest in Fire.
    years: employees.map((n, i) => { const usual = (pay[i]! / n - 38_000) / 3600 + (department.codes[i] ? 5 : 13), far = next() < 0.01 ? 8 + next() * 8 : 0; return Math.max(0.5, Math.round((usual + (next() + next() + next() - 1.5) * 4 + far) * 10) / 10); }) };
}

const OFFICES = ["City Hall", "Fire", "Health", "Libraries", "Parks"], ASKED = ["I know what is expected of me", "My manager gives useful feedback", "I have the tools that I need", "I would recommend working here"], ANSWERS = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], NONE = "Not applicable";
/** The share of 100 for each answer, and how many points each office is above or below that. */
const SAID = [[3, 6, 11, 47, 33], [9, 17, 22, 34, 18], [14, 25, 19, 29, 13], [6, 10, 24, 38, 22]], MOOD = [0, 6, -5, 9, -8];
function staff(): Input {
  const dates = ["2022-10", "2023-10", "2024-10", "2025-10", "2026-10"], next = random(17), rows = [...every(dates, OFFICES, ASKED, [...ANSWERS, NONE])];
  const people = rows.map(([d, office, asked, answer]) => {
    const all = [90, 210, 160, 120, 70][office!]!, lift = (MOOD[office!]! + (d - 4) * [1, 2.5, -1.5, 1][asked!]!) / 2;
    return Math.max(0, Math.round((answer === 5 ? all * [0.01, 0.06, 0.02, 0.03][asked!]! : all / 100 * (SAID[asked!]![answer!]! + lift * [-0.8, -1.2, 0, 1.2, 0.8][answer!]!)) * (0.9 + next() * 0.2)));
  });
  return { year: rows.map(r => dates[r[0]]!), office: rows.map(r => OFFICES[r[1]!]!), question: rows.map(r => ASKED[r[2]!]!), answer: rows.map(r => ANSWERS[r[3]!] ?? NONE), people,
    agreed: people.map((n, i) => rows[i]![3]! > 2 && rows[i]![3]! < 5 ? n : 0), answered: people.map((n, i) => rows[i]![3] === 5 ? 0 : n) };
}

const CROPS = ["Beans", "Carrots", "Peppers", "Tomatoes"], GARDENS = ["Hillside", "Riverbank", "School"], WATER = [5, 10, 15, 20, 30, 40, 60, 80];
/** What each bed gave at the end of one summer, with a different amount of water for each. There are no dates in it. */
function beds(): Input {
  const next = random(41), best = [22, 15, 32, 46], most = [9, 12, 14, 24], rows = CROPS.flatMap((_, c) => GARDENS.flatMap((_, g) => WATER.flatMap(water => Array.from({ length: 3 }, () => [c, g, water] as const))));
  // More water helps up to a point, and too much does harm.
  const harvest = rows.map(([c, g, water]) => Math.round(10 * most[c]! * [0.85, 1.15, 1][g]! * Math.exp(-(Math.log(water / best[c]!) ** 2) / 1.1) * (0.9 + next() * 0.2)) / 10);
  return { crop: rows.map(r => CROPS[r[0]]!), garden: rows.map(r => GARDENS[r[1]]!), water: rows.map(r => r[2]), harvest, hoped: rows.map(([c]) => most[c]! * 0.6), beds: rows.map(() => 1) };
}

const answers = { column: "answer", order: ANSWERS, none: [NONE] };
/** One table, for three parts of the page. */
const cityJobs: Pick<Sample, "data" | "spec"> = {
  data: jobs,
  spec: {
      ...city,
      columns: { ...city.columns, before: category("Came from"), hours: category("Hours"), state: category("Home state"), city: category("City nearest home"), lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, funded: { ...latest, label: "Funded jobs", format: ",.0f" }, budget: { ...latest, label: "Pay budget", format: "$,.1f millions" }, years: { ...latest, across: "none", label: "Years worked", format: ",.1f" } },
      rates: { ...city.rates, filled: { label: "Jobs filled", format: ".1%", divide: ["employees", "funded"] } },
    },
};
const CITY_IDEAS = ["Type part of a name in Find a name, such as park. It looks through every chart at once.", "Open Dates, and drag either end of the slider. Or type a year.", "To see two departments together, choose one, then Add another beside the filters. Choose a name again to let it go."];
export const START: Sample[] = [
  {
    ...cityJobs, name: "City departments", title: "Who works for the city", filters: [],
    views: [
      { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
      { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
      { kind: "stacked", title: "Hours people work", value: "employees", by: "hours", width: "third" },
      { kind: "gauge", title: "Jobs filled now", value: "filled", target: { min: 0.9 }, earlier: true, width: "third" },
      { kind: "number", title: "Average pay now", value: "averagePay", earlier: true, width: "third" },
    ],
    steps: ["Choose a department, such as Fire, in either of the first two charts. Every chart is about it now, and the line over them says so.", "Choose Part time in Hours people work. Two filters work together.", "Open Info, the i on a chart, to see where its number comes from. The grid beside it shows the chart as a table.", "Press the funnel on any chart to clear the filters."],
    ideas: ["Open the Menu, the three dots, to copy a chart, download it or check it.", "Open Dates, and drag either end of the slider. Or type a year.", "To see two departments together, choose one, then Add another beside the filters. Choose a name again to let it go."],
  },
  {
    name: "Library visits", title: "How the libraries are used", data: libraries, filters: ["time"],
    spec: {
      source: "Made-up library data", asOf: "2026-12-31", date: "month",
      columns: { month, branch: category("Branch"), time: category("Time of day"), about: { type: "text", label: "About" }, note: { type: "text", label: "Note" }, visits: { ...sums, label: "Visits", format: ",.0f" }, loans: { ...sums, label: "Loans", format: ",.0f" }, hours: { ...sums, label: "Hours open", format: ",.0f" } },
      rates: { busy: { label: "Visits for each open hour", format: ",.1f", divide: ["visits", "hours"] } },
    },
    views: [
      { kind: "number", title: "Visits", value: "visits" },
      { kind: "trend", title: "Visits over time", value: "visits", by: "branch", tooltip: "all", description: "note" },
      { kind: "bars", title: "Busiest branches", value: "busy", by: "branch", description: "about" },
      { kind: "bars", title: "Loans by time of day", value: "loans", by: "time", upright: true },
      { kind: "map", title: "Visits to each branch", value: "visits", by: "branch", tiles: "circles" },
    ],
    steps: ["Slide across Visits over time to read every line at once.", "Choose Lakeview. Its line has a gap, because nobody counted during repairs. A missing number is never shown as zero.", "Pick Evening from the Time of day menu, and see which branch is busiest then."],
    ideas: ["With the keyboard, Tab to Visits over time, and use the arrow keys to read every line at once.", "Point at a bar in Busiest branches to read about that branch.", "Open Dates, type 2026 in From, and press Enter. Every total then covers only that year, and says so."],
  },
  {
    name: "Trail repairs", title: "Trail repairs", data: trails, filters: ["reasons"],
    spec: {
      source: "Made-up trail data", asOf: "2026-12-31", date: "month", hide: { below: 5, count: "open" },
      columns: { month, trail: category("Trail"), reasons: { type: "groups", label: "Reasons" }, open: { ...latest, label: "Open repairs", format: ",.0f" }, finished: { ...sums, label: "Finished repairs", format: ",.0f" }, cost: { ...sums, label: "Cost", format: "$,.0f thousands" } },
      rates: { each: { label: "Cost of each repair", format: "$,.0f", divide: ["cost", "finished"] } },
    },
    views: [
      { kind: "number", title: "Open repairs now", value: "open" },
      { kind: "number", title: "Cost of each repair", value: "each" },
      { kind: "overlap", title: "Why repairs are open", value: "open", by: "reasons" },
      { kind: "trend", title: "Open repairs over time", value: "open", by: "trail" },
    ],
    steps: ["Look at Why repairs are open. One repair can have several reasons, so the gray pieces are repairs with two, and the middle is repairs with all three.", "Choose the Access piece, which has no other reason. Some months of the line are hidden, because this data hides any number from fewer than 5 repairs.", "Press the funnel to clear that. Then pick Safety from the Reasons menu, to keep every repair that includes it."],
    ideas: ["Open the same menu and choose Safety again to let it go, or pick Drainage too.",
      "Choose a trail, open the Menu on a chart, and download it. The file says which filters were on."],
  },
  {
    name: "Garden beds", title: "How much water the garden needs", data: beds, filters: ["garden"], hasPriorYear: false,
    spec: {
      source: "Made-up garden data", asOf: "2026-10-31",
      columns: { crop: category("Crop"), garden: category("Garden"), harvest: { type: "number", label: "Harvest in kilograms", format: ",.1f" }, water: { type: "number", label: "Water for each bed, in liters a week", format: ",.0f", across: "none" }, hoped: { type: "number", label: "Hoped for", format: ",.1f" }, beds: { type: "number", label: "Beds", format: ",.0f" } },
      rates: { each: { label: "Kilograms from each bed", format: ",.1f", divide: ["harvest", "beds"] } },
    },
    views: [
      { kind: "curve", title: "Harvest by how much water each bed got", value: "each", along: "water", by: "crop", width: "full", height: "tall" },
      { kind: "number", title: "Harvest in kilograms", value: "harvest" },
      { kind: "bars", title: "Kilograms from each bed", value: "each", by: "crop" },
      { kind: "change", title: "Harvest, against what was hoped for", value: "harvest", by: "crop", compare: "hoped", width: "full" },
      { kind: "heat", title: "Kilograms from each bed, garden by garden", value: "each", by: "crop", across: "garden" },
    ],
    steps: ["Follow the lines to see where each crop did best, and where more water did harm.", "Choose Beans. The scale zooms in to its line, and Info says where it was highest.", "Open the chart's menu, the three dots, and choose Setup code to see how to make it."],
    ideas: ["With the keyboard, Tab to the lines and use the arrow keys.", "This data has no dates, so there's no Dates menu and no play button."],
  },
];
export const OVER_TIME: Sample[] = [
  {
    ...cityJobs, name: "Five years of city jobs", title: "The city, month by month", filters: [],
    views: [
      { kind: "trend", title: "Employees in each department", value: "employees", by: "department", width: "full" },
      { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
      { kind: "map", title: "Where employees grew up", value: "employees", by: "state", places: usStates },
      { kind: "gauge", title: "Jobs filled", value: "filled", target: { min: 0.9 }, width: "third" },
      { kind: "stacked", title: "Hours people work", value: "employees", by: "hours", width: "third" },
      { kind: "number", title: "Average pay", value: "averagePay", width: "third" },
    ],
    steps: ["Press Play, at the lower right of the first chart. A bar goes through the months, and every other chart shows that month.", "Press it again to stop on a month. The ✕ beside it shows all of the months again.", "Choose a department, then press Play. The line, the map and the numbers are about that department."],
    ideas: ["Type part of a name in Find a name, such as park. It looks through every chart at once.", "Under Change how it looks, choose Quarter for each date, and each step is longer. Then set it back to Month.", "Choose Less movement there, and each press goes forward by one date.", "Processes have a play button too. Permits go from phase to phase as bubbles."],
  },
  {
    name: "Bus service", title: "How the buses are doing", data: buses, filters: ["route"],
    spec: {
      source: "Made-up bus data", asOf: "2026-12-31", date: "month",
      columns: {
        month, route: category("Route"), inspected: { type: "yesno", label: "Inspection", yes: "Pass", no: "Fail" }, trips: { ...latest, label: "Trips", format: ",.0f" }, onTime: { ...latest, label: "Trips on time", format: ",.0f" }, riders: { ...sums, label: "Riders", format: ",.0f" }, plan: { ...sums, label: "Plan", format: ",.0f" },
        expected: { ...sums, label: "Riders expected", format: ",.0f" }, low80: { ...sums, label: "80% low", format: ",.0f" }, high80: { ...sums, label: "80% high", format: ",.0f" }, low95: { ...sums, label: "95% low", format: ",.0f" }, high95: { ...sums, label: "95% high", format: ",.0f" },
      },
      rates: { punctual: { label: "On time", format: ".1%", divide: ["onTime", "trips"] } },
    },
    views: [
      { kind: "gauge", title: "Buses on time now", value: "punctual", target: { min: 0.9 }, earlier: true },
      { kind: "level", title: "All riders, against the plan", value: "riders", compare: "plan" },
      { kind: "trend", title: "Share of buses on time", value: "punctual", target: { min: 0.9 } },
      { kind: "bars", title: "Buses on time by route", value: "punctual", by: "route", target: { min: 0.9 } },
      { kind: "trend", title: "Riders against the plan", value: "riders", compare: "plan" },
      { kind: "trend", title: "Riders expected next year", value: "riders", projection: { value: "expected", ranges: [{ level: 80, low: "low80", high: "high80" }, { level: 95, low: "low95", high: "high95" }] } },
      { kind: "pill", title: "Routes that passed inspection", value: "inspected" },
      { kind: "table", title: "Every route at a glance", by: "route", width: "full", columns: [{ kind: "pill", value: "inspected" }, { kind: "bars", title: "Riders and plan", value: "riders", compare: "plan" }, { kind: "gauge", value: "punctual", target: { min: 0.9 } }] },
    ],
    steps: ["Choose Harbor in Buses on time by route. Riders expected next year gets shaded bands, for how sure that forecast is.", "Choose Harbor again, then Crosstown. The gauge drops below its target.", "Press Play under Share of buses on time, and the other charts follow."],
    ideas: ["With one route chosen, the bubble in All riders, against the plan shows how far it is from its own plan.", "Look at Share of buses on time. The line should be in the shaded area, which is 90% or more.",
      "See Every route at a glance for which route failed its inspection, and which result isn't known yet.", "Show Riders against the plan as a table to see the difference for each date."],
  },
];
export const SURVEYS: Sample[] = [
  {
    name: "Staff survey", dates: "year", title: "What people who work for the city said", data: staff, filters: ["office"],
    spec: {
      source: "Made-up staff survey", asOf: "2026-10-31", date: "year",
      columns: { year: { type: "date", label: "Survey" }, office: category("Office"), question: category("Question"), answer: category("Answer"), people: { ...latest, label: "People", format: ",.0f" }, agreed: { ...latest, label: "Agreed", format: ",.0f" }, answered: { ...latest, label: "Answered", format: ",.0f" } },
      rates: { agree: { label: "Agree or strongly agree", format: ".0%", divide: ["agreed", "answered"] } },
    },
    views: [
      { kind: "survey", title: "What people said, on both sides", value: "people", by: "question", questions: ASKED, answers, sides: true, width: "full" },
      { kind: "survey", title: "What people said, answer by answer", value: "people", by: "question", questions: ASKED, answers, width: "full" },
      { kind: "trend", title: "Who agrees, survey by survey", value: "agree", by: "question" },
      { kind: "table", title: "Each office", by: "office", columns: [{ kind: "survey", title: "All questions", value: "people", answers, sides: true }, { kind: "trend", title: "Agree", value: "agree" }] },
    ],
    steps: ["Look for a long bar on both sides. That's a question people are divided on.", "Choose a question, to see which office agrees with it most.", "Pick one office from the Office menu, and every chart changes to what people said there.", "Press Play under Who agrees, to go from one survey to the next."],
    ideas: ["Click a small chart in Each office to open all of it."],
  },
];
export const CHART_TYPES: Sample[] = [
  {
    ...cityJobs, name: "City jobs", title: "City jobs, in nearly every kind of chart", filters: ["job", "courses"],
    // One of each kind, except the ones that need data of their own: a survey, a pill, a curve, a flow map and a process map.
    views: [
      { kind: "title", title: "How much, and is it enough?" },
      { kind: "number", title: "Average pay now", value: "averagePay", earlier: true },
      { kind: "level", title: "Pay, against the budget", value: "pay", compare: "budget", earlier: true },
      { kind: "gauge", title: "Jobs filled now", value: "filled", target: { min: 0.9 }, earlier: true },
      { kind: "title", title: "Which is largest, and what share is it?" },
      { kind: "bars", title: "Largest departments", value: "employees", by: "department", earlier: true },
      { kind: "bars", title: "Employees by area", value: "employees", by: "area", upright: true },
      { kind: "stacked", title: "Hours people work", value: "employees", by: "hours" },
      { kind: "stacked", title: "Kinds of jobs", value: "employees", by: "job", upright: true },
      { kind: "title", title: "How did it change?" },
      { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
      { kind: "dual", title: "Employees and pay over time", values: ["employees", "pay"] },
      { kind: "lines", title: "Jobs funded and filled", values: ["funded", "employees"], sentence: "{name} go from {value.earliest} to {value.latest}, with a high of {value.highest} in {date.highest}." },
      { kind: "change", title: "Jobs filled, before and after", value: "filled", by: "department", width: "full" },
      { kind: "title", title: "How are the numbers spread out?" },
      { kind: "distribution", title: "How long people have worked here", value: "years", count: "employees", boxplot: true },
      { kind: "density", title: "Pay and years worked, team by team", value: "averagePay", along: "years", by: "department" },
      { kind: "title", title: "What goes together, and where does it go?" },
      { kind: "overlap", title: "Courses people took", value: "employees", by: "courses" },
      { kind: "sankey", title: "Where people came from, and the hours they work", value: "employees", stages: ["before", "department", "hours"] },
      { kind: "title", title: "What's the number for each pair?" },
      { kind: "heat", title: "Employees in each department", value: "employees", by: "department", width: "full" },
      { kind: "heat", title: "Average pay, by department and area", value: "averagePay", by: "department", across: "area" },
      { kind: "title", title: "Where is it?" },
      { kind: "map", title: "Where employees grew up", value: "employees", by: "state", places: usStates, width: "half" },
      { kind: "map", title: "City nearest to where they grew up", value: "employees", shade: "averagePay", by: "city", at: { latitude: "lat", longitude: "lon" }, places: usStates, width: "half" },
      { kind: "map", title: "Largest department from each state", value: "employees", by: "state", across: "department", places: usStates },
      { kind: "map", title: "{level} where employees grew up", value: "employees", by: "state", layers: [{ places: usStates }, { bars: "city" }] },
      { kind: "title", title: "How is each one doing?" },
      { kind: "table", title: "Every department at a glance", by: "department", width: "full", columns: [
        { kind: "trend", value: "employees" }, { kind: "bars", title: "Pay and budget", value: "pay", compare: "budget" },
        { kind: "gauge", value: "filled", target: { min: 0.9 } }, { kind: "distribution", value: "years", count: "employees" }, { kind: "number", value: "averagePay", earlier: true },
      ] },
      { kind: "multiples", title: "Jobs filled, in each area", by: "area", width: "full", chart: { kind: "trend", value: "filled" } },
      { kind: "title", title: "How can it start short?" },
      { kind: "expand", title: "Look into a department", by: "department", columns: [{ kind: "trend", value: "employees" }, { kind: "gauge", value: "filled", target: { min: 0.9 } }, { kind: "number", value: "averagePay" }], views: [
        { kind: "trend", title: "Employees, over time", value: "employees" }, { kind: "bars", title: "Employees, by job", value: "employees", by: "job" }, { kind: "bars", title: "Employees, by area", value: "employees", by: "area" }, { kind: "distribution", title: "Years worked here", value: "years", count: "employees" },
      ] },
      { kind: "expand", title: "Pay", text: "What people earn, and how that has changed.", columns: [{ kind: "number", title: "Average pay", value: "averagePay" }, { kind: "trend", title: "Total pay", value: "pay" }], views: [
        { kind: "trend", title: "Total pay, over time", value: "pay" }, { kind: "bars", title: "Average pay, by job", value: "averagePay", by: "job" },
      ] },
      { kind: "expand", title: "Open jobs", text: "How many of the funded jobs have someone in them.", opens: "popup", columns: [{ kind: "gauge", title: "Filled", value: "filled", target: { min: 0.9 } }, { kind: "trend", title: "Jobs funded", value: "funded" }], views: [
        { kind: "trend", title: "Jobs filled, over time", value: "filled", target: { min: 0.9 } }, { kind: "bars", title: "Jobs filled, by department", value: "filled", by: "department", target: { min: 0.9 } },
      ] },
    ],
    steps: ["Choose a department in any chart that lists them. Every chart changes to match.", "Choose a state on the map to zoom in to it, and see only the people who grew up there.", "Scroll down after you filter. The funnel on each chart lists the filters, and pressing it clears them."],
    ideas: [...CITY_IDEAS,
      "Press the button at the end of a row in Look into a department. The charts that open are only about that one.",
      "Choose a state in States where employees grew up. Cities have no shapes here, so the map goes on to a bar for each one.",
      "Choose The military in Where people came from. The bands show only those people, through their departments to their hours.",
      "Click a dot in Pay and years worked to read its numbers. Each one is a team far from the rest. With the keyboard, Tab to the chart and hold the right arrow key.",
      "Press Play under a chart over time, and watch the other charts follow. Press it again to stop on a date.",
      "Click a small chart in Every department at a glance to open all of it. Escape goes back.",
      "Open Info, the i beside Average pay now, to see how it was worked out, and what it's compared with."],
  },
];
