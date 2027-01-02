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
import { chartOf, CHARTS, FIELDS, KINDS_LEFT, know, LEFT_TO_CODE, titleFor } from "../src/builder/charts.ts";
import { rawFrom, rawRows } from "../src/builder/read.ts";
import { importOf, PLACES } from "../src/parts/code.ts";
import { PARTS, PLACES as FILES_WITH_PLACES } from "../npm/parts.ts";
import { fromSaved, readSetup, rowsFor, type Draft, type Setup, specFor, tableFor } from "../src/builder/saved.ts";
import { changed, fieldsOf } from "../src/builder/fields.ts";
import { codeFor, hasKind, setupFor, withType } from "../src/builder/setup.ts";
import { usCounties } from "../src/places/us-counties.ts";
import { usStates } from "../src/places/us-states.ts";
import { FILES } from "./files.ts";

const SHAPES = { usStates, usCounties };
/** Everything the builder knows about a file, and the charts it can start. */
function load(file: string) {
  const raw = rawRows(FILES[file]!), { setup, notes } = setupFor(raw, file), rows = rowsFor(setup, raw), known = know(setup.columns, {}, rows, SHAPES, setup.count);
  const views = CHARTS.flatMap((chart): { id: string; view: Draft }[] => { const start = chart.start(known); return typeof start === "string" ? [] : [{ id: chart.id, view: { ...start, title: titleFor(start, known) } as Draft }]; });
  return { rows, setup, notes, known, views, ids: views.map(({ id }) => id) };
}

test("the builder asks for every setting of every chart, or says why not", () => {
  assert.deepEqual([...Object.keys(FIELDS), ...Object.keys(KINDS_LEFT)].sort(), Object.keys(KINDS).concat("title").sort());
  assert.deepEqual([...new Set(CHARTS.map(({ kind }) => kind))].sort(), Object.keys(FIELDS).sort(), "the list has every kind that there are settings for");
  const own = ["width", "height", "by", "value"], roots = (kind: string) => new Set(FIELDS[kind]!.map(({ key }) => key.split(".")[0]!));
  for (const kind of Object.keys(FIELDS)) if (kind !== "title") {
    const { takes, by } = KINDS[kind as ViewSpec["kind"]], asked = roots(kind);
    for (const setting of [...takes, ...(by === "maybe" ? ["by"] : [])]) assert.ok(asked.has(setting) || Object.hasOwn(LEFT_TO_CODE[kind] ?? {}, setting), `${kind} has ${setting}, and the builder doesn't ask for it`);
    for (const key of asked) assert.ok([...takes, ...own].includes(key) || SETTINGS.includes(key as never), `${kind} asks for ${key}, which isn't a setting`);
  }
});

test("each of ten files gets a first dashboard, with every chart that the builder offers", () => {
  const offered: Record<string, string[]> = {};
  for (const file of Object.keys(FILES)) {
    const { rows, setup, views, ids } = load(file), table = tableFor(setup, rows);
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

test("a column can be something else, or left out, and there's only ever one date", () => {
  const { setup } = load("employees_by_month.csv"), words = withType(setup, "hired", "category", "Hired"), dated = withType({ ...setup, filters: ["department"] }, "department", "date", "Department"), none = withType(setup, "month", "", "");
  assert.deepEqual(Object.keys(words.columns), Object.keys(setup.columns)); assert.deepEqual(words.columns.hired, { type: "category", label: "Hired" });
  assert.equal(dated.date, "department"); assert.equal(dated.columns.month!.type, "category"); assert.deepEqual(dated.filters, []);
  assert.equal(none.date, undefined); assert.ok(!("month" in none.columns)); assert.equal(withType(none, "month", "date", "Month").date, "month");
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
  const back = withType(withType(setup, "constructor", "", ""), "constructor", "category", "C"); assert.deepEqual(back.columns.constructor, { type: "category", label: "C" });
});
test("the builder knows which charts the main import has, and the names of all our shapes", () => {
  for (const kind of Object.keys(CORE)) assert.ok(hasKind(kind) && !PARTS.includes(kind), kind);
  assert.deepEqual(Object.values(PLACES).map(name => /\/([\w-]+)"/.exec(importOf(name))![1]).sort(), [...FILES_WITH_PLACES].sort());
});

test("leaving out the date takes what joins dates with it", () => {
  const { setup } = load("employees_by_month.csv"), none = withType({ ...setup, each: "quarter" }, "month", "", ""); assert.equal(none.each, undefined); assert.equal(withType({ ...setup, each: "quarter" }, "hired", "", "").each, "quarter");
});
/** Checks a chart the way a dashboard does, up to counting. */
function checkChart(setup: Setup, view: Draft, table: Table) {
  let [read, at] = [readView(specFor({ ...setup, views: [view] }, table, SHAPES).views[0] as ViewSpec, table.spec), table];
  if (read.layers) { const made = partOf("map")!.map!.withLayers([read], at); read = made.views[0]!; at = made.table; }
  const made = partOf(read.kind)?.derive?.(read, at); if (made) ({ view: read, table: at } = made);
  checkColumns(at, questionsFor(read, at));
}
test("every setting that the builder offers works, on every chart that it starts", () => {
  const refused: string[] = [];
  for (const file of Object.keys(FILES)) {
    const { rows, setup, known, views } = load(file), table = tableFor(setup, rows);
    for (const { id, view } of views) for (const field of fieldsOf(view, known, SHAPES)) {
      const values = field.ask === "check" ? [true] : field.ask === "maybe" ? [true, false] : field.ask === "number" ? [/to$|max$/.test(field.key) ? 1e6 : 1] : field.ask === "choice" ? field.choices.map(([value]) => value || undefined) : field.ask === "words" ? [/(\{.*?\})/.exec(field.help!)![1]] : [];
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
