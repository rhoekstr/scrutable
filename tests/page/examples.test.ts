// Every example in the examples folder draws as it is, with nothing in the console, and passes both 508 checks.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { build } from "esbuild";
import playwright, { type Browser } from "playwright";
import { KINDS } from "../../src/draw/kinds.ts";
import { BROWSER, failed } from "./open.ts";

const ROOT = new URL("../../", import.meta.url), FOLDER = fileURLToPath(new URL("examples", ROOT)), files = (await readdir(FOLDER)).filter(f => f !== "tsconfig.json"), shown = files.filter(f => f.endsWith(".ts") && f !== "dashboard-in-react-vue-or-svelte.ts");
let browser: Browser;
before(async () => { browser = await playwright[BROWSER].launch(); });
after(() => browser.close());

/** Builds a page around some code, the way an app would, from Scrutable's source. */
async function open(code: string) {
  const { outputFiles } = await build({ stdin: { contents: code, resolveDir: FOLDER }, tsconfig: `${FOLDER}/tsconfig.json`, bundle: true, write: false, format: "esm", target: "es2023", loader: { ".woff2": "base64" }, define: { SCRUTABLE_BUILD: '"test"' } });
  return serve({ "/": ["text/html", `<!doctype html><html lang="en"><title>Example</title><main><h1>Example</h1><div id="charts"></div></main><script type="module" src="/app.js"></script></html>`], "/app.js": ["text/javascript", outputFiles[0]!.text] });
}
async function serve(all: Record<string, [type: string, text: string]>, asked?: (url: string) => void) {
  const server = createServer(({ url }, response) => { asked?.(url!); const [type, text] = all[url!] ?? ["text/plain", ""]; response.writeHead(all[url!] ? 200 : 204, { "content-type": `${type}; charset=utf-8` }).end(text); });
  await new Promise<void>(done => { server.listen(0, "127.0.0.1", done); });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce" }), complaints: string[] = [];
  page.on("console", m => { if (["error", "warning"].includes(m.type())) complaints.push(m.text()); });
  page.on("pageerror", e => complaints.push(e.message));
  await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
  return { page, complaints, stop: async () => { await page.close(); server.close(); } };
}

for (const file of shown) test(`the example ${file} draws`, async t => {
  const { page, complaints, stop } = await open(`import { show } from "./${file}"; window.done = show(document.getElementById("charts")).then(board => window.board = board);`), views = file === "dashboard-from-json.ts" ? JSON.parse(await readFile(`${FOLDER}/dashboard.json`, "utf8")).views.length : (await readFile(`${FOLDER}/${file}`, "utf8")).match(/^ {4,6}\{ kind: /gm)!.length;
  t.after(stop); // Or a failure would keep the browser open.
  const bad = await page.evaluate(async () => (await (window as never as { done: Promise<typeof window.board> }).done).check().filter(r => r.result === "failed"));
  assert.deepEqual(bad, []); assert.deepEqual(complaints, []);
  assert.equal(await page.locator("#charts .board > .views > .view").count(), views);
  const isBlank = async (where: string) => (await page.locator(where).allInnerTexts()).filter(text => !/\d/.test(text));
  for (const card of await page.locator("#charts .opens").all()) {
    await card.click();
    if (await card.getAttribute("aria-haspopup")) { assert.deepEqual(await isBlank("#charts dialog [data-view]"), []); assert.ok(await page.locator("#charts dialog [data-view]").count()); await page.keyboard.press("Escape"); }
  }
  assert.deepEqual((await page.locator("#charts [data-view]").allInnerTexts()).filter(text => !/\d/.test(text)), [], "every chart shows a number");
  assert.deepEqual(await failed(page), []);
});

test("a page without a build step draws with the one file that has everything", async () => {
  const { page, complaints, stop } = await serve({ "/": ["text/html", await readFile(`${FOLDER}/without-a-build-step.html`, "utf8")], "/scrutable.js": ["text/javascript", await readFile(new URL("dist/scrutable.js", ROOT), "utf8")] });
  await page.locator("#charts .view").nth(1).waitFor();
  assert.equal(await page.locator("#charts .view").count(), 2); assert.deepEqual(complaints, []);
  await stop();
});

test("a county map without a build step draws from the pieces it loads, and nothing else", async () => {
  const from = new URL("dist/modules/", ROOT), names = (await readdir(from, { recursive: true })).filter(f => f.endsWith(".js")), asked: string[] = [];
  const { page, complaints, stop } = await serve({ "/": ["text/html", await readFile(`${FOLDER}/county-map-without-a-build-step.html`, "utf8")], ...Object.fromEntries(await Promise.all(names.map(async name => [`/${name}`, ["text/javascript", await readFile(new URL(name, from), "utf8")]] as const))) }, url => asked.push(url));
  await page.locator("#charts .view").waitFor();
  assert.equal(await page.locator("#charts .view").count(), 1); assert.match((await page.locator("#charts .view").textContent())!, /Highest: Buncombe County, NC, at 5,120/); assert.deepEqual(complaints, []);
  assert.deepEqual(asked.filter(url => url.endsWith(".js") && !url.startsWith("/shared/")).sort(), ["/index.js", "/map.js", "/us-counties.js"]);
  await stop();
});

test("every kind of chart is in an example", async () => {
  const all = (await Promise.all(files.filter(f => f !== "README.md").map(f => readFile(`${FOLDER}/${f}`, "utf8")))).join("\n");
  assert.deepEqual(Object.keys(KINDS).filter(kind => !new RegExp(`"?kind"?: "${kind}"`).test(all)), []);
});

test("the one for components can be removed before and after it draws", async () => {
  const { page, complaints, stop } = await open(`import { mount } from "./dashboard-in-react-vue-or-svelte.ts"; import described from "./dashboard.json"; window.mount = () => mount(document.getElementById("charts"), described);`);
  const count = () => page.locator("#charts .view").count();
  // React draws everything twice while an app is being made, and lets the first one go at once.
  await page.evaluate(() => { const { mount } = window as never as { mount(): () => void }; mount()(); Object.assign(window, { stop: mount() }); });
  await page.locator("#charts .view").nth(2).waitFor(); assert.equal(await count(), 3);
  await page.evaluate(() => { (window as never as { stop(): void }).stop(); }); assert.equal(await count(), 0);
  assert.deepEqual(complaints, []);
  await stop();
});

test("the examples pass the type check, and the guide lists every one", async () => {
  await promisify(execFile)("npx", ["tsc", "-p", "examples"], { cwd: fileURLToPath(ROOT) });
  const guide = await readFile(new URL("examples/README.md", ROOT), "utf8");
  for (const file of files.filter(f => f !== "README.md")) assert.ok(guide.includes(`(${file})`), `examples/README.md leaves out ${file}`);
  for (const [, file] of guide.matchAll(/\]\(([\w-]+\.\w+)\)/g)) assert.ok(files.includes(file!), `examples/README.md lists ${file}, which isn't there`);
  for (const file of files.filter(f => f !== "README.md")) for (const page of ["README.md", "npm/README.md"]) assert.ok((await readFile(new URL(page, ROOT), "utf8")).includes(`examples/${file}`), `${page} leaves out ${file}`);
  assert.ok(files.every(f => [".ts", ".json", ".html", ".md"].includes(extname(f))));
});
