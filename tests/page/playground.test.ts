// The playground: every sample works, and the page around the charts holds up too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { SAMPLES, TABS } from "../../playground/samples.ts";
import { axe, BROWSER, failed, openLook, pick, said, start, startOnce, TAB, view } from "./open.ts";

const browser = startOnce();
/** Wait for the charts with this title, for this many charts, or for a message that starts this way. */
const titled = (page: Page, title: string) => page.waitForFunction(title => document.querySelector("#charts")!.shadowRoot!.querySelector(".title")!.textContent === title, title);
const counted = (page: Page, many: number) => page.waitForFunction(many => document.querySelector("#charts")!.shadowRoot?.querySelectorAll(".view").length === many, many);
const says = (page: Page, start: string, id = "said") => page.waitForFunction(([id, start]) => document.getElementById(id!)!.textContent!.startsWith(start!), [id, start]);
const tabsOf = (page: Page) => page.getByRole("navigation", { name: "Playground" }).getByRole("link");
/** Picks a sample and adds charts, before any of them can be drawn. */
const addAtOnce = (page: Page, sample: string, ...charts: { kind: string; by?: string }[]) => page.evaluate(({ sample, charts }) => {
  document.querySelector<HTMLElement>(`input[value="${sample}"]`)!.click();
  for (const chart of charts) {
    for (const [id, value] of Object.entries(chart)) { const menu = document.getElementById(id) as HTMLSelectElement; menu.value = value; menu.dispatchEvent(new Event("change")); }
    document.querySelector<HTMLElement>("#add [type=submit]")!.click();
  }
}, { sample, charts });

for (const colorScheme of ["light", "dark"] as const) test(`every sample passes both checkers, on a phone and a computer, ${colorScheme}`, async () => {
  const { page, complaints } = await browser.open("/playground/", { colorScheme });
  for (const width of [1200, 320]) for (const { name, title } of SAMPLES) {
    await page.setViewportSize({ width, height: 900 });
    await pick(page, name);
    await titled(page, title);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.board.background), true, "the worker runs");
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], `${name}, ${width}`);
    assert.deepEqual(await axe(page, "body"), [], `${name}, ${width}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits ${width}`);
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("light, dark and accent change at once, and keep the filters", async () => {
  const { page } = await browser.open("/playground/", { colorScheme: "light" });
  const back = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector("#charts")!.shadowRoot!.querySelector(".board")!).backgroundColor]);
  await page.locator("#charts .bar").first().click();
  await page.locator("#charts [role=status]", { hasText: "Filtered to" }).waitFor();
  const filtered = await said(page);
  await openLook(page);
  await page.getByRole("radio", { name: "Dark" }).check();
  assert.deepEqual(await back(), Array(2).fill("rgb(22, 24, 38)"));
  await page.getByRole("radio", { name: "Same as my device" }).check();
  assert.deepEqual(await back(), Array(2).fill("rgb(236, 238, 244)"));
  await page.emulateMedia({ colorScheme: "dark" });
  // The page and the charts each hear about it in their own time.
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(22, 24, 38)" && getComputedStyle(document.querySelector("#charts")!.shadowRoot!.querySelector(".board")!).backgroundColor === "rgb(22, 24, 38)");
  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "Try one that's too pale" }).click();
  assert.match((await page.locator("#said").textContent())!, /^Scrutable fixed it: #ffe680 became #/);
  assert.equal(await said(page), filtered);
  assert.equal(await page.locator("#charts .bar[aria-pressed=true]").count(), 1);
  await page.close();
});

test("a sample without dates offers only what works without them, and a curve", async () => {
  const { page, complaints } = await browser.open("/playground/"), offered = () => page.locator("#kind option:not([disabled])").evaluateAll(all => all.map(o => (o as HTMLOptionElement).value));
  assert.ok(!(await offered()).includes("curve")); await openLook(page); assert.equal(await page.locator("#step").isVisible(), true);
  await page.getByLabel("Garden beds").check();
  assert.deepEqual(await offered(), ["bars", "upright", "stacked", "standing", "distribution", "density", "curve", "sankey", "names", "hexagons", "circles", "squares", "number", "gauge"]);
  assert.equal(await page.locator("#step").isVisible(), false);
  await page.locator("#kind").selectOption("curve"); await page.locator("#by").selectOption({ label: "Garden" }); await page.getByRole("button", { name: "Add it" }).click();
  await view(page, "Harvest in kilograms by water for each bed, in liters a week").locator(".line-name").nth(2).waitFor();
  assert.deepEqual(await failed(page), []); assert.deepEqual(complaints, []);
  await page.close();
});

