// The dashboard builder, used the way people use it: with a mouse, with only a keyboard, and on a phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Locator, Page } from "playwright";
import type { Builder } from "../../src/parts/builder.ts";
import { FILES } from "../files.ts";
import { axe, failed, SCREENS, startOnce } from "./open.ts";

declare global { interface Window { ed: Builder; saved: unknown[] } }
const browser = startOnce();

type Options = { data?: string; file?: string; setup?: object };
/** A builder on an empty page, with every chart and the US shapes. */
async function start({ data, file, setup }: Options = {}, options: object = { viewport: { width: 1280, height: 900 } }) {
  const { page, complaints } = await browser.open("/try", options as never);
  page.setDefaultTimeout(8000);
  await page.evaluate(async given => {
    const { builder, usStates } = window.scrutable, { usCounties } = await import("/us-counties.js" as string), saved: unknown[] = [];
    Object.assign(window, { saved, ed: await builder(document.getElementById("charts")!, { places: { usStates, usCounties }, onChange: (setup: unknown) => saved.push(setup), ...given } as never) });
  }, { samples: FILES, ...(data !== undefined && { data }), ...(file && { file }), ...(setup && { setup }) } as object);
  return { page, complaints };
}
const ed = (page: Page) => page.locator("#charts"), press = (page: Page, name: string | RegExp) => ed(page).getByRole("button", { name, ...(typeof name === "string" && { exact: true }) }).click(), side = (page: Page) => ed(page).locator(".ed-side");
const sample = (file: string, options?: object) => start({ data: FILES[file]!, file }, options);
type Saved = { title: string; views: { kind: string; title: string; [key: string]: unknown }[]; [key: string]: unknown };
const setup = (page: Page) => page.evaluate(() => window.ed.setup) as Promise<Saved>;
/** Waits for the setup to be right, because every change is drawn first. */
const until = async (page: Page, test: (setup: Saved) => boolean, what: string) => { for (let i = 0; i < 100; i++) { if (test(await setup(page))) return; await page.waitForTimeout(40); } assert.fail(`${what}: it says "${await said(page)}", and has ${JSON.stringify((await setup(page)).views)}`); };
/** Types in a box, and presses Enter. */
const type = async (box: Locator, text: string) => { await box.fill(text); await box.press("Enter"); };
/** Goes to the list of charts. */
const pickOne = async (page: Page) => { await press(page, "Build"); await press(page, "Choose a chart"); };
/** Lets the builder make the first charts. */
const few = async (page: Page, least = 4) => { await press(page, "Build"); await press(page, "Start with a few charts"); await until(page, ({ views }) => views.length >= least, "a few charts"); };
/** Every title on the dashboard, without the ones inside an Expanding Card. */
const TITLES = `[document.querySelector("#charts").shadowRoot].flatMap(root => [root, root.querySelector(".ed-stage > div")?.shadowRoot]).flatMap(root => [...root?.querySelectorAll(".views :is(.view .name, .heading)") ?? []]).filter(name => !name.closest(".opened")).map(name => name.textContent)`;
const titles = (page: Page): Promise<string[]> => page.evaluate(TITLES), said = (page: Page) => ed(page).locator(".ed > [role=status]").innerText();
const focused = (page: Page) => page.evaluate(() => { const active = document.querySelector("#charts")!.shadowRoot!.activeElement as HTMLElement | null; const inner = active?.shadowRoot?.activeElement; if (inner) return inner.getAttribute("aria-label") ?? inner.textContent ?? ""; if (active?.className === "ed-side") return `the start of ${active.querySelector("h2")!.textContent}`; return active?.dataset.key ?? active?.getAttribute("aria-label") ?? active?.textContent ?? ""; });

for (const [name, text] of Object.entries(FILES)) test(`${name} gets every chart that it can have, and its code runs`, async () => {
  const { page, complaints } = await start();
  await ed(page).getByRole("button", { name: new RegExp(`^${name.replace(/\.\w+$/, "").replace(/_/g, " ")}$`, "i") }).click();
  await few(page, 2);
  await press(page, "Build");
  const all = await side(page).locator(".ed-list button").evaluateAll(all => all.map(b => b.getAttribute("data-key")!)); let many = (await setup(page)).views.length;
  for (const key of all) {
    if (await side(page).getByRole("button", { name: "Done" }).count()) await press(page, "Done");
    await side(page).locator(`[data-key="${key}"]`).click(); many++;
    await until(page, ({ views }) => views.length === many, `${key} wasn't added, and it said "${await said(page)}"`);
  }
  assert.equal((await titles(page)).length, many); assert.equal(await ed(page).locator(".ed-wrong:visible").count(), 0);
  // The code is the same as what people copy. Here, what it imports is on the page already.
  const code = await page.evaluate(() => window.ed.code());
  for (const line of code.match(/^import .*$/gm)!) { const path = /"@awrylabs\/scrutable(?:\/([\w-]+))?"/.exec(line)?.[1]; assert.ok(!path || (await readFile("npm/parts.ts", "utf8")).includes(`"${path}"`), line); }
  const { page: other, complaints: more } = await browser.open("/try");
  await other.route(`**/${name}`, route => route.fulfill({ body: text, contentType: "text/plain" }));
  await other.evaluate(`(async () => { const { dashboard, table, readRows, phasesFrom, usStates } = window.scrutable, { usCounties } = await import("/us-counties.js"); ${code.replace(/^import .*$/gm, "")} })()`);
  assert.deepEqual(await other.evaluate(TITLES), await titles(page));
  assert.deepEqual([...complaints, ...more], []);
  await page.close(); await other.close();
});

