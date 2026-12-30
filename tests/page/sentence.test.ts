// An app's own sentences, filled in from what's on screen.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

/** Four months. North goes 100, 130, 90, 120, and each name after it is half of the one before. Gives back why, when the views are refused. */
const show = (page: Page, views: object[], { names = ["North", "South"], hide }: { names?: string[]; hide?: number } = {}) => page.evaluate(async ({ views, names, hide }) => {
  const { table, dashboard } = window.scrutable, rows = [100, 130, 90, 120].flatMap((n, m) => names.map((area, i) => ({ month: `2026-0${m + 1}`, area, n: n / 2 ** i })));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Said", views: views as DashboardSpec["views"], filters: ["area"], look: { motion: "reduced" }, table: table({
      source: "Test", asOf: "2026-04-30", date: "month", ...(hide && { hide: { below: hide, count: "n" } }), columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" },
        n: { type: "number", label: "Riders", format: ",.0f", across: "sum", overTime: "last" }, plan: { type: "number", label: "Plan", format: ",.0f", across: "sum", overTime: "last" } },
    }, { month: rows.map(r => r.month), area: rows.map(r => r.area), n: rows.map(r => r.n), plan: rows.map(() => 50) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, names, hide });
const summary = (page: Page, title: string) => view(page, title).locator(".caveats[data-summary]").textContent();
const TREND = { kind: "trend", title: "Trend", value: "n", sentence: "Trend goes from {value.earliest} to {value.latest}, with a highest value of {value.highest} in {date.highest}." };

test("a sentence is filled in from what's showing, and again after a filter", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [TREND,
    { kind: "bars", title: "Bars", value: "n", by: "area", sentence: "{name.highest} has the most, {value.highest}, and {name.lowest} the fewest, {value.lowest}." },
    { kind: "number", title: "One", value: "n", compare: "plan", sentence: "{value} rode, and the plan was {compare}. {dates}." }, { kind: "gauge", title: "Dial", value: "n", target: { min: 40 }, sentence: "{value} of at least {target.min}." }]), "");
  assert.match((await summary(page, "Trend"))!, /^Trend goes from 150 to 180, with a highest value of 195 in Feb 2026\./);
  assert.match((await summary(page, "Bars"))!, /^North has the most, 120, and South the fewest, 60\./);
  assert.match((await summary(page, "One"))!, /^180 rode, and the plan was 100\. .*Apr 2026\./);
  assert.match((await summary(page, "Dial"))!, /^180 of at least 40\./);
  await page.evaluate(() => window.board.filter("area", ["South"]));
  assert.match((await summary(page, "Trend"))!, /^Trend goes from 50 to 60, with a highest value of 65 in Feb 2026\./);
  await view(page, "Trend").getByRole("button", { name: "Info: Trend" }).click();
  assert.match((await view(page, "Trend").textContent())!, /In shortTrend goes from 50 to 60/);
  assert.deepEqual([await failed(page), await axe(page), complaints], [[], [], []]);
  await page.close();
});

test("with several lines, each has its own sentence", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TREND, by: "area", sentence: "{name}: {value.lowest} to {value.highest}." }, { kind: "lines", title: "Lines", values: ["n", "plan"], sentence: "{name} ends at {value.latest}." }]);
  assert.match((await summary(page, "Trend"))!, /^North: 90 to 130\. South: 45 to 65\./);
  assert.match((await summary(page, "Lines"))!, /^Riders ends at 180\. Plan ends at 100\./);
  await page.close();
});

test("the built-in sentence comes back when a number can't be said", async () => {
  const { page } = await browser.open("/try");
  // South's lowest is hidden, so nobody can say what its lowest is.
  await show(page, [{ ...TREND, by: "area", sentence: "{name}: lowest {value.lowest}." }, { kind: "bars", title: "Bars", value: "n", by: "area", sentence: "The fewest: {name.lowest}." }], { hide: 62 });
  assert.match((await summary(page, "Trend"))!, /^The number for Apr 2026 is hidden\./);
  assert.match((await summary(page, "Bars"))!, /^There's nothing to show/);
  // The fewest could be one of the others.
  const names = Array.from({ length: 14 }, (_, i) => `N${i}`);
  await show(page, [{ kind: "bars", title: "Bars", value: "n", by: "area", sentence: "The fewest: {name.lowest}." }, { kind: "bars", title: "Most", value: "n", by: "area", sentence: "The most: {name.highest}." }], { names });
  assert.match((await summary(page, "Bars"))!, /Lowest shown/);
  assert.match((await summary(page, "Most"))!, /^The most: N0\./);
  // With small counts hidden, a hidden bar inside "Others" could be the highest, so neither sentence says that one is.
  assert.equal(await show(page, [{ kind: "bars", title: "Most", value: "n", by: "area", sentence: "The most: {name.highest}." }], { names, hide: 2 }), "");
  assert.match((await summary(page, "Most"))!, /^Highest shown: N0/);
  // A fixed target isn't for part of the total.
  await show(page, [{ kind: "number", title: "One", value: "n", target: { min: 40 }, sentence: "At least {target.min}." }]);
  await page.evaluate(() => window.board.filter("area", ["South"]));
  assert.match((await summary(page, "One"))!, /^The target is for the unfiltered total/);
  await page.close();
});

test("small charts can have their own sentences, on the page and when they open", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ kind: "table", title: "All", by: "area", columns: [{ kind: "trend", title: "Over time", value: "n", sentence: "{name} went from {value.earliest} to {value.latest}." }] }]);
  const cell = view(page, "All").locator('button.cell[data-name="South"]');
  assert.match((await cell.locator(".said").textContent())!, /South went from 50 to 60\./);
  await cell.click();
  assert.match((await page.locator("#charts dialog[open] [data-summary]").textContent())!, /^South went from 50 to 60\./);
  await page.close();
});

test("a sentence that couldn't be filled in is refused, with what to use", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, message] of [
    [{ ...TREND, sentence: "Up to {value.max}." }, /The sentence of "Trend" has \{value\.max\}, which this chart doesn't have\. Use \{value\.earliest\}, \{value\.latest\}, .* or \{dates\}\./],
    [{ ...TREND, sentence: "At {target.min}." }, /\{target\.min\}/], [{ ...TREND, sentence: "It went up." }, /has nothing in braces, so it would stay the same/], [{ ...TREND, sentence: "{value.latest} {" }, /brace without its pair/],
    [{ ...TREND, sentence: 5 }, /has the sentence "5"/], [{ kind: "distribution", title: "Spread", value: "n", sentence: "{value}" }, /can't have a sentence of its own\. Use trend/],
    [{ kind: "table", title: "All", by: "area", columns: [{ kind: "bars", value: "n", sentence: "{value.highest}" }] }, /"All" has a sentence for "Riders", and a bar chart can't have one when it's small\. Leave it out, or use trend, gauge, level or number/],
    [{ kind: "multiples", title: "Each", by: "area", chart: { kind: "distribution", value: "n", sentence: "{value}" } }, /use trend, gauge or level\./],
  ] as const) assert.match(await show(page, [spec]), message, JSON.stringify(spec));
  await page.close();
});
