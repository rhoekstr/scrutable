// Samples about places: states, counties, and anything with a latitude and a longitude.
import type { Input, Places } from "scrutable";
import { atlasOf, dot, plus, sized } from "../../src/data/places.ts";
import { usStates } from "../../src/places/us-states.ts";
import { months, random } from "../../tests/made-up.ts";
import { COUNTY_SETTINGS } from "./settings.ts";
import { category, cityFor, COUNTIES, degrees, every, latest, month, STATES, sums, type Sample } from "./shared.ts";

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
  return { month: rows.map(r => dates[r[0]]!), garden: col(g => g.name), by: col(g => g.by), lat: col(g => g.lat), lon: col(g => g.lon), plots: rows.map(([, g]) => Math.round(8 + all[g!]!.size / 5)), used: rows.map(([d, g]) => Math.round((8 + all[g!]!.size / 5) * (0.55 + d / 80 + 0.15 * (g! * 7 % 10) / 10))), hours: rows.map(([d, g]) => Math.round(all[g!]!.size * (1 + 0.7 * Math.sin((d % 12 - 3) / 12 * 2 * Math.PI)) * (0.8 + next() * 0.4) * (1 + d / 80))) };
}
const KINDS_OF_TREE = ["Oak", "Maple", "Pine", "Fruit trees"];
function trees(): Input {
  const dates = months(24), next = random(33), rows = [...every(dates, STATES, KINDS_OF_TREE)], size = STATES.map(() => 0.3 + 2.2 * next() ** 2), likes = STATES.map(() => KINDS_OF_TREE.map(() => 0.4 + next()));
  const planted = rows.map(([d, state, tree]) => Math.round(400 * size[state!]! * likes[state!]![tree!]! * (1 + 0.6 * Math.sin((d % 12 - 1) / 12 * 2 * Math.PI)) * (0.8 + next() * 0.4)));
  const from = STATES.map(cityFor);
  return { month: rows.map(r => dates[r[0]]!), state: rows.map(r => STATES[r[1]!]!), nursery: rows.map(r => from[r[1]!]![0]), lat: rows.map(r => from[r[1]!]![1][0]), lon: rows.map(r => from[r[1]!]![1][1]), tree: rows.map(r => KINDS_OF_TREE[r[2]!]!), planted, alive: planted.map((n, i) => Math.round(n * (0.6 + 0.35 * likes[rows[i]![1]!]![3]! / 1.4))) };
}

const YEARS = ["2023-12", "2024-12", "2025-12", "2026-12"], SETTINGS = ["Metro", "Small city", "Rural"], SPEEDS = ["Under 25 Mbps", "25 to 100", "100 to 500", "Over 500"];
/** Homes with internet in every county. Each county's setting is real, and the numbers are made up. */
function internet(counties: Places): Input {
  const next = random(88), rows = [...every(YEARS, counties.places)], states = new Map(STATES.map((name, i) => [name, i])), better = STATES.map(() => next() * 10 - 5);
  const all = counties.places.map(({ name }, i) => {
    const setting = Number(COUNTY_SETTINGS[i]), state = name.slice(name.lastIndexOf(", ") + 2), usual = [91, 84, 72][setting]! + (better[states.get(state) ?? 0] ?? 0);
    return { state, setting, homes: Math.round([60_000, 15_000, 7000][setting]! * (0.3 + 3 * next() ** 3)), share: Math.min(98, usual + (next() + next() + next() - 1.5) * 12), speed: Math.max(8, [420, 270, 120][setting]! * (0.4 + next() + next() ** 8 * 3)) };
  });
  const of = <T>(read: (county: typeof all[number], year: number) => T) => rows.map(([d, c]) => read(all[c!]!, d)), speed = of((c, d) => Math.round(c.speed * (0.7 + d * 0.1))), online = of((c, d) => Math.round(c.homes * Math.min(99, c.share - (3 - d) * (c.setting === 2 ? 3.5 : 1.5)) / 100));
  return {
    year: rows.map(r => YEARS[r[0]]!), county: rows.map(r => counties.places[r[1]!]!.name), state: of(c => c.state), setting: of(c => SETTINGS[c.setting]!), homes: of(c => c.homes), online, offline: of(c => c.homes).map((n, i) => n - online[i]!),
    speed, total: speed.map((n, i) => n * online[i]!), share: online.map((n, i) => Math.round(1000 * n / all[rows[i]![1]!]!.homes) / 10), band: speed.map(n => SPEEDS[n < 25 ? 0 : n < 100 ? 1 : n < 500 ? 2 : 3]!),
  };
}

