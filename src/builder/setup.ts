// What the builder starts with, how a column becomes something else, and the code for a whole dashboard.
import { fail, isAny } from "../data/error.ts";
import { isSecond, type ColumnSpec, type NumberSpec } from "../data/table.ts";
import { partOf } from "../draw/parts.ts";
import type { ViewSpec } from "../draw/view.ts";
import { FROM, importOf, note, placeNames, PLACES, safe, START, write } from "../parts/code.ts";
import { hasKind } from "./charts.ts";
import { cleaned, guess, labelFor, lengthsFor, NOT_GIVEN, type Row } from "./read.ts";
import { hideOf, logOf, readOf, TAKEN, tableOf, withShapes, type Setup } from "./saved.ts";
import { findSteps } from "./steps.ts";

/** Today, where the person is. */
export const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
/** A first setup for some data: what each column is, and no charts yet. */
export function setupFor(raw: Row[], file: string): { setup: Setup; notes: Record<string, string> } {
  const { columns, date, each, dayFirst, notes } = guess(raw), name = labelFor(file.replace(/\.\w+$/, "").trim() || "My data");
  if (!Object.keys(columns).length) fail("Every column here is empty, so there's nothing to chart.");
  // So that a list of people, or of visits, can be counted.
  let count = "rows"; while (Object.hasOwn(raw[0]!, count)) count += "_";
  const all: Setup["columns"] = { ...columns, [count]: { type: "number", label: "Rows", format: ",.0f", across: "sum", overTime: "sum" } };
  const dates = date ? [...new Set(cleaned(raw, { [date]: columns[date]! }, dayFirst && { dayFirst }).map(row => String(row[date])))].sort() : [], last = dates.at(-1);
  const setup: Setup = { version: 1, title: name, source: file.trim() || "My data", asOf: last || today(), columns: all, ...(date && { date }), ...(dayFirst && { dayFirst }), ...(each && { each }), count, views: [] }, steps = hasKind("process") ? findSteps(setup, raw) : undefined;
  // A process moves faster than that.
  return { setup: steps ? { ...setup, ...(each === "month" && Date.parse(last!) - Date.parse(dates[0]!) < 400 * 864e5 && { each: "week" }), steps } : setup, notes };
}

/** How a number combines, in words people can choose between. */
export const SUMS = { sum: { across: "sum", overTime: "sum" }, last: { across: "sum", overTime: "last" }, none: { across: "none", overTime: "all" } } as const;
export const sumOf = ({ across, overTime }: NumberSpec): keyof typeof SUMS => across === "none" ? "none" : overTime === "last" ? "last" : "sum";
/** The same setup with charts that go over this date, or over none. The others are grouped. */
export function withDate(setup: Setup, name: string | undefined, raw: Row[]): Setup {
  const { date: was, each, ...rest } = setup, now = setup.columns[name!], lengthsOf = (key: string) => lengthsFor(raw, key, setup.dayFirst?.includes(key));
  if (name === was) return setup;
  const columns = Object.fromEntries(Object.entries(setup.columns).map(([key, c]): [string, ColumnSpec] => [key, c.type !== "date" ? c : key === name ? { type: "date", label: c.label } : { ...c, each: c.each ?? each ?? lengthsOf(key).other }]));
  // A length stays only when someone chose it.
  const own = now?.type === "date" ? now.each : undefined, next = name === undefined ? undefined : own && own !== lengthsOf(name).other ? own : lengthsOf(name).main;
  return { ...rest, columns, ...(name !== undefined && { date: name }), ...(next && next !== "day" && { each: next }), ...(setup.filters && { filters: setup.filters.filter(key => key !== name) }) };
}
/** The same setup with a column as something else, or without it. */
export function withType(setup: Setup, name: string, type: ColumnSpec["type"] | "", label: string, raw: Row[]): Setup {
  const { date, each: was, ...rest } = setup, { [name]: _, ...others } = setup.columns, next: Setup = { ...rest, columns: others }, { main, other } = lengthsFor(raw, name, setup.dayFirst?.includes(name)), isSecondDate = type === "date" && !!date && date !== name;
  // One that's there keeps its place.
  if (type) next.columns = { ...setup.columns, [name]: type === "number" ? { type, label, format: ",.0f", ...SUMS.sum } : isSecondDate ? { type, label, each: other } : { type, label } };
  // What a log of steps makes isn't in the file.
  const isSplit = (key: string) => setup.steps && TAKEN.includes(key) || ["category", "groups"].includes(next.columns[key]?.type ?? "") || isSecond(next.columns[key]);
  const dated = type === "date" ? date ?? name : date === name ? undefined : date, each = date ? was : main;
  return { ...next, ...(dated && { date: dated, ...(each && { each }) }), ...(setup.filters && { filters: setup.filters.filter(isSplit) }) };
}

