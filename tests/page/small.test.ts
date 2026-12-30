// Small tables where the right answer is known. Most of these were real bugs once.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type Data = { month?: string[]; c?: string[]; g?: string[][]; r?: string[]; n: (number | null)[]; d?: (number | null)[]; format?: string };
type Small = { data: Data; views: DashboardSpec["views"]; filters?: string[]; worker?: boolean; look?: DashboardSpec["look"] };

/** Puts a dashboard made from a few rows on the empty test page. */
async function show(page: Page, small: Small) {
  await page.evaluate(async ({ data, views, filters, worker, look }) => {
    const { table, dashboard } = window.scrutable, rows = data.n.length, all = <T>(value: T) => Array.from({ length: rows }, () => value);
    const number = { type: "number", label: "Count", format: data.format ?? ",.0f", across: "sum", overTime: "last" } as const;
    const made = table({
      source: "Test", asOf: "2026-12-31", date: "month",
      columns: { month: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, r: { type: "category", label: "Region" }, g: { type: "groups", label: "Group" }, n: number, d: { ...number, label: "Out of" } },
      rates: { rate: { label: "Rate", format: ".0%", divide: ["n", "d"] } },
    }, { month: data.month ?? all("2026-01"), c: data.c ?? all("A"), r: data.r ?? all("x"), g: data.g ?? all([]), n: data.n, d: data.d ?? all(1) });
    window.board = await dashboard(document.getElementById("charts")!, { title: "Small", table: made, views, filters, look, worker: worker ? "/scrutable-worker.js" : undefined });
  }, small);
}
const texts = (page: Page, selector: string) => page.locator(`#charts ${selector}`).allTextContents();
const refused = (page: Page, act: string) => page.evaluate(`(async () => { try { await (${act}); return "accepted"; } catch (error) { return error.name + ": " + error.message; } })()`) as Promise<string>;
const names = Array.from({ length: 14 }, (_, i) => `N${String(i).padStart(2, "0")}`);
const bars = { kind: "bars", title: "Bars", value: "n", by: "c" } as const, number = { kind: "number", title: "Number", value: "n" } as const, trend = { kind: "trend", title: "Trend", value: "n" } as const;

test("a bad filter is refused, and leaves everything as it was", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, { data: { month: ["2026-01", "2026-02", "2026-03", "2026-04"], c: ["A", "A", "A", "A"], n: [1, 2, 3, 4] }, views: [trend, bars, number] });
  const before = await texts(page, ".board");
  assert.match(await refused(page, `board.filter("Nope", ["x"])`), /^SpecError: "Nope" can't be filtered/);
  assert.match(await refused(page, `board.filter("r", ["x"])`), /^SpecError: "r" can't be filtered/);
  assert.match(await refused(page, `board.filter("c", ["Aa"])`), /^SpecError: "c" has no "Aa"/);
  assert.match(await refused(page, `board.dates("2030-01", "2030-02")`), /^SpecError: There is no data from/);
  assert.deepEqual(await texts(page, ".board"), before);

  // A good change made at the same moment as a bad one still counts.
  await page.evaluate(async () => { const good = window.board.dates("2026-03", "2026-04"); await window.board.filter("r", ["x"]).catch(() => {}); await good; });
  await page.locator("#charts .bar").first().click();
  assert.match((await texts(page, "[data-view=trend] [data-summary]"))[0]!, /4 in Apr 2026, up from 3 in Mar 2026/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("dates outside the table move to the nearest ones", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { month: ["2026-01", "2026-02", "2026-03"], n: [1, 2, 3] }, views: [trend] });
  await page.evaluate(() => window.board.dates("2025-01", "2026-02"));
  assert.match((await texts(page, ".active"))[0]!, /^Jan 2026 to Feb 2026 ✕$/);
  assert.deepEqual(await page.locator("#charts select").evaluateAll(all => all.map(s => (s as HTMLSelectElement).value)), ["2026-01", "2026-02"]);
  await page.close();
});