const REASONS = ["Work", "Family", "Lower costs", "School"];
/** People who moved, from each county to a few close ones and a few that many people go to. Some states get more people than they lose. */
function moves(counties: Places): Input {
  const next = random(41), pull = new Map(STATES.map(name => [name, 0.35 + 1.3 * next()])), all = atlasOf(counties).places.map(({ name, rings, main }) => ({ name, state: name.slice(name.lastIndexOf(", ") + 2), at: sized(rings[main]!.reduce(plus)), size: 0.15 + 10 * next() ** 7 }));
  let sum = 0;
  const ends = all.map(c => sum += c.size * (pull.get(c.state) ?? 1)), anyone = () => { const at = next() * sum; let low = 0, high = ends.length - 1; while (low < high) { const mid = (low + high) >> 1; if (ends[mid]! < at) low = mid + 1; else high = mid; } return low; };
  const rows = all.flatMap((from, i) => {
    // Most moves are short. These are the closest of the ones it tries, and larger places count as closer.
    const near = Array.from({ length: 250 }, () => { const k = Math.floor(next() * all.length); return { k, far: (1 - dot(all[k]!.at, from.at)) / all[k]!.size }; }).filter(n => n.k !== i).sort((a, b) => a.far - b.far).slice(0, 3).map(n => n.k);
    return [...new Set([...near, anyone(), anyone(), anyone()])].flatMap(k => { const to = all[k]!, many = (near.includes(k) ? 90 : 110) * from.size ** 0.8 * to.size ** 0.6 * (pull.get(to.state) ?? 1), reason = Math.floor(next() * REASONS.length); return YEARS.map((year, y) => ({ year, from, to, reason, people: Math.round(5 + many * (0.8 + 0.4 * next()) * (1 + y * 0.12)) })); });
  });
  const of = <T>(read: (row: typeof rows[number]) => T) => rows.map(read);
  return { year: of(r => r.year), from: of(r => r.from.name), to: of(r => r.to.name), left: of(r => r.from.state), arrived: of(r => r.to.state), reason: of(r => REASONS[r.reason]!), people: of(r => r.people) };
}