test("anyone can add a chart, check it all and start over, by keyboard", async () => {
  const { page, complaints } = await browser.open("/playground/#chart-types");
  // A sample with one column to split by can't have a Sankey chart.
  const flow = page.locator("#kind [value=sankey]"), code = page.locator("#code");
  assert.equal(await flow.isDisabled(), false);
  await page.locator("#kind").selectOption("sankey");
  await pick(page, "Bus service"); await page.waitForFunction(() => document.querySelector("#kind")!.querySelector<HTMLOptionElement>("[value=sankey]")!.disabled);
  assert.deepEqual([await flow.isDisabled(), await page.locator("#kind").inputValue(), await page.locator("#next").isVisible()], [true, "bars", false]);
  await pick(page, "City jobs"); await code.filter({ hasText: "nearly every kind" }).waitFor({ state: "attached" });
  await page.locator("#kind").selectOption("trend");
  await page.locator("#value").selectOption({ label: "Average pay" });
  await page.locator("#by").selectOption({ label: "Area" });
  await page.getByRole("button", { name: "Add it" }).focus();
  await page.keyboard.press("Enter");
  await page.locator("#charts .name", { hasText: "Average pay over time by area" }).waitFor();
  assert.match((await page.locator("#code").textContent())!, /\{ kind: "trend", title: "Average pay over time by area", value: "averagePay", by: "area" \}/);
  await page.getByRole("button", { name: "Check 508", exact: true }).focus();
  await page.keyboard.press("Enter");
  const report = page.locator('#charts [aria-label="508 check of every chart"]');
  assert.match(await report.locator("p").first().innerText(), /^508 check: 1 not known, 2 included, \d+ passed\.$/);
  await page.locator("#kind").selectOption("overlap");
  assert.deepEqual(await page.locator("#by option:not([hidden])").allTextContents(), ["Courses"], "only what can overlap");
  await page.locator("#value").selectOption({ label: "Employees" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts .overlap").nth(1).waitFor();
  await page.getByRole("button", { name: "Start over" }).click();
  await counted(page, 28);
  // Only numbers in the same unit can share a scale.
  await page.locator("#value").selectOption({ label: "Total pay" });
  await page.locator("#kind").selectOption("names"); await page.locator("#by").selectOption({ label: "Area" }); await page.locator("#then").selectOption({ label: "Department" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts .name", { hasText: "by area and department" }).waitFor();
  await page.getByRole("button", { name: "Start over" }).click();
  await counted(page, 28);
  await page.locator("#kind").selectOption("lines");
  assert.deepEqual([await page.locator("#split").isVisible(), await page.locator("#along option:not([disabled])").allTextContents()], [false, ["Pay budget", "Average pay"]]);
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts .name", { hasText: "Total pay and pay budget on one scale" }).waitFor();
  await page.locator("#kind").selectOption("dual");
  await page.locator("#along").selectOption({ label: "Employees" });
  await page.locator("#zero").selectOption({ label: "Leave it out" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts .name", { hasText: "Total pay and employees" }).waitFor();
  assert.match((await page.locator("#code").textContent())!, /title: "Total pay and employees", values: \["pay","employees"\], zero: false/);
  await page.locator("#kind").selectOption("gauge"); assert.equal(await page.locator("#zero").isVisible(), false); await page.locator("#kind").selectOption("dual");
  for (let i = 0; i < 10; i++) { await page.getByRole("button", { name: "Add it" }).click(); await page.waitForTimeout(100); }
  assert.match((await page.locator("#told").textContent())!, /28 charts, which is plenty/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("without its script, the page says why there are no charts", async () => {
  const { page } = await browser.open("/playground/");
  const note = page.getByText("The charts go here, and they need JavaScript.");
  assert.equal(await note.isVisible(), false, "the charts take its place");
  await page.route("**/playground.js", route => route.abort());
  await page.reload();
  await note.waitFor();
  assert.equal(await note.isVisible(), true);
  await page.close();
});

test("a chart that's refused while another is on its way changes nothing", async () => {
  const { page } = await browser.open("/playground/");
  await addAtOnce(page, "Trail repairs", { kind: "bars" }, { kind: "overlap", by: "trail" }); // The second is refused at once, before the others are drawn.
  await titled(page, "Trail repairs"); await counted(page, 5);
  assert.match((await page.locator("#told").textContent())!, /a groups column/);
  const code = (await page.locator("#code").textContent())!;
  assert.match(code, /title: "Trail repairs"/);
  assert.equal(code.match(/\{ kind: /g)!.length, 5);
  assert.doesNotMatch(code, /employees/);
  await page.locator("#kind").selectOption("number");
  await page.getByRole("button", { name: "Add it" }).click();
  await counted(page, 6);
  await page.close();
});

test("a refused chart, or another sample, doesn't lose its turn while the counties load", async () => {
  // The file can come at any moment, so this tries a few.
  for (const wait of [0, 0, 0, 0, 20, 300]) {
  const { page, complaints } = await browser.open("/playground/");
  await page.route("**/us-counties.js", async route => { await new Promise(done => setTimeout(done, wait)); await route.continue(); });
  await page.getByRole("link", { name: "Maps" }).click(); await page.locator("#maps").waitFor(); // Its first sample needs the counties too.
  await addAtOnce(page, "Community gardens", { kind: "bars" }, { kind: "overlap" });
  await counted(page, 12);
  assert.match((await page.locator("#code").textContent())!, /layers: \[\{ places: usStates \}, \{ places: usCounties, tiles: "hexagons" \}, \{ dots: true \}\]/);
  assert.match((await page.locator("#told").textContent())!, /a groups column/);
  assert.deepEqual(complaints, []);
  await page.close();
  }
  const { page: other, complaints } = await browser.open("/playground/");
  // The counties come only after both picks, however long those take.
  let letGo!: () => void; const both = new Promise<void>(done => { letGo = done; }), counties = other.waitForResponse(/us-counties/);
  await other.route("**/us-counties.js", async route => { await both; await route.continue(); });
  await pick(other, "Community gardens"); await pick(other, "Tree planting"); letGo();
  await counties; await other.waitForTimeout(300);
  assert.match((await other.locator("#code").textContent())!, /title: "Trees planted by state"/); assert.equal(await other.locator("#charts h2").first().textContent(), "Trees planted by state");
  assert.deepEqual(complaints, []);
  await other.close();
});

test("the live page protects itself, because its host sends no security rules", async t => {
  const bare = await start("");
  t.after(() => bare.stop()); // Even when the test fails, or the browser would keep the run from ending.
  const { page } = await bare.open("/playground/");
  assert.match(await page.evaluate(() => { try { document.createElement("p").innerHTML = "<b>x</b>"; return "allowed"; } catch (e) { return String(e); } }), /TypeError/);
  assert.equal(await page.evaluate(() => fetch("https://example.invalid/").then(() => "sent", () => "blocked")), "blocked");
});

test("a worker that breaks the security rules is noticed", { skip: BROWSER === "webkit" && "WebKit doesn't report what a worker does" }, async t => {
  const strict = await start();
  t.after(() => strict.stop());
  const { page } = await strict.open("/playground/");
  await page.workers()[0]!.evaluate(() => fetch("https://example.invalid/").catch(() => {}));
  for (let i = 0; i < 40 && !strict.reports.length; i++) await page.waitForTimeout(50);
  assert.match(strict.reports.splice(0).join(), /example\.invalid/);
});

test("the page makes sense to readers that don't run scripts, and its shared picture and icon load", async t => {
  const html = await readFile("playground/index.html", "utf8"), bare = await start("");
  t.after(() => bare.stop());
  const { page, complaints } = await bare.open("/playground/");
  const listed = (list: string) => [...list.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]);
  assert.deepEqual(listed(html.match(/<ol id="steps">[^]*?<\/ol>/)![0]), await page.locator("#steps li").allTextContents(), "the HTML has the first sample's steps");
  assert.deepEqual(listed(html.match(/<ul id="ideas">[^]*?<\/ul>/)![0]), await page.locator("#ideas li").allTextContents(), "and the rest");
  for (const { name } of SAMPLES) assert.ok(html.toLowerCase().includes(name.toLowerCase()), `the HTML names ${name}`);
  const { version } = JSON.parse(await readFile("package.json", "utf8")) as { version: string };
  assert.ok(html.includes(`This is version ${version}.`), "awrylabs.com reads the version from these words");
  assert.ok((await readFile("README.md", "utf8")).includes(`Version ${version}.`) && (await readFile("CHANGELOG.md", "utf8")).includes(`## ${version},`));
  assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)![1]!)["@type"], "WebApplication");
  const size = (file: string) => page.evaluate(file => new Promise<string>(done => { const i = new Image(); i.onload = () => done(`${i.naturalWidth} by ${i.naturalHeight}`); i.onerror = () => done("blocked"); i.src = file; }), file);
  assert.equal(await size("share.png"), "1200 by 630");
  assert.equal(await size("icon.svg"), "48 by 48");
  assert.deepEqual(complaints, []);
});

test("the first steps show, the long parts start closed, and the charts are on the first screen", async () => {
  const { page } = await browser.open("/playground/", { viewport: { width: 1280, height: 900 } }), all = page.locator("details");
  assert.equal(await page.locator("#steps li").first().isVisible(), true);
  assert.deepEqual(await all.locator("summary").allTextContents(), ["More to try", "Change how it looks", "What the app writes"]);
  assert.ok((await page.locator("#charts").boundingBox())!.y < 560, "the charts start on the first screen");
  for (const [i, inside] of ["#ideas", "#palette", "#code"].entries()) {
    const one = all.nth(i), words = one.locator(inside).first();
    assert.equal(await words.isVisible(), false);
    await one.locator("summary").focus(); await page.keyboard.press("Enter"); assert.equal(await words.isVisible(), true);
  }
  assert.deepEqual(await axe(page, "body"), [], "open");
  await page.close();
});

test("every part has a few steps to start with, and its own address, and old addresses still work", async () => {
  const { page } = await browser.open("/playground/");
  for (const [part, samples] of Object.entries(TABS)) for (const { name, title } of samples) {
    await pick(page, name); await titled(page, title);
    const { steps } = samples.find(s => s.name === name)!, listed = await page.locator("#steps li").allTextContents();
    assert.deepEqual(listed, steps, name); assert.ok(listed.length >= 3 && listed.length <= 4, name);
    assert.equal(await page.getByRole("radio", { name, exact: true }).isVisible(), samples.length > 1, "one choice isn't a choice");
    assert.match((await page.locator("#code").textContent())!, /\n  table: [a-zA-Z]+, \/\//, "what the app writes is code that works");
    assert.equal(new URL(page.url()).hash || "#start", `#${part}`);
  }
  for (const [old, now] of [["general", "Start"], ["geographies", "Maps"], ["technical", "Add it to a page"]] as const) {
    await page.evaluate(old => { location.hash = old; }, old);
    await page.locator(".tabs [aria-current=page]", { hasText: now }).waitFor();
  }
  await page.close();
});

/** How each chart in the table of questions is set up. */
const CHARTS: Record<string, (view: Record<string, unknown>) => boolean> = {
  "Card": v => v.kind === "number", "Pill": v => v.kind === "pill", "Gauge": v => v.kind === "gauge", "Level": v => v.kind === "level", "Horizontal Bar": v => v.kind === "bars" && !v.upright, "Vertical Bar": v => v.kind === "bars" && !!v.upright, "Stacked Bar": v => v.kind === "stacked",
  "Trend": v => v.kind === "trend", "Multi-Line": v => v.kind === "lines", "Dual Axis": v => v.kind === "dual", "Before/After": v => v.kind === "change", "Distribution": v => v.kind === "distribution", "Density": v => v.kind === "density", "Curve": v => v.kind === "curve", "Overlap": v => v.kind === "overlap", "Sankey": v => v.kind === "sankey",
  "Survey": v => v.kind === "survey", "Process Map": v => v.kind === "process", "Heat Table": v => v.kind === "heat" && !!v.across, "Heat Timeline": v => v.kind === "heat" && !v.across, "Filled Map": v => v.kind === "map" && !v.at && !v.tiles, "Tile Map": v => v.kind === "map" && !!v.tiles, "Point Map": v => v.kind === "map" && !!v.at, "Map Stack": v => !!v.layers, "Flow Map": v => v.kind === "map" && !!v.to,
  "Chart Table": v => v.kind === "table", "Small Multiples": v => v.kind === "multiples", "Expanding Card": v => v.kind === "expand",
};
/** A chart, and the ones inside it. */
const within = (view: object): Record<string, unknown>[] => [view as Record<string, unknown>, ...["views", "columns"].flatMap(key => ((view as Record<string, object[]>)[key] ?? []).flatMap(within))];

test("the table of questions has every chart, each one is where it says, and its links lead to the top of that part", async () => {
  const { page } = await browser.open("/playground/#chart-types", { viewport: { width: 1280, height: 800 } }), rows = page.locator("#which tbody tr");
  assert.equal(await page.locator("#own-map").isVisible(), false);
  const listed = await rows.evaluateAll(all => all.map(row => ({ charts: row.children[1]!.textContent!, part: row.querySelector("a")?.hash.slice(1) ?? "chart-types", pick: row.querySelector("a")?.dataset.pick })));
  const found = listed.flatMap(({ charts, ...where }) => charts.split(/, or |, /).map(words => ({ name: words.replace(" for each date", ""), ...where })));
  assert.deepEqual(found.map(f => f.name).sort(), Object.keys(CHARTS).sort());
  for (const { name, part, pick } of found) assert.ok([TABS[part as keyof typeof TABS].find(s => !pick || s.name === pick)!].some(({ views }) => views.some(view => within(view).some(CHARTS[name]!))), `${name} isn't in ${part}`);
  await rows.getByRole("link", { name: "Maps, Moving house" }).click(); await page.locator("#own-map").waitFor();
  await titled(page, TABS.maps.find(s => s.name === "Moving house")!.title);
  assert.equal(await page.getByRole("radio", { name: "Moving house" }).isChecked(), true);
  assert.equal(await page.evaluate(() => document.activeElement!.id), "about-maps");
  const { y } = (await page.locator("#about-maps").boundingBox())!; assert.ok(y >= 0 && y < 800, `its heading is at ${y}`);
  assert.equal(await page.locator("#which").isVisible(), false);
  await page.goBack(); await page.locator("#which").waitFor();
  await page.close();
});

test("only the part in the address shows while the script loads", async () => {
  const { page } = await browser.open("/playground/"), parts = ["start", "maps", "surveys", "chart-types", "508", "add-it", "trying", "data", "which", "own-map", "checks", "facts"];
  const showing = (on: typeof page) => on.evaluate(parts => parts.filter(id => document.getElementById(id)!.checkVisibility()), parts);
  await page.route("**/playground.js", route => route.abort());
  for (const [hash, ...own] of [["", "start", "trying", "data"], ["#start", "start", "trying", "data"], ["#maps", "maps", "trying", "data"], ["#508", "508", "checks"], ["#add-it", "add-it", "facts"]] as const) {
    await page.goto(new URL("/?" + hash.slice(1), page.url()).href); await page.goto(new URL("/playground/" + hash, page.url()).href);
    assert.deepEqual(await showing(page), own, hash);
  }
  await page.close();
});

test("the code on the page works, and the first dashboard is the README's", async () => {
  const { page } = await browser.open("/playground/#add-it");
  const first = (await page.getByRole("region", { name: "A first dashboard" }).textContent())!;
  for (const file of ["README.md", "npm/README.md"]) assert.ok((await readFile(file, "utf8")).includes(first), `${file} has another one`);
  await page.evaluate(() => { location.hash = "maps"; }); await page.locator("#own-map").waitFor();
  const maps = await page.locator("#own-map li pre").allTextContents(); assert.equal(maps.length, 3);
  const extra = await page.locator("#own-map p code").allTextContents(), tiled = extra.find(c => c.startsWith("{ places"))!;
  const all = [...maps, ...[maps[0]!, maps[2]!].map(c => c.replace(/ }$/, `, ${extra.find(c => c.startsWith("tiles"))} }`)), maps[1]!.replace("{ places: usCounties }", tiled)];
  const { page: other } = await browser.open("/try");
  const failed = await other.evaluate(`(async () => {
    const { dashboard, table, usStates } = window.scrutable, { usCounties } = await import("/us-counties.js"), failed = [];
    const where = { type: "number", format: ".2f", across: "none" }, count = label => ({ type: "number", label, format: ",.0f" }), name = label => ({ type: "category", label });
    const data = table({ source: "Made up", asOf: "2026-12-31", columns: { state: name("State"), from: name("From"), to: name("To"), clinic: name("Clinic"), lat: { ...where, label: "Latitude" }, lon: { ...where, label: "Longitude" }, visits: count("Visits"), people: count("People") } },
      { state: ["Ohio", "Texas"], from: ["Ohio", "Texas"], to: ["Texas", "Ohio"], clinic: ["North", "South"], lat: [40, 31], lon: [-83, -97], visits: [50, 70], people: [30, 20] });
    for (const view of [${all.join(",\n")}]) try { const at = document.createElement("div"); document.body.append(at); (await dashboard(at, { title: "Maps", table: data, views: [view] })).remove(); } catch (error) { failed.push(view.title + ": " + error.message); }
    return failed;
  })()`);
  assert.deepEqual(failed, []);
  await other.close(); await page.close();
});

test("adding a chart keeps the page where it is, and says so beside the button", async () => {
  const { page } = await browser.open("/playground/#chart-types", { viewport: { width: 1280, height: 800 } }), add = page.getByRole("button", { name: "Add it" });
  await page.locator("#kind").selectOption("number"); await add.scrollIntoViewIfNeeded();
  const before = (await add.boundingBox())!.y; await add.click(); await says(page, "Added", "told");
  const now = (await add.boundingBox())!.y; assert.ok(now >= 0 && now < 1400, `the button went from ${before} to ${now}`);
  assert.equal(await page.locator("#said").textContent(), "");
  await page.getByRole("button", { name: "Start over" }).click(); await says(page, "The sample is back", "told");
  await page.getByRole("link", { name: "508" }).click(); assert.equal(await page.locator("#told").textContent(), "");
  await page.close();
});

test("a map that's waiting for the counties says so, and a part without charts stops the ones that play", async () => {
  const { page } = await browser.open("/playground/", { reducedMotion: "no-preference" });
  let go = () => {}; const held = new Promise<void>(done => { go = done; });
  await page.route("**/us-counties.js", async route => { await held; await route.continue(); });
  await page.getByRole("link", { name: "Maps" }).click(); await says(page, "Loading the counties");
  assert.equal(await page.locator("#charts").evaluate(c => c.className), "waiting");
  go(); await says(page, "Showing Home internet."); assert.equal(await page.locator("#charts").evaluate(c => c.className), "");
  await page.getByRole("link", { name: "Over time" }).click(); await says(page, "Showing Five years");
  await page.getByRole("button", { name: /^Play/ }).first().click(); await page.getByRole("button", { name: /^Pause/ }).first().waitFor();
  await page.getByRole("link", { name: "508" }).click(); await page.locator("#checks").waitFor();
  assert.equal(await page.locator("#charts [title=Pause]").count(), 0);
  await page.close();
});

test("an address that goes straight to a part starts at the top, with the tabs", async () => {
  for (const hash of ["#maps", "#over-time", "#add-it"]) {
    const { page } = await browser.open(`/playground/${hash}`, { viewport: { width: 800, height: 800 } });
    assert.equal(await page.evaluate(() => scrollY), 0, hash); await page.close();
  }
});

test("the setting for dates stays away from data without them", async () => {
  const { page } = await browser.open("/playground/");
  await openLook(page); await pick(page, "Garden beds");
  await page.evaluate(() => { location.hash = "508"; }); await page.locator("#checks").waitFor();
  assert.equal(await page.locator("#step").isVisible(), false);
  await page.evaluate(() => { location.hash = "start"; }); await page.locator("#start").waitFor();
  assert.equal(await page.locator("#step").isVisible(), false);
  await page.close();
});

test("a palette brings its own accent, and shows in the settings", async () => {
  const { page, complaints } = await browser.open("/playground/");
  const accent = () => page.locator("#accent").inputValue(), bar = () => page.locator("#charts .fill").first().evaluate(f => getComputedStyle(f).backgroundColor);
  await openLook(page);
  await page.getByLabel("Palette").selectOption("landscape");
  assert.equal(await accent(), "#0f6e56");
  assert.equal(await bar(), "rgb(15, 110, 86)");
  assert.match((await page.locator("#code").textContent())!, /palette: "landscape"/);
  await page.getByLabel("Palette").selectOption("violet");
  assert.equal(await accent(), "#4b3fa6");
  assert.equal(await page.evaluate(() => window.board.check().filter(r => r.result === "failed").length), 0);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("each date can be a quarter or a year, and the next sample keeps the choice when it can", async () => {
  const { page, complaints } = await browser.open("/playground/"), each = page.getByLabel("Each date is a"), dates = () => page.locator("#charts .opener").first().innerText();
  await openLook(page);
  assert.deepEqual(await each.locator("option").allInnerTexts(), ["Month", "Quarter", "Year"]);
  await each.selectOption("quarter"); await page.locator("#said", { hasText: "Each date is a quarter now." }).waitFor();
  assert.equal(await dates(), "Q1 2022 to Q4 2026"); assert.match((await page.locator("#code").textContent())!, /each: "quarter",/);
  await pick(page, "Library visits"); await page.locator("#said", { hasText: "Showing Library visits." }).waitFor();
  assert.equal(await dates(), "Q1 2023 to Q4 2026");
  await pick(page, "Staff survey"); await page.locator("#said", { hasText: "Showing Staff survey." }).waitFor();
  assert.ok(await each.isDisabled(), "a table of years can't be split"); assert.doesNotMatch((await page.locator("#code").textContent())!, /each: "/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the header leads back to awrylabs.com", async () => {
  for (const width of [1280, 320]) {
    const { page } = await browser.open("/playground/", { viewport: { width, height: 800 } });
    const home = page.locator("header").getByRole("link", { name: "by awryLabs", exact: true });
    assert.equal(await home.getAttribute("href"), "https://awrylabs.com/");
    const box = (await home.boundingBox())!;
    assert.ok(box.height >= 24 && box.x >= 0 && box.x + box.width <= width);
    await page.keyboard.press(TAB); // The skip link comes first.
    await page.keyboard.press(TAB);
    assert.ok(await home.evaluate(a => a === document.activeElement));
    await page.close();
  }
});

test("anyone can add tiles, for the states and for names that aren't on a map", async () => {
  const { page, complaints } = await browser.open("/playground/#chart-types");
  const add = async (kind: string, by: string) => { await page.locator("#kind").selectOption(kind); await page.locator("#value").selectOption({ label: "Employees" }); await page.locator("#by").selectOption({ label: by }); await page.getByRole("button", { name: "Add it" }).click(); };
  await add("squares", "Department"); await view(page, "Employees, a tile for each department").waitFor();
  await add("hexagons", "Home state"); await view(page, "Employees, a tile for each home state").waitFor();
  assert.ok(await view(page, "Employees, a tile for each department").locator(".place").count() > 3);
  assert.match(await page.locator("#code").textContent() ?? "", /tiles: "hexagons"/); assert.match(await page.locator("#code").textContent() ?? "", /places: usStates/);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("the tabs work by keyboard, with the Back button and from a link, and keep what was there", async () => {
  const { page, complaints } = await browser.open("/playground/"), tabs = tabsOf(page);
  const current = () => page.locator(".tabs [aria-current=page]").innerText();
  assert.deepEqual(await tabs.allTextContents(), ["Start", "Maps", "Surveys", "Processes", "Over time", "Chart types", "508", "Add it to a page"]);
  assert.equal(await current(), "Start");
  await pick(page, "Bus service"); await titled(page, "How the buses are doing");
  await page.locator("#kind").selectOption("number"); await page.getByRole("button", { name: "Add it" }).click();
  await counted(page, 9);
  await tabs.nth(3).focus(); await page.keyboard.press("Enter"); await titled(page, "How permits move through the office");
  assert.deepEqual([await current(), await page.locator("#said").textContent()], ["Processes", "Showing Permits."]);
  assert.ok(await tabs.nth(3).evaluate(a => a === document.activeElement), "focus stays on the tab");
  await page.goBack(); await titled(page, "How the buses are doing");
  assert.equal(await page.locator("#charts .view").count(), 9, "the chart that was added is still there");
  assert.equal(await page.getByRole("radio", { name: "Bus service" }).isChecked(), true);
  await page.close();
  const { page: linked } = await browser.open("/playground/#508");
  await linked.locator("#checked .view").first().waitFor();
  assert.deepEqual([await linked.locator(".tabs [aria-current=page]").innerText(), await linked.locator("#data").isVisible(), await linked.locator("#charts .view").count()], ["508", false, 0], "only that tab's charts are drawn");
  assert.deepEqual(complaints, []);
  await linked.close();
});

test("an address that isn't a tab's opens the first tab, whatever it says", async () => {
  for (const hash of ["#%", "#%E0%A4%A", "#constructor", '#"],a[href="x']) {
    const { page, complaints } = await browser.open(`/playground/${hash}`);
    assert.equal(await page.locator(".tabs [aria-current=page]").innerText(), "Start", hash);
    assert.deepEqual(complaints, [], hash);
    await page.close();
  }
});

test("the skip link goes to the charts on the tab that's showing", async () => {
  for (const [tab, charts] of [["maps", "charts"], ["508", "checked"], ["add-it", "sizes"]]) {
    const { page } = await browser.open(`/playground/#${tab}`);
    await page.locator(".skip").focus(); await page.keyboard.press("Enter");
    assert.deepEqual([await page.evaluate(() => document.activeElement!.id), new URL(page.url()).hash], [charts, `#${tab}`]);
    await page.evaluate(() => { location.hash = "elsewhere"; }); await page.waitForTimeout(100);
    assert.equal(await page.locator(".tabs [aria-current=page]").getAttribute("href"), `#${tab}`);
    await page.close();
  }
});

test("a tab that's slow to draw says nothing on another tab", async () => {
  const { page } = await browser.open("/playground/"), tab = (name: string) => page.getByRole("link", { name, exact: true }).click();
  await page.route("**/us-counties.js", async route => { await new Promise(done => setTimeout(done, 500)); await route.continue(); });
  await tab("Maps"); await tab("508");
  await titled(page, "Homes with internet, county by county");
  await page.waitForTimeout(100);
  assert.equal(await page.locator("#said").textContent(), "");
  await page.close();
});

for (const width of [1280, 320]) test(`the 508 tab names every rule, and its charts pass, at ${width}`, async () => {
  const { page, complaints } = await browser.open("/playground/#508", { viewport: { width, height: 900 } });
  await page.locator("#checked .view").first().waitFor(); await page.waitForTimeout(300);
  assert.deepEqual(await axe(page, "body"), []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("button", { name: "Check these charts" }).click();
  const report = page.locator('#checked [aria-label="508 check of every chart"]'); await report.waitFor();
  assert.deepEqual(await report.getByText("Fail", { exact: true }).count(), 0);
  // The numbers of the standards in the results are all in the page's own table.
  const checked = await report.getByRole("link").evaluateAll(all => all.map(a => /\d\.\d\.\d+/.exec(a.getAttribute("aria-label")!)![0])), written = new Set((await page.locator("[aria-labelledby=rules] table a").allTextContents()).map(text => text.split(" ")[0]!));
  assert.deepEqual([...new Set(checked)].filter(n => !written.has(n)), []);
  await openLook(page);
  await page.getByRole("button", { name: "Try one that's too pale" }).click();
  assert.match((await page.locator("#said").textContent())!, /^Scrutable fixed it: #ffe680 became #/, "the message is about the charts on this tab");
  await page.getByRole("button", { name: "Check these charts" }).click();
  assert.match(await report.innerText(), /Accent color/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the speed page runs without the settings that memory needs", async () => {
  const { page, complaints } = await browser.open("/speed");
  const [result] = await page.evaluate(() => (window as unknown as { run(tests: unknown[]): Promise<{ used: number; times: unknown[] }[]> }).run([[2000, "spread", "linked"]]));
  assert.equal(result!.times.length, 36);
  assert.ok(Number.isNaN(result!.used), "memory is only measured when it's asked for");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("Add it to a page draws its measurements, and times this device", async () => {
  for (const width of [1280, 320]) {
    const { page, complaints } = await browser.open("/playground/#add-it", { viewport: { width, height: 900 } });
    await page.locator("#speeds .view").nth(4).waitFor(); await page.waitForTimeout(300);
    assert.deepEqual(await axe(page, "body"), []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 1280) {
      // Between a phone and a computer, twice the text puts each bar under its name, with the mark for its target at the very end.
      await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(300); assert.deepEqual(await failed(page), []); await page.setViewportSize({ width, height: 900 });
      await page.getByRole("button", { name: "Time it" }).click();
      await page.waitForFunction(() => /^On this device, a filter took \d+ milliseconds/.test(document.getElementById("timing")!.textContent!));
      assert.equal(await page.locator("#timed .view").count(), 3);
      // A new look reaches every dashboard on the page.
      await openLook(page); await page.getByRole("radio", { name: "Dark" }).check();
      assert.deepEqual(await page.locator("#sizes, #added, #speeds, #timed").evaluateAll(all => all.map(e => getComputedStyle(e.shadowRoot!.querySelector(".board")!).backgroundColor)), Array(4).fill("rgb(22, 24, 38)"));
    }
    assert.deepEqual(complaints, []);
    await page.close();
  }
});

test("going back from a tab with a full-size chart leaves the page usable", async () => {
  const { page, complaints } = await browser.open("/playground/#508"), tabs = tabsOf(page);
  await tabs.nth(3).click(); await counted(page, 14);
  await page.getByRole("button", { name: "Full size: Applications there now", exact: true }).click();
  await page.goBack(); await tabs.nth(0).click();
  assert.equal(await page.locator(".tabs [aria-current=page]").innerText(), "Start");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a tab whose charts couldn't load draws them the next time, and never with another tab's settings", async () => {
  const { page } = await browser.open("/playground/"), tabs = tabsOf(page);
  await page.route("**/us-counties.js", route => route.abort());
  await tabs.nth(1).click(); await says(page, "The charts couldn't be drawn.");
  await tabs.nth(6).click(); await tabs.nth(1).click(); await says(page, "The charts couldn't be drawn.");
  await page.unroute("**/us-counties.js");
  await tabs.nth(0).click(); await says(page, "Showing City departments."); await tabs.nth(1).click(); await says(page, "Showing Home internet.");
  assert.equal(await page.locator("#charts .view").count(), 13);
  await page.close();
});

test("timing stops when its tab is closed, because hidden charts draw nothing", async () => {
  const { page } = await browser.open("/playground/#add-it"), tabs = tabsOf(page);
  await page.locator("#speeds .view").nth(4).waitFor();
  await page.evaluate(() => { document.getElementById("time")!.click(); document.querySelector<HTMLElement>('.tabs a[href="#508"]')!.click(); });
  await says(page, "It stopped", "timing");
  await tabs.nth(7).click(); assert.equal(await page.locator("#timed .view").count(), 0);
  await page.getByRole("button", { name: "Time it" }).click(); await says(page, "On this device", "timing");
  await page.close();
});

test("before and after is offered only where there's a year before", async () => {
  const { page } = await browser.open("/playground/"), isOffered = () => page.locator("#kind option[value=change]").evaluate(option => !(option as HTMLOptionElement).disabled);
  for (const { name, hasPriorYear } of SAMPLES) { await pick(page, name); await page.waitForFunction(name => document.getElementById("said")!.textContent!.includes(name) || name === "City departments", name); assert.equal(await isOffered(), hasPriorYear !== false, name); }
  await page.close();
});

test("a target stays inside its trend when the filters leave nothing", async () => {
  const { page, complaints } = await browser.open("/playground/#maps");
  await page.waitForFunction(() => document.querySelector("#charts")?.shadowRoot?.querySelector("[data-view=map] .trail"));
  await page.evaluate(() => { void window.board.filter("state", ["District of Columbia"]); return window.board.filter("setting", ["Rural"]); });
  assert.deepEqual(await page.locator("#charts .view").evaluateAll(cards => cards.filter(card => { const { top, bottom } = card.getBoundingClientRect(); return [...card.querySelectorAll(".trend svg *")].some(e => { const b = e.getBoundingClientRect(); return b.height > 0 && (b.top < top - 20 || b.bottom > bottom + 20); }); }).map(card => card.querySelector("h2, h3")!.textContent)), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a wide process map keeps its shape as it goes through the dates, even before anything has left a phase", async () => {
  const { page } = await browser.open("/playground/#processes", { reducedMotion: "reduce", viewport: { width: 900, height: 900 } }), map = page.locator("#charts .view").first(), choices = page.locator("#processes .choices input");
  const sizeOf = () => map.evaluate(card => `${card.clientHeight}${card.querySelector(".process.stacked") ? ", in one column" : ""}`);
  for (let s = 0; s < await choices.count(); s++) {
    if (s) { const before = await page.evaluateHandle(() => window.board); await choices.nth(s).check(); await page.waitForFunction(old => window.board !== old, before); }
    await map.locator(".process").waitFor();
    const size = await sizeOf(), said: string[] = [];
    for (let date = 0; date < 6; date++) {
      const before = await map.locator(".player").innerText();
      await map.getByRole("button", { name: /^(Go through the dates|Next)\b/ }).click(); await page.waitForFunction(old => document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".player")!.innerText !== old, before);
      assert.equal(await sizeOf(), size, `${s}, ${await map.locator(".player").innerText()}`); said.push(await map.locator(".process").innerText());
    }
    assert.doesNotMatch(said.join(), /divide/);
  }
  await page.close();
});
