// Every program in the guide for AI agents runs as it's written, with Scrutable's source in place of the package.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { KINDS } from "../../src/draw/kinds.ts";
import { bundle, look, serve, served } from "./code.ts";
import { failed } from "./open.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)), text = await readFile(join(ROOT, "docs/ai-agents.md"), "utf8");
const programs = [...text.matchAll(/^```javascript\n([^]*?)^```$/gm)].map(([, code]) => code!), pages = programs.filter(code => code.includes("getElementById")), scripts = programs.filter(code => !pages.includes(code));
const script = (words: string) => { const found = scripts.filter(code => code.includes(words)); assert.equal(found.length, 1, words); return found[0]!; };

/** Runs one of the guide's scripts in Node, the way an agent would. What it takes from the command line is written in. */
const run = async (code: string, ...given: string[]) => (await promisify(execFile)(process.execPath, ["--input-type=module", "-e", await bundle(code.replace("process.argv[2]", JSON.stringify(given[0])).replace("= process.argv;", `= ${JSON.stringify(["", "", ...given])};`), "node")], { cwd: ROOT, timeout: 60_000 })).stdout;
/** Opens a page, and waits for its dashboard. */
async function open(at: string) {
  const { page, complaints } = await look(at);
  await page.waitForFunction(() => !!window.board, undefined, { timeout: 20_000 }).catch(() => assert.fail(complaints.join("\n") || "it didn't draw"));
  assert.deepEqual(await failed(page), []); assert.deepEqual(complaints, []);
  return page;
}

test("it has whole programs, and a line for every kind of chart", () => {
  assert.equal(pages.length, 5); assert.equal(scripts.length, 4);
  const lines = text.slice(text.indexOf("Every kind, with the least it needs"), text.indexOf("## Step 4"));
  for (const kind of Object.keys(KINDS)) assert.ok(lines.includes(`{ kind: "${kind}"`), kind);
});

for (const code of pages) test(`the page "${/title: "(.*?)"/.exec(code)![1]}" draws, and each number is there`, async () => {
  const page = await open(await served(code));
  const texts = (rest: string) => page.locator(`#charts [data-view]${rest}`).allInnerTexts(); assert.deepEqual((await texts("")).filter(words => !/\d/.test(words)), []);
  assert.deepEqual((await texts(":not([data-view=map])")).filter(words => /No data|numbers are missing/.test(words)), [], "every chart shows its numbers"); // A map's key has "No data" for the other places.
});

test("the page without a build tool draws with the one file that has every chart", async () => {
  const html = /^```html\n(<!doctype[^]*?)^```$/m.exec(text)![1]!, page = await open(await serve({ "/": ["text/html", html], "/scrutable.js": ["text/javascript", await readFile(join(ROOT, "dist/scrutable.js"), "utf8")] }));
  assert.equal(await page.locator("#charts [data-view]").count(), 2);
});

test("the scripts run in Node: what's in a file, its totals, and a check of the page", async () => {
  const folder = await mkdtemp(join(tmpdir(), "scrutable-")), file = join(folder, "visits.csv");
  await writeFile(file, "month,state,county,visits\n2026-11,Ohio,Athens,5\n2026-11,Ohio,Union,6\n2026-12,Ohio,Athens,7\n2026-12,Ohio,Union,4\n2026-11,Utah,Cache,5\n2026-12,Utah,Cache,\n2026-11,Utah,Weber,5\n2026-12,Utah,Weber,5\n");
  const about = JSON.parse(await run(script("describeData(await"), file)) as { rows: number; date: string; levels: string[][]; found: Record<string, { missing: number }> };
  assert.equal(about.rows, 8); assert.equal(about.date, "month"); assert.deepEqual(about.levels, [["state", "county"]]); assert.equal(about.found.visits!.missing, 1);
  assert.match(await run(script("for (const [name, { type }]")), /^points missing: 1$/m);
  const check = script("chromium.launch").replace('path: "dashboard.png", ', "");
  const said = await run(check, await served(pages[0]!), "region", "North"); assert.match(said, /Calls by region/);
  // The numbers worked out the other way are the ones on the page, for everything and for one region.
  const calls = join(folder, "calls.csv"); await writeFile(calls, /const text = `([^`]+)`/.exec(pages[0]!)![1]!);
  const [all, north] = [...(await run(script("numbers.mjs"), calls)).matchAll(/([\d.]+%) answered/g)].map(([, share]) => share!), [before, after] = said.split("With only North:");
  assert.notEqual(all, north); assert.ok(before!.includes(all!), all); assert.ok(after!.includes(north!), north); assert.match(said, /No problems found\.$/m);
  // A mistake comes back in words that say what to write.
  const wrong = await served(pages[0]!.replace('kind: "gauge"', 'kind: "donut"'));
  const why = await run(check.replace("15_000", "1000"), wrong).then(() => "", ({ stdout }: { stdout: string }) => stdout); assert.match(why, /donut/); assert.match(why, /didn't draw/);
});
