// Titles and headings that follow the filters.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, said, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const VIEWS = [{ kind: "title", title: "{state} at a glance" }, { kind: "number", title: "{state} population", value: "n" }, { kind: "trend", title: "{state} over time, {dates}", value: "n" }, { kind: "title", title: "By state" }, { kind: "bars", title: "Every state", value: "n", by: "state" }, { kind: "map", title: "Map of {state}", value: "n", by: "state", places: "states" }];
const show = (page: Page, views: object[] = VIEWS, title = "{state}: people") => page.evaluate(async ({ views, title }) => {
  const { table, dashboard, usStates } = window.scrutable, names = ["Maine", "New Hampshire", "Ohio"], months = ["2026-10", "2026-11", "2026-12"], rows = months.flatMap(m => names.map((s, i) => [m, s, 10 * (i + 1)] as const));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title, filters: ["state"], look: { motion: "reduced" }, views: JSON.parse(JSON.stringify(views), (_, v) => v === "states" ? usStates : v), table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, state: { type: "category", label: "State" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } }, { month: rows.map(r => r[0]), state: rows.map(r => r[1]), n: rows.map(r => r[2]) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, title });
const heads = (page: Page) => page.locator("#charts").evaluate(e => [...e.shadowRoot!.querySelectorAll("h2, h3, h4")].filter(h => h.checkVisibility()).map(h => `${h.localName} ${h.textContent}`));
/** Every label with a title in it. */
const labels = (page: Page) => page.locator("#charts").evaluate(e => [...e.shadowRoot!.querySelectorAll(".view [aria-label]")].map(l => l.getAttribute("aria-label")!));
const keep = (page: Page, ...names: string[]) => page.evaluate(names => window.board.filter("state", names), names);

test("titles say all of them, the one that's chosen, or how many", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page), "");
  assert.deepEqual(await heads(page), ["h2 All states: people", "h3 All states at a glance", "h4 All states population", "h4 All states over time, Oct 2026 to Dec 2026", "h3 By state", "h4 Every state", "h4 Map of all states"]);
  await keep(page, "New Hampshire");
  assert.deepEqual((await heads(page)).slice(0, 3), ["h2 New Hampshire: people", "h3 New Hampshire at a glance", "h4 New Hampshire population"]);
  await keep(page, "Ohio", "Maine");
  assert.equal((await heads(page))[2], "h4 Selected states (2) population");
  await page.evaluate(() => window.board.dates("2026-11", "2026-11")); assert.match((await heads(page))[3]!, /, Nov 2026$/);
  await page.evaluate(() => window.board.clear()); assert.equal((await heads(page))[2], "h4 All states population");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("every button, table and file follows the title", async () => {
  const { page } = await browser.open("/try");
  await show(page); await keep(page, "Ohio");
  const all = await labels(page);
  assert.ok(!all.some(l => /[{}]|All states/.test(l)), all.join("\n"));
  for (const label of ["Table: Ohio population", "Full size: Ohio population", "Clear filters: Ohio population. Filtered to State: Ohio", "Map: Map of Ohio. Use the arrow keys, or type the start of a name."]) assert.ok(all.includes(label), label);
  assert.ok(all.some(l => /^(Go through the dates|Next date): Ohio over time/.test(l)));
  const charts = page.locator("#charts");
  await charts.getByRole("button", { name: "Table: Ohio population" }).click();
  assert.match((await charts.locator("caption:visible").first().textContent())!, /^Ohio population\./);
  await keep(page, "Maine"); assert.match((await charts.locator("caption:visible").first().textContent())!, /^Maine population\./);
  await charts.getByRole("button", { name: "Menu: Maine population" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), charts.getByRole("button", { name: "Download numbers (CSV)" }).click()]);
  assert.match(file.suggestedFilename(), /^maine-population-/); assert.match((await said(page))!, /^Maine population: /);
  await charts.getByRole("button", { name: "Full size: Maine population" }).click();
  assert.equal(await charts.locator("dialog").getAttribute("aria-label"), "Maine population");
  await keep(page, "Ohio"); assert.equal(await charts.locator("dialog").getAttribute("aria-label"), "Ohio population");
  await page.close();
});

test("a date in a title moves with the play button, in an open table too", async () => {
  const { page } = await browser.open("/try"), charts = page.locator("#charts");
  await show(page, [{ kind: "trend", title: "People, {dates}", value: "n" }]);
  await charts.getByRole("button", { name: /^Table: People/ }).click();
  await charts.getByRole("button", { name: /^(Next date|Go through the dates): People/ }).click();
  await page.waitForFunction(() => /People, Oct 2026$/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("h3")!.textContent!));
  assert.match((await charts.locator("caption:visible").first().textContent())!, /^People, Oct 2026\./);
  await charts.getByRole("button", { name: /^Menu: People/ }).click();
  const long = page.waitForEvent("download"); await charts.getByRole("button", { name: "Download numbers (CSV)" }).click(); assert.equal((await long).suggestedFilename().startsWith("people-oct-2026-"), true);
  await show(page, [{ kind: "trend", title: "People ".repeat(60).trim(), value: "n" }]);
  await charts.getByRole("button", { name: /^Menu: People/ }).click();
  const file = page.waitForEvent("download"); await charts.getByRole("button", { name: "Download numbers (CSV)" }).click(); assert.ok((await file).suggestedFilename().length < 120, "a file's name stays short");
  await page.close();
});

test("mistakes are refused, headings are real ones, and both checkers pass", async () => {
  const { page } = await browser.open("/try");
  assert.match(await show(page, [{ kind: "number", title: "{region} people", value: "n" }], "People"), /has \{region\}.*Use \{state\} or \{dates\}/);
  assert.match(await show(page, [{ kind: "title", title: "Only a heading" }]), /needs at least one chart/); assert.match(await show(page, [{ kind: "title" }, VIEWS[1]!]), /it needs a title/); assert.match(await show(page, [{ kind: "title", title: "A", value: "n" }, VIEWS[1]!]), /"value"/);
  assert.match(await show(page, [{ kind: "table", title: "Small", by: "state", columns: [{ kind: "trend", title: "{state}", value: "n" }] }]), /only a whole chart's title can follow the filters/);
  assert.equal(await show(page), ""); await keep(page, "Ohio");
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  await page.close();
});