test("a new dashboard replaces the old one, and the old one can't erase it", async () => {
  const { page } = await browser.open("/try");
  const small = { data: { n: [1] }, views: [number], worker: true };
  await show(page, small);
  await page.evaluate(() => { Object.assign(window, { old: window.board }); });
  await show(page, { ...small, data: { n: [2] } });
  await page.evaluate(() => (window as unknown as { old: Window["board"] }).old.remove());
  assert.deepEqual(await texts(page, ".number"), ["2"]);
  assert.match(await refused(page, `old.filter("c", ["A"])`), /Error/);
  assert.match(await refused(page, `scrutable.dashboard(null, {})`), /needs an element/);
  await page.close();
});

test("the highest rate is shown and named, even with many names", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { c: names, n: names.map((_, i) => i === 7 ? 9 : 100), d: names.map((_, i) => i === 7 ? 10 : 1000) }, views: [{ ...bars, value: "rate" }, { ...trend, value: "rate", by: "c" }] });
  const [first, second] = await texts(page, "[data-summary]");
  assert.match(first!, /^Highest: N07, with 90 percent\. Lowest shown: /);
  assert.match(second!, /^N07 is highest, with 90 percent/);
  await page.close();
});

test("the scale never repeats a label or shows more detail than the format", async () => {
  const { page } = await browser.open("/try");
  for (const [format, high, wanted] of [
    [",.0f", 1, ["0", "1"]], [",.0f", 2, ["0", "1", "2"]], [",.0f", 9, ["0", "5", "10"]], [".0%", 0.02, ["0%", "1%", "2%"]],
    ["$,.1f millions", 40000, ["$0.0M", "$0.1M"]], [",.0f", 0, ["0", "1"]], [",.0f", -3, ["−3", "−2", "−1", "0"]], [".1%", 0.003, ["0.0%", "0.1%", "0.2%", "0.3%"]],
  ] as const) {
    await show(page, { data: { month: ["2026-01", "2026-02"], n: [0, high], format }, views: [trend] });
    assert.deepEqual((await texts(page, "[data-view=trend] text")).slice(0, -2), wanted, `${format} up to ${high}`);
  }
  await page.close();
});

test("dates are spaced by time, not by position", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { month: ["2026-01", "2026-02", "2026-12"], n: [1, 2, 3] }, views: [trend] });
  const path = await page.locator("#charts path").getAttribute("d"), [a, b, c] = [...path!.matchAll(/[ML]([\d.]+)/g)].map(m => Number(m[1]));
  assert.ok((b! - a!) / (c! - a!) < 0.12, path!);
  await page.close();
});

test("focus moves to a neighbor when the focused line leaves the chart", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { c: names, n: names.map((_, i) => 100 - i) }, views: [{ ...trend, by: "c" }, bars], filters: ["c"] });
  for (const list of [".lines", ".bars"]) {
    await page.evaluate(() => window.board.filter("c", ["N13"]));
    await page.locator(`#charts ${list} button`, { hasText: "N13" }).press("Enter");
    await page.waitForFunction(() => !document.querySelector("#charts")!.shadowRoot!.querySelector("[aria-pressed=true]"));
    assert.equal(await page.evaluate(where => !!document.querySelector("#charts")!.shadowRoot!.activeElement?.closest(where), list), true, list);
  }
  await page.close();
});

test("menus and marks say what's really chosen", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { g: [["Safety"], ["Safety", "Training"], ["Wages"], []], n: [1, 2, 4, 8] }, views: [{ ...bars, by: "g" }, number], filters: ["g"] });
  const menu = page.locator("#charts select").last(), state = async () => ({
    menu: await menu.evaluate(s => (s as HTMLSelectElement).selectedOptions[0]!.text),
    on: (await texts(page, "[aria-pressed=true] .label > :last-child")).sort(), total: (await texts(page, ".number"))[0],
  });
  const settled = async (total: string) => { await page.locator("#charts .number", { hasText: new RegExp(`^${total}$`) }).waitFor(); return state(); };
  assert.deepEqual(await state(), { menu: "All", on: [], total: "15" });
  await menu.selectOption("Safety");
  assert.deepEqual(await settled("3"), { menu: "Safety", on: ["Safety + Training", "Safety only"], total: "3" });
  await page.locator("#charts .bar", { hasText: "Safety only" }).click();
  assert.deepEqual(await settled("2"), { menu: "Safety + Training", on: ["Safety + Training"], total: "2" });
  await page.locator("#charts .bar", { hasText: "Wages only" }).click();
  assert.deepEqual(await settled("6"), { menu: "2 chosen", on: ["Safety + Training", "Wages only"], total: "6" });
  await menu.selectOption("");
  assert.deepEqual(await settled("15"), { menu: "All", on: [], total: "15" });
  await page.close();
});

