// Targets, comparisons and projections: what they draw, what they say, and what they refuse.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const DATES = ["2026-01", "2026-02", "2026-03", "2026-04", "2027-01", "2027-02"];
/** Two areas over four real months and two projected ones. Everything in South is double what's in North. */
const NORTH = { n: [10, 20, 30, 24, null, null], of: [40, 40, 40, 40, null, null], plan: [12, 18, 30, 20, null, null], guess: [null, null, null, null, 26, 28], low: [null, null, null, null, 20, 18], high: [null, null, null, null, 32, 38] };
/** Puts these views on the page. Returns why, when they're refused. */
const show = (page: Page, views: object[]) => page.evaluate(async ({ views, DATES, NORTH }) => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
  const data = Object.fromEntries(Object.entries(NORTH).map(([name, values]) => [name, [...values, ...values.map(v => v === null ? null : v * 2)]]));
  try {
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Small", views: views as DashboardSpec["views"], filters: ["area"],
      table: table({ source: "Test", asOf: "2026-04-30", date: "day", columns: { day: { type: "date", label: "Day" }, area: { type: "category", label: "Area" }, n: number("Cases"), of: number("Out of"), plan: number("Plan"), guess: number("Expected"), low: number("Low"), high: number("High") },
        rates: { rate: { label: "Share", format: ".0%", divide: ["n", "of"] } } }, { day: [...DATES, ...DATES], area: [...DATES.map(() => "North"), ...DATES.map(() => "South")], ...data }),
    });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, DATES, NORTH });
const says = (page: Page) => page.locator("#charts .view p[data-summary]").last().textContent();
const north = (page: Page) => page.evaluate(() => window.board.filter("area", ["North"]));
const cells = async (page: Page) => {
  await page.locator("#charts .tools button[aria-pressed=false]").click();
  return page.locator("#charts table tr").evaluateAll(rows => rows.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent)));
};
const trend = { kind: "trend", title: "Trend" }, bars = { kind: "bars", title: "Bars", by: "area" }, one = { kind: "number", title: "One" };

test("a target is a minimum, a maximum or a range, and the edges count as met", async () => {
  const { page } = await browser.open("/try");
  for (const [target, words] of [
    [{ min: 0.6 }, /^Meets the minimum of 60 percent\.$/], [{ min: 0.61 }, /^Below the minimum of 61 percent\.$/],
    [{ max: 0.6 }, /^Within the maximum of 60 percent\.$/], [{ max: 0.5 }, /^Above the maximum of 50 percent\.$/],
    [{ min: 0.5, max: 0.7 }, /^Within the target range of 50 percent to 70 percent\.$/], [{ min: 0.1, max: 0.2 }, /^Above the target range/], [{ min: 0.8, max: 0.9 }, /^Below the target range/],
  ] as const) {
    // 24 of 40 in North.
    assert.equal(await show(page, [{ ...one, value: "rate", target }]), "");
    await north(page);
    assert.match((await says(page))!, words, JSON.stringify(target));
  }
  await page.close();
});

test("one fixed number is put away when filters change what a total covers, and a column follows them", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...one, value: "n", target: { min: 70 } }]);
  assert.equal(await says(page), "Meets the minimum of 70."); // 24 and 48.
  await north(page);
  assert.equal(await says(page), "The target is for everything, so it's hidden while filters are on.");
  await show(page, [{ ...one, value: "n", target: { min: "plan" } }]);
  assert.equal(await says(page), "Meets the minimum of 60.");
  await north(page);
  assert.equal(await says(page), "Meets the minimum of 20.");
  // Bars ignore their own filter, so their target stays.
  await show(page, [{ ...bars, value: "n", target: { min: 30 } }]);
  await north(page);
  assert.match((await says(page))!, /1 of 2 bars meet the minimum of 30\.$/);
  await page.close();
});

test("the table and the file have the target, the difference and the projections", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...trend, value: "rate", target: { min: 0.5 } }]);
  await north(page);
  assert.match((await says(page))!, /Meets the minimum of 50 percent in Apr 2026\. The target was met on 3 of 4 dates\.$/);
  assert.deepEqual((await cells(page)).slice(0, 3), [["Date", "Share", "Minimum", "Target"], ["Jan 2026", "25%", "50%", "Below"], ["Feb 2026", "50%", "50%", "Met"]]);

  await show(page, [{ ...trend, value: "n", compare: "plan" }]);
  await north(page);
  assert.match((await says(page))!, /4 above plan in Apr 2026\. Above plan on 2 of 4 dates\.$/);
  assert.deepEqual((await cells(page)).slice(1), [["Jan 2026", "10", "12", "−2"], ["Feb 2026", "20", "18", "+2"], ["Mar 2026", "30", "30", "0"], ["Apr 2026", "24", "20", "+4"]]);

  await show(page, [{ ...trend, value: "n", projection: { value: "guess", ranges: [{ level: 95, low: "low", high: "high" }] } }]);
  assert.match((await says(page))!, /Projected to be 84 in Feb 2027\. Ranges can't be added up, so they're hidden where several rows are combined\.$/);
  await north(page);
  assert.match((await says(page))!, /^Cases: 24 in Apr 2026, up from 10 in Jan 2026\. Projected to be 28 in Feb 2027, with a 95% range of 18 to 38\.$/);
  assert.deepEqual((await cells(page)).slice(4), [["Apr 2026", "24", "", ""], ["Jan 2027 (projected)", "26", "20", "32"], ["Feb 2027 (projected)", "28", "18", "38"]]);
  await page.getByRole("button", { name: "Menu: Trend" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download numbers (CSV)" }).click()]);
  const lines = (await readFile(await file.path(), "utf8")).split("\r\n");
  assert.equal(lines[0], "\ufeffDate,Cases,\"95% range, low\",\"95% range, high\",Projected");
  assert.deepEqual([lines[4], lines[6]], ["2026-04,24,,,No", "2027-02,28,18,38,Yes"]);
  await page.close();
});