test("settings change the chart, a wrong one says so beside it, and Undo goes back", async () => {
  const { page, complaints } = await sample("employees_by_month.csv");
  await pickOne(page); await side(page).getByRole("button", { name: /^Horizontal Bar/ }).click();
  await until(page, ({ views }) => views.length === 1, "a bar chart");
  const panel = side(page);
  assert.equal(await panel.getByLabel("Title").inputValue(), "Employees by department");
  await panel.getByLabel("Number", { exact: true }).selectOption({ label: "Hired" });
  await until(page, ({ views }) => views[0]!.value === "hired", "another number");
  assert.equal(await panel.getByLabel("Title").inputValue(), "Hired by department", "a title that nobody wrote follows");
  assert.deepEqual(await titles(page), ["Hired by department"]);
  await type(panel.getByLabel("Title"), "New people");
  await until(page, ({ views }) => views[0]!.title === "New people", "a title of their own");
  await panel.getByLabel("Number", { exact: true }).selectOption({ label: "Overtime cost" });
  await until(page, ({ views }) => views[0]!.value === "overtime_cost", "a third number"); assert.deepEqual(await titles(page), ["New people"], "one that someone wrote stays");
  // What's refused stays where it is, with why.
  await type(panel.getByLabel("Target: at least"), "lots");
  await panel.getByText("Type a number, such as 90.").waitFor(); assert.equal(await panel.getByLabel("Target: at least").getAttribute("aria-invalid"), "true"); assert.equal(await said(page), "Type a number, such as 90.", "people who don't see it hear it");
  await type(panel.getByLabel("Target: at least"), "500");
  await until(page, ({ views }) => JSON.stringify(views[0]!.target) === '{"min":500}', "a target"); assert.equal(await panel.locator(".ed-wrong:visible").count(), 0);
  await type(panel.getByLabel("Target: at most"), "100");
  await panel.locator(".ed-wrong:visible").waitFor(); assert.match(await panel.locator(".ed-wrong:visible").innerText(), /min|max|least|most/);
  assert.deepEqual((await setup(page)).views[0]!.target, { min: 500 }, "the last good one is still there"); assert.deepEqual(await titles(page), ["New people"]);
  await press(page, "Undo"); await until(page, ({ views }) => !views[0]!.target, "without the target"); assert.equal(await panel.getByLabel("Target: at least").inputValue(), "");
  await press(page, "Undo"); await press(page, "Undo"); await until(page, ({ views }) => views[0]!.title === "Hired by department", "the first title");
  await press(page, "Redo"); await until(page, ({ views }) => views[0]!.title === "New people", "the second one again");
  assert.deepEqual(complaints, []); await page.close();
});

test("charts can be moved, copied and removed with buttons, and the settings stay with their chart", async () => {
  const { page } = await sample("employees_by_month.csv");
  await few(page);
  const [first, second, third, fourth] = (await titles(page)) as [string, string, string, string];
  await press(page, `Edit: ${first}`); await side(page).getByRole("button", { name: "Later", exact: true }).press("Enter");
  await until(page, ({ views }) => views[1]!.title === first, "moved"); assert.deepEqual(await titles(page), [second, first, third, fourth]); assert.equal(await focused(page), "later"); assert.match(await said(page), /Moved to place 2 of 4/);
  assert.equal(await side(page).getByLabel("Title").inputValue(), first);
  await press(page, "Earlier"); await until(page, ({ views }) => views[0]!.title === first, "moved back"); await press(page, "Earlier"); assert.match(await said(page), /already first/);
  await press(page, "Copy"); await until(page, ({ views }) => views.length === 5 && views[1]!.title === `${first} (2)`, "a copy");
  await press(page, "Remove"); await until(page, ({ views }) => views.length === 4, "without it"); assert.deepEqual(await titles(page), [first, second, third, fourth]);
  assert.match(await said(page), /Undo brings it back/);
  await page.close();
});

test("charts can be dragged from the list and on the dashboard, and Escape puts them back", async () => {
  const { page } = await sample("employees_by_month.csv");
  await few(page);
  const before = await titles(page), middle = async (of: Locator) => { const b = (await of.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
  const grip = (i: number) => ed(page).locator(".ed-grip").nth(i), card = (i: number) => ed(page).locator(".views .view").nth(i);
  const drag = async (from: readonly [number, number], to: readonly [number, number]) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + 20, from[1] + 10); await page.mouse.move(...to, { steps: 4 }); };
  const left = async (i: number) => { const b = (await card(i).boundingBox())!; return [b.x + 12, b.y + 60] as const; };
  await drag(await middle(grip(1)), await left(0)); assert.equal(await ed(page).locator(".ed-mark:visible").count(), 1);
  await page.keyboard.press("Escape"); await page.mouse.up(); assert.deepEqual(await titles(page), before); assert.equal(await ed(page).locator(".ed-ghost").count(), 0);
  await drag(await middle(grip(1)), await left(0)); await page.mouse.up();
  await until(page, ({ views }) => views[0]!.title === before[1], "the second one first"); assert.deepEqual(await titles(page), [before[1], before[0], before[2], before[3]]);
  // From the list to between the first two. The press isn't also a click, which would add another at the end.
  await drag(await middle(side(page).getByRole("button", { name: /^Gauge/ })), await left(1)); await page.mouse.up();
  await until(page, ({ views }) => views.length === 5, "one more"); await press(page, "Undo"); await until(page, ({ views }) => views.length === 4, "only one was added"); await press(page, "Redo"); await until(page, ({ views }) => views.length === 5, "it again"); assert.equal((await setup(page)).views[1]!.kind, "gauge");
  // Outside the dashboard, nothing happens.
  await drag(await middle(side(page).getByRole("button", { name: /^Gauge/ })), [200, 30]); await page.mouse.up();
  await press(page, "Undo"); await until(page, ({ views }) => views.length === 4, "without the gauge, and not without one more");
  await page.close();
});

