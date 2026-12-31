// The playground's sample dashboards. All of the data is made up, and the same every time.
import type { DashboardSpec, Input, TableSpec } from "scrutable";
import { phasesFrom } from "../src/data/phases.ts";
import { usStates } from "../src/places/us-states.ts";
import { madeUp, months, random, spec as city } from "../tests/made-up.ts";

export type Sample = { name: string; title: string; spec: TableSpec; data(): Input; filters: string[]; views: DashboardSpec["views"]; ideas: string[] };

/** One row for each combination of these, in every month. */
function* every(dates: string[], ...lists: unknown[][]): Generator<[date: number, ...names: number[]]> {
  const count = lists.reduce((n, l) => n * l.length, 1);
  for (let d = 0; d < dates.length; d++) for (let i = 0; i < count; i++) {
    let left = i;
    yield [d, ...lists.map(l => { const at = left % l.length; left = Math.floor(left / l.length); return at; })];
  }
}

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

const STATES = usStates.places.map(p => p.name).filter(name => !["Guam", "American Samoa", "Northern Mariana Islands", "US Virgin Islands"].includes(name)), KINDS_OF_TREE = ["Oak", "Maple", "Pine", "Fruit trees"];
/** Cities across the country, with where each one is and the states around it. */
const CITIES: Record<string, [lat: number, lon: number, states: string]> = {
  Albany: [42.65, -73.75, "ME NH VT MA RI CT NY"], Anchorage: [61.22, -149.9, "AK"], Asheville: [35.6, -82.55, "NC SC TN GA"], Denver: [39.74, -104.99, "CO WY NE KS"], "Des Moines": [41.59, -93.62, "IA MN ND SD MO"], Hilo: [19.71, -155.08, "HI"], Knoxville: [35.96, -83.92, "KY WV"],
  Lancaster: [40.04, -76.31, "PA NJ DE MD DC VA"], Madison: [43.07, -89.4, "WI MI IL IN OH"], Phoenix: [33.45, -112.07, "AZ NM NV UT"], Ponce: [18.01, -66.61, "PR"], Portland: [45.52, -122.68, "OR WA ID MT"], Sacramento: [38.58, -121.49, "CA"], Shreveport: [32.53, -93.75, "TX OK AR LA"], Tallahassee: [30.44, -84.28, "FL AL MS"],
};
const codeOf = new Map(usStates.places.map(p => [p.name, p.code!])), cityFor = (state: string) => Object.entries(CITIES).find(([, [, , states]]) => states.split(" ").includes(codeOf.get(state)!))!;
/** Cities with gardens, a little inland so that every garden is on land. */
const TOWNS: [name: string, lat: number, lon: number, many: number][] = [
  ["Asheville", 35.6, -82.55, 14], ["Raleigh", 35.8, -78.7, 16], ["Charlotte", 35.25, -80.85, 12], ["Atlanta", 33.8, -84.4, 15], ["Nashville", 36.15, -86.8, 9], ["Knoxville", 35.96, -83.92, 7], ["Richmond", 37.5, -77.5, 8], ["Columbus", 40, -83, 10], ["Cleveland", 41.35, -81.6, 7], ["Pittsburgh", 40.45, -80, 9], ["Philadelphia", 40.05, -75.3, 11], ["Albany", 42.65, -73.8, 6], ["Worcester", 42.3, -71.8, 8], ["Indianapolis", 39.8, -86.15, 7], ["Naperville", 41.75, -88.2, 12], ["Madison", 43.07, -89.5, 8], ["Minneapolis", 45, -93.3, 12], ["Des Moines", 41.6, -93.62, 6], ["Kansas City", 39.05, -94.6, 8], ["St. Louis", 38.65, -90.4, 8], ["Little Rock", 34.75, -92.35, 5], ["Dallas", 32.85, -96.85, 13], ["Austin", 30.3, -97.8, 14], ["San Antonio", 29.45, -98.5, 9], ["Oklahoma City", 35.5, -97.5, 6], ["Denver", 39.75, -105, 14], ["Boulder", 40.05, -105.2, 6], ["Albuquerque", 35.1, -106.65, 7], ["Phoenix", 33.5, -112.1, 9], ["Tucson", 32.25, -110.95, 7], ["Salt Lake City", 40.65, -111.9, 7], ["Boise", 43.6, -116.25, 5], ["Spokane", 47.65, -117.4, 5], ["Puyallup", 47.15, -122.25, 9], ["Portland", 45.45, -122.6, 13], ["Eugene", 44.05, -123.1, 5], ["Sacramento", 38.6, -121.4, 11], ["Fresno", 36.75, -119.75, 7], ["Riverside", 33.95, -117.35, 12], ["Orlando", 28.55, -81.45, 9], ["Birmingham", 33.5, -86.85, 6], ["Omaha", 41.25, -96.05, 5], ["Billings", 45.75, -108.55, 3], ["Palmer", 61.6, -149.1, 4], ["Wahiawa", 21.49, -158.02, 3],
];
const PLANTS = ["Aster", "Basil", "Clover", "Dill", "Elder", "Fennel", "Ginger", "Hazel", "Iris", "Juniper", "Kale", "Lilac", "Mint", "Nettle", "Oak", "Plum"], RUN_BY = ["Neighbors", "Schools", "Churches", "Cities"];
function gardens(): Input {
  const dates = months(24), next = random(77), all = TOWNS.flatMap(([town, lat, lon, many]) => Array.from({ length: many }, (_, i) => {
    // More of them are close to the middle of town.
    const spread = town === "Wahiawa" ? 0.03 : 0.28, far = spread * next(), way = 2 * Math.PI * next();
    return { name: `${PLANTS[i]} Garden, ${town}`, lat: lat + far * Math.sin(way), lon: lon + far * Math.cos(way), by: RUN_BY[Math.floor(next() ** 1.4 * 4)]!, size: 20 + 180 * next() ** 2 };
  }));
  const rows = [...every(dates, all)], col = <T>(read: (garden: typeof all[number]) => T) => rows.map(r => read(all[r[1]!]!));
  return { month: rows.map(r => dates[r[0]]!), garden: col(g => g.name), by: col(g => g.by), lat: col(g => g.lat), lon: col(g => g.lon), hours: rows.map(([d, g]) => Math.round(all[g!]!.size * (1 + 0.7 * Math.sin((d % 12 - 3) / 12 * 2 * Math.PI)) * (0.8 + next() * 0.4) * (1 + d / 80))) };
}
function trees(): Input {
  const dates = months(24), next = random(33), rows = [...every(dates, STATES, KINDS_OF_TREE)], size = STATES.map(() => 0.3 + 2.2 * next() ** 2), likes = STATES.map(() => KINDS_OF_TREE.map(() => 0.4 + next()));
  const planted = rows.map(([d, state, tree]) => Math.round(400 * size[state!]! * likes[state!]![tree!]! * (1 + 0.6 * Math.sin((d % 12 - 1) / 12 * 2 * Math.PI)) * (0.8 + next() * 0.4)));
  const from = STATES.map(cityFor);
  return { month: rows.map(r => dates[r[0]]!), state: rows.map(r => STATES[r[1]!]!), nursery: rows.map(r => from[r[1]!]![0]), lat: rows.map(r => from[r[1]!]![1][0]), lon: rows.map(r => from[r[1]!]![1][1]), tree: rows.map(r => KINDS_OF_TREE[r[2]!]!), planted, alive: planted.map((n, i) => Math.round(n * (0.6 + 0.35 * likes[rows[i]![1]!]![3]! / 1.4))) };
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
/** Where people grew up. Each department hires more from some states than others. */
function grewUp(departments: Uint8Array, many: number) {
  const next = random(29), size = STATES.map(() => 0.2 + 2.5 * next() ** 3), all = Array.from({ length: many }, (_, d) => { let sum = 0; return STATES.map((_, s) => sum += size[s]! * (0.15 + (next() < 0.12 + d * 0.02 ? 4 : 1) * next())); });
  return Uint8Array.from(departments, d => { const sums = all[d]!, at = next() * sums.at(-1)!; return sums.findIndex(sum => at < sum); });
}
const pickFrom = (shares: number[], at: number) => { let left = at * 100; return Math.max(0, shares.findIndex(share => (left -= share) < 0)); };

/** The city's jobs, with how many are funded, what was set aside for pay, and how long each team has worked there. */
function jobs(): Input {
  const next = random(3), input = madeUp(200_000, { missing: 0 }), { employees, pay, month, department } = input as unknown as { employees: Float64Array; pay: Float64Array; month: { codes: Uint16Array }; department: { codes: Uint8Array } };
  const codes = (shares: number[][]) => Uint8Array.from(department.codes, code => pickFrom(shares[code]!, next())), before = codes(CAME), hours = codes(WORKS), states = grewUp(department.codes, CAME.length);
  const homes = STATES.map(cityFor), cities = Object.keys(CITIES), cityAt = homes.map(([name]) => cities.indexOf(name));
  // Fewer jobs are empty each month.
  return { ...input, before: { codes: before, names: BEFORE }, hours: { codes: hours, names: HOURS }, state: { codes: states, names: STATES }, city: { codes: states.map(s => cityAt[s]!), names: cities }, lat: Float64Array.from(states, s => homes[s]![1][0]), lon: Float64Array.from(states, s => homes[s]![1][1]), funded: employees.map((n, i) => n + Math.floor(next() * n * (0.6 - month.codes[i]! * 0.0075))), budget: pay.map(n => n * (0.93 + next() * 0.11)),
    // Teams with more years are paid more, apart from a few. People stay longest in Fire.
    years: employees.map((n, i) => { const usual = (pay[i]! / n - 44_000) / 2600 + (department.codes[i] ? 5 : 13), far = next() < 0.01 ? 8 + next() * 8 : 0; return Math.max(0.5, Math.round((usual + (next() + next() + next() - 1.5) * 4 + far) * 10) / 10); }) };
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

/** Permit applications in 2026, as a list of when each one arrived in each phase. About a quarter go back for revisions, and some do more than once. */
const STEPS = ["Intake", "Completeness check", "Plan review", "Revisions", "Inspection", "Final sign-off"], PERMITS = ["Home addition", "New building", "Business sign", "Electrical"];
function permits() {
  const next = random(41), item: string[] = [], phase: string[] = [], time: string[] = [], permit: string[] = [], first = Date.UTC(2026, 0, 5), end = Date.UTC(2027, 0, 1), day = 864e5;
  /** Days in each phase, in the order of the steps, and how much longer each kind of permit takes to review. */
  const days = [1.5, 4, 16, 11, 7, 2.5], slow = [1, 2.1, 0.5, 0.7];
  for (let i = 0; i < 900; i++) {
    const kind = [0, 0, 0, 1, 2, 2, 3, 3][Math.floor(next() * 8)]!, name = `P-${1001 + i}`, again = [0.35, 0.6, 0.12, 0.2][kind]!;
    let at = first + (end - first) * (i + next()) / 900;
    const go = (to: string, long = 0) => { if (at >= end) return; item.push(name); phase.push(to); time.push(new Date(at).toISOString().slice(0, 16)); permit.push(PERMITS[kind]!); at += long * day; };
    const stay = (step: number) => go(STEPS[step]!, Math.max(0.1, days[step]! * (step === 2 ? slow[kind]! : 1) * (0.35 + next() + next() ** 6 * 4)));
    stay(0); stay(1); stay(2);
    for (let n = 0; n < 3 && next() < again; n++) { stay(3); stay(2); }
    stay(4); stay(5); go("Issued");
  }
  return phasesFrom({ item, phase, time }, { asOf: "2026-12-31", done: ["Issued"], labels: { item: "Application" }, also: { permit: { label: "Permit", names: permit } } });
}
const { data: permitData, ...permitSpec } = permits();

const answers = { column: "answer", order: ANSWERS, none: [NONE] };
const month = { type: "date", label: "Month" } as const, sums = { type: "number", across: "sum", overTime: "sum" } as const, degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const;
export const SAMPLES: Sample[] = [
  {
    name: "City jobs", title: "Who works for the city", data: jobs, filters: ["job", "courses"],
    spec: {
      ...city,
      columns: { ...city.columns, before: { type: "category", label: "Came from" }, hours: { type: "category", label: "Hours" }, state: { type: "category", label: "Home state" }, city: { type: "category", label: "City nearest home" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, funded: { type: "number", across: "sum", overTime: "last", label: "Funded jobs", format: ",.0f" }, budget: { type: "number", across: "sum", overTime: "last", label: "Pay budget", format: "$,.1f millions" }, years: { type: "number", across: "none", overTime: "last", label: "Years worked", format: ",.1f" } },
      rates: { ...city.rates, filled: { label: "Jobs filled", format: ".1%", divide: ["employees", "funded"] } },
    },
    // One of each kind except a survey, which has its own sample, and a pill, which is in Bus service.
    views: [
      { kind: "number", title: "Average pay now", value: "averagePay", earlier: true },
      { kind: "level", title: "Pay, against the budget", value: "pay", compare: "budget", earlier: true },
      { kind: "map", title: "Where employees grew up", value: "employees", by: "state", places: usStates, width: "half" },
      { kind: "map", title: "City nearest to where they grew up", value: "employees", shade: "averagePay", by: "city", at: { latitude: "lat", longitude: "lon" }, places: usStates, width: "half" },
      { kind: "gauge", title: "Jobs filled now", value: "filled", target: { min: 0.9 }, earlier: true },
      { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
      { kind: "dual", title: "Employees and pay over time", values: ["employees", "pay"] },
      { kind: "lines", title: "Jobs funded and filled", values: ["funded", "employees"], sentence: "{name} go from {value.earliest} to {value.latest}, with a high of {value.highest} in {date.highest}." },
      { kind: "bars", title: "Largest departments", value: "employees", by: "department", earlier: true },
      { kind: "bars", title: "Employees by area", value: "employees", by: "area", upright: true },
      { kind: "overlap", title: "Courses people took", value: "employees", by: "courses" },
      { kind: "sankey", title: "Where people came from, and the hours they work", value: "employees", stages: ["before", "department", "hours"] },
      { kind: "distribution", title: "How long people have worked here", value: "years", count: "employees", boxplot: true },
      { kind: "density", title: "Pay and years worked, team by team", value: "averagePay", along: "years", by: "department" },
      { kind: "change", title: "Jobs filled, before and after", value: "filled", by: "department", width: "full" },
      { kind: "heat", title: "Employees in each department", value: "employees", by: "department", width: "full" },
      { kind: "map", title: "Largest department from each state", value: "employees", by: "state", across: "department", places: usStates },
      { kind: "heat", title: "Average pay, by department and area", value: "averagePay", by: "department", across: "area" },
      { kind: "table", title: "Every department at a glance", by: "department", width: "full", columns: [
        { kind: "trend", value: "employees" }, { kind: "bars", title: "Pay and budget", value: "pay", compare: "budget" },
        { kind: "gauge", value: "filled", target: { min: 0.9 } }, { kind: "distribution", value: "years", count: "employees" }, { kind: "number", value: "averagePay", earlier: true },
      ] },
      { kind: "multiples", title: "Jobs filled, in each area", by: "area", width: "full", chart: { kind: "trend", value: "filled" } },
    ],
    ideas: ["Choose a department in any chart that lists them. Every chart changes to match.", "Choose a state on the map to zoom in to it, and see only the people who grew up there.", "To see two departments together, choose one, then Add another beside the filters. Choose a name again to let it go.",
      "Choose The military in Where people came from. The bands show only those people, through their departments to their hours.",
      "Click a dot in Pay and years worked to read its numbers. Each one is a team far from the rest. With the keyboard, Tab to the chart and hold the right arrow key.",
      "Press Play under a chart over time, and watch the other charts follow. Press it again to stop on a date.",
      "Click a small chart in Every department at a glance to open all of it. Escape goes back.",
      "Open Info, the i beside Average pay now, to see how it was worked out, and what it's compared with."],
  },
  {
    name: "Staff survey", title: "What people who work for the city said", data: staff, filters: ["office"],
    spec: {
      source: "Made-up staff survey", asOf: "2026-10-31", date: "year",
      columns: { year: { type: "date", label: "Survey" }, office: { type: "category", label: "Office" }, question: { type: "category", label: "Question" }, answer: { type: "category", label: "Answer" }, people: { type: "number", across: "sum", overTime: "last", label: "People", format: ",.0f" }, agreed: { type: "number", across: "sum", overTime: "last", label: "Agreed", format: ",.0f" }, answered: { type: "number", across: "sum", overTime: "last", label: "Answered", format: ",.0f" } },
      rates: { agree: { label: "Agree or strongly agree", format: ".0%", divide: ["agreed", "answered"] } },
    },
    views: [
      { kind: "survey", title: "What people said, on both sides", value: "people", by: "question", questions: ASKED, answers, sides: true, width: "full" },
      { kind: "survey", title: "What people said, answer by answer", value: "people", by: "question", questions: ASKED, answers, width: "full" },
      { kind: "trend", title: "Who agrees, survey by survey", value: "agree", by: "question" },
      { kind: "table", title: "Each office", by: "office", columns: [{ kind: "survey", title: "All questions", value: "people", answers, sides: true }, { kind: "trend", title: "Agree", value: "agree" }] },
    ],
    ideas: ["Point at part of a bar to see how many people gave that answer. With the keyboard, Tab to the chart and use the arrow keys.", "Choose a question, and see which office agrees with it most.", "Pick one office from the Office menu. Both survey charts change to what people said there.",
      "Press Play under Who agrees, and watch the answers move from one survey to the next.", "Click a small chart in Each office to open all of it."],
  },
  {
    name: "Permits", title: "How permits move through the office", data: () => permitData, filters: ["phase", "permit"],
    spec: { source: "Made-up permit data", asOf: "2026-12-31", ...permitSpec },
    views: [
      { kind: "process", title: "Where applications are, and how long each phase takes", by: "phase", order: STEPS, width: "full" },
      { kind: "distribution", title: "Days for each application, from start to finish", value: "time", per: "item" },
      { kind: "bars", title: "Applications waiting, by permit", value: "here", by: "permit" },
    ],
    ideas: ["Choose a phase. The curve then shows how long applications spent in that phase, and the bars show the ones waiting there.", "Choose New building under Applications waiting, and see which phase takes longer.",
      "This starts from a list of when each application arrived in each phase. Scrutable works out when it left, and adds up the times it came back."],
  },
  {
    name: "Library visits", title: "How the libraries are used", data: libraries, filters: ["time"],
    spec: {
      source: "Made-up library data", asOf: "2026-12-31", date: "month",
      columns: { month, branch: { type: "category", label: "Branch" }, time: { type: "category", label: "Time of day" }, about: { type: "text", label: "About" }, note: { type: "text", label: "Note" }, visits: { ...sums, label: "Visits", format: ",.0f" }, loans: { ...sums, label: "Loans", format: ",.0f" }, hours: { ...sums, label: "Hours open", format: ",.0f" } },
      rates: { busy: { label: "Visits for each open hour", format: ",.1f", divide: ["visits", "hours"] } },
    },
    views: [
      { kind: "number", title: "Visits", value: "visits" },
      { kind: "trend", title: "Visits each month", value: "visits", by: "branch", tooltip: "all", description: "note" },
      { kind: "bars", title: "Busiest branches", value: "busy", by: "branch", description: "about" },
      { kind: "bars", title: "Loans by time of day", value: "loans", by: "time", upright: true },
      { kind: "map", title: "Visits to each branch", value: "visits", by: "branch", tiles: "circles" },
    ],
    ideas: ["Slide across Visits each month to read every line at once. With the keyboard, Tab to the chart and use the arrow keys.", "Point at a bar in Busiest branches to read about that branch.", "Choose Lakeview. Its line has a gap, because nobody counted during repairs. A missing number is never shown as zero.", "Set From to Jan 2026. Every total then covers only that year, and says so.",
      "Pick Evening from the Time of day menu, and see which branch gets busier."],
  },
  {
    name: "Trail repairs", title: "Trail repairs", data: trails, filters: ["reasons"],
    spec: {
      source: "Made-up trail data", asOf: "2026-12-31", date: "month", hide: { below: 5, count: "open" },
      columns: { month, trail: { type: "category", label: "Trail" }, reasons: { type: "groups", label: "Reasons" }, open: { type: "number", across: "sum", overTime: "last", label: "Open repairs", format: ",.0f" }, finished: { ...sums, label: "Finished repairs", format: ",.0f" }, cost: { ...sums, label: "Cost", format: "$,.0f thousands" } },
      rates: { each: { label: "Cost of each repair", format: "$,.0f", divide: ["cost", "finished"] } },
    },
    views: [
      { kind: "number", title: "Open repairs now", value: "open" },
      { kind: "number", title: "Cost of each repair", value: "each" },
      { kind: "overlap", title: "Why repairs are open", value: "open", by: "reasons" },
      { kind: "trend", title: "Open repairs over time", value: "open", by: "trail" },
    ],
    ideas: ["One repair can have several reasons. Pick Safety from the Reasons menu to keep every repair that includes it.", "Set Reasons back to All, then choose the Safety piece in the donut, for repairs with no other reason.",
      "Choose a trail, open the Menu on a chart, and download it. The file says which filters were on.", "This data hides any number that comes from fewer than 5 repairs. Choose the Access piece in the donut, and see which months of the trend are hidden."],
  },
  {
    name: "Tree planting", title: "Trees planted by state", data: trees, filters: ["state", "tree"],
    spec: {
      source: "Made-up planting data", asOf: "2026-12-31", date: "month",
      columns: { month, state: { type: "category", label: "State" }, nursery: { type: "category", label: "Nursery" }, tree: { type: "category", label: "Tree" }, planted: { ...sums, label: "Trees planted", format: ",.0f" }, alive: { ...sums, label: "Alive a year later", format: ",.0f" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" } },
      rates: { share: { label: "Share still alive", format: ".0%", divide: ["alive", "planted"] } },
    },
    views: [
      { kind: "map", title: "Trees planted in each state", value: "planted", by: "state", places: usStates, regions: true, width: "full" },
      { kind: "map", title: "Trees from each nursery", value: "planted", shade: "share", by: "nursery", at: { latitude: "lat", longitude: "lon" }, places: usStates },
      { kind: "map", title: "Tree planted most in each state", value: "planted", by: "state", across: "tree", places: usStates },
      { kind: "map", title: "Share still alive", value: "share", by: "state", places: usStates, tiles: "hexagons" },
      { kind: "bars", title: "Kinds of tree", value: "planted", by: "tree" },
      { kind: "trend", title: "Trees planted each month", value: "planted" },
    ],
    ideas: ["The first map has the four regions of the US Census Bureau, pulled a little apart. The other maps have them together.", "Point at a state to read its number, or choose it, and Kinds of tree shows only its trees.", "With the keyboard, Tab to the map. The arrow keys go to the state beside it, and typing the start of a name goes straight there.", "Pick Pine from the Tree menu, and see which states get a stronger shade.",
      "Choose Pine under Tree planted most in each state, and the other maps show only pines.", "Choose Denver in Trees from each nursery, and see which states its trees went to.", "Alaska, Hawaii and Puerto Rico have small maps of their own, and a line says they aren't to scale.", "In Share still alive, every state is a hexagon of the same size, so Rhode Island is as easy to see as Texas. Alaska, Hawaii and Puerto Rico are at the lower left.", "Press Play under Trees planted each month, and watch the maps change from month to month."],
  },
  {
    name: "Community gardens", title: "Where people garden together", data: gardens, filters: ["by"],
    spec: {
      source: "Made-up garden data", asOf: "2026-12-31", date: "month",
      columns: { month, garden: { type: "category", label: "Garden" }, by: { type: "category", label: "Run by" }, hours: { ...sums, label: "Volunteer hours", format: ",.0f" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" } },
    },
    views: [
      // The page adds the counties, which are in a file of their own.
      { kind: "map", title: "Volunteer hours, from states to gardens", value: "hours", by: "garden", at: { latitude: "lat", longitude: "lon" }, levels: [usStates], width: "full" },
      { kind: "bars", title: "Hours by who runs the garden", value: "hours", by: "by" },
      { kind: "trend", title: "Volunteer hours each month", value: "hours" },
    ],
    ideas: ["Choose a state, and the map goes into it and shows its counties. Choose a county to see each garden as a dot.", "The names over the map go back up, one step at a time or all the way.", "The other charts follow, so in Texas they're only about gardens in Texas.", "The data only has where each garden is. Scrutable works out its state and county from the shapes.", "Pick Schools from the Run by menu to see only their gardens.", "With the keyboard, Tab to the map, and use the arrow keys and Enter to go in."],
  },
  {
    name: "Bus service", title: "How the buses are doing", data: buses, filters: ["route"],
    spec: {
      source: "Made-up bus data", asOf: "2026-12-31", date: "month",
      columns: {
        month, route: { type: "category", label: "Route" }, inspected: { type: "yesno", label: "Inspection", yes: "Pass", no: "Fail" }, trips: { ...sums, overTime: "last", label: "Trips", format: ",.0f" }, onTime: { ...sums, overTime: "last", label: "Trips on time", format: ",.0f" }, riders: { ...sums, label: "Riders", format: ",.0f" }, plan: { ...sums, label: "Plan", format: ",.0f" },
        expected: { ...sums, label: "Riders expected", format: ",.0f" }, low80: { ...sums, label: "80% low", format: ",.0f" }, high80: { ...sums, label: "80% high", format: ",.0f" }, low95: { ...sums, label: "95% low", format: ",.0f" }, high95: { ...sums, label: "95% high", format: ",.0f" },
      },
      rates: { punctual: { label: "On time", format: ".1%", divide: ["onTime", "trips"] } },
    },
    views: [
      { kind: "gauge", title: "Buses on time now", value: "punctual", target: { min: 0.9 }, earlier: true },
      { kind: "level", title: "All riders, against the plan", value: "riders", compare: "plan" },
      { kind: "trend", title: "Buses on time each month", value: "punctual", target: { min: 0.9 } },
      { kind: "bars", title: "Buses on time by route", value: "punctual", by: "route", target: { min: 0.9 } },
      { kind: "trend", title: "Riders against the plan", value: "riders", compare: "plan" },
      { kind: "trend", title: "Riders expected next year", value: "riders", projection: { value: "expected", ranges: [{ level: 80, low: "low80", high: "high80" }, { level: 95, low: "low95", high: "high95" }] } },
      { kind: "pill", title: "Routes that passed inspection", value: "inspected" },
      { kind: "table", title: "Every route at a glance", by: "route", width: "full", columns: [{ kind: "pill", value: "inspected" }, { kind: "bars", title: "Riders and plan", value: "riders", compare: "plan" }, { kind: "gauge", value: "punctual", target: { min: 0.9 } }] },
    ],
    ideas: ["Choose Crosstown in Buses on time by route. The gauge drops below its target, and the bubble shows how far riders are from that route's own plan.", "Choose Harbor. The projection gets its 80% and 95% ranges, which can't be added up across routes.", "Look at Buses on time each month. The line should be in the shaded area, which is 90% or more.",
      "See Every route at a glance for which route failed its inspection, and which result isn't known yet.", "Show Riders against the plan as a table to see the difference for each month."],
  },
];
