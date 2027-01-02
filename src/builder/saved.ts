// A dashboard that the builder saved, and how it becomes a real one. Pages that only show it need this and not the builder.
import { fail, isAny, onlyThese } from "../data/error.ts";
import type { Places } from "../data/places.ts";
import { table, type ColumnSpec, type RateSpec, type Table, type TableSpec } from "../data/table.ts";
import type { DashboardSpec } from "../draw/dashboard.ts";
import type { Look } from "../look/theme.ts";
import { cleaned, rawFrom, type Row } from "./read.ts";

/** A chart's settings, with the name of each set of shapes in place of the shapes. */
export type Draft = { kind: string; title: string; [key: string]: unknown };
/** A dashboard without its data, as JSON. Sets of shapes are names, such as "usStates". */
export type Setup = {
  /** Which form this is saved in, so that a later Scrutable can still open it. */
  version?: 1;
  title: string; source: string; asOf: string;
  columns: Record<string, ColumnSpec>;
  rates?: Record<string, RateSpec>;
  date?: string;
  /** The date columns where 3/4/2026 is April 3. */
  dayFirst?: string[];
  /** The number column that the builder adds, with a 1 in every row. */
  count?: string;
  hide?: TableSpec["hide"];
  filters?: string[];
  each?: DashboardSpec["each"];
  look?: Look;
  views: Draft[];
};
export type Shapes = Record<string, Places>;

export const tableOf = ({ source, asOf, date, columns, rates, hide }: Setup): TableSpec => ({ source, asOf, ...(date && { date }), columns, ...(rates && Object.keys(rates).length && { rates }), ...(hide && { hide }) });
/** What `readRows()` needs to know. A column that isn't a date anymore has no day to put first. */
export const readOf = ({ dayFirst: given, count, columns }: Setup, dayFirst = given?.filter(name => columns[name]?.type === "date")) => ({ ...(dayFirst?.length && { dayFirst }), ...(count && { count }) });
export const rowsFor = (setup: Setup, raw: Row[]) => cleaned(raw, setup.columns, readOf(setup));
export const tableFor = (setup: Setup, rows: Row[]): Table => table(tableOf(setup), rows);

/** The same settings, with each set of shapes in place of its name. */
export function withShapes(value: unknown, find: (name: string) => unknown, key = ""): unknown {
  if (typeof value === "string" && key === "places") return find(value);
  return Array.isArray(value) ? value.map(v => withShapes(v, find, key)) : isAny(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withShapes(v, find, k)])) : value;
}
export function specFor({ title, filters, each, look, views }: Setup, table: Table, shapes: Shapes): DashboardSpec {
  const find = (name: string) => Object.hasOwn(shapes, name) ? shapes[name] : fail(`This dashboard needs the shapes "${name}", and this page doesn't have them.`);
  return { title, table, views: withShapes(views, find) as DashboardSpec["views"], ...(filters?.length && { filters }), ...(each && { each }), ...(look && { look }) };
}

/** Checks a saved dashboard, as an object or as JSON. The charts in it are checked when they're drawn. */
export function readSetup(saved: unknown): Setup {
  let read = saved;
  if (typeof saved === "string") try { read = JSON.parse(saved); } catch { /* It's the same mistake as any other file. */ }
  const is = (value: unknown, test: (value: unknown) => boolean) => value === undefined || test(value), isText = (value: unknown) => typeof value === "string", isNames = (value: unknown) => Array.isArray(value) && value.every(isText), isMap = (value: unknown) => isAny(value) && !Array.isArray(value) && Object.values(value).every(isAny);
  // A heading has nothing else in it, because nothing would check that.
  const made = read as Setup, isView = (view: unknown) => isAny(view) && isText(view.kind) && isText(view.title) && (view.kind !== "title" || Object.keys(view).length === 2);
  if (isAny(read) && typeof read.version === "number" && read.version > 1) fail("This dashboard was saved by a newer version of Scrutable, so this one can't open it.");
  const isGood = isAny(read) && is(made.version, value => value === 1) && [made.title, made.source, made.asOf].every(isText) && isMap(made.columns) && Object.values(made.columns).every(column => isText(column.type) && isText(column.label))
    && is(made.rates, isMap) && [made.date, made.count, made.each].every(value => is(value, isText)) && [made.dayFirst, made.filters].every(value => is(value, isNames)) && [made.look, made.hide].every(value => is(value, isAny)) && Array.isArray(made.views) && made.views.every(isView);
  if (!isGood) fail("This isn't a saved dashboard. Use one that the builder saved.");
  onlyThese(made, ["version", "title", "source", "asOf", "columns", "rates", "date", "dayFirst", "count", "hide", "filters", "each", "look", "views"], "The saved dashboard");
  return made;
}

/** What `dashboard()` takes, from a dashboard that the builder saved and its data. `places` are the shapes it names, such as `{ usStates }`. */
export function fromSaved(saved: Setup | string, data: string | Row[], places: Shapes = {}): DashboardSpec {
  const setup = readSetup(saved);
  return specFor(setup, tableFor(setup, rowsFor(setup, rawFrom(data))), places);
}
