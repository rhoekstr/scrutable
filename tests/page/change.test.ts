// Before and after: two dots for each name, their numbers, and what they say.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type Pair = [was: number | null, now: number | null, plan?: number];
/** One goes up, one goes down, one stays, and one is new. */
const AREAS: Record<string, Pair> = { North: [100, 150, 120], South: [120, 90, 100], East: [70, 70, 70], West: [null, 60, 80] };
const CHANGE = { kind: "change", title: "Changes", value: "n", by: "area" }, PLAN = { ...CHANGE, title: "Against the plan", compare: "plan" };
const SMALL = { kind: "table", title: "Small", by: "area", columns: [{ kind: "change", value: "n" }, { kind: "change", title: "Plan", value: "n", compare: "plan" }] };
/** One number for each area, in two Decembers. Gives back why, when the views are refused. */
const show = (page: Page, views: object[], { areas = AREAS, hide, look, at = "2026-12" }: { areas?: Record<string, Pair>; hide?: number; look?: object; at?: string } = {}) => page.evaluate(async ({ views, areas, hide, look, at }) => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
  const rows = Object.entries(areas).flatMap(([area, [was, now, plan = 1]]) => [["2025-12", was], ["2026-12", now]].flatMap(([month, n]) => n === null ? [] : [{ month: month as string, area, n: n as number, plan, all: 200 }]));
  const read = <K extends keyof typeof rows[number]>(name: K) => rows.map(r => r[name]);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Two years", views: views as DashboardSpec["views"], filters: ["area"], look: { motion: "reduced", ...look }, table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "n" } }),
      columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, n: number("People"), plan: number("Plan"), all: number("Everyone") }, rates: { rate: { label: "Share", format: ".0%", divide: ["n", "all"] } } }, { month: read("month"), area: read("area"), n: read("n"), plan: read("plan"), all: read("all") }) });
    await window.board.dates(at, at);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, areas, hide, look, at });
const rowsIn = (page: Page, title = "Changes") => view(page, title).locator(".asked > li").evaluateAll(all => all.map(li => [li.querySelector(".ask span:not(.tick)")!.textContent, ...[...li.querySelectorAll("strong")].map(e => e.textContent)]));
/** Where each dot is, as a number on the scale. */
const dots = (page: Page, title = "Changes") => view(page, title).locator(".pairs").evaluate(chart => {
  const middle = (e: Element) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2; }, [a, b] = [...chart.querySelectorAll<HTMLElement>(".axis .track > span")].filter((_, i, all) => !i || i === all.length - 1) as [HTMLElement, HTMLElement], [low, high] = [a, b].map(e => Number(e.textContent!.replace(/,/g, ""))) as [number, number];
  return [...chart.querySelectorAll(".asked > li")].map(li => [".was", ".dot:not(.was)"].map(name => { const dot = li.querySelector<HTMLElement>(name)!; return dot.hidden ? null : Math.round(low + (middle(dot) - middle(a)) / (middle(b) - middle(a)) * (high - low)); }));
});
const summary = (page: Page, title = "Changes") => view(page, title).locator("[data-summary]").textContent();

test("every name has where it was, where it is and how it changed", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [CHANGE]), "");
  assert.deepEqual(await rowsIn(page), [["North", "100", "150", "▲ 50.0%"], ["South", "120", "90", "▼ 25.0%"], ["East", "70", "70", "No change"], ["West", "No data", "60", "No data"]]);
  assert.deepEqual(await dots(page), [[100, 150], [120, 90], [70, 70], [null, 60]], "the dots are where the scale says");
  assert.deepEqual(await view(page, "Changes").locator(".heads > *").allTextContents().then(t => t.filter(Boolean)), ["Prior Year", "People", "Change"]);
  assert.deepEqual(await view(page, "Changes").locator(".marks li").allTextContents(), ["Prior Year (as of Dec 2025)", "People (as of Dec 2026)", "Up", "Down"]);
  assert.equal(await summary(page), "Largest rise shown: North, up 50 to 150. Largest fall shown: South, down 30 to 90. 1 of 3 rows are above the prior year.");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("it can compare with another column, and doesn't call that a change", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [PLAN, { ...CHANGE, title: "Rate", value: "rate" }]), "");
  assert.deepEqual((await rowsIn(page, "Against the plan"))[0], ["North", "120", "150", "▲ 30"]);
  assert.match((await summary(page, "Against the plan"))!, /^Farthest above plan: North, by 30, at 150\. Farthest below plan: West, by 20, at 60\. 1 of 4 rows are above plan\.$/);
  assert.deepEqual(await view(page, "Against the plan").locator(".marks li").allTextContents(), ["Plan", "People", "Above", "Below"]);
  assert.deepEqual((await rowsIn(page, "Rate"))[0], ["North", "50%", "75%", "▲ 25 points"]);
  await page.close();
});

