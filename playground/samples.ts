// The playground's sample dashboards, by the tab they're on, in the order they're shown.
import { GENERAL } from "./samples/general.ts";
import { GEOGRAPHIES } from "./samples/geographies.ts";
import { PROCESSES } from "./samples/processes.ts";

export { COUNTIES, type Sample } from "./samples/shared.ts";
export const TABS = { general: GENERAL, geographies: GEOGRAPHIES, processes: PROCESSES };
export const SAMPLES = Object.values(TABS).flat();
