// Reads the text of a CSV or JSON file into rows for `table()`, says what's in one, and turns a dashboard that the builder saved into a real one.
export { describeData, type DataDescription } from "../builder/describe.ts";
export { readRows, type ReadSpec, type Row } from "../builder/read.ts";
export { fromSaved, type Setup as SavedDashboard } from "../builder/saved.ts";
