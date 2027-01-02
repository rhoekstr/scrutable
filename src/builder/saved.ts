// A dashboard that the builder saved, and how it becomes a real one. Pages that only show it need this and not the builder.
import { fail, isAny, onlyThese } from "../data/error.ts";
import { ARRIVED, HERE, LEFT, NEXT } from "../data/own.ts";
import { phasesFrom, takenBy } from "../data/phases.ts";
import type { Places } from "../data/places.ts";
import { checkSpec, isSecond, table, type ColumnSpec, type Input, type RateSpec, type Table, type TableSpec } from "../data/table.ts";
import type { DashboardSpec } from "../draw/dashboard.ts";
import type { Look } from "../look/theme.ts";
import { cleaned, labelFor, NOT_GIVEN, rawFrom, type Row } from "./read.ts";

/** A chart's settings, with the name of each set of shapes in place of the shapes. */
export type Draft = { /** The charts in an Expanding Card. */ views?: Draft[]; kind: string; title: string; [key: string]: unknown };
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
  /** When each row is something arriving in a step, on the date: the columns with what moves and with the step, and the steps that end it. `columns`, `date`, `dayFirst` and `count` are still about the file. The charts, `filters` and `rates` use the columns that `phasesFrom()` makes from it, such as `here` and `phase`. */
  steps?: { item: string; phase: string; done?: string[]; unit?: "days" | "hours" };
  filters?: string[];
  each?: DashboardSpec["each"];
  look?: Look;
  views: Draft[];
};
export type Shapes = Record<string, Places>;

