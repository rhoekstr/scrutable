// What the builder offers for some data, and what it saves and writes. The pages test what it looks like.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../src/parts/change.ts";
import "../src/parts/curve.ts";
import "../src/parts/density.ts";
import "../src/parts/distribution.ts";
import "../src/parts/expand.ts";
import "../src/parts/gauge.ts";
import "../src/parts/heat.ts";
import "../src/parts/level.ts";
import "../src/parts/map.ts";
import "../src/parts/multiples.ts";
import "../src/parts/overlap.ts";
import "../src/parts/process.ts";
import "../src/parts/sankey.ts";
import "../src/parts/stacked.ts";
import "../src/parts/survey.ts";
import "../src/parts/table.ts";
import { KINDS, SETTINGS } from "../src/draw/kinds.ts";
import type { Table } from "../src/data/table.ts";
import { checkColumns } from "../src/data/answer.ts";
import { partOf } from "../src/draw/parts.ts";
import { CORE, questionsFor, readView, type ViewSpec } from "../src/draw/view.ts";
import { chartOf, CHARTS, choicesFor, FIELDS, hasKind, know, type Known, LEFT_TO_CODE, titleFor } from "../src/builder/charts.ts";
import { rawFrom, rawRows, type Row } from "../src/builder/read.ts";
import { importOf, PLACES } from "../src/parts/code.ts";
import { PARTS, PLACES as FILES_WITH_PLACES } from "../npm/parts.ts";
import { fromSaved, readSetup, readyFrom, rowsFor, type Draft, type Setup, specFor, tableFor } from "../src/builder/saved.ts";
import { changed, fieldsOf } from "../src/builder/fields.ts";
import { levelsIn } from "../src/builder/levels.ts";
import { likely, stepsFrom, stepsIn, waitingIn, withData, withSteps } from "../src/builder/steps.ts";
import { withDate, codeFor, setupFor, withType } from "../src/builder/setup.ts";
import { usCounties } from "../src/places/us-counties.ts";
import { usStates } from "../src/places/us-states.ts";
import { FILES } from "./files.ts";

const SHAPES = { usStates, usCounties };
/** An object for each row, from those or a list for each column. */
const rowsIn = (data: ReturnType<typeof readyFrom>["data"]): Record<string, unknown>[] => Array.isArray(data) ? data : Array.from({ length: (Object.values(data)[0] as unknown[]).length }, (_, i) => Object.fromEntries(Object.entries(data).map(([name, all]) => [name, (all as unknown[])[i]])));
/** Everything the builder knows about a file, and the charts it can start. */
function load(file: string) {
  const raw = rawRows(FILES[file]!), { setup, notes } = setupFor(raw, file), { setup: ready, data, used } = readyFrom(setup, raw), rows = rowsIn(data), { steps } = setup;
  const known = know(ready.columns, ready.rates ?? {}, data, SHAPES, ready.count, steps && waitingIn(stepsIn(used, setup).order, steps));
  const views = CHARTS.flatMap((chart): { id: string; view: Draft }[] => { const start = chart.start(known); return typeof start === "string" ? [] : [{ id: chart.id, view: { ...start, title: titleFor(start, known) } as Draft }]; });
  return { raw, rows, setup, ready, notes, known, views, ids: views.map(({ id }) => id) };
}

test("the builder asks for every setting of every chart, or says why not", () => {
  assert.deepEqual(Object.keys(FIELDS).sort(), Object.keys(KINDS).concat("title").sort());
  assert.deepEqual([...new Set(CHARTS.map(({ kind }) => kind))].sort(), Object.keys(FIELDS).sort(), "the list has every kind that there are settings for");
  const own = ["width", "height", "by", "value"], roots = (kind: string) => new Set(FIELDS[kind]!.map(({ key }) => key.split(".")[0]!));
  for (const kind of Object.keys(FIELDS)) if (kind !== "title") {
    const { takes, by } = KINDS[kind as ViewSpec["kind"]], asked = roots(kind);
    for (const setting of [...takes, ...(by === "maybe" ? ["by"] : [])]) assert.ok(asked.has(setting) || Object.hasOwn(LEFT_TO_CODE[kind] ?? {}, setting), `${kind} has ${setting}, and the builder doesn't ask for it`);
    for (const key of asked) assert.ok([...takes, ...own].includes(key) || SETTINGS.includes(key as never), `${kind} asks for ${key}, which isn't a setting`);
  }
});