test("a column can be something else, and one that a chart needs can't be left out", async () => {
  const { page } = await sample("inspections.csv");
  await few(page, 2); await press(page, "Setup");
  const panel = side(page), one = (name: string) => panel.locator(".ed-one", { has: page.locator("legend", { hasText: new RegExp(`^${name}$`) }) }), inspector = panel.locator(".ed-one", { has: page.locator('[data-key="column Inspector type"]') }), minutes = one("Minutes");
  assert.match(await inspector.innerText(), /Such as "Lee", "Ortiz", "Patel"\. 3 names\./);
  await type(inspector.getByLabel("What to call it"), "Who went");
  await until(page, ({ views }) => views.some(({ title }) => /by who went/.test(title)), "a new name in the titles");
  await inspector.getByLabel("It's a").selectOption({ label: "Leave it out" });
  await inspector.getByText(/^".*" uses? this column\. Change or remove (it|them) first\.$/).waitFor(); assert.ok((await setup(page)).columns && "Inspector" in ((await setup(page)).columns as object));
  await minutes.getByLabel("How it adds up").selectOption({ label: "It doesn't add up, such as an age" });
  await minutes.getByText(/^".*minutes.*" uses? this column\. Change or remove/i).waitFor(); assert.equal(((await setup(page)).columns as Record<string, { across?: string }>).Minutes!.across, "sum");
  await panel.locator("summary", { hasText: "Add one" }).click(); await panel.getByRole("button", { name: "Add it" }).click(); await panel.getByText("Choose a column.").waitFor();
  await panel.getByLabel("Divide", { exact: true }).selectOption({ label: "Rows" }); await panel.getByLabel("By", { exact: true }).selectOption({ label: "Rows" }); await panel.getByLabel("What to call it").last().fill("All of them");
  await panel.getByRole("button", { name: "Add it" }).focus(); await page.keyboard.press("Enter"); await until(page, ({ rates }) => !!rates && "All of them" in (rates as object), "a percent"); assert.equal(await focused(page), "rate add");
  await panel.getByRole("button", { name: "Remove: All of them" }).focus(); await page.keyboard.press("Enter"); await until(page, ({ rates }) => !rates, "without it"); assert.equal(await focused(page), "the start of Setup");
  await page.close();
});

test("a saved dashboard has no rows, and opens again with the same columns or says which are missing", async () => {
  const { page } = await sample("homes_by_county.csv");
  await few(page, 2); await press(page, "Preview");
  const [file] = await Promise.all([page.waitForEvent("download"), press(page, "Download the dashboard")]), saved = await readFile(await file.path(), "utf8");
  assert.match(file.suggestedFilename(), /^homes-by-county-.*\.json$/); assert.doesNotMatch(saved, /Wake County|480/);
  assert.deepEqual(await page.evaluate(() => window.saved.at(-1)), JSON.parse(saved), "an app gets the same thing");
  const shown = await titles(page), { page: other } = await start({ setup: JSON.parse(saved) });
  await ed(other).getByText("It needs these columns: County, State, Homes, Offline.").waitFor();
  const give = (name: string) => ed(other).locator('input[type=file]').first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(FILES[name]!) });
  await give("moves.csv"); await ed(other).getByText("needs columns this data doesn't have: County, State, Homes, Offline.").waitFor();
  await give("homes_by_county.csv"); await ed(other).locator(".ed-bar").first().waitFor(); assert.deepEqual(await titles(other), shown);
  // A file that isn't one says so, and the dashboard stays.
  await press(other, "Preview"); await side(other).locator("summary", { hasText: "Open one you saved" }).click();
  await side(other).locator("input[type=file]").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await side(other).getByText("This isn't a saved dashboard.").waitFor(); assert.deepEqual(await titles(other), shown);
  await page.close(); await other.close();
});

test("people can paste rows, and a file that can't be read says why", async () => {
  const { page } = await start();
  await ed(page).locator("summary", { hasText: "Paste rows" }).click();
  await ed(page).getByLabel(/^Rows from a spreadsheet/).fill("only one line"); await press(page, "Use these rows"); await ed(page).getByText("There are no rows here.").waitFor();
  await ed(page).getByLabel(/^Rows from a spreadsheet/).fill("Team\tPoints\nRed\t5\nBlue\t7"); await press(page, "Use these rows");
  await few(page, 1); await until(page, ({ views }) => views.some(({ kind }) => kind === "bars"), "bars"); assert.ok((await titles(page)).includes("Points by team"));
  await page.close();
});

test("only a keyboard is enough, and focus is never lost", async () => {
  const { page } = await sample("sites.csv"), key = (name: string) => page.keyboard.press(name);
  await ed(page).getByRole("button", { name: "Build", exact: true }).focus(); await key("Enter"); assert.equal(await focused(page), "the start of Build");
  await ed(page).getByRole("button", { name: "Start with a few charts" }).focus(); await key("Enter"); await until(page, ({ views }) => views.length > 1, "a few charts"); assert.equal(await focused(page), "the start of Build");
  await press(page, "Undo"); await until(page, ({ views }) => !views.length, "none of them");
  await pickOne(page); assert.equal(await focused(page), "the start of Build");
  await side(page).getByRole("button").first().focus(); await key("Enter"); await until(page, ({ views }) => views.length === 1, "a heading"); assert.equal(await focused(page), "the start of Edit: Heading", "its settings are open, and people are at their start");
  await press(page, "Done"); await side(page).getByRole("button", { name: /^Map Stack/ }).focus(); await key("Enter"); await until(page, ({ views }) => views.length === 2, "a map");
  await side(page).getByLabel("Number", { exact: true }).focus(); await side(page).getByLabel("Number", { exact: true }).selectOption({ label: "Rows" }); await until(page, ({ views }) => views[1]!.value === "rows", "another number"); assert.equal(await focused(page), "value");
  await ed(page).getByRole("button", { name: /^Edit: / }).first().focus(); await key("Enter"); await side(page).getByLabel("Heading", { exact: true }).fill("Where we are"); await key("Tab");
  await until(page, ({ views }) => views[0]!.title === "Where we are", "a heading of their own"); assert.ok((await titles(page)).includes("Where we are")); assert.notEqual(await focused(page), "");
  await key("ControlOrMeta+z"); await until(page, ({ views }) => views[0]!.title !== "Where we are", "undone from the keyboard");
  await page.close();
});

