// The playground: every sample works, and the page around the charts holds up too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SAMPLES } from "../../playground/samples.ts";
import { axe, BROWSER, failed, pick, said, start, startOnce, TAB, view } from "./open.ts";

const browser = startOnce();

for (const colorScheme of ["light", "dark"] as const) test(`every sample passes both checkers, on a phone and a computer, ${colorScheme}`, async () => {
  const { page, complaints } = await browser.open("/playground/", { colorScheme });
  for (const width of [1200, 320]) for (const { name, title } of SAMPLES) {
    await page.setViewportSize({ width, height: 900 });
    await pick(page, name);
    await page.waitForFunction(title => document.querySelector("#charts")!.shadowRoot!.querySelector(".title")!.textContent === title, title);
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
  assert.ok(!(await offered()).includes("curve")); assert.equal(await page.locator("#step").isVisible(), true);
  await page.getByLabel("Garden beds").check();
  assert.deepEqual(await offered(), ["bars", "upright", "stacked", "standing", "distribution", "density", "curve", "sankey", "names", "hexagons", "circles", "squares", "number", "gauge"]);
  assert.equal(await page.locator("#step").isVisible(), false);
  await page.locator("#kind").selectOption("curve"); await page.locator("#by").selectOption({ label: "Garden" }); await page.getByRole("button", { name: "Add it" }).click();
  await view(page, "Harvest in kilograms by water for each bed, in liters a week").locator(".line-name").nth(2).waitFor();
  assert.deepEqual(await failed(page), []); assert.deepEqual(complaints, []);
  await page.close();
});

test("anyone can add a chart, check it all and start over, by keyboard", async () => {
  const { page, complaints } = await browser.open("/playground/");
  // A sample with one column to split by can't have a Sankey chart.
  const flow = page.locator("#kind [value=sankey]"), samples = page.locator("#general input");
  assert.equal(await flow.isDisabled(), false);
  await page.locator("#kind").selectOption("sankey");
  await page.getByLabel("Bus service").check();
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
  assert.equal(await page.locator("#charts .view").count(), 23, "a chart that's refused leaves the others alone");
  await page.locator("#by").selectOption({ label: "Courses" });
  await page.locator("#value").selectOption({ label: "Employees" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts .overlap").nth(1).waitFor();
  await page.getByRole("button", { name: "Start over" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 22);
  // Only numbers in the same unit can share a scale.
  await page.locator("#value").selectOption({ label: "Total pay" });
  await page.locator("#kind").selectOption("names"); await page.locator("#by").selectOption({ label: "Area" }); await page.locator("#then").selectOption({ label: "Department" });
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("#charts h3", { hasText: "by area and department" }).waitFor();
  await page.getByRole("button", { name: "Start over" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 22);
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
  assert.match((await page.locator("#said").textContent())!, /26 charts, which is plenty/);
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
    [...document.querySelectorAll<HTMLElement>("#general label")].find(l => l.textContent!.includes("Trail repairs"))!.click();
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
  await page.getByRole("link", { name: "Geographies" }).click(); await page.locator("#geographies").waitFor(); // Its first sample needs the counties too.
  await page.evaluate(() => {
    const pick = (id: string, value: string) => { const e = document.getElementById(id) as HTMLSelectElement; e.value = value; e.dispatchEvent(new Event("change")); }, add = () => (document.querySelector("#add [type=submit]") as HTMLElement).click();
    [...document.querySelectorAll<HTMLElement>("#geographies label")].find(l => l.textContent!.includes("Community gardens"))!.click();
    pick("kind", "bars"); add();
    pick("kind", "overlap"); add();
  });
  await count(11);
  assert.match((await page.locator("#code").textContent())!, /layers: \[\{ places: usStates \}, \{ places: usCounties, tiles: "hexagons" \}, \{ dots: true \}\]/);
  assert.match((await page.locator("#said").textContent())!, /a groups column/);
  assert.deepEqual(complaints, []);
  await page.close();
  }
  const { page: other, complaints } = await browser.open("/playground/");
  await other.route("**/us-counties.js", async route => { await new Promise(done => setTimeout(done, 300)); await route.continue(); });
  await pick(other, "Community gardens"); await pick(other, "Tree planting");
  await other.waitForResponse(/us-counties/); await other.waitForTimeout(300);
  assert.match((await other.locator("#code").textContent())!, /title: "Trees planted by state"/); assert.equal(await other.locator("#charts h2").first().textContent(), "Trees planted by state");
  assert.deepEqual(complaints, []);
  await other.close();
  // After a download that failed, choosing the sample again tries again.
  const { page: again } = await browser.open("/playground/");
  await again.route("**/us-counties.js", route => route.abort()); await pick(again, "Community gardens"); await again.waitForFunction(() => /couldn't be drawn/.test(document.getElementById("said")!.textContent!));
  await again.unroute("**/us-counties.js"); await pick(again, "Tree planting"); await pick(again, "Community gardens");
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
  assert.deepEqual(await all.locator("h3").allTextContents(), ["Things to try", "What the app writes", "What's new"]);
  assert.ok((await page.locator("#charts").boundingBox())!.y < 560, "the charts start on the first screen");
  for (const [i, inside] of ["#ideas", "#code", "time"].entries()) {
    if (i === 2) await page.getByRole("link", { name: "Technical info" }).click();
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

test("each date can be a quarter or a year, and the next sample keeps the choice when it can", async () => {
  const { page, complaints } = await browser.open("/playground/"), each = page.getByLabel("Each date is a"), dates = () => page.locator("#charts .opener").first().innerText();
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
  const { page, complaints } = await browser.open("/playground/");
  const add = async (kind: string, by: string) => { await page.locator("#kind").selectOption(kind); await page.locator("#value").selectOption({ label: "Employees" }); await page.locator("#by").selectOption({ label: by }); await page.getByRole("button", { name: "Add it" }).click(); };
  await add("squares", "Department"); await view(page, "Employees, a tile for each department").waitFor();
  await add("hexagons", "Home state"); await view(page, "Employees, a tile for each home state").waitFor();
  assert.ok(await view(page, "Employees, a tile for each department").locator(".place").count() > 3);
  assert.match(await page.locator("#code").textContent() ?? "", /tiles: "hexagons"/); assert.match(await page.locator("#code").textContent() ?? "", /places: usStates/);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("the tabs work by keyboard, with the Back button and from a link, and keep what was there", async () => {
  const { page, complaints } = await browser.open("/playground/"), tabs = page.getByRole("navigation", { name: "Playground" }).getByRole("link");
  const title = (text: string) => page.waitForFunction(text => document.querySelector("#charts")!.shadowRoot!.querySelector(".title")!.textContent === text, text), current = () => page.locator(".tabs [aria-current=page]").innerText();
  assert.deepEqual(await tabs.allTextContents(), ["General data", "Geographies", "Processes", "508", "Technical info"]);
  assert.equal(await current(), "General data");
  await pick(page, "Bus service"); await title("How the buses are doing");
  await page.locator("#kind").selectOption("number"); await page.getByRole("button", { name: "Add it" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view").length === 9);
  await tabs.nth(2).focus(); await page.keyboard.press("Enter"); await title("How permits move through the office");
  assert.deepEqual([await current(), await page.locator("#said").textContent()], ["Processes", "Showing Permits."]);
  assert.ok(await tabs.nth(2).evaluate(a => a === document.activeElement), "focus stays on the tab");
  await page.goBack(); await title("How the buses are doing");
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
    assert.equal(await page.locator(".tabs [aria-current=page]").innerText(), "General data", hash);
    assert.deepEqual(complaints, [], hash);
    await page.close();
  }
});

test("the skip link goes to the charts on the tab that's showing", async () => {
  for (const [tab, charts] of [["geographies", "charts"], ["508", "checked"], ["technical", "sizes"]]) {
    const { page } = await browser.open(`/playground/#${tab}`);
    await page.locator(".skip").focus(); await page.keyboard.press("Enter");
    assert.deepEqual([await page.evaluate(() => document.activeElement!.id), new URL(page.url()).hash], [charts, `#${tab}`]);
    await page.evaluate(() => { location.hash = "elsewhere"; }); await page.waitForTimeout(100);
    assert.equal(await page.locator(".tabs [aria-current=page]").getAttribute("href"), `#${tab}`);
    await page.close();
  }
});

test("a tab whose charts couldn't be drawn tries again, and a slow one says nothing on another tab", async () => {
  const { page } = await browser.open("/playground/"), tab = (name: string) => page.getByRole("link", { name, exact: true }).click();
  const said = page.locator("#said"), title = (text: string) => page.waitForFunction(text => document.querySelector("#charts")!.shadowRoot!.querySelector(".title")!.textContent === text, text);
  await page.route("**/us-counties.js", route => route.abort());
  await tab("Geographies"); await page.waitForFunction(() => /couldn't be drawn/.test(document.getElementById("said")!.textContent!));
  await page.unroute("**/us-counties.js"); await page.route("**/us-counties.js", async route => { await new Promise(done => setTimeout(done, 500)); await route.continue(); });
  await tab("508"); await tab("Geographies"); await tab("508");
  await title("Homes with internet, county by county");
  await page.waitForTimeout(100);
  assert.equal(await said.textContent(), "");
  // This tab's own charts are the ones that a new color is checked on.
  await page.getByRole("button", { name: "Try one that's too pale" }).click();
  assert.match((await said.textContent())!, /^Scrutable fixed it/);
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

test("the technical tab draws its measurements, and times this device", async () => {
  for (const width of [1280, 320]) {
    const { page, complaints } = await browser.open("/playground/#technical", { viewport: { width, height: 900 } });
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
      await page.getByRole("radio", { name: "Dark" }).check();
      assert.deepEqual(await page.locator("#sizes, #added, #speeds, #timed").evaluateAll(all => all.map(e => getComputedStyle(e.shadowRoot!.querySelector(".board")!).backgroundColor)), Array(4).fill("rgb(22, 24, 38)"));
    }
    assert.deepEqual(complaints, []);
    await page.close();
  }
});

test("going back from a tab with a full-size chart leaves the page usable", async () => {
  const { page, complaints } = await browser.open("/playground/#508"), tabs = page.getByRole("navigation", { name: "Playground" }).getByRole("link");
  await tabs.nth(2).click(); await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot?.querySelectorAll(".view").length === 14);
  await page.getByRole("button", { name: "Full size: Applications there now", exact: true }).click();
  await page.goBack(); await tabs.nth(0).click();
  assert.equal(await page.locator(".tabs [aria-current=page]").innerText(), "General data");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a tab whose charts couldn't load draws them the next time, and never with another tab's settings", async () => {
  const { page } = await browser.open("/playground/"), tabs = page.getByRole("navigation", { name: "Playground" }).getByRole("link"), says = (text: string) => page.waitForFunction(text => document.getElementById("said")!.textContent!.startsWith(text), text);
  await page.route("**/us-counties.js", route => route.abort());
  await tabs.nth(1).click(); await says("The charts couldn't be drawn.");
  await tabs.nth(3).click(); await tabs.nth(1).click(); await says("The charts couldn't be drawn.");
  await page.unroute("**/us-counties.js");
  await tabs.nth(0).click(); await says("Showing City jobs."); await tabs.nth(1).click(); await says("Showing Home internet.");
  assert.equal(await page.locator("#charts .view").count(), 13);
  await page.close();
});

test("timing stops when its tab is closed, because hidden charts draw nothing", async () => {
  const { page } = await browser.open("/playground/#technical"), tabs = page.getByRole("navigation", { name: "Playground" }).getByRole("link");
  await page.locator("#speeds .view").nth(4).waitFor();
  await page.evaluate(() => { document.getElementById("time")!.click(); document.querySelector<HTMLElement>('.tabs a[href="#508"]')!.click(); });
  await page.waitForFunction(() => document.getElementById("timing")!.textContent!.startsWith("It stopped"));
  await tabs.nth(4).click(); assert.equal(await page.locator("#timed .view").count(), 0);
  await page.getByRole("button", { name: "Time it" }).click(); await page.waitForFunction(() => document.getElementById("timing")!.textContent!.startsWith("On this device"));
  await page.close();
});

test("before and after is offered only where there's a year before", async () => {
  const { page } = await browser.open("/playground/"), isOffered = () => page.locator("#kind option[value=change]").evaluate(option => !(option as HTMLOptionElement).disabled);
  for (const { name, hasPriorYear } of SAMPLES) { await pick(page, name); await page.waitForFunction(name => document.getElementById("said")!.textContent!.includes(name) || name === "City jobs", name); assert.equal(await isOffered(), hasPriorYear !== false, name); }
  await page.close();
});

test("a target stays inside its trend when the filters leave nothing", async () => {
  const { page, complaints } = await browser.open("/playground/#geographies");
  await page.waitForFunction(() => document.querySelector("#charts")?.shadowRoot?.querySelector("[data-view=map] .trail"));
  await page.evaluate(() => { void window.board.filter("state", ["District of Columbia"]); return window.board.filter("setting", ["Rural"]); });
  assert.deepEqual(await page.locator("#charts .view").evaluateAll(cards => cards.filter(card => { const { top, bottom } = card.getBoundingClientRect(); return [...card.querySelectorAll(".trend svg *")].some(e => { const b = e.getBoundingClientRect(); return b.height > 0 && (b.top < top - 20 || b.bottom > bottom + 20); }); }).map(card => card.querySelector("h2, h3")!.textContent)), []);
  assert.deepEqual(complaints, []);
  await page.close();
});
