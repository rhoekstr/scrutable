// The package in pieces: what the main import has alone, and what each chart's own import adds.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type { DashboardSpec } from "../../src/index.ts";
import { KINDS } from "../../src/draw/kinds.ts";
import { PARTS, PLACES } from "../../npm/parts.ts";
import { failed, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type Views = DashboardSpec["views"];
/** One of each kind that's loaded on its own. */
const ONE: Record<string, Views[number]> = {
  map: { kind: "map", title: "One", value: "count", by: "team", tiles: "hexagons" },
  distribution: { kind: "distribution", title: "One", value: "days" },
  density: { kind: "density", title: "One", value: "days", along: "count" },
  sankey: { kind: "sankey", title: "One", value: "count", stages: ["team", "answer"] },
  overlap: { kind: "overlap", title: "One", value: "count", by: "skills" },
  survey: { kind: "survey", title: "One", value: "count", by: "team", answers: { column: "answer", order: ["No", "Maybe", "Yes"] } },
  heat: { kind: "heat", title: "One", value: "count", by: "team" },
  process: { kind: "process", title: "One", value: "count", wide: "average", by: "team" },
  change: { kind: "change", title: "One", value: "count", by: "team" },
  gauge: { kind: "gauge", title: "One", value: "count", target: { min: 40 } },
  level: { kind: "level", title: "One", value: "count", target: { min: 40 } },
  table: { kind: "table", title: "One", by: "team", columns: [{ kind: "trend", value: "count" }] },
  multiples: { kind: "multiples", title: "One", by: "team", chart: { kind: "trend", value: "count" } },
};
/** Loads pieces of the package on an empty page, then draws. It gives back the error's words, or nothing. */
async function draw(page: Awaited<ReturnType<typeof browser.open>>["page"], imports: string[], views: Views) {
  return page.evaluate(async ({ imports, views }) => {
    const load = (name: string): Promise<typeof import("../../src/index.ts")> => import(`/modules/${name}.js`);
    const { dashboard, table } = await load("index");
    for (const name of imports) await load(name);
    const teams = ["Parks", "Water", "Roads"], answers = ["No", "Maybe", "Yes"], rows = Array.from({ length: 180 }, (_, i) => i);
    const made = table({
      source: "A test", asOf: "2026-06-30", date: "month",
      columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, answer: { type: "category", label: "Answer" }, skills: { type: "groups", label: "Skills" }, count: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "last" }, days: { type: "number", label: "Days", format: ",.0f", across: "sum", overTime: "last" } },
      rates: { average: { label: "Average days", format: ",.1f", divide: ["days", "count"] } },
    }, { month: rows.map(i => `2026-0${i % 6 + 1}`), team: rows.map(i => teams[i % 3]!), answer: rows.map(i => answers[(i >> 2) % 3]!), skills: rows.map(i => [["A"], ["B"], ["A", "B"]][i % 3]!), count: rows.map(i => i % 7 + 1), days: rows.map(i => i * 7 % 60 + 1) });
    try { window.board = await dashboard(document.getElementById("charts")!, { title: "Pieces", table: made, views }); return ""; } catch (error) { return (error as Error).message; }
  }, { imports, views });
}

test("every chart that isn't always there says which line to add, and works once it's added", async () => {
  assert.deepEqual(Object.keys(ONE).sort(), PARTS.filter(name => name !== "all" && name !== "inter").sort(), "each has an example here");
  await Promise.all(Object.entries(ONE).map(async ([kind, view]) => {
    const { page, complaints } = await browser.open("/try");
    const name = KINDS[view.kind].name;
    assert.equal(await draw(page, [], [view]), `"One" is ${name}, which is loaded on its own. Add this line to your code: import "@awrylabs/scrutable/${kind}";`);
    assert.equal(await draw(page, [kind], [view]), "", kind);
    assert.equal(await page.locator("#charts .view .chart").count(), 1, kind);
    assert.deepEqual(await failed(page), [], kind);
    assert.deepEqual(complaints, []);
    await page.close();
  }));
});

test("the main import draws its own charts, without a font of its own", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await draw(page, [], [{ kind: "number", title: "Now", value: "count" }, { kind: "bars", title: "Teams", value: "count", by: "team" }, { kind: "trend", title: "Over time", value: "count", by: "team" }]), "");
  assert.deepEqual(await failed(page), []);
  assert.equal(await page.evaluate(() => [...document.fonts].length), 0);
  assert.equal(await draw(page, ["inter"], [{ kind: "number", title: "Now", value: "count" }]), "");
  assert.equal(await page.evaluate(() => [...document.fonts].map(f => f.family.replaceAll('"', "")).join()), "Scrutable Inter");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a table of charts without columns is told about those first", async () => {
  const { page } = await browser.open("/try");
  assert.match(await draw(page, ["table"], [{ kind: "table", title: "One" } as never]), /^"One" needs columns: /);
  await page.close();
});