test("each of eleven files gets a first dashboard, with every chart that the builder offers", () => {
  const offered: Record<string, string[]> = {};
  for (const file of Object.keys(FILES)) {
    const { rows, ready: setup, views, ids } = load(file), table = tableFor(setup, rows);
    assert.ok(table.rows > 0, file); assert.ok(ids.length >= 5, `${file} only has ${ids.join()}`);
    for (const { id, view } of views) {
      assert.equal(chartOf(view).id, id); assert.ok(view.title.trim() && !/undefined|\[object/.test(view.title), `${id}: ${view.title}`);
      if (view.kind !== "title") try { readView(specFor({ ...setup, views: [view] }, table, SHAPES).views[0] as ViewSpec, table.spec); } catch (error) { assert.fail(`${file}, ${id}: ${(error as Error).message}`); }
    }
    offered[file] = ids;
  }
  const has = (file: string, yes: string[], no: string[]) => { for (const id of yes) assert.ok(offered[file]!.includes(id), `${file} should have ${id}`); for (const id of no) assert.ok(!offered[file]!.includes(id), `${file} shouldn't have ${id}`); };
  has("employees_by_month.csv", ["trend", "lines", "dual", "change", "level", "heat", "multiples", "table"], ["pill", "overlap", "filled", "points", "flows", "survey"]);
  has("survey.csv", ["survey", "bars", "stacked", "sankey"], ["trend", "dual", "density", "filled", "multiples"]);
  has("sites.csv", ["points", "stack", "bars"], ["trend", "filled", "flows"]);
  has("homes_by_county.csv", ["filled", "tiles", "stack", "change", "level"], ["trend", "points", "flows"]);
  has("training.csv", ["overlap", "pill", "gauge"], ["trend", "filled"]);
  has("inspections.csv", ["trend", "pill", "distribution"], ["filled", "density"]);
  has("budget.txt", ["bars", "change", "level"], ["trend", "sankey"]);
  has("moves.csv", ["flows", "sankey", "filled"], ["trend", "points"]);
  has("permit_log.csv", ["process", "distribution", "trend", "sankey", "expand"], ["density", "filled", "curve"]);
  has("budget.txt", ["process", "expand"], []); has("survey.csv", ["expand"], ["process"]);
  has("trees.json", ["density", "distribution", "curve"], ["trend", "filled"]);
  has("graduation.csv", ["trend", "distribution", "bars"], ["filled", "pill"]);
});

test("what's missing is said in plain words", () => {
  const { known } = load("budget.txt"), say = (id: string) => CHARTS.find(chart => chart.id === id)!.start(known);
  assert.equal(say("trend"), "a date"); assert.equal(say("points"), "a latitude and a longitude"); assert.match(String(say("survey")), /^answers on a scale/);
});

test("the code for a dashboard has everything except the rows, and a saved one opens again", () => {
  const { setup, views } = load("homes_by_county.csv"), whole = { ...setup, title: 'Homes </script> "online"', filters: ["State"], rates: { share: { label: "Share offline", divide: ["Offline", "Homes"] as [string, string], format: ".1%" } }, views: views.filter(({ id }) => ["bars", "stack", "heat"].includes(id)).map(({ view }) => view) };
  const code = codeFor(whole, "homes.csv");
  const notes = code.replace(/\n\/\/ /g, " "); assert.match(notes, /It needs version 2\.18\.0 or later\./); assert.match(notes, /Anyone who can open the page can read all of it\./);
  for (const part of ['import { readRows } from "@awrylabs/scrutable/read";', 'import "@awrylabs/scrutable/map";', 'import { usCounties } from "@awrylabs/scrutable/us-counties";', "places: usStates", 'fetch("homes.csv")', 'filters: ["State"]', 'divide: ["Offline", "Homes"]']) assert.ok(code.includes(part), `${part} isn't in:\n${code}`);
  assert.doesNotMatch(code, /<\/script|Wake County|scrutable\/bars/);
  assert.deepEqual(readSetup(JSON.stringify(whole)), whole);
  for (const bad of ["", "[]", "{}", '{"title":"A"}', JSON.stringify({ ...whole, views: [{}] }), JSON.stringify({ ...whole, columns: [] })]) assert.throws(() => readSetup(bad), /isn't a saved dashboard/);
  assert.throws(() => specFor({ ...whole, views: [{ kind: "map", title: "A", places: "constructor" }] }, null as never, SHAPES), /needs the shapes "constructor"/);
});

test("a column can be something else, or left out, and a second date is grouped", () => {
  const { setup, raw } = load("employees_by_month.csv"), words = withType(setup, "hired", "category", "Hired", raw), dated = withType({ ...setup, filters: ["department"] }, "department", "date", "Department", raw), over = withDate({ ...dated, each: "quarter" }, "department", raw), none = withType(setup, "month", "", "", raw);
  assert.deepEqual(Object.keys(words.columns), Object.keys(setup.columns)); assert.deepEqual(words.columns.hired, { type: "category", label: "Hired" });
  assert.equal(dated.date, "month"); assert.deepEqual(dated.columns.department, { type: "date", label: "Department", each: "month" }); assert.deepEqual(dated.filters, ["department"]);
  // Charts can go over the other one.
  assert.equal(over.date, "department"); assert.deepEqual([over.columns.month, over.columns.department], [{ type: "date", label: "Month", each: "quarter" }, { type: "date", label: "Department" }]); assert.equal(over.each, undefined, "nobody chose months for it"); assert.deepEqual(over.filters, []);
  const no = withDate(setup, undefined, raw); assert.equal(no.date, undefined); assert.equal((no.columns.month as { each?: string }).each, "month");
  assert.equal(none.date, undefined); assert.ok(!("month" in none.columns)); assert.equal(withType(none, "month", "date", "Month", raw).date, "month");
});

test("columns inside others are found, and IDs, chance and blanks don't count", () => {
  const rows = Array.from({ length: 120 }, (_, i) => { const county = i % 12, state = Math.floor(county / 3); return { region: state < 2 ? "East" : "West", state: `State ${state}`, code: `S${state}`, county: i === 7 ? "" : `County ${county}`, team: `Team ${i % 5}`, ticket: `T-${i}` }; }), raw = rawRows(JSON.stringify(rows)), { setup } = setupFor(raw, "a.json"), { setup: ready, data } = readyFrom(setup, raw);
  const levels = levelsIn(know(ready.columns, {}, data, SHAPES, ready.count), data);
  assert.deepEqual(levels, { same: [["state", "code"]], chains: [["region", "state", "county"]] });
  // One row for each county is enough when they're places.
  const homes = load("homes_by_county.csv"); assert.deepEqual(levelsIn(homes.known, homes.rows).chains, [["State", "County"]]);
});
test("a second date gets a length that leaves few enough to compare, and its code runs", () => {
  const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), raw = rawRows(["opened,closed,paid,n", ...Array.from({ length: 700 }, (_, i) => `${day(i)},${i % 9 ? day(i + 20) : ""},${day(i % 10)},1`)].join("\n")), { setup } = setupFor(raw, "a.csv");
  assert.equal(setup.date, "opened"); assert.deepEqual(setup.columns.closed, { type: "date", label: "Closed", each: "month" }); assert.equal((setup.columns.paid as { each?: string }).each, "day");
  const { setup: ready, data } = readyFrom(setup, raw), known = know(ready.columns, {}, data, {}, ready.count); assert.equal(rowsIn(data).length, 700); assert.ok(choicesFor("split", known).includes("closed")); assert.deepEqual([known.names.closed![0], known.names.closed!.at(-1)], ["Jan 2024", "No date"]);
  assert.equal(tableFor(ready, data).coded.closed!.names.length, known.names.closed!.length); assert.match(codeFor({ ...setup, views: [] }, "a.csv"), /needs version 2\.20\.0/);
});

test("many days start as months, and a few stay as days", () => {
  const days = (many: number) => setupFor(rawRows(["day,visits", ...Array.from({ length: many }, (_, i) => `${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)},${i}`)].join("\n")), "v.csv").setup;
  assert.equal(days(90).each, "month"); assert.equal(days(30).each, undefined); assert.equal(days(90).asOf, "2026-03-31");
});
test("a page can show a saved dashboard with only the file reader", () => {
  const { setup, views } = load("homes_by_county.csv"), saved = JSON.parse(JSON.stringify({ ...setup, views: views.filter(({ view }) => view.kind === "map" || view.kind === "bars").map(({ view }, i) => ({ ...view, title: `${i}` })) }));
  const spec = fromSaved(saved, FILES["homes_by_county.csv"]!, SHAPES); assert.equal(spec.views.length, saved.views.length); assert.equal(spec.title, saved.title);
  assert.deepEqual(fromSaved(saved, rawRows(FILES["homes_by_county.csv"]!), SHAPES).views, spec.views, "rows work as well as text");
  assert.throws(() => fromSaved(saved, FILES["homes_by_county.csv"]!), /needs the shapes "us\w+"/); assert.throws(() => fromSaved(saved, "Town,Homes\nA,1"), /no column called/);
});

test("a saved file can't put code of its own in what people copy", () => {
  const { setup } = load("budget.txt"), saved = (...views: object[]) => JSON.stringify({ ...setup, views });
  // Only headings, so no chart would check the rest.
  assert.throws(() => readSetup(saved({ kind: "title", title: "Hi", places: "(globalThis.bad=1)" })), /isn't a saved dashboard/);
  const code = codeFor({ ...setup, views: [{ kind: "title", title: "Hi", x: { kind: 'gauge";globalThis.bad=1;"' } }] }, "a.csv");
  assert.doesNotMatch(code, /^import .*bad/m);
  const hidden = codeFor({ ...setup, title: "a\u200bb\u202ec\u{e0041}", views: [] }, "a.csv"); assert.match(hidden, /a\\u200bb\\u202ec\\udb40\\udc41/);
  let deep: unknown = "x".repeat(60); for (let i = 0; i < 60; i++) deep = { v: deep };
  assert.ok(codeFor({ ...setup, views: [{ kind: "title", title: "Hi", deep }] }, "a.csv").length, "60 levels are written once each");
});
test("a file's name is only ever a file beside the page, or a whole address", () => {
  const { setup } = load("budget.txt"), asked = (file: string) => /fetch\("(.*?)"\)/.exec(codeFor(setup, file))![1];
  assert.equal(asked("visits by month.csv"), "visits by month.csv"); assert.equal(asked("Visits #2.csv"), "./Visits%20%232.csv"); assert.equal(asked("https:evil.example"), "./https%3Aevil.example"); assert.equal(asked("https://example.org/a.csv?x=1"), "https://example.org/a.csv?x=1");
});
test("a saved dashboard says which form it's in, and a mistake in one is clear", () => {
  const text = FILES["homes_by_county.csv"]!, { setup, views } = load("homes_by_county.csv"), saved = { ...setup, views: views.filter(({ id }) => id === "bars").map(({ view }) => view) };
  assert.equal(setup.version, 1); assert.equal(fromSaved(JSON.stringify(saved), text).views.length, 1, "JSON works as it is");
  const { version: _, ...old } = saved; assert.equal(fromSaved(old, text).views.length, 1);
  assert.throws(() => fromSaved({ ...saved, version: 2 } as never, text), /newer version of Scrutable/); assert.throws(() => fromSaved({ ...saved, filter: ["State"] } as never, text), /"filter", which isn't a setting. Did you mean "filters"/);
  for (const nothing of [null, undefined, "", []]) assert.throws(() => fromSaved(nothing as never, text), /isn't a saved dashboard/);
  assert.throws(() => fromSaved(saved, 5 as never), /the text of a CSV or JSON file, or a list/);
});
test("a list of rows is read the same way as a file", () => {
  const rows = [{ " day ": new Date("2026-03-04T00:00:00Z"), visits: 3 }], { setup } = setupFor(rawFrom(rows), "a.json");
  assert.deepEqual(Object.keys(setup.columns), ["day", "visits", "rows"]); assert.equal(setup.date, "day");
  const spec = fromSaved({ ...setup, views: [{ kind: "number", title: "Visits", value: "visits" }] }, rows); assert.equal((spec.table as { rows: number }).rows, 1);
});
test("columns can have names that JavaScript has too, and \"Long\" isn't always a place", () => {
  const raw = rawRows("constructor,toString,Lat,Long\nA,x,10,400\nB,y,20,500"), { setup, notes } = setupFor(raw, "a.csv"), known = know(setup.columns, {}, rowsFor(setup, raw), SHAPES, setup.count);
  assert.equal(known.at, undefined); assert.deepEqual(notes, {}); assert.equal(known.placesIn.constructor, undefined);
  const back = withType(withType(setup, "constructor", "", "", raw), "constructor", "category", "C", raw); assert.deepEqual(back.columns.constructor, { type: "category", label: "C" });
});
test("the builder knows which charts the main import has, and the names of all our shapes", () => {
  for (const kind of Object.keys(CORE)) assert.ok(hasKind(kind) && !PARTS.includes(kind), kind);
  assert.deepEqual(Object.values(PLACES).map(name => /\/([\w-]+)"/.exec(importOf(name))![1]).sort(), [...FILES_WITH_PLACES].sort());
});

test("leaving out the date takes what joins dates with it", () => {
  const { setup, raw } = load("employees_by_month.csv"), none = withType({ ...setup, each: "quarter" }, "month", "", "", raw); assert.equal(none.each, undefined); assert.equal(withType({ ...setup, each: "quarter" }, "hired", "", "", raw).each, "quarter");
});
/** Checks a chart the way a dashboard does, up to counting. */
function checkChart(setup: Setup, view: Draft, table: Table) {
  let [read, at] = [readView(specFor({ ...setup, views: [view] }, table, SHAPES).views[0] as ViewSpec, table.spec), table];
  if (read.layers) { const made = partOf("map")!.map!.withLayers([read], at); read = made.views[0]!; at = made.table; }
  const made = partOf(read.kind)?.derive?.(read, at); if (made) ({ view: read, table: at } = made);
  checkColumns(at, questionsFor(read, at));
  if (view.kind === "expand") for (const inside of view.views as Draft[]) checkChart(setup, inside, table);
}
test("every setting that the builder offers works, on every chart that it starts", () => {
  const refused: string[] = [];
  for (const file of Object.keys(FILES)) {
    const { rows, ready: setup, known, views } = load(file), table = tableFor(setup, rows);
    for (const { id, view } of views) for (const field of fieldsOf(view, known, SHAPES)) {
      const values = field.ask === "check" ? [true] : field.ask === "maybe" ? [true, false] : field.ask === "number" ? [/to$|max$/.test(field.key) ? 1e6 : 1] : field.ask === "choice" ? field.choices.map(([value]) => value || undefined) : field.ask === "words" ? [/(\{.*?\})/.exec(field.help ?? "{value}")![1]] : field.ask === "column" && ["process", "expand"].includes(view.kind) ? [...choicesFor(field.takes, known), ...(field.none ? [undefined] : [])] : [];
      for (const value of values) try { checkChart(setup, changed(view, field.key, value, known), table); } catch (error) { refused.push(`${id} ${field.key}: ${(error as Error).message}`); }
    }
  }
  assert.deepEqual([...new Set(refused)], []);
});
test("other shapes for a map leave behind what only the first ones could have", () => {
  const { known } = load("homes_by_county.csv"), next = changed({ kind: "map", title: "A", value: "Homes", by: "State", places: "usStates", tiles: "hexagons", regions: true }, "by", "County", known);
  assert.equal(next.places, "usCounties"); assert.equal(next.tiles, undefined); assert.equal(next.regions, undefined);
});
test("choosing what the other setting has swaps them, and a level has a target or a comparison", () => {
  const { known } = load("trees.json"), { views, known: budget } = load("budget.txt"), of = (id: string) => views.find(view => view.id === id)!.view, field = { kind: "density", title: "A", value: "x", along: "y" };
  const swapped = changed(field, "value", "y", known); assert.equal(swapped.value, "y"); assert.equal(swapped.along, "x");
  const level = of("level"), aimed = changed(level, "target.min", 5, budget); assert.ok(level.compare); assert.deepEqual([aimed.target, aimed.compare], [{ min: 5 }, undefined]); assert.equal(changed(aimed, "compare", level.compare, budget).target, undefined);
});
test("a log of steps is found, with the steps that end it, and other lists aren't taken for one", () => {
  const { setup, known, ready } = load("permit_log.csv");
  assert.deepEqual(setup.steps, { item: "permit", phase: "step", done: ["Issued", "Denied"] }); assert.deepEqual(known.waiting, ["Intake", "Review"]);
  assert.deepEqual(Object.keys(ready.columns), ["here", "arrived", "left", "time", "finished", "phase", "next", "item", "day", "office"]);
  for (const file of Object.keys(FILES)) if (file !== "permit_log.csv") assert.equal(load(file).setup.steps, undefined, file);
  const found = (head: string, rows: string[]) => setupFor(rawRows([head, ...rows].join("\n")), "a.csv").setup.steps;
  assert.equal(found("month,person,status", ["2026-01", "2026-02", "2026-03", "2026-04"].flatMap(month => ["Ana", "Bo"].map(who => `${month},${who},${month === "2026-04" && who === "Bo" ? "Away" : "Active"}`))), undefined, "the same status each month");
  assert.equal(found("date,case,step,cost", ["2026-01-01,A,In,5", "2026-01-02,A,Out,7", "2026-01-03,B,In,5", "2026-01-04,B,Out,2"]), undefined, "it has a number of its own");
  assert.deepEqual(found("date,case,step", ["2026-01-01,A,In", "2026-01-02,A,Out", "2026-01-03,B,In", "2026-01-04,C,In"]), undefined, "most have been in one step");
  // One thing that just got to Check doesn't make that the end, and Out is as far as anything goes.
  assert.deepEqual(found("date,case,step", ["2026-01-01,A,In", "2026-01-02,A,Check", "2026-01-03,B,In", "2026-01-04,B,Check", "2026-01-05,B,Out", "2026-01-06,C,In", "2026-01-07,C,Hold"]), { item: "case", phase: "step", done: ["Out"] });
});
test("what charts get from a log is what the file says", () => {
  const { raw, setup, rows } = load("permit_log.csv"), at = new Map<string, { when: number; step: string }[]>();
  // Worked out again in another way: each permit's latest step, by the real time.
  for (const { permit, step, arrived } of raw as Record<string, string>[]) { const list = at.get(permit!) ?? []; list.push({ when: Date.parse(`${arrived} UTC`), step: step! }); at.set(permit!, list); }
  const waiting = (step: string) => [...at.values()].filter(list => list.sort((a, b) => a.when - b.when).at(-1)!.step === step).length, here = (step: string) => rows.filter(row => row.phase === step).reduce((sum, row) => sum + Number(row.here), 0);
  assert.ok(waiting("Review") > 3); for (const step of ["Intake", "Review"]) assert.equal(here(step), waiting(step), step);
  const days = [...at.values()].flatMap(list => list.flatMap(({ when, step }, i) => step === "Intake" && list[i + 1] ? (list[i + 1]!.when - when) / 864e5 : [])), made = rows.filter(row => row.phase === "Intake" && row.left === 1).map(row => Number(row.time));
  assert.ok(Math.abs(made.reduce((a, b) => a + b) - days.reduce((a, b) => a + b)) < 1e-6, "with the time of day");
  const view = { kind: "process", title: "Steps", by: "phase", order: ["Intake", "Review"] }, spec = fromSaved(JSON.stringify({ ...setup, views: [view] }), FILES["permit_log.csv"]!);
  assert.equal((spec.table as Table).rows, rows.length); assert.deepEqual(spec.views, [view]);
});
test("turning a log on or off keeps what still fits, and says how many charts are gone", () => {
  const { raw, setup, views } = load("permit_log.csv"), of = (id: string) => views.find(view => view.id === id)!.view, whole: Setup = { ...setup, filters: ["office", "phase"], rates: { share: { label: "Share", divide: ["left", "arrived"], format: ".0%" } }, views: [of("process"), of("trend"), { kind: "title", title: "A" }] };
  const off = withSteps(whole, raw, undefined); assert.equal(off.gone, 2); assert.deepEqual(off.setup.filters, ["office"]); assert.equal(off.setup.rates, undefined); assert.equal(off.setup.steps, undefined);
  const on = withSteps({ ...off.setup, views: [{ kind: "number", title: "Rows", value: "rows" }, { kind: "bars", title: "B", value: "rows", by: "office" }] }, raw, setup.steps); assert.equal(on.gone, 2);
  // A step that ends it has no box, and the order that someone gave stays.
  const other = withSteps({ ...whole, views: [{ ...of("process"), order: ["Review", "Intake"] }] }, raw, { item: "permit", phase: "step", done: ["Issued"] }); assert.equal(other.gone, 0); assert.deepEqual(other.setup.views[0]!.order, ["Review", "Denied", "Intake"], "a new one goes after the step before it");
  assert.throws(() => withSteps(whole, raw, { item: "step", phase: "step" }), /two different columns/); assert.throws(() => readyFrom({ ...setup, steps: stepsFrom(setup, raw, "step", "permit") }, raw), /40 different steps, and there can be up to 30/);
});
test("steps are in order by their time of day, and rows that don't say what moved are left out", () => {
  const day = (who: string, at: string) => ["15:00,Closed", "12:00,Review", "10:00,Intake"].map(row => `${who},${row.split(",")[1]},${at} ${row.split(",")[0]}`), head = "case,step,at";
  // The newest rows are first, as many systems send them.
  const file = [head, ...["C", "B", "A"].flatMap(who => day(who, "2026-03-04")), ",Closed,2026-03-04 09:00", ",Intake,2026-03-04 11:00"].join("\n"), raw = rawRows(file), { setup } = setupFor(raw, "a.csv"), { used, data } = readyFrom(setup, raw), rows = rowsIn(data);
  assert.deepEqual(setup.steps, { item: "case", phase: "step", done: ["Closed"] }); assert.deepEqual(stepsIn(used, setup).order, ["Intake", "Review", "Closed"]); assert.equal(used.length, 9); assert.ok(rows.every(row => row.item !== "Not given"));
  assert.match(codeFor({ ...setup, views: [] }, "a.csv"), /phasesFrom\(rows\.filter\(row => row\["case"\] !== "Not given"\), \{/);
});
test("new data can have other steps, and charts in cards keep up too", () => {
  const rows = (steps: string[]) => ["A", "B", "C"].flatMap(who => steps.map((step, i) => `${who},${step},2026-03-0${i + 1}`)), file = (...steps: string[]) => ["case,step,at", ...rows(steps)].join("\n");
  const old = { ...setupFor(rawRows(file("Intake", "Review", "Closed")), "a.csv").setup, asOf: "2026-03-31" }, map: Draft = { kind: "process", title: "Steps", by: "phase", order: ["Intake", "Review"] }, whole: Setup = { ...old, views: [map, { kind: "expand", title: "More", columns: [{ kind: "number", value: "here" }], views: [{ ...map, title: "Inside" }] }] };
  const orders = (setup: { views: unknown }) => { const [first, card] = setup.views as Draft[]; return [first!.order, card!.views![0]!.order]; }, twice = (order: string[]) => [order, order];
  assert.deepEqual(orders(withData(whole, rawRows(file("Intake", "Legal", "Review", "Closed")))), twice(["Intake", "Legal", "Review"])); assert.deepEqual(orders(withData(whole, rawRows(file("Intake", "Closed")))), twice(["Intake"]));
  assert.deepEqual(withData(whole, rawRows(file("Intake", "Review", "Done"))).steps!.done, ["Done"]); assert.deepEqual(orders(fromSaved(whole, file("Intake", "Legal", "Closed"))), twice(["Intake", "Legal"]));
  assert.deepEqual(orders(withSteps(whole, rawRows(file("Intake", "Review", "Closed")), { ...whole.steps!, done: ["Closed", "Review"] }).setup), twice(["Intake"]));
});
test("the column with the steps is the one that things move through", () => {
  const found = (text: string) => { const raw = rawRows(text), setup = setupFor(raw, "a.csv").setup; return likely(setup, rowsFor({ ...setup, steps: undefined } as never, raw)); };
  const both = found(["case,status,step,at", "A,Active,In,2026-01-01", "A,Active,Check,2026-01-02", "B,Paused,In,2026-01-03", "B,Paused,Out,2026-01-04", "C,Active,In,2026-01-05"].join("\n")); assert.deepEqual([both.item, both.phase], ["case", "step"]);
  const one = found(["ticket,stage,day", "A,In,2026-01-01", "B,In,2026-01-02", "C,In,2026-01-03"].join("\n")); assert.deepEqual([one.item, one.phase], ["ticket", "stage"]);
});
test("a column in the file with a name that a log uses isn't taken for the log's", () => {
  const raw = rawRows(["ticket,stage,day,time,team", "A,In,2026-01-01,5,X", "A,Out,2026-01-02,7,X", "B,In,2026-01-03,9,Y"].join("\n")), { setup } = setupFor(raw, "a.csv"), chart = { kind: "bars", title: "Time by team", value: "time", by: "team" };
  assert.equal(setup.steps, undefined); const on = withSteps({ ...setup, title: "All {stage}", views: [chart] }, raw, { item: "ticket", phase: "stage" }); assert.equal(on.gone, 1); assert.equal(on.setup.title, "All Stage");
  assert.equal(withSteps({ ...on.setup, views: [chart] }, raw, undefined).gone, 1);
});
test("a saved dashboard can't put code of its own in what people copy, or hide what's wrong with it", () => {
  const { setup, raw } = load("permit_log.csv"), card = (more: object) => ({ ...setup, views: [{ kind: "expand", title: "A", views: [{ kind: "trend", title: "B", value: "here" }], ...more }] });
  for (const opens of [{ places: "(globalThis.OWNED = 1)" }, [[[]]], "sideways"]) assert.throws(() => readSetup(card({ opens })), /isn't a saved dashboard/);
  assert.throws(() => codeFor(card({ places: "(globalThis.OWNED = 1)" }) as never, "a.csv"), /can't be the name of a set of shapes/);
  const wrong = { ...setup, columns: { ...setup.columns, permit: { type: "evil", label: "Permit" } } } as never; assert.throws(() => readyFrom(wrong, raw), /has to be a category|has type "evil"/);
  const other = { ...setup, columns: { ...setup.columns, office: { type: "category", label: "Office", more: 1 } } } as never; assert.throws(() => readyFrom(other, raw), /"more", which isn't a setting/);
  // Two rows for one visit would count as two, so it counts arrivals.
  const hidden = { ...setup, hide: { below: 10 } }; assert.deepEqual(readyFrom(hidden, raw).setup.hide, { below: 10, count: "arrived" }); assert.match(codeFor({ ...hidden, views: [] }, "a.csv"), /hide: \{ below: 10, count: "arrived" \}/);
  for (const [change, says] of [[{ asOf: "2025-01-01" }, /The data goes up to/], [{ steps: { ...setup.steps!, done: ["Intake", "Review", "Issued", "Denied"] } }, /Leave at least one unchecked/]] as [Partial<Setup>, RegExp][]) assert.throws(() => readyFrom({ ...setup, ...change }, raw), says);
});
test("the code for a log says how its steps become numbers, and has only the columns it uses", () => {
  const { setup, views } = load("permit_log.csv"), code = codeFor({ ...setup, rates: { share: { label: "Share", divide: ["left", "arrived"], format: ".0%" } }, views: [views.find(({ id }) => id === "process")!.view] }, "log.csv");
  for (const part of ['import { dashboard } from "@awrylabs/scrutable";', 'import { phasesFrom } from "@awrylabs/scrutable/process";', 'times: ["arrived"]', "phasesFrom(rows.filter(row => row[", 'done: ["Issued", "Denied"]', "...phases,", "rates: { ...phases.rates,\n      share: {"]) assert.ok(code.includes(part), `${part} isn't in:\n${code}`);
  assert.match(code, /version 2\.19\.0 or later/); assert.doesNotMatch(code, /P-100|rows: \{|import "@awrylabs\/scrutable\/process"/);
  for (const steps of [[], "step", { item: "permit" }, { item: "permit", phase: "step", done: "Issued" }, { item: "permit", phase: "step", unit: "weeks" }]) assert.throws(() => readSetup({ ...setup, steps }), /isn't a saved dashboard/);
  assert.throws(() => readSetup({ ...setup, steps: { item: "permit", phase: "step", ends: [] } }), /"ends", which isn't a setting/);
});
test("an Expanding Card with a row for each name has nothing that compares those names", () => {
  const { known, views } = load("inspections.csv"), card = views.find(({ id }) => id === "expand")!.view, rows = changed(card, "by", "Inspector", known), inside = (view: Draft) => (view.views as Draft[]).map(({ kind, by }) => [kind, by]);
  assert.deepEqual(inside(card), [["trend", undefined], ["bars", "Inspector"]]); assert.deepEqual(inside(rows), [["trend", undefined]], "there's no other category"); assert.equal(rows.title, "Each inspector");
  const { known: moves } = load("moves.csv"), other = changed({ kind: "expand", title: "A", views: [{ kind: "bars", title: "People by from state", value: "people", by: "from_state" }] }, "by", "from_state", moves);
  assert.deepEqual(inside(other), [["bars", "to_state"]]); assert.deepEqual(other.columns, [{ kind: "number", value: "people" }]); assert.equal((other.views as Draft[])[0]!.title, "People by to state");
  const one = changed({ ...other, scales: "shared", columns: [{ kind: "bars", value: "people", by: "to_state" }] }, "by", undefined, moves); assert.equal(one.columns, undefined); assert.equal(one.scales, undefined);
  for (const inner of [undefined, [{ kind: "title", title: "A" }], [{ kind: "expand", title: "A", views: [] }]]) assert.throws(() => readSetup({ ...load("moves.csv").setup, views: [{ kind: "expand", title: "A", views: inner }] }), /isn't a saved dashboard/);
});

test("trying another date and going back changes nothing, and a length that someone chose goes along", () => {
  const raw = rawRows(`opened,closed,n\n${Array.from({ length: 30 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")},2026-0${i % 5 + 2}-11,1`).join("\n")}`), { setup } = setupFor(raw, "a.csv"), there = withDate(setup, "closed", raw);
  assert.equal(setup.date, "opened"); assert.equal(setup.each, undefined); assert.equal((there.columns.opened as { each?: string }).each, "week"); assert.deepEqual(withDate(there, "opened", raw), setup);
  const chosen = withDate({ ...setup, columns: { ...setup.columns, closed: { type: "date", label: "Closed", each: "quarter" } } }, "closed", raw); assert.equal(chosen.each, "quarter");
});

test("a change that leaves the cells as they are reads nothing again, and gives the same answers as reading it all", () => {
  const { setup, raw } = load("employees_by_month.csv"), rows = rowsFor(setup, raw), named = { ...setup, columns: { ...setup.columns, department: { ...setup.columns.department!, label: "Team" } } };
  assert.equal(rowsFor(named, raw), rows); const learn = (now: typeof setup, data: Row[], was?: Known) => know(now.columns, {}, data, SHAPES, now.count, undefined, was), before = learn(setup, rows), after = learn(named, rows, before);
  assert.equal(after.names.department, before.names.department); assert.deepEqual(after, learn(named, rows));
  const words = withType(setup, "hired", "category", "Hired", raw), other = rowsFor(words, raw); assert.notEqual(other, rows); assert.deepEqual(other, rowsFor(words, [...raw])); assert.deepEqual(learn(words, other, before).names.hired, learn(words, other).names.hired);
  // Shapes can get there later, and then a column can have places in it.
  const states = [{ state: "Ohio", n: 1 }, { state: "Utah", n: 2 }], columns = { state: { type: "category", label: "State" }, n: { type: "number", label: "N", format: ",.0f" } } as const, without = know(columns, {}, states, {}, undefined); assert.equal(without.placesIn.state, undefined); assert.ok(know(columns, {}, states, SHAPES, undefined, undefined, without).placesIn.state);
});