test("projections stay out of the date menus and every other chart", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...trend, value: "n", projection: { value: "guess" } }, { ...one, value: "n" }]);
  assert.equal(await page.locator("#charts select").nth(1).locator("option").last().textContent(), "Apr 2026");
  assert.equal(await page.locator("#charts .number").textContent(), "72");
  assert.equal(await page.locator("#charts .future").count(), 1);
  await page.evaluate(() => window.board.dates("2026-01", "2026-03"));
  assert.equal(await page.locator("#charts .future").count(), 0, "they only follow the newest real date");
  await page.close();
});

test("shading changes sides exactly where the lines cross", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...trend, value: "n", compare: "plan" }]);
  await north(page);
  const ends = await page.locator("#charts svg > .over, #charts .trend > svg > .under").evaluateAll(all => all.map(p => { const box = (p as SVGPathElement).getBBox(); return [box.x, box.x + box.width]; }));
  const [over, under] = [ends[0]!, ends[1]!];
  assert.ok(under[0]! <= over[0]! && under[1]! <= over[1]!, "both are drawn across the same dates");
  await page.close();
});

for (const [name, options] of Object.entries({ light: {}, dark: { colorScheme: "dark" }, phone: { viewport: { width: 320, height: 700 } }, "forced colors": { forcedColors: "active" } } as const))
  test(`targets, comparisons and projections pass both checkers in ${name}`, async () => {
    const { page, complaints } = await browser.open("/try", options);
    const views = [
      { ...trend, value: "rate", target: { min: 0.4, max: 0.6 } }, { ...trend, title: "Lines", value: "rate", by: "area", target: { max: 0.6 }, projection: { value: "guess" } }, { ...trend, title: "Plan", value: "n", compare: "plan" },
      { ...trend, title: "Ahead", value: "n", projection: { value: "guess", ranges: [{ level: 80, low: "low", high: "high" }, { level: 95, low: "low", high: "high" }] } },
      { ...bars, value: "n", target: { min: 10, max: "plan" } }, { ...bars, title: "Against", value: "n", compare: "plan" }, { ...one, value: "n", compare: "plan" },
    ];
    assert.equal(await show(page, views), "");
    await north(page);
    for (const look of [{}, { contrast: "high", textures: true }] as const) {
      await page.evaluate(look => window.board.look(look), look);
      assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
      assert.deepEqual(await axe(page), []);
    }
    assert.deepEqual(complaints, []);
    await page.close();
  });

test("settings that can't work are refused, with a way to fix them", async () => {
  const { page } = await browser.open("/try");
  const range = { level: 95, low: "low", high: "high" };
  for (const [view, words] of [
    [{ ...trend, value: "n", target: { min: 1 }, compare: "plan" }, /a target or a comparison, and not both/], [{ ...trend, value: "n", target: {} }, /needs a min, a max or both/],
    [{ ...trend, value: "n", target: { min: 5, max: 1 } }, /min above its max/], [{ ...trend, value: "n", target: { min: "nope" } }, /"nope" isn't a number column/], [{ ...trend, value: "n", target: { min: NaN } }, /Use a number/],
    [{ ...trend, value: "n", by: "area", compare: "plan" }, /use bars/], [{ ...trend, value: "n", by: "area", target: { min: "plan" } }, /one number for all of them/], [{ ...bars, value: "n", projection: { value: "guess" } }, /Only a trend can/],
    [{ ...trend, value: "n", by: "area", projection: { value: "guess", ranges: [range] } }, /no room for ranges/], [{ ...trend, value: "n", projection: { value: "guess", ranges: [range, range, range] } }, /up to 2 ranges/],
    [{ ...trend, value: "n", projection: { value: "guess", ranges: [{ ...range, level: 100 }] } }, /such as 95/], [{ ...trend, value: "n", projection: { value: "guess", ranges: [{ ...range, low: "rate" }] } }, /is a rate/], [{ ...trend, value: "n", goal: 5 }, /isn't a setting/],
  ] as const) assert.match(await show(page, [view]), words, JSON.stringify(view));
  await page.close();
});