export const GEOGRAPHIES: Sample[] = [
  {
    name: "Home internet", dates: "year", title: "Homes with internet, county by county", data: internet, filters: ["state", "setting"],
    spec: {
      source: "Made-up internet data. Metro and small city areas are from the US Census Bureau, 2025", asOf: "2026-12-31", date: "year",
      columns: {
        year: { type: "date", label: "Year" }, county: category("County"), state: category("State"), setting: category("Setting"), band: category("Usual speed"),
        homes: { ...latest, label: "Homes", format: ",.0f" }, online: { ...latest, label: "Homes with internet", format: ",.0f" }, offline: { ...latest, label: "Homes without internet", format: ",.0f" }, total: { ...latest, label: "Speed of every home, added up", format: ",.0f" },
        speed: { ...latest, across: "none", label: "Speed in Mbps", format: ",.0f" }, share: { ...latest, across: "none", label: "Percent of homes with internet", format: ",.1f" },
      },
      rates: { connected: { label: "Homes with internet", format: ".1%", divide: ["online", "homes"] }, average: { label: "Average speed in Mbps", format: ",.0f", divide: ["total", "online"] } },
    },
    views: [
      { kind: "map", title: "Homes with internet, from states to counties", value: "connected", by: "county", layers: [{ places: usStates }, { places: COUNTIES }], width: "full" },
      { kind: "title", title: "{state} at a glance" },
      { kind: "gauge", title: "Homes with internet now", value: "connected", target: { min: 0.9 }, earlier: true, width: "third" },
      { kind: "number", title: "Average speed now, in Mbps", value: "average", earlier: true, width: "third" },
      { kind: "bars", title: "Homes without internet", value: "offline", by: "setting", upright: true, width: "third" },
      { kind: "distribution", title: "How fast the internet is, county by county", value: "speed", by: "setting", width: "half" },
      { kind: "density", title: "Speed and homes with internet, county by county", value: "share", along: "speed", by: "setting", width: "half" },
      { kind: "map", title: "Average speed in each state", value: "average", by: "state", places: usStates, tiles: "hexagons", width: "half" },
      { kind: "bars", title: "{level} with the most homes without internet", value: "offline", by: "state", width: "half" },
      { kind: "sankey", title: "Homes with internet, from setting to speed", value: "online", stages: ["setting", "band"], width: "half" },
      { kind: "trend", title: "Homes with internet each year in {state}", value: "connected", by: "setting", target: { min: 0.9 }, width: "half" },
      { kind: "change", title: "Average speed, before and after", value: "average", by: "setting", width: "half" },
      { kind: "heat", title: "Average speed each year", value: "average", by: "setting", width: "half" },
      { kind: "table", title: "Every setting at a glance", by: "setting", width: "full", columns: [{ kind: "gauge", value: "connected", target: { min: 0.9 } }, { kind: "trend", title: "Year by year", value: "connected" }, { kind: "distribution", title: "Speed", value: "speed" }, { kind: "number", value: "average", earlier: true }] },
    ],
    steps: ["Choose Ohio on the map. It opens to its counties, and every chart is about Ohio.", "Choose a county. The gauge and the numbers are about that county alone, and the bars show it among the others in Ohio.", "Press All states, over the map, to go back out.", "Choose Rural in any chart that lists it, then a state. Only its rural counties are shaded."],
    ideas: ["Look up your own county's setting. They're real. Metro is the counties around an urban area of 50,000 people or more, Small city is the counties around one of 10,000 to 50,000, and Rural is every other county.", "Click a dot in Speed and homes with internet to read its numbers. Each one is a county far from the rest."],
  },
  {
    name: "Tree planting", title: "Trees planted by state", data: trees, filters: ["state", "tree"],
    spec: {
      source: "Made-up planting data", asOf: "2026-12-31", date: "month",
      columns: { month, state: category("State"), nursery: category("Nursery"), tree: category("Tree"), planted: { ...sums, label: "Trees planted", format: ",.0f" }, alive: { ...sums, label: "Alive a year later", format: ",.0f" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" } },
      rates: { share: { label: "Share still alive", format: ".0%", divide: ["alive", "planted"] } },
    },
    views: [
      { kind: "map", title: "Trees planted in each state", value: "planted", by: "state", places: usStates, regions: true, width: "full" },
      { kind: "map", title: "Trees from each nursery", value: "planted", shade: "share", by: "nursery", at: { latitude: "lat", longitude: "lon" }, places: usStates },
      { kind: "map", title: "Tree planted most in each state", value: "planted", by: "state", across: "tree", places: usStates },
      { kind: "map", title: "Share still alive", value: "share", by: "state", places: usStates, tiles: "hexagons" },
      { kind: "bars", title: "Kinds of tree", value: "planted", by: "tree" },
      { kind: "trend", title: "Trees planted over time", value: "planted" },
      { kind: "gauge", title: "Trees still alive after a year", value: "share", target: { min: 0.8 } },
      { kind: "distribution", title: "Trees planted, state by state", value: "planted", per: "state", width: "half" },
      { kind: "sankey", title: "From each nursery to the kinds of tree", value: "planted", stages: ["nursery", "tree"], width: "half" },
      { kind: "heat", title: "Trees from each nursery, by kind", value: "planted", by: "nursery", across: "tree", width: "half" },
      { kind: "change", title: "Trees planted, and alive a year later", value: "alive", by: "tree", compare: "planted", width: "half" },
      { kind: "multiples", title: "Trees planted over time, by kind", by: "tree", width: "full", chart: { kind: "trend", value: "planted" } },
    ],
    steps: ["Choose a state, and the other charts show only its trees. Then press the funnel to clear it.", "Choose Pine in Kinds of tree, to see which states plant it most. Clear that too.", "Choose Denver in Trees from each nursery, to see where its trees went."],
    ideas: ["The first map has the four regions of the US Census Bureau, pulled a little apart. The other maps have them together.", "With the keyboard, Tab to the map. The arrow keys go to the state beside it, and typing the start of a name goes straight there.",
      "Alaska, Hawaii and Puerto Rico have small maps of their own, and a line says they aren't to scale.", "In Share still alive, every state is a hexagon of the same size, so Rhode Island is as easy to see as Texas. Alaska, Hawaii and Puerto Rico are at the lower left.", "Press Play under Trees planted over time, and watch the maps change from month to month."],
  },
  {
    name: "Moving house", dates: "year", title: "Where people moved, from county to county", data: moves, filters: ["reason"],
    spec: {
      source: "Made-up moving data", asOf: "2026-12-31", date: "year",
      columns: { year: { type: "date", label: "Year" }, from: category("County they left"), to: category("County they moved to"), left: category("State they left"), arrived: category("State they moved to"), reason: category("Reason"), people: { ...sums, label: "People who moved", format: ",.0f" } },
    },
    views: [
      { kind: "map", title: "Where people moved", value: "people", by: "from", to: "to", layers: [{ places: usStates }, { places: COUNTIES }], width: "full" },
      { kind: "bars", title: "States with the most people arriving", value: "people", by: "arrived" },
      { kind: "bars", title: "States with the most people leaving", value: "people", by: "left" },
      { kind: "trend", title: "People who moved each year", value: "people", by: "reason", width: "half" },
      { kind: "map", title: "The same moves, with states as hexagons", value: "people", by: "left", to: "arrived", places: usStates, tiles: "hexagons", width: "half" },
    ],
    steps: ["Follow the arrows. A wider one is more people, and a state with a stronger shade gained or lost more.", "Choose Texas to see the moves between its counties.", "Choose a reason in People who moved each year, and both maps show only those moves."],
    ideas: ["Each state is shaded by its net: how many people came in, minus how many went out.", "With a state chosen, a line under the map says how many people came from other states, and how many went there.", "Point at a state to read how many people came in and went out, and where most of them went. Or point at an arrow.", "Choose a state on the map of hexagons. The arrows are then its own largest flows, and the other states are shaded by what they gained from it or lost to it."],
  },
  {
    name: "Community gardens", title: "Where people garden together", data: gardens, filters: ["by"],
    spec: {
      source: "Made-up garden data", asOf: "2026-12-31", date: "month",
      columns: { month, garden: category("Garden"), by: category("Run by"), hours: { ...sums, label: "Volunteer hours", format: ",.0f" }, plots: { ...latest, label: "Plots", format: ",.0f" }, used: { ...latest, label: "Plots in use", format: ",.0f" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" } },
      rates: { full: { label: "Share of plots in use", format: ".0%", divide: ["used", "plots"] } },
    },
    views: [
      // The page adds the counties, which are in a file of their own.
      { kind: "map", title: "Volunteer hours, from states to gardens", value: "hours", by: "garden", at: { latitude: "lat", longitude: "lon" }, layers: [{ places: usStates }, { places: COUNTIES, tiles: "hexagons" }, { dots: true }], width: "full" },
      { kind: "bars", title: "{level} with the most volunteer hours", value: "hours", by: "garden", follow: true },
      { kind: "bars", title: "Hours by who runs the garden", value: "hours", by: "by" },
      { kind: "trend", title: "Volunteer hours over time", value: "hours" },
      { kind: "gauge", title: "Plots in use now", value: "full", target: { min: 0.8 }, earlier: true, width: "third" },
      { kind: "number", title: "Plots in use", value: "used", earlier: true, width: "third" },
      { kind: "map", title: "Plots, by who runs the garden", value: "plots", by: "by", tiles: "squares", width: "third" },
      { kind: "distribution", title: "Volunteer hours for each garden", value: "hours", per: "garden", width: "half", boxplot: true },
      { kind: "change", title: "Plots in use, before and after", value: "used", by: "by", width: "half" },
      { kind: "heat", title: "Hours over time, by who runs the garden", value: "hours", by: "by", width: "full" },
      { kind: "table", title: "Who runs the gardens, at a glance", by: "by", width: "full", columns: [{ kind: "gauge", value: "full", target: { min: 0.8 } }, { kind: "bars", value: "plots" }, { kind: "trend", title: "Over time", value: "hours" }] },
    ],
    steps: ["Choose Texas. Its counties open as hexagons, all the same size. In the bars beside the map, Texas is on top with its counties under it.", "Choose a county with a stronger shade, to see each garden as a dot, and as a bar.", "Press All states, over the map, to go back out.", "Open the map's menu, the three dots, and choose Setup code. The data only says where each garden is, and Scrutable works out its state and county."],
    ideas: ["Pick Schools from the Run by menu to see only their gardens.", "With the keyboard, Tab to the map, and use the arrow keys and Enter to go in."],
  },
];
