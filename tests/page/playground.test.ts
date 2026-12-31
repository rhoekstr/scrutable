// The playground: every sample works, and the page around the charts holds up too.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SAMPLES } from "../../playground/samples.ts";
import { axe, failed, said, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

for (const colorScheme of ["light", "dark"] as const) test(`every sample passes both checkers, on a phone and a computer, ${colorScheme}`, async () => {
  const { page, complaints } = await browser.open("/playground/", { colorScheme });
  for (const width of [1200, 320]) for (const name of ["City jobs", "Staff survey", "Permits", "Library visits", "Trail repairs", "Tree planting", "Community gardens", "Bus service"]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole("radio", { name }).check();
    await page.getByRole("radio", { name }).evaluate(async () => { await new Promise(done => setTimeout(done, 300)); });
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

test("anyone can add a chart, check it all and start over, by keyboard", async () => {
  const { page, complaints } = await browser.open("/playground/");
  // A sample with one column to split by can't have a Sankey chart.
  const flow = page.locator("#kind [value=sankey]"), samples = page.locator("#samples input");
  assert.equal(await flow.isDisabled(), false);
  await page.locator("#kind").selectOption("sankey");
  await samples.last().check();
  assert.deepEqual([await flow.isDisabled(), await page.locator("#kind").inputValue(), await page.locator("#next").isVisible()], [true, "bars", false]);
  await samples.first().check();
  await page.locator("#kind").selectOption("trend");
  await page.locator("#value").selectOption({ label: "Average pay" });
  await page.locator("#by").selectOption({ label: "Area" });
  await page.getByRole("button", { name: "Add it" }).focus();
  await page.keyboard.press("Enter");
  await page.locator("#charts h3", { hasText: "Average pay over time by area" }).waitFor();
  assert.match((await page.locator("#code").textContent())!, /\{ kind: "trend", title: "Average pay over time by area", value: "averagePay", by: "area" \}/);
  await page.getByRole("button", { name: "Check 508", exact: true }).focus();
  await page.keyboard.press("Enter");
  const report = page.locator('#charts [aria-label="508 check of every chart"]');
  assert.match(await report.locator("p").first().innerText(), /^508 check: 1 not known, 2 included, \d+ passed\.$/);
  await page.locator("#kind").selectOption("overlap");
  await page.getByRole("button", { name: "Add it" }).click();
  await page.waitForFunction(() => /needs by: "...", a groups column/.test(document.querySelector("#said")!.textContent!));
  assert.equal(await page.locator("#charts .view").count(), 21, "a chart that's refused leaves the others alone");
  await page.locator("#by").selectOption({ label: "Courses" });
  await page.locator("#value").selectOption({ label: "Employees" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts .overlap").nth(1).waitFor();
  await page.getByRole("button", { name: "Start over" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 20);
  // Only numbers in the same unit can share a scale.
  await page.locator("#value").selectOption({ label: "Total pay" });
  await page.locator("#kind").selectOption("names"); await page.locator("#by").selectOption({ label: "Area" }); await page.locator("#then").selectOption({ label: "Department" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts h3", { hasText: "by area and department" }).waitFor();
  await page.getByRole("button", { name: "Start over" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 20);
  await page.locator("#kind").selectOption("lines");
  assert.deepEqual([await page.locator("#split").isVisible(), await page.locator("#along option:not([disabled])").allTextContents()], [false, ["Pay budget", "Average pay"]]);
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts h3", { hasText: "Total pay and pay budget on one scale" }).waitFor();
  await page.locator("#kind").selectOption("dual");
  await page.locator("#along").selectOption({ label: "Employees" });
  await page.locator("#zero").selectOption({ label: "Leave it out" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts h3", { hasText: "Total pay and employees" }).waitFor();
  assert.match((await page.locator("#code").textContent())!, /title: "Total pay and employees", values: \["pay","employees"\], zero: false/);
  await page.locator("#kind").selectOption("gauge"); assert.equal(await page.locator("#zero").isVisible(), false); await page.locator("#kind").selectOption("dual");
  for (let i = 0; i < 10; i++) { await page.getByRole("button", { name: "Add it" }).click(); await page.waitForTimeout(100); }
  assert.match((await page.locator("#said").textContent())!, /24 charts, which is plenty/);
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
  await page.evaluate(() => {
    const pick = (id: string, value: string) => { const e = document.getElementById(id) as HTMLSelectElement; e.value = value; e.dispatchEvent(new Event("change")); };
    const add = () => (document.querySelector("#add [type=submit]") as HTMLElement).click();
    [...document.querySelectorAll<HTMLElement>("#samples label")].find(l => l.textContent!.includes("Trail repairs"))!.click();
    pick("kind", "bars"); add();
    pick("kind", "overlap"); pick("by", "trail"); add(); // Refused at once, before the others are drawn.
  });
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 5);
  assert.match((await page.locator("#said").textContent())!, /a groups column/);
  const code = (await page.locator("#code").textContent())!;
  assert.match(code, /title: "Trail repairs"/);
  assert.equal(code.match(/\{ kind: /g)!.length, 5);
  assert.doesNotMatch(code, /employees/);
  await page.locator("#kind").selectOption("number");
  await page.getByRole("button", { name: "Add it" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 6);
  await page.close();
});

test("a refused chart, or another sample, doesn't lose its turn while the counties load", async () => {
  // The file can come at any moment, so this tries a few.
  for (const wait of [0, 0, 0, 0, 20, 300]) {
  const { page, complaints } = await browser.open("/playground/"), count = (many: number) => page.waitForFunction(many => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === many, many);
  await page.route("**/us-counties.js", async route => { await new Promise(done => setTimeout(done, wait)); await route.continue(); });
  await page.evaluate(() => {
    const pick = (id: string, value: string) => { const e = document.getElementById(id) as HTMLSelectElement; e.value = value; e.dispatchEvent(new Event("change")); }, add = () => (document.querySelector("#add [type=submit]") as HTMLElement).click();
    [...document.querySelectorAll<HTMLElement>("#samples label")].find(l => l.textContent!.includes("Community gardens"))!.click();
    pick("kind", "bars"); add();
    pick("kind", "overlap"); add();
  });
  await count(4);
  assert.equal(await page.locator("#kind [value=density]").isDisabled(), true, "this sample has only one number");
  assert.match((await page.locator("#code").textContent())!, /levels: \[usStates, usCounties\]/);
  assert.match((await page.locator("#said").textContent())!, /a groups column/);
  assert.deepEqual(complaints, []);
  await page.close();
  }
  const { page: other, complaints } = await browser.open("/playground/");
  await other.route("**/us-counties.js", async route => { await new Promise(done => setTimeout(done, 300)); await route.continue(); });
  await other.getByRole("radio", { name: "Community gardens" }).check(); await other.getByRole("radio", { name: "Trail repairs" }).check();
  await other.waitForResponse(/us-counties/); await other.waitForTimeout(300);
  assert.match((await other.locator("#code").textContent())!, /title: "Trail repairs"/); assert.equal(await other.locator("#charts h2").first().textContent(), "Trail repairs");
  assert.deepEqual(complaints, []);
  await other.close();
  // After a download that failed, choosing the sample again tries again.
  const { page: again } = await browser.open("/playground/");
  await again.route("**/us-counties.js", route => route.abort()); await again.getByRole("radio", { name: "Community gardens" }).check(); await again.waitForFunction(() => /couldn't be drawn/.test(document.getElementById("said")!.textContent!));
  await again.unroute("**/us-counties.js"); await again.getByRole("radio", { name: "Trail repairs" }).check(); await again.getByRole("radio", { name: "Community gardens" }).check();
  await again.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=map] .trail"));
  await again.close();
});

test("the live page protects itself, because its host sends no security rules", async t => {
  const bare = await start("");
  t.after(() => bare.stop()); // Even when the test fails, or the browser would keep the run from ending.
  const { page } = await bare.open("/playground/");
  assert.match(await page.evaluate(() => { try { document.createElement("p").innerHTML = "<b>x</b>"; return "allowed"; } catch (e) { return String(e); } }), /TypeError/);
  assert.equal(await page.evaluate(() => fetch("https://example.invalid/").then(() => "sent", () => "blocked")), "blocked");
});

test("a worker that breaks the security rules is noticed", async t => {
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
  const shown = await page.locator("#ideas li").allTextContents(), quiet = [...html.match(/<ul id="ideas">[^]*?<\/ul>/)![0].matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]);
  assert.deepEqual(quiet, shown, "the HTML has the first sample's ideas");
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

test("the long parts start closed, so the charts are near the top, and open by keyboard", async () => {
  const { page } = await browser.open("/playground/", { viewport: { width: 1280, height: 900 } }), all = page.locator("details");
  assert.deepEqual(await all.locator("h2").allTextContents(), ["Things to try", "What the app writes", "What's new"]);
  assert.ok((await page.locator("#charts").boundingBox())!.y < 560, "the charts start on the first screen");
  for (const [i, inside] of ["#ideas", "#code", "time"].entries()) {
    const one = all.nth(i), words = one.locator(inside).first();
    assert.equal(await words.isVisible(), false);
    await one.locator("summary").focus(); await page.keyboard.press("Enter"); assert.equal(await words.isVisible(), true);
  }
  assert.deepEqual(await axe(page, "body"), [], "open");
  await page.close();
});

test("a palette brings its own accent, and shows in the settings", async () => {
  const { page, complaints } = await browser.open("/playground/");
  const accent = () => page.locator("#accent").inputValue(), bar = () => page.locator("#charts .fill").first().evaluate(f => getComputedStyle(f).backgroundColor);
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

test("the header leads back to awrylabs.com", async () => {
  for (const width of [1280, 320]) {
    const { page } = await browser.open("/playground/", { viewport: { width, height: 800 } });
    const home = page.locator("header").getByRole("link", { name: "by awryLabs", exact: true });
    assert.equal(await home.getAttribute("href"), "https://awrylabs.com/");
    const box = (await home.boundingBox())!;
    assert.ok(box.height >= 24 && box.x >= 0 && box.x + box.width <= width);
    await page.keyboard.press("Tab"); // The skip link comes first.
    await page.keyboard.press("Tab");
    assert.ok(await home.evaluate(a => a === document.activeElement));
    await page.close();
  }
});

test("anyone can add tiles, for the states and for names that aren't on a map", async () => {
  const { page, complaints } = await browser.open("/playground/");
  const add = async (kind: string, by: string) => { await page.locator("#kind").selectOption(kind); await page.locator("#value").selectOption({ label: "Employees" }); await page.locator("#by").selectOption({ label: by }); await page.getByRole("button", { name: "Add it" }).click(); };
  await add("squares", "Department"); await view(page, "Employees, a tile for each department").waitFor();
  await add("hexagons", "Home state"); await view(page, "Employees, a tile for each home state").waitFor();
  assert.ok(await view(page, "Employees, a tile for each department").locator(".place").count() > 3);
  assert.match(await page.locator("#code").textContent() ?? "", /tiles: "hexagons"/); assert.match(await page.locator("#code").textContent() ?? "", /places: usStates/);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});