test("missing data, no data and no matches are different", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { c: ["A", "B"], n: [null, null] }, views: [bars, trend] });
  assert.deepEqual(await texts(page, "[data-summary]"), Array(2).fill("The numbers are missing from the data."));
  await show(page, { data: { n: [1], d: [0] }, views: [{ ...bars, value: "rate" }] });
  assert.deepEqual(await texts(page, "[data-summary]"), ["This can't be worked out, because it would divide by zero."]);
  assert.deepEqual(await texts(page, ".amount"), ["Can't divide by 0"]);
  await page.close();
});

test("long amounts fit, and bars below zero run the other way", async () => {
  const { page } = await browser.open("/try");
  for (const width of [320, 400, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    await show(page, { data: { c: ["Up", "Down", "Zero"], n: [1234567890, -900000000, 0], format: "$,.0f" }, views: [bars] });
    const boxes = await page.locator("#charts .fill").evaluateAll(all => all.map(b => { const { left, right, width } = b.getBoundingClientRect(); return { left, right, width }; }));
    assert.ok(Math.abs(boxes[0]!.left - boxes[2]!.right) < 1.5 && boxes[2]!.width > 20 && boxes[1]!.width === 0, JSON.stringify(boxes));
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], `at ${width} pixels wide`);
  }
  await page.close();
});

test("mistakes in the dashboard are caught before the old one is touched", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { n: [1] }, views: [number] });
  for (const [change, says] of [
    [{ look: { accent: "#fff" } }, /isn't a color/], [{ look: { mode: "drak" } }, /Use light, dark or auto/], [{ colour: 1 }, /"colour", which isn't a setting/], [{ title: " " }, /needs a title/],
    [{ views: [] }, /at least one view/], [{ views: [{ kind: "pie", title: "x", value: "n" }] }, /isn't a kind of chart/], [{ views: [{ kind: "bars", title: "x", value: "n" }] }, /needs by/],
    [{ views: [{ kind: "number", title: "x", value: "n", by: "c" }] }, /can't be split/], [{ worker: "https://example.com/x.js" }, /on this page's own site/], [{ worker: "data:text/javascript,1" }, /on this page's own site/],
  ] as const) {
    await page.evaluate(() => { const { table } = window.scrutable; Object.assign(window, { made: table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "M" }, c: { type: "category", label: "C" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01"], c: ["A"], n: [5] }) }); });
    assert.match(await refused(page, `scrutable.dashboard(document.getElementById("charts"), { title: "T", table: made, views: [{ kind: "number", title: "x", value: "n" }], ...${JSON.stringify(change)} })`), says);
  }
  assert.deepEqual(await texts(page, ".number"), ["1"]);
  await page.close();
});

test("if the worker crashes, the page takes over with the same filters", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(() => {
    const Real = window.Worker;
    window.Worker = class extends Real { constructor(...all: ConstructorParameters<typeof Worker>) { super(...all); Object.assign(window, { worker: this }); } };
  });
  await show(page, { data: { c: ["A", "B", "B"], r: ["x", "x", "y"], n: [1, 2, 4] }, views: [number, bars], filters: ["r"], worker: true });
  await page.evaluate(() => window.board.filter("c", ["B"]));
  const result = await page.evaluate(async () => {
    const { worker } = window as unknown as { worker: Worker }, had = window.board.background;
    worker.postMessage = () => { worker.onerror!(new ErrorEvent("error")); };
    await window.board.filter("r", ["x"]);
    return [had, window.board.background, document.querySelector("#charts")!.shadowRoot!.querySelector(".number")!.textContent];
  });
  assert.deepEqual(result, [true, false, "2"]);
  await page.close();
});