test("the preview has nothing to edit, and the dashboard settings reach it", async () => {
  const { page } = await sample("employees_by_month.csv", { viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" });
  await few(page);
  const panel = side(page); await panel.locator("summary", { hasText: "Filters: none yet" }).click();
  await panel.getByLabel("Department", { exact: true }).check(); await until(page, ({ filters }) => String(filters) === "department", "a menu"); await ed(page).locator(".board .filters").getByText("Department").waitFor(); await panel.locator("summary", { hasText: "Filters: Department" }).waitFor();
  await press(page, "Setup");
  await type(panel.getByLabel("Title"), "Our people"); await until(page, ({ title }) => title === "Our people", "a title");
  await panel.getByLabel("Show it by").selectOption("quarter"); await until(page, ({ each }) => each === "quarter", "quarters");
  await panel.getByLabel("Colors", { exact: true }).selectOption({ label: "Landscape" }); await panel.getByLabel("Light or dark, for everyone").selectOption({ label: "Dark" }); await until(page, ({ look }) => JSON.stringify(look) === '{"palette":"landscape","mode":"dark"}', "a look");
  assert.deepEqual(await axe(page), []);
  await press(page, "Preview"); await ed(page).locator(".ed-bar").first().waitFor({ state: "detached" }); await ed(page).locator(".board:not([data-still])").waitFor();
  await press(page, "Build"); await ed(page).locator(".ed-bar").first().waitFor();
  await page.close();
});

test("after loading, every column is there with what it is, and levels are found", async () => {
  const head = "opened,closed,region,state,county,cost,passed", day = (i: number) => `2026-${String(i % 12 + 1).padStart(2, "0")}-${String(i % 28 + 1).padStart(2, "0")}`, places = [["South", "North Carolina", "Wake County, North Carolina"], ["South", "North Carolina", "Jackson County, North Carolina"], ["South", "Texas", "Harris County, Texas"], ["Midwest", "Ohio", "Franklin County, Ohio"], ["Midwest", "Ohio", "Athens County, Ohio"]];
  const text = [head, ...Array.from({ length: 200 }, (_, i) => { const [region, state, county] = places[i % 5]!; return `${day(i)},${i % 4 ? day(i + 1) : ""},${region},${state},"${county}",$${i}.50,${i % 3 ? "yes" : "no"}`; })].join("\n");
  const { page, complaints } = await start({ data: text, file: "cases.csv" }), panel = side(page), one = (name: string) => panel.getByRole("group", { name, exact: true });
  assert.deepEqual(await panel.locator("h3").allInnerTexts(), ["Dates", "Measures", "Dimensions", "Levels", "Steps in a process", "Percents and averages", "The whole dashboard"]);
  assert.match(await one("Cost").innerText(), /Such as "\$0\.50"/); assert.equal(await one("Cost").getByLabel("How it reads").inputValue(), "$,.2f"); await one("State").getByText("3 names, and they're states.").waitFor();
  assert.match(await panel.locator(".ed-levels").innerText(), /Region › State › County/); await one("Opened").getByText("Days from Jan 1, 2026 to Dec 28, 2026.").waitFor(); await one("Closed").getByText('50 rows have "No date".').waitFor();
  // Words can't be a date, and it says why.
  await one("Region").getByLabel("It's a").selectOption("date"); await one("Region").getByText(/No row has a date that can be read in "region"\. It has "South"/).waitFor(); assert.match(JSON.stringify((await setup(page)).columns), /"region":\{"type":"category"/); await one("Region").getByLabel("It's a").selectOption("category");
  // Each date has a length of its own, and either one can be what charts go over.
  await one("Closed").getByLabel("Show it by").selectOption("quarter"); await one("Opened").getByLabel("Show it by").selectOption("week"); await until(page, ({ each, columns }) => each === "week" && JSON.stringify(columns).includes('"each":"quarter"'), "two lengths");
  await pickOne(page); await panel.getByRole("button", { name: /^Horizontal Bar/ }).click(); await until(page, ({ views }) => views.length === 1, "bars"); assert.equal((await setup(page)).views[0]!.by, "region", "a category comes before a second date"); await panel.getByLabel("A bar for each").selectOption({ label: "Closed" }); await until(page, ({ views }) => views[0]!.by === "closed", "by quarter");
  const bars = (await ed(page).locator(".views .view").first().innerText()).split("\n").filter(line => /^Q\d 2026$|^No date$/.test(line)); assert.deepEqual(bars, ["Q1 2026", "Q2 2026", "Q3 2026", "Q4 2026", "No date"]);
  await press(page, "Setup"); await panel.getByLabel("Charts go over time by").selectOption({ label: "Closed" }); await panel.getByText(/uses this column\. Change or remove it first/).waitFor();
  await press(page, "Undo"); await press(page, "Undo"); await until(page, ({ views }) => !views.length, "no chart"); await press(page, "Setup"); await panel.getByLabel("Charts go over time by").selectOption({ label: "Closed" }); await until(page, ({ date, each, columns }) => date === "closed" && each === "quarter" && JSON.stringify(columns).includes('"label":"Opened","each":"week"'), "the other one");
  assert.deepEqual(complaints, []); await page.close();
});

test("people can see it in dark, in high contrast and with patterns, and none of that is saved", async () => {
  const { page, complaints } = await sample("employees_by_month.csv", { viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" }), strip = ed(page).getByRole("group", { name: "How you see it" }); await few(page); const many = await page.evaluate(() => window.saved.length);
  const color = () => ed(page).locator(".ed").evaluate(frame => [frame.style.colorScheme, frame.style.getPropertyValue("--background")]), was = await color(); assert.equal(was[0], "light");
  await strip.getByLabel("Light or dark").selectOption("dark"); await strip.getByLabel("High contrast").check(); await strip.getByLabel("Patterns").check(); await ed(page).locator(".board[data-textures], .board pattern").first().waitFor({ state: "attached" }); const now = await color(); assert.equal(now[0], "dark"); assert.notEqual(now[1], was[1]);
  // Nobody gets to the charts from Setup, where they can't be seen.
  await press(page, "Setup"); await ed(page).getByRole("button", { name: "Undo", exact: true }).focus(); const seen = new Set<string>(); for (let i = 0; i < 60; i++) { await page.keyboard.press("Tab"); seen.add(await page.evaluate(() => document.querySelector("#charts")?.shadowRoot?.activeElement?.parentElement?.className ?? "")); } assert.ok(!seen.has("ed-stage"), [...seen].join());
  for (const part of ["Setup", "Build", "Preview"]) { await press(page, part); assert.deepEqual(await axe(page), [], part); }
  await ed(page).locator(".board:not([data-still])").waitFor(); await strip.getByLabel("No movement").check(); await ed(page).locator(".board[data-still]").waitFor();
  // What someone chose in a chart stays, however they then look at it.
  const kept = () => ed(page).getByRole("button", { name: /^Clear filters: .*Parks/ }).count(); await page.evaluate(() => window.ed.dashboard!.filter("department", ["Parks"])); await strip.getByLabel("Patterns").uncheck(); await strip.getByLabel("Light or dark").selectOption("light");
  await strip.getByLabel("Width").selectOption("phone"); await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".ed-stage > div")!.clientWidth <= 384);
  await ed(page).locator(".board:not([data-textures])").waitFor(); assert.ok(await kept()); await page.evaluate(() => window.ed.dashboard!.filter("department", []));
  assert.equal((await setup(page)).look, undefined); assert.equal(await page.evaluate(() => window.saved.length), many); assert.doesNotMatch(await page.evaluate(() => window.ed.code()), /contrast|textures|mode:/); await page.evaluate(() => { window.board = window.ed.dashboard!; }); assert.deepEqual(await failed(page), []); assert.deepEqual(complaints, []); await page.close();
});

test("every part of it passes the checks, on every screen", async () => {
  for (const [, options] of SCREENS) {
    const { page, complaints } = await start({}, { viewport: { width: 1280, height: 900 }, ...options }), wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.deepEqual(await axe(page), [], "the start"); assert.ok(await wide() <= 0);
    await press(page, "Homes by county"); await ed(page).getByRole("heading", { name: "Dimensions" }).waitFor();
    for (const summary of await side(page).locator("summary").all()) await summary.click();
    assert.deepEqual(await axe(page), [], "the data"); assert.ok(await wide() <= 0, "the data fits");
    await few(page, 3); assert.deepEqual(await axe(page), [], "the list of charts");
    for (const part of ["Setup", "Preview"]) { await press(page, part); for (const summary of await side(page).locator("summary").all()) await summary.click(); assert.deepEqual(await axe(page), [], part); assert.ok(await wide() <= 0, `${part} fits`); }
    await press(page, "Build");
    for (const button of await ed(page).getByRole("button", { name: /^Edit: / }).all()) { await button.click(); for (const summary of await side(page).locator("summary").all()) await summary.click(); assert.deepEqual(await axe(page), []); assert.ok(await wide() <= 0, "the settings fit"); }
    await page.evaluate(() => { window.board = window.ed.dashboard!; }); assert.deepEqual(await failed(page), [], "the dashboard's own check"); assert.deepEqual(complaints, []);
    // The steps of a process, and a card with charts in it.
    await press(page, "Setup"); await press(page, "Use other data"); await press(page, "Permit log"); await ed(page).getByText("Steps in a process").waitFor(); assert.deepEqual(await axe(page), [], "a log"); assert.ok(await wide() <= 0, "the log fits");
    await few(page, 3); await side(page).locator('[data-key="add expand"]').click(); await ed(page).locator(".opened .view .ed-bar").nth(1).waitFor(); assert.deepEqual(await axe(page), [], "a card"); assert.ok(await wide() <= 0, "the card fits");
    await side(page).locator(".ed-list button").first().click(); assert.deepEqual(await axe(page), [], "a chart in it"); assert.ok(await wide() <= 0);
    await page.evaluate(() => { window.board = window.ed.dashboard!; }); assert.deepEqual(await failed(page), [], "the check with both"); assert.deepEqual(complaints, []);
    await page.close();
  }
});

test("a log of steps becomes a process, and turning that off takes its charts along", async () => {
  const { page, complaints } = await sample("permit_log.csv"), panel = side(page), box = panel.getByLabel("Each row is something arriving in a step"), ends = (name: string) => panel.getByRole("group", { name: "Steps that end it" }).getByLabel(name, { exact: true });
  await box.waitFor(); assert.ok(await box.isChecked(), "it's found by itself"); assert.ok(await ends("Issued").isChecked()); assert.equal(await ends("Review").isChecked(), false);
  await few(page, 3); assert.deepEqual(await titles(page), ["How many are in each step", "Days for each permit", "How many are waiting over time"]);
  // Setup hides the charts, so this reads what's in them, without the mark for a chosen one.
  const steps = async () => (await ed(page).locator(".process .phase .label").allTextContents()).map(text => text.replace("✓", "").trim()); assert.deepEqual(await steps(), ["Intake", "Review"]);
  await press(page, "Edit: How many are in each step"); await panel.getByLabel("When that is").selectOption({ label: "The most at once" }); await until(page, ({ views }) => views[0]!.valueAs === "most", "the most");
  // The average time is what's under the box, so choosing it for the height swaps them.
  await panel.getByLabel("Height", { exact: true }).first().selectOption({ label: "Average days" }); await until(page, ({ views }) => views[0]!.value === "average" && views[0]!.wide === "here" && !views[0]!.valueAs, "the average");
  await press(page, "Setup"); await ends("Denied").uncheck(); await until(page, ({ steps, views }) => JSON.stringify(steps).includes('["Issued"]') && String(views[0]!.order) === "Intake,Review,Denied", "one more step"); assert.deepEqual(await steps(), ["Intake", "Review", "Denied"]);
  await panel.getByLabel("Time is in").selectOption("hours"); await until(page, ({ views }) => views[1]!.title === "Hours for each permit", "hours");
  await box.uncheck(); await until(page, ({ steps, views }) => !steps && !views.length, "no charts"); assert.match(await said(page), /^3 charts used columns that aren't there now, and are gone\. Undo brings them back\.$/);
  await press(page, "Undo"); await until(page, ({ steps, views }) => !!steps && views.length === 3, "all of them again"); assert.ok(await box.isChecked());
  // Choosing what the other one has swaps them, and there are too many permits for that.
  await panel.getByLabel("What moves").selectOption({ label: "Step" }); await panel.getByText("40 different steps, and there can be up to 30").waitFor(); assert.equal((await setup(page)).steps && JSON.stringify((await setup(page)).steps).includes('"item":"permit"'), true);
  assert.deepEqual(complaints, []); await page.close();
});

test("the charts inside an Expanding Card have settings of their own, and can go in and out of it", async () => {
  const { page, complaints } = await sample("employees_by_month.csv"), panel = side(page), inner = async () => (await setup(page)).views.find(({ kind }) => kind === "expand")?.views as { kind: string; title: string; by?: string; value?: string }[] | undefined, rows = ed(page).locator(".opens");
  const card = (test: (views: NonNullable<Awaited<ReturnType<typeof inner>>>) => boolean, what: string) => until(page, ({ views }) => test((views.find(({ kind }) => kind === "expand")?.views ?? []) as never), what);
  await pickOne(page); await panel.locator('[data-key="add bars"]').click(); await until(page, ({ views }) => views.length === 1, "bars"); await press(page, "Done");
  await panel.locator('[data-key="add expand"]').click(); await until(page, ({ views }) => views.length === 2, "a card"); await ed(page).locator(".opened .view").nth(1).waitFor(); assert.equal(await rows.first().getAttribute("aria-expanded"), "true", "it's open while it's edited");
  assert.deepEqual((await inner())!.map(({ title }) => title), ["Employees over time", "Employees by department (2)"]);
  // From its own Edit button, and back.
  await press(page, "Edit: Employees over time"); await panel.getByLabel("A line for each").selectOption({ label: "Department" }); await card(([first]) => first!.by === "department", "a line for each"); await ed(page).locator(".opened .ed-bar [aria-pressed=true]").waitFor();
  assert.equal((await inner())![0]!.title, "Employees over time, by department"); await press(page, "Later"); await card(views => views[1]!.by === "department" && views[1]!.kind === "trend", "second"); await press(page, "Back to the card"); assert.equal(await focused(page), "the start of Edit: Expanding Card");
  // A new one goes inside, and headings and other cards can't.
  await press(page, "Add a chart to it"); assert.equal(await panel.locator('[data-key="add expand"], [data-key="add title"]').count(), 0); await panel.locator('[data-key="add heat"]').click(); await card(views => views.length === 3, "one more"); assert.equal((await setup(page)).views.length, 2);
  await panel.getByLabel("Where it is").selectOption({ label: "On the dashboard" }); await until(page, ({ views }) => views.length === 3 && views[2]!.kind === "heat", "out of the card");
  await press(page, "Edit: Employees by department"); await panel.getByLabel("Where it is").selectOption({ index: 1 }); await until(page, ({ views }) => views.length === 2, "in the card"); await card(views => views.length === 3, "the bars too");
  // The last one can't leave.
  for (const many of [2, 1]) { await press(page, "Remove"); await card(views => views.length === many, `${many} left`); await panel.locator(".ed-list button").first().click(); }
  await press(page, "Remove"); await until(page, () => true, ""); assert.match(await said(page), /^A card needs a chart/); assert.equal((await inner())!.length, 1);
  // A row for each name. What's open stays open after a change.
  await press(page, "Back to the card"); await panel.getByLabel("A row for each").selectOption({ label: "Department" }); await until(page, ({ views }) => views.some(({ by }) => by === "department"), "rows"); await rows.nth(3).waitFor(); assert.match(await said(page), /^$|compared the same names/);
  await rows.nth(2).click(); await ed(page).locator(".opens").nth(2).and(ed(page).locator("[aria-expanded=true]")).waitFor(); const name = await rows.nth(2).getAttribute("aria-label");
  await panel.getByLabel("Title", { exact: true }).fill("Everyone"); await panel.getByLabel("Title", { exact: true }).press("Enter"); await until(page, ({ views }) => views.some(({ title }) => title === "Everyone"), "a title"); await ed(page).locator(".opens[aria-expanded=true]").waitFor(); assert.equal(await ed(page).locator(".opens[aria-expanded=true]").getAttribute("aria-label"), name);
  // Over the page only when people try it.
  await panel.getByLabel("Its charts open").selectOption("popup"); await until(page, ({ views }) => views.some(({ opens }) => opens === "popup"), "a pop-up"); await ed(page).locator(".opens[aria-expanded=true]").waitFor();
  await press(page, "Preview"); await ed(page).locator(".ed-bar").first().waitFor({ state: "detached" }); await rows.first().click(); await ed(page).getByRole("button", { name: /^Close: / }).waitFor(); assert.equal(await ed(page).locator(".opened .ed-bar").count(), 0); await page.keyboard.press("Escape");
  await press(page, "Build"); await ed(page).locator(".opened .ed-bar").first().waitFor();
  assert.deepEqual(complaints, []); await page.close();
});

test("each card keeps its own row open, and Save says which names are in the files", async () => {
  const { page, complaints } = await sample("employees_by_month.csv"), panel = side(page), cards = ed(page).locator(".view").filter({ has: page.locator(".opens") }), openIn = (at: number) => cards.nth(at).locator(".opens[aria-expanded=true]").getAttribute("aria-label");
  await pickOne(page); await panel.locator('[data-key="add expand"]').click(); await until(page, ({ views }) => views.length === 1, "a card");
  await panel.getByLabel("A row for each").selectOption({ label: "Department" }); await until(page, ({ views }) => views[0]!.by === "department", "rows"); await press(page, "Copy"); await until(page, ({ views }) => views.length === 2, "a copy"); await press(page, "Done");
  for (const [at, name] of [[0, "Parks"], [1, "Library"]] as const) { const row = cards.nth(at).getByRole("button", { name: `Charts: ${name}` }); if (await row.getAttribute("aria-expanded") !== "true") await row.click(); }
  await press(page, "Setup"); await panel.getByLabel("Patterns as well as colors, for everyone").check(); await until(page, setup => !!(setup.look as { textures?: boolean } | undefined)?.textures, "patterns"); await press(page, "Build"); await ed(page).locator(".opens[aria-expanded=true]").nth(1).waitFor();
  assert.deepEqual([await openIn(0), await openIn(1)], ["Charts: Parks", "Charts: Library"]);
  await press(page, "Preview"); await panel.getByText("Your rows aren't in any of these files.", { exact: true }).waitFor(); assert.deepEqual(complaints, []); await page.close();
  const log = await sample("permit_log.csv"); await few(log.page, 3); await press(log.page, "Preview"); await side(log.page).getByText("These names from your data are: Issued, Denied, Intake, Review.").waitFor(); await log.page.close();
});
test("every name from the data that's in the code is listed in Preview, also after Undo and Redo", async () => {
  const data = "question,answer,people\nFirst one,Agree,4\nFirst one,Neutral,3\nFirst one,Disagree,3\nSecond one,Agree,5\nSecond one,Neutral,1\nSecond one,Disagree,2";
  const { page, complaints } = await start({ data, file: "survey.csv" }), panel = side(page); await pickOne(page); await panel.locator('[data-key="add survey"]').click(); await until(page, ({ views }) => views.length === 1, "a survey");
  await panel.getByText("More settings").click(); const box = panel.getByLabel("Questions in order"); await box.fill("Second one\nFirst one"); await box.blur(); await until(page, ({ views }) => !!views[0]!.questions, "in order");
  const listed = async () => { const [said, code] = [await panel.innerText(), await page.evaluate(() => window.ed.code())]; return ["Second one", "First one"].map(name => [said.split("See the code")[0]!.includes(name), code.includes(name)]); };
  await press(page, "Preview"); assert.deepEqual(await listed(), [[true, true], [true, true]]);
  await press(page, "Undo"); await until(page, ({ views }) => !views[0]!.questions, "undone"); await press(page, "Preview"); assert.deepEqual(await listed(), [[false, false], [false, false]]);
  await press(page, "Redo"); await until(page, ({ views }) => !!views[0]!.questions, "again"); assert.deepEqual(await listed(), [[true, true], [true, true]]); assert.deepEqual(complaints, []); await page.close();
});

test("an app gets a clear message for a mistake, and can take the builder away", async () => {
  const { page } = await sample("budget.txt"), wrong = (code: string) => page.evaluate(`(async () => { const { builder } = window.scrutable, box = document.createElement("div"); document.body.append(box); try { ${code}; return ""; } catch (error) { return error.message; } })()`) as Promise<string>;
  assert.match(await wrong("await builder(null)"), /needs an element/); assert.match(await wrong("await builder(box, { rows: [] })"), /rows/); assert.match(await wrong("await builder(box, { places: { usStates: {} } })"), /isn't a set of shapes/);
  assert.match(await wrong("await builder(box, { data: 5 })"), /the text of a CSV or JSON file, or a list/); assert.match(await wrong("(await builder(box)).code()"), /no dashboard yet/); assert.match(await wrong("await builder(box, { setup: {} })"), /isn't a saved dashboard/);
  await page.evaluate(() => window.ed.remove()); assert.equal(await ed(page).evaluate(e => e.shadowRoot!.childElementCount), 0);
  await page.close();
});

test("other data with the same columns keeps the charts, and Undo goes back to the data before it", async () => {
  const { page } = await sample("budget.txt"), give = async (name: string, text: string) => { await press(page, "Setup"); await press(page, "Use other data"); await ed(page).locator("input[type=file]").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) }); await ed(page).locator(".ed-side").waitFor(); };
  await few(page, 2); const shown = await titles(page), text = FILES["budget.txt"]!;
  await give("next.csv", text); await page.waitForFunction(() => window.ed.code().includes("next.csv")); assert.deepEqual(await titles(page), shown);
  await give("other.csv", "Team,Points\nRed,5\nBlue,7"); await until(page, ({ columns }) => "Points" in (columns as object), "a new dashboard"); assert.match(await said(page), /2 rows are in\. The columns aren't the same, so this is a new dashboard\. Undo brings back the last one\./);
  await press(page, "Undo"); await until(page, ({ views }) => views.length === shown.length, "the last one"); assert.deepEqual(await titles(page), shown); assert.match(await page.evaluate(() => window.ed.code()), /next\.csv/);
  await page.close();
});

test("rows without a date are counted out loud, and a later file moves a saved dashboard's date", async () => {
  const { page } = await start({ data: `month,visits\n${"2026-10,5\n".repeat(10)}2026-11,6\nsoon,7`, file: "v.csv" });
  assert.match(await said(page), /^11 rows are in\. 1 has no date that can be read, so it's left out\.$/); await side(page).getByText("v.csv: 11 rows are in. 1 has no date").waitFor();
  await few(page, 1); const saved = await setup(page); assert.equal(saved.asOf, "2026-11");
  const { page: other } = await start({ setup: saved, data: "month,visits\n2026-10,5\n2026-12,6", file: "v.csv" }); assert.equal((await setup(other)).asOf, "2026-12"); assert.equal((await setup(other)).views.length, saved.views.length);
  const { page: older } = await start({ setup: { ...saved, asOf: "2026-12-31" }, data: "month,visits\n2026-10,5", file: "v.csv" }); assert.equal((await setup(older)).asOf, "2026-12-31");
  await page.close(); await other.close(); await older.close();
});

test("data that doesn't fit waits for a file, for an app too, and a second builder takes the first one's place", async () => {
  const { page } = await start({ data: "only one line" }); await ed(page).getByText("There are no rows here.").waitFor(); assert.equal(await setup(page), undefined); await page.close();
  const { page: first } = await sample("budget.txt"); await few(first, 2); const saved = await setup(first);
  const { page: other } = await start({ setup: saved, data: FILES["moves.csv"]!, file: "moves.csv" }); await ed(other).getByText("The saved dashboard needs columns this data doesn't have").waitFor(); await ed(other).getByText(/^It needs these columns/).waitFor();
  assert.equal(await first.evaluate(async setup => window.ed.open(setup as never), saved as object), true);
  await first.evaluate(async () => { const was = window.ed, { builder } = window.scrutable; window.ed = await builder(document.getElementById("charts")!, { data: "a,b\nx,1" }); was.remove(); });
  await side(first).getByRole("heading", { name: "Setup", exact: true }).waitFor(); assert.ok((await setup(first)).columns);
  await first.close(); await other.close();
});

test("quick changes all land on the chart they were for", async () => {
  const { page } = await sample("employees_by_month.csv"); await few(page);
  const [first, second, third, fourth] = (await titles(page)) as [string, string, string, string], panel = side(page);
  /** Everything at once, with no time to draw in between. */
  const quickly = (...names: string[]) => page.evaluate(names => { const root = document.querySelector("#charts")!.shadowRoot!, all = [root, root.querySelector(".ed-stage > div")!.shadowRoot!]; for (const name of names) { const found = all.flatMap(part => [...part.querySelectorAll("button")]).find(b => (b.getAttribute("aria-label") ?? b.textContent) === name); if (!found) throw new Error(`No ${name}`); found.click(); } }, names);
  await press(page, `Edit: ${first}`); await quickly("Later", "Later"); await until(page, ({ views }) => views[2]!.title === first, "moved two places");
  await press(page, "Undo"); await press(page, "Undo"); await until(page, ({ views }) => views[0]!.title === first, "back again"); assert.equal(await panel.getByLabel("Title").inputValue(), first, "the same chart's settings are open");
  await quickly("Remove", "Remove"); await until(page, ({ views }) => views.length === 3, "one is gone"); await press(page, "Setup"); await press(page, "Undo"); await until(page, ({ views }) => views.length === 4, "only one was"); await press(page, "Build");
  // A title that's typed, and then another chart's settings or Done.
  await press(page, `Edit: ${first}`); await panel.getByLabel("Title").fill("Typed"); await press(page, `Edit: ${second}`); await until(page, ({ views }) => views[0]!.title === "Typed", "its own title"); assert.deepEqual(await titles(page), ["Typed", second, third, fourth]); assert.equal(await panel.getByLabel("Title").inputValue(), second);
  // A click takes people a moment, and the title before it is drawn only once it's over.
  const slowly = async (button: Locator) => { const box = (await button.boundingBox())!; await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(250); await page.mouse.up(); };
  await panel.getByLabel("Title").fill("Typed again"); await slowly(ed(page).getByRole("button", { name: `Edit: ${third}`, exact: true })); await until(page, ({ views }) => views[1]!.title === "Typed again", "its title after a slow click"); assert.equal(await panel.getByLabel("Title").inputValue(), third);
  await press(page, "Edit: Typed again"); await panel.getByLabel("Title").fill("Another"); await press(page, "Done"); await until(page, ({ views }) => views[1]!.title === "Another", "what was typed before Done");
  await panel.getByRole("button", { name: /^Dual Axis/ }).click(); await until(page, ({ views }) => views.length === 5, "a fifth");
  const both = panel.getByRole("group", { name: "Numbers" }), was = (await setup(page)).views[4]!.values as string[]; await both.getByLabel("First").selectOption(was[1]!); await until(page, ({ views }) => String(views[4]!.values) === String(was.toReversed()), "the two swapped");
  await page.close();
});

test("a saved dashboard that doesn't fit can be put away, and a date is one change", async () => {
  const { page } = await sample("budget.txt"); await few(page, 2); const saved = await setup(page);
  assert.equal(await page.evaluate(saved => window.ed.open({ ...saved, columns: { Nope: { type: "category", label: "Nope" } }, views: [] } as never), saved as object), false);
  await press(page, "Keep the data I have"); await press(page, "Use other data");
  await ed(page).locator("input[type=file]").first().setInputFiles({ name: "b.csv", mimeType: "text/csv", buffer: Buffer.from("day,n\n03/04/2026,1\n05/04/2026,2") }); await until(page, ({ columns }) => "day" in (columns as object), "the other file");
  const many = await page.evaluate(() => window.saved.length); const day = side(page).getByLabel("The date it describes");
  // WebKit here has no parts to type in, so it gets the whole date.
  if (process.env.BROWSER === "webkit") await day.fill("2027-03-15"); else { await day.focus(); await page.keyboard.type("03152027"); }
  await day.press("Enter");
  await until(page, ({ asOf }) => asOf === "2027-03-15", "the date"); assert.equal(await page.evaluate(() => window.saved.length), many + 1, "not one for each digit"); await press(page, "Undo"); await until(page, ({ asOf }) => asOf === "2026-05-04", "the last date");
  await side(page).getByLabel(/^The day comes before/).check(); await until(page, ({ asOf }) => asOf === "2026-04-05", "the last date, read the other way");
  await page.close();
});

test("an app's own mistake, or taking the builder away while it works, leaves nothing behind", async () => {
  const { page } = await start(); const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  const after = await page.evaluate(async text => {
    const { builder } = window.scrutable, box = document.createElement("div"), calls: unknown[] = []; document.body.append(box);
    const made = await builder(box, { data: text, onChange: () => { throw new Error("storage is full"); } }), works = made.code().length > 0;
    const other = builder(box, { data: text, onChange: setup => calls.push(setup) }); await Promise.resolve(); const ed = await other; calls.length = 0;
    const opening = ed.open(ed.setup!); ed.remove(); await opening; return { works, calls: calls.length, left: box.shadowRoot!.childElementCount };
  }, FILES["budget.txt"]!);
  assert.deepEqual(after, { works: true, calls: 0, left: 0 }); for (let i = 0; i < 50 && !errors.length; i++) await page.waitForTimeout(40);
  assert.ok(errors.some(text => text.includes("storage is full")), `it says ${JSON.stringify(errors)}`);
  await page.close();
});

test("the builder's own page works under its own rules, with each example file", async () => {
  const { page, complaints } = await browser.open("/playground/builder/", { viewport: { width: 1280, height: 900 } }), ed = page.locator("#builder");
  page.setDefaultTimeout(8000);
  await ed.getByText("Start with your data").waitFor(); assert.deepEqual(await axe(page, "body"), []);
  // What search engines read: its own address, and a site map with both pages.
  const head = await page.evaluate(() => ({ title: document.title, own: document.querySelector<HTMLLinkElement>("link[rel=canonical]")!.href, about: document.querySelector("script[type='application/ld+json']")!.textContent! }));
  assert.match(head.title, /^Dashboard builder: .* · Scrutable$/); assert.equal(JSON.parse(head.about).url, head.own);
  const map = await (await page.request.get(new URL("../sitemap.xml", page.url()).href)).text(); assert.deepEqual([...map.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, at]) => at), ["https://scrutable.awrylabs.com/", head.own]);
  assert.match(await (await page.request.get(new URL("../robots.txt", page.url()).href)).text(), /^Allow: \/$[^]*^Sitemap: https:\/\/scrutable\.awrylabs\.com\/sitemap\.xml$/m);
  const names = await ed.locator(".ed-start .ed-row button").allInnerTexts(); assert.ok(names.length > 3);
  for (const name of names) {
    await ed.getByRole("button", { name, exact: true }).click(); await ed.getByRole("button", { name: "Build", exact: true }).click(); await ed.getByRole("button", { name: "Start with a few charts" }).click(); await ed.locator(".ed-bar").nth(2).waitFor();
    assert.equal(await ed.locator(".ed-bar").count(), /steps/.test(name) ? 3 : 4, `${name} has enough for a first dashboard`); assert.deepEqual(await axe(page, "body"), [], name);
    await ed.getByRole("button", { name: "Setup", exact: true }).click(); await ed.getByRole("button", { name: "Use other data" }).click();
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(complaints, []);
  await page.getByRole("link", { name: "the playground" }).click(); await page.getByRole("link", { name: "the dashboard builder" }).click(); await ed.getByText("Start with your data").waitFor();
  await page.close();
});