/** Whether a name can be written in code as it is. */
export const isCodeName = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name);
/** Every kind of chart in some views, with the small ones inside them, and every set of shapes. */
function usedIn(views: unknown) {
  const kinds = new Set<string>(), shapes = new Set<string>();
  // It's written as a name in the code, so it can't be anything else.
  withShapes(views, name => { if (!isCodeName(name)) fail(`"${name}" can't be the name of a set of shapes in code. Use letters and numbers, such as usStates.`); shapes.add(name); return name; });
  const see = (value: unknown) => { if (!isAny(value)) return; if (typeof value.kind === "string") kinds.add(value.kind); Object.values(value).forEach(see); };
  see(views);
  return { kinds: [...kinds].filter(kind => partOf(kind as ViewSpec["kind"])).sort(), shapes: [...shapes] };
}
const isOurs = (name: string) => Object.values(PLACES).includes(name);
/** A file's name as an address, so "Visits #2.csv" is found, and one like "https:x" isn't another site. */
const addressOf = (file: string) => /^https?:\/\//.test(file) || !/[#?%:\\]/.test(file) ? file : `./${file.split("/").map(encodeURIComponent).join("/")}`;
/** The code for the whole dashboard. `file` is what the data came from. */
export function codeFor(setup: Setup, file: string): string {
  const { kinds, shapes } = usedIn(setup.views), log = setup.steps && logOf(setup), named = (name: string) => { const stand = {}; placeNames.set(stand, name); return stand; }, { columns: all, ...rest } = tableOf(setup), { columns } = log ?? { columns: all }, read = readOf(setup);
  const views = withShapes(setup.views, named) as unknown[], line = (name: string, value: unknown) => value === undefined ? "" : `  ${name}: ${write(value, "  ", name.length + 2)},\n`;
  return safe([
    START, note(`It needs version ${Object.values(columns).some(isSecond) ? "2.20.0" : log ? "2.19.0" : "2.18.0"} or later.`), "\n",
    `import { dashboard${log ? "" : ", table"} } from "${FROM}";\n`, `import { readRows } from "${FROM}/read";\n`, ...(log ? [`import { phasesFrom } from "${FROM}/process";\n`] : []), ...kinds.filter(kind => !log || kind !== "process").map(kind => `import "${FROM}/${kind}";\n`), ...shapes.filter(isOurs).map(importOf),
    ...shapes.filter(name => !isOurs(name)).map(name => note(`${name} is your own set of shapes. Put the code that makes it here.`)),
    "\n", note("What each column in the file is."), `const columns = ${write(columns)};\n\n`,
    note("Put the file beside the page. With Vite, that's the public folder. An address that gives the same columns works too. Anyone who can open the page can read all of it."),
    `const file = await fetch(${write(addressOf(file))}), rows = readRows(await file.text(), columns${Object.keys(read).length ? `, ${write(read)}` : ""});\n\n`,
    ...(log ? [note("Each row is something arriving in a step. This works out how many were in each one, and for how long. A row that doesn't say what arrived is left out."), `const phases = phasesFrom(rows.filter(row => row[${write(log.spec.item)}] !== "${NOT_GIVEN}"), ${write(log.spec)});\n\n`] : []),
    `await dashboard(document.querySelector("#charts"), {\n`, line("title", setup.title),
    log ? `  table: {\n${line("  source", setup.source)}${line("  asOf", setup.asOf)}    ...phases,\n${setup.rates ? `    rates: ${write(setup.rates, "    ", 27).replace("{", "{ ...phases.rates,")},\n` : ""}${line("  hide", hideOf(setup))}  },\n` : `  table: table({\n${Object.entries(rest).map(([name, value]) => `    ${name}: ${write(value, "    ", name.length + 2)},\n`).join("")}    columns,\n  }, rows),\n`,
    line("filters", setup.filters?.length ? setup.filters : undefined), line("each", setup.each), line("look", setup.look),
    `  views: [\n${views.map(view => `    ${write(view, "    ")},\n`).join("")}  ],\n});\n`,
  ].join(""));
}
