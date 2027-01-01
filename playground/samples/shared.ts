// What the samples have in common. All of the numbers are made up, and the same every time.
import type { DashboardSpec, Input, Places, TableSpec } from "scrutable";
import { usStates } from "../../src/places/us-states.ts";

export type Sample = {
  name: string; title: string; spec: TableSpec; filters: string[]; views: DashboardSpec["views"];
  /** What to do first, in order. */
  steps: string[];
  /** More to try. */
  ideas: string[];
  /** The counties are there only when a view uses them. */
  data(counties: Places): Input;
  /** False when the data covers a year or less, so nothing can be compared with the year before. */
  hasPriorYear?: false;
  /** What each of its dates is, when that isn't a month. */
  dates?: "year" | "day";
  /** What they're joined into at first. */
  each?: "week" | "month";
};

/** Stands in for the counties in a sample's views until the page has loaded them, because they're in a large file of their own. */
export const COUNTIES: Places = { source: "", what: "county", each: 1, lines: "", places: [] };

/** One row for each combination of these, in every month. */
export function* every(dates: string[], ...lists: unknown[][]): Generator<[date: number, ...names: number[]]> {
  const count = lists.reduce((n, l) => n * l.length, 1);
  for (let d = 0; d < dates.length; d++) for (let i = 0; i < count; i++) {
    let left = i;
    yield [d, ...lists.map(l => { const at = left % l.length; left = Math.floor(left / l.length); return at; })];
  }
}

export const category = (label: string) => ({ type: "category", label }) as const;
export const month = { type: "date", label: "Month" } as const, sums = { type: "number", across: "sum", overTime: "sum" } as const, latest = { type: "number", across: "sum", overTime: "last" } as const, degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const;

export const STATES = usStates.places.map(p => p.name).filter(name => !["Guam", "American Samoa", "Northern Mariana Islands", "US Virgin Islands"].includes(name));
/** Cities across the country, with where each one is and the states around it. */
export const CITIES: Record<string, [lat: number, lon: number, states: string]> = {
  Albany: [42.65, -73.75, "ME NH VT MA RI CT NY"], Anchorage: [61.22, -149.9, "AK"], Asheville: [35.6, -82.55, "NC SC TN GA"], Denver: [39.74, -104.99, "CO WY NE KS"], "Des Moines": [41.59, -93.62, "IA MN ND SD MO"], Hilo: [19.71, -155.08, "HI"], Knoxville: [35.96, -83.92, "KY WV"],
  Lancaster: [40.04, -76.31, "PA NJ DE MD DC VA"], Madison: [43.07, -89.4, "WI MI IL IN OH"], Phoenix: [33.45, -112.07, "AZ NM NV UT"], Ponce: [18.01, -66.61, "PR"], Portland: [45.52, -122.68, "OR WA ID MT"], Sacramento: [38.58, -121.49, "CA"], Shreveport: [32.53, -93.75, "TX OK AR LA"], Tallahassee: [30.44, -84.28, "FL AL MS"],
};
const codeOf = new Map(usStates.places.map(p => [p.name, p.code!]));
export const cityFor = (state: string) => Object.entries(CITIES).find(([, [, , states]]) => states.split(" ").includes(codeOf.get(state)!))!;