test("a small chart needs its own import too, and the order of imports changes nothing", async () => {
  const { page } = await browser.open("/try"), views: Views = [{ kind: "table", title: "Teams", by: "team", columns: [{ kind: "gauge", value: "count", target: { min: 40 } }] }, ONE["survey"]!, ONE["change"]!];
  assert.match(await draw(page, ["table", "survey", "change"], views), /^"Teams: Count" is a gauge, .* import "@awrylabs\/scrutable\/gauge";$/);
  const look = (on: typeof page) => on.evaluate(() => [...document.getElementById("charts")!.shadowRoot!.adoptedStyleSheets[0]!.cssRules].map(r => r.cssText).join("\n"));
  assert.equal(await draw(page, ["gauge"], views), "");
  const first = await look(page), { page: other } = await browser.open("/try");
  assert.equal(await draw(other, ["gauge", "change", "survey", "table"], views), "");
  assert.equal(await look(other), first);
  await page.close(); await other.close();
});

test("the main import loads no file that it doesn't use", async () => {
  // A page that loads the pieces straight gets every file that one of them names, even when an app's build would drop it.
  const { metafile: { inputs, outputs } } = await build({ entryPoints: [fileURLToPath(new URL("../../src/index.ts", import.meta.url))], bundle: true, minify: true, format: "esm", write: false, metafile: true, outfile: "index.js" });
  const used = Object.values(outputs)[0]!.inputs;
  assert.deepEqual(Object.keys(inputs).filter(file => !file.endsWith("src/index.ts") && !used[file]?.bytesInOutput), []);
});

test("each import gives an app only what the guide says it does", async () => {
  const { page } = await browser.open("/try"), given = await page.evaluate(async names => Object.fromEntries(await Promise.all(names.map(async name => [name, Object.keys(await import(`/modules/${name}.js`))] as const))), ["index", ...PARTS]);
  const main = ["PALETTES", "SpecError", "dashboard", "table"], maps = ["placesFrom", "readShapefile"], phases = ["phasesFrom"];
  assert.deepEqual(given, { ...Object.fromEntries(PARTS.map(name => [name, []])), index: main, map: maps, process: phases, all: [...main, ...maps, ...phases].sort() });
  await page.close();
});

test("a chart looks the same with only its own import as it does with all of them", async () => {
  const cases: [string[], Views][] = [
    [[], [{ kind: "trend", title: "One", value: "count", compare: "days" }]],
    [["distribution"], [{ kind: "distribution", title: "One", value: "days", by: "team", boxplot: true }]],
    [["multiples"], [{ kind: "multiples", title: "One", by: "team", chart: { kind: "bars", value: "count", target: { min: 5 } } }]],
    ...Object.entries(ONE).map(([kind, view]): [string[], Views] => [[kind], [view]]),
  ];
  await Promise.all((["none", "active"] as const).map(async forcedColors => { for (const [imports, views] of cases) {
    const { page } = await browser.open("/try", { forcedColors });
    const look = async () => {
      await page.mouse.move(0, 0);
      if (imports.includes("sankey")) { await page.locator("#charts .sankey .flow").first().hover({ force: true }); await page.locator("#charts .ring").first().waitFor({ state: "attached" }); }
      return page.evaluate(() => [...document.getElementById("charts")!.shadowRoot!.querySelectorAll(".view path")].map(path => { const { fill, fillOpacity, stroke, strokeWidth, display } = getComputedStyle(path); return [path.getAttribute("class"), fill.replace(/scrutable-\d+/, "scrutable"), fillOpacity, stroke, strokeWidth, display].join(" "); }));
    };
    assert.equal(await draw(page, [...imports, "inter"], views), "");
    const alone = await look();
    assert.ok(alone.length);
    assert.equal(await draw(page, ["all"], views), "");
    assert.deepEqual(alone, await look(), `${imports.join()} ${forcedColors}`);
    await page.close();
  } }));
});

test("the guide and the npm page have the right size for every import", async () => {
  /** What an app's own build would make from these pieces, zipped. */
  const size = async (names: string[]) => {
    const { outputFiles } = await build({ stdin: { contents: ["index", ...names].map((name, i) => `import * as x${i} from "./${name}.js"; globalThis.x${i} = x${i};`).join("\n"), resolveDir: fileURLToPath(new URL("../../dist/modules", import.meta.url)) }, bundle: true, minify: true, format: "esm", target: "es2023", write: false });
    return gzipSync(outputFiles[0]!.contents).length / 1000;
  };
  const main = await size([]);
  assert.ok(main < 95, `the main import has to stay small, and it's ${main.toFixed(1)} KB`);
  const sizes = new Map(await Promise.all([...PARTS, ...PLACES].map(async name => [name, await size([name]) - (name === "all" ? 0 : main)] as const)));
  for (const file of ["docs/HOW_IT_WORKS.md", "npm/README.md"]) {
    const said = new Map([...(await readFile(new URL(`../../${file}`, import.meta.url), "utf8")).matchAll(/^\| `(?:@awrylabs\/scrutable|\/([\w-]+))` \| .* \| (\d+) KB/gm)].map(([, name, size]) => [name ?? "index", Number(size)]));
    assert.deepEqual([...said.keys()].sort(), ["index", ...sizes.keys()].sort(), file);
    for (const [name, real] of [["index", main] as const, ...sizes]) assert.ok(Math.abs(said.get(name)! - real) <= Math.max(1, real * 0.03), `${file} says ${name} is ${said.get(name)} KB, and it's ${real.toFixed(1)}`);
  }
});