test("what it says fits one name, no change and no earlier data", async () => {
  const { page } = await browser.open("/try"), say = async (areas: Record<string, Pair>, one: object = CHANGE, title?: string) => { assert.equal(await show(page, [one], { areas }), ""); return summary(page, title); };
  assert.match((await say({ North: [5, 5], South: [3, 3] }))!, /^None changed\./);
  assert.match((await say({ North: [5, 5] }))!, /^North didn't change\./);
  assert.match((await say({ North: [5, 5, 5], South: [3, 3, 3] }, PLAN, "Against the plan"))!, /^All are the same as plan\./);
  assert.match((await say({ North: [5, 8], South: [3, 4] }))!, /^Largest rise: North, up 3 to 8\. 2 of 2/);
  await show(page, [CHANGE], { at: "2025-12" });
  assert.match((await view(page, "Changes").innerText()), /has no prior period to compare with/);
  assert.deepEqual((await rowsIn(page))[0], ["South", "No data", "120", "No data"]);
  await page.close();
});

test("with many names, the rest are said and not drawn, so they don't stretch the scale", async () => {
  const { page } = await browser.open("/try");
  await show(page, [CHANGE], { areas: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`Area ${i + 1}`, [100 - i, 101 - i]])) });
  const rows = await rowsIn(page);
  assert.equal(rows.length, 11);
  assert.match(await view(page, "Changes").locator(".caveats").innerText(), /Others \(19\), not drawn: 1,\d{3}\./);
  assert.ok((await dots(page)).flat().every(at => at! >= 89 && at! <= 101));
  await page.close();
});

test("hidden counts stay hidden, on either side", async () => {
  const { page } = await browser.open("/try");
  await show(page, [CHANGE], { hide: 10, areas: { North: [100, 150], South: [3, 90], East: [70, 4], West: [80, 60] } });
  const text = await view(page, "Changes").innerText(), rows = Object.fromEntries((await rowsIn(page)).map(([name, ...rest]) => [name, rest]));
  assert.deepEqual([rows.South![0], rows.South![2], rows.East![1], rows.East![2]], ["Hidden", "Hidden", "Hidden", "Hidden"]);
  assert.doesNotMatch(text, /(^|\s)[34](\s|$)/);
  assert.match((await summary(page))!, /shown/);
  await page.close();
});

test("pointing at a row says both numbers, and pointing at a hollow dot says what it is", async () => {
  const { page } = await browser.open("/try"), tip = page.locator("#charts .tip:not([hidden])");
  await show(page, [CHANGE]);
  const chart = view(page, "Changes"), first = chart.locator(".asked > li").first();
  await first.locator(".dot:not(.was)").hover();
  assert.match((await tip.innerText()).replace(/\s+/g, " "), /North People 150 Prior Year 100 Difference \+50 Change \(%\) \+50\.0%/);
  await first.locator(".dot.was").hover();
  assert.match((await tip.innerText()).replace(/\s+/g, " "), /Prior Year \(as of Dec 2025\) 100/);
  await page.mouse.move(0, 0); await page.keyboard.press("Tab");
  await first.locator(".ask").focus();
  assert.match(await tip.innerText(), /North/);
  // A name filters the other charts, as it does everywhere.
  await first.locator(".ask").click();
  assert.equal(await first.locator(".ask").getAttribute("aria-pressed"), "true");
  await page.close();
});

test("an app's own sentence can name the largest rise and fall", async () => {
  const { page } = await browser.open("/try"), sentence = "{name.rise} grew by {change.rise} to {value.rise}, and {name.fall} lost {change.fall}.";
  const areas: Record<string, Pair> = { North: [100, 150], South: [120, 90], East: [70, 75] };
  await show(page, [{ ...CHANGE, sentence }], { areas });
  assert.equal(await summary(page), "North grew by 50 to 150, and South lost 30.");
  await show(page, [{ ...CHANGE, sentence }], { areas: { North: [100, 150], South: [80, 90] } });
  assert.match((await summary(page))!, /^Largest rise: North/, "nothing fell, so the built-in sentence is back");
  await page.close();
});

test("small ones work in a table, and open as the whole chart", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [SMALL]), "");
  const cell = view(page, "Small").locator("button.cell").first();
  assert.match((await cell.textContent())!, /North, people: 150\. .*Up 50\.0% from 100 in Dec 2025\./);
  assert.deepEqual(await cell.locator("svg [class]").evaluateAll(all => all.map(e => e.getAttribute("class"))), ["way", "open", "full"]);
  await cell.click();
  assert.equal((await page.locator("#charts [data-view=change] .asked > li").count()), 4);
  await page.close();
});

test("settings it can't use are refused", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, why] of [
    [{ ...CHANGE, earlier: false }, /needs something to compare with/], [{ ...CHANGE, target: { min: 5 } }, /is a before and after chart, which can't have a target/], [{ ...PLAN, earlier: true }, /and not both/],
    [{ ...CHANGE, by: undefined }, /needs by/], [{ ...CHANGE, sentence: "{name.jump}" }, /Use .*\{name\.rise\}/], [{ ...PLAN, value: "rate" }, /one is a rate/],
  ] as const) assert.match(await show(page, [spec]), why);
  await page.close();
});

test("it passes both checkers on every screen, with names colored elsewhere or not", async () => {
  for (const [name, screen] of SCREENS) for (const more of [[], [{ kind: "trend", title: "Trend", value: "n", by: "area" }]]) {
    const { page, complaints } = await browser.open("/try", screen);
    assert.equal(await show(page, [CHANGE, PLAN, SMALL, ...more]), "");
    assert.deepEqual(await axe(page), [], name); assert.deepEqual(await failed(page), [], name); assert.deepEqual(complaints, [], name);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    await page.close();
  }
});