export const tableOf = ({ source, asOf, date, columns, rates, hide }: Setup): TableSpec => ({ source, asOf, ...(date && { date }), columns, ...(rates && Object.keys(rates).length && { rates }), ...(hide && { hide }) });
/** What `readRows()` needs to know. A column that isn't a date anymore has no day to put first. */
export const readOf = ({ dayFirst: given, count, columns, steps, date }: Setup, dayFirst = given?.filter(name => steps ? name === date : columns[name]?.type === "date")) => ({ ...(dayFirst?.length && { dayFirst }), ...(steps && date ? { times: [date] } : count && { count }) });
/** The charts inside an Expanding Card. Other charts have none. */
export const chartsIn = (view: Draft) => view.kind === "expand" ? view.views! : [];
/** The columns that a log of steps becomes, in the order that charts choose from. */
const MADE = [HERE, ARRIVED, LEFT, "time", "finished", "phase", NEXT, "item", "day"];
/** Every name that `phasesFrom()` keeps for itself. A column in the file with one of them can't come along. */
export const TAKEN = takenBy("moved");
/** What `phasesFrom()` gets for a log of steps, and the columns of the file that it uses. The other categories come along, to filter by. */
export function logOf({ steps, columns, date, asOf }: Setup) {
  const { item, phase, done, unit } = steps!, label = (name: string) => columns[name]!.label;
  for (const name of [item, phase]) if (!Object.hasOwn(columns, name) || columns[name]!.type !== "category") fail(`"${labelFor(name)}" says what moves or which step it's in, so it has to be a category. Choose another column under "Steps in a process" first.`);
  if (!date) return fail("A process needs the date that each thing got to a step. Keep one column as a date, or turn off \"Each row is something arriving in a step\" first.");
  if (item === phase) fail("What moves and the step it's in are two different columns.");
  const also = Object.keys(columns).filter(name => columns[name]!.type === "category" && ![item, phase, ...TAKEN].includes(name));
  return {
    columns: Object.fromEntries([item, phase, date, ...also].map(name => [name, columns[name]!])), also,
    spec: { item, phase, time: date, asOf, dates: "moved" as const, ...(done?.length && { done }), ...(unit && { unit }), labels: { item: label(item), phase: label(phase) }, ...(also.length && { also: Object.fromEntries(also.map(name => [name, { label: label(name) }])) }) },
  };
}
/** The file's own rows. In a log of steps, the date has its time, and a row that doesn't say what moved is left out. */
export function rowsFor(setup: Setup, raw: Row[]): Row[] {
  const { steps } = setup, columns = steps ? logOf(setup).columns : setup.columns, read = readOf(setup);
  // A label, a format or a chart doesn't change what the cells say.
  const key = JSON.stringify([Object.entries(columns).map(([name, c]) => [name, c.type, c.type === "yesno" && [c.yes, c.no], isSecond(c)]), read, steps?.item]), was = kept.get(raw);
  if (was?.key === key) return was.rows;
  const all = cleaned(raw, columns, read), rows = steps ? all.filter(row => row[steps.item] !== NOT_GIVEN) : all;
  kept.set(raw, { key, rows });
  return rows;
}
/** The last rows made from each file. */
const kept = new WeakMap<Row[], { key: string; rows: Row[] }>();
/** A Process Map with a box for each of these steps. The ones it has keep the order that someone gave them, and a new one goes after the step before it. */
export function withOrder(view: Draft, names: string[]): Draft {
  if (view.kind === "expand") return { ...view, views: chartsIn(view).map(inside => withOrder(inside, names)) };
  if (view.kind !== "process") return view;
  const order = (view.order as string[] | undefined ?? []).filter(name => names.includes(name));
  names.forEach((name, i) => { if (!order.includes(name)) order.splice(order.indexOf(names.slice(0, i).findLast(before => order.includes(before))!) + 1, 0, name); });
  return { ...view, order };
}
/** How many steps a process can have. */
export const MOST_STEPS = 30;
/** What `hide` counts. A log of steps becomes two rows for each time something was in a step, so it counts the arrivals. */
export const hideOf = ({ hide, steps }: Setup) => hide && steps ? { ...hide, count: ARRIVED } : hide;
/** Checks what `phasesFrom()` would say in words for code. */
function checkLog(used: Row[], { columns, date, asOf, source, steps }: Setup) {
  // The charts get other columns, so nothing else looks at the file's own.
  checkSpec({ source, asOf, date: date!, columns });
  const { phase, done = [] } = steps!, all = new Set(used.map(row => String(row[phase]))), last = used.reduce((last, row) => { const day = String(row[date!]).slice(0, 10); return day > last ? day : last; }, "");
  if (all.size > MOST_STEPS) fail(`"${columns[phase]!.label}" has ${all.size.toLocaleString("en")} different steps, and there can be up to ${MOST_STEPS}. Choose another column.`);
  if (last > asOf) fail(`The data goes up to ${last}, so the date it describes can't be earlier than that.`);
  if (all.size && [...all].every(name => done.includes(name))) fail("Every step is marked as one that ends it, so there's nothing to show. Leave at least one unchecked.");
}
/** The names of the columns and rates that charts can use, without reading any rows. */
export const namesIn = (setup: Setup) => [...(setup.steps ? [...TAKEN, ...logOf(setup).also] : Object.keys(setup.columns)), ...Object.keys(setup.rates ?? {})];
/** What the charts get from a file: its rows, or a list for each column that a log of steps becomes. `used` are the rows of the file that are in it. */
export function readyFrom(setup: Setup, raw: Row[]): { setup: Setup; data: Row[] | Input; used: Row[] } {
  const used = rowsFor(setup, raw); if (!setup.steps) return { setup, data: used, used };
  checkLog(used, setup);
  const made = phasesFrom(used, logOf(setup).spec), { count: _, steps: _s, dayFirst: _d, hide: _h, ...rest } = setup, hide = hideOf(setup);
  return {
    used, data: made.data,
    setup: { ...rest, ...(hide && { hide }), date: made.date, columns: Object.fromEntries([...new Set([...MADE, ...Object.keys(made.columns)])].map(name => [name, made.columns[name]!])), rates: { ...made.rates, ...setup.rates } },
  };
}
export const tableFor = (setup: Setup, data: Row[] | Input): Table => table(tableOf(setup), data);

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
  const made = read as Setup, isView = (view: unknown): boolean => isAny(view) && isText(view.kind) && isText(view.title) && (view.kind !== "title" || Object.keys(view).length === 2) && (view.kind !== "expand" || Array.isArray(view.views) && view.views.every(inside => isView(inside) && !["title", "expand"].includes((inside as Draft).kind)) && is(view.opens, opens => opens === "down" || opens === "popup"));
  if (isAny(read) && typeof read.version === "number" && read.version > 1) fail("This dashboard was saved by a newer version of Scrutable, so this one can't open it.");
  const isLog = (steps: unknown) => isAny(steps) && isText(steps.item) && isText(steps.phase) && is(steps.done, isNames) && is(steps.unit, unit => unit === "days" || unit === "hours");
  const isGood = isAny(read) && is(made.version, value => value === 1) && [made.title, made.source, made.asOf].every(isText) && isMap(made.columns) && Object.values(made.columns).every(column => isText(column.type) && isText(column.label))
    && is(made.rates, isMap) && is(made.steps, isLog) && [made.date, made.count, made.each].every(value => is(value, isText)) && [made.dayFirst, made.filters].every(value => is(value, isNames)) && [made.look, made.hide].every(value => is(value, isAny)) && Array.isArray(made.views) && made.views.every(isView);
  if (!isGood) fail("This isn't a saved dashboard. Use one that the builder saved.");
  if (made.steps) onlyThese(made.steps, ["item", "phase", "done", "unit"], "The saved dashboard's steps");
  onlyThese(made, ["version", "title", "source", "asOf", "columns", "rates", "date", "dayFirst", "count", "hide", "steps", "filters", "each", "look", "views"], "The saved dashboard");
  return made;
}

/** What `dashboard()` takes, from a dashboard that the builder saved and its data. `places` are the shapes it names, such as `{ usStates }`. */
export function fromSaved(saved: Setup | string, data: string | Row[], places: Shapes = {}): DashboardSpec {
  const given = readSetup(saved), { setup, data: made, used } = readyFrom(given, rawFrom(data)), { phase, done = [] } = given.steps ?? {};
  // Newer data can have other steps.
  if (phase !== undefined) { const names = [...new Set(used.map(row => String(row[phase])))].filter(name => !done.includes(name)); setup.views = setup.views.map(view => withOrder(view, names)); }
  return specFor(setup, tableFor(setup, made), places);
}
