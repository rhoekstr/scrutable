// The playground's sample dashboards, by the part of the page they're on, in the order they're shown.
import { CHART_TYPES, OVER_TIME, START, SURVEYS } from "./samples/general.ts";
import { GEOGRAPHIES } from "./samples/geographies.ts";
import { PROCESSES } from "./samples/processes.ts";

export { COUNTIES, type Sample } from "./samples/shared.ts";
export const TABS = { start: START, maps: GEOGRAPHIES, surveys: SURVEYS, processes: PROCESSES, "over-time": OVER_TIME, "chart-types": CHART_TYPES };
export const SAMPLES = Object.values(TABS).flat();
