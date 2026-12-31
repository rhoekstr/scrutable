// Using the dashboard the way people do, mostly without a mouse.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { BROWSER, said, start, TAB } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

/** The control that has focus, inside the charts or out. */
const focused = (page: Page) => page.evaluate(() => {
  const outer = document.activeElement!, inner = outer.shadowRoot?.activeElement ?? outer, box = inner.getBoundingClientRect(), style = getComputedStyle(inner);
  return { name: (inner.getAttribute("aria-label") ?? inner.textContent ?? "").replace("✓", "").trim(), tag: inner.tagName, inCharts: inner !== outer, ring: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2, onScreen: box.width > 0 && box.bottom > 0 && box.top < innerHeight };
});
async function tabTo(page: Page, wanted: RegExp) {
  for (let i = 0; i < 80; i++) { await page.keyboard.press(TAB); const f = await focused(page); if (wanted.test(f.name)) return f; }
  throw new Error(`Tab never reached ${wanted}`);
}
const settle = (page: Page, text: RegExp) => page.waitForFunction(source => new RegExp(source).test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!), text.source);

test("filter, combine, remove and read the table by keyboard alone", async () => {
  const { page, complaints } = await browser.open();
  const all = await page.locator("#charts .number").first().textContent();
  await tabTo(page, /^Parks/);
  await page.keyboard.press("Enter");
  await settle(page, /^Filtered to Parks\. Employees: /);
  assert.match((await focused(page)).name, /^Parks/, "focus stays on the choice");
  const parks = await page.locator("#charts .number").first().textContent();
  assert.notEqual(parks, all);

  // Only Parks is left in the charts, so the others are beside the filter.
  await page.locator("#charts select").first().focus();
  await tabTo(page, /^Add another: Department/);
  await page.keyboard.press("Enter");
  assert.equal((await focused(page)).tag, "SELECT");
  await page.keyboard.type("Water");
  await tabTo(page, /^Add$/);
  await page.keyboard.press("Space");
  await settle(page, /^Filtered to Parks, Water\./);
  const number = (s: string | null) => Number(s!.replace(/\D/g, ""));
  assert.ok(number(await page.locator("#charts .number").first().textContent()) > number(parks), "a second choice of the same kind widens the result");
  assert.match((await focused(page)).name, /^Add another/, "focus goes back to where it started");

  await page.locator("#charts select").first().focus();
  await tabTo(page, /^Remove filter: Department: Parks, Water/);
  await page.keyboard.press("Enter");
  await settle(page, /^Showing all\./);
  assert.equal(await page.locator("#charts .number").first().textContent(), all);
  assert.equal((await focused(page)).inCharts, true, "focus isn't lost when the button goes away");

  await tabTo(page, /^Table: /);
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#charts table").first().locator("tbody td").first().textContent().then(t => t!.startsWith(all!)), true);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("focus is always visible, and never gets stuck", async () => {
  const { page } = await browser.open();
  const seen = new Set<string>();
  for (let i = 0; i < 90; i++) {
    await page.keyboard.press(TAB);
    const f = await focused(page);
    if (!f.inCharts) { if (seen.size) break; continue; }
    assert.ok(f.ring && f.onScreen, `${f.tag} "${f.name}" shows its focus`);
    seen.add(f.tag + f.name);
  }
  assert.ok(seen.size > 25, `${seen.size} stops`);
  assert.equal((await focused(page)).inCharts, false, "Tab leaves the charts at the end");
  await page.close();
});

test("dates filter every chart, and crossed dates move together", async () => {
  const { page } = await browser.open();
  await page.locator("#charts select").nth(1).selectOption("2023-06");
  await settle(page, /Jan 2022 to Jun 2023/);
  assert.deepEqual(await page.locator("#charts .view > .soft").allTextContents().then(t => t.map(x => /2023/.test(x))), Array(6).fill(true));
  await page.locator("#charts select").first().selectOption("2024-01");
  await settle(page, /^Filtered to Jan 2024\./);
  await page.close();
});

test("quick changes end on the newest one, the same with or without the worker", async () => {
  const results = [];
  for (const path of ["/", "/?noworker"]) {
    const { page } = await browser.open(path);
    results.push(await page.evaluate(async () => {
      const { board } = window, root = document.querySelector("#charts")!.shadowRoot!;
      void board.filter("job", ["Field"]); void board.filter("department", ["Fire"]);
      await new Promise(done => setTimeout(done, 3));
      void board.filter("department", ["Fire", "Water"]); void board.dates("2024-01", "2025-06"); void board.filter("job", []);
      await board.filter("courses", ["Safety"]);
      return { background: board.background, text: root.querySelector(".views")!.textContent, status: root.querySelector("[role=status]")!.textContent };
    }));
    await page.close();
  }
  assert.deepEqual(results.map(r => r.background), [true, false]);
  assert.equal(results[0]!.text, results[1]!.text);
  assert.equal(results[0]!.status, results[1]!.status);
  assert.match(results[0]!.status!, /Fire, Water; Safety; Jan 2024 to Jun 2025/);
});

test("no matches says so", async () => {
  const { page } = await browser.open("/?rows=40");
  await page.evaluate(async () => {
    await window.board.dates("2022-01", "2022-01");
    await window.board.filter("job", ["Clerical"]);
    await window.board.filter("courses", ["Wages"]);
  });
  assert.match((await page.locator("#charts [data-view=bars] [data-summary]").first().textContent())!, /^Nothing matches these filters\.$/);
  assert.match((await said(page))!, /^Filtered to Clerical; Wages; Jan 2022\. Employees: No data\./);
  await page.close();
});

test("a filter lays the page out a few times, however many charts there are", { skip: BROWSER !== "chromium" && "only Chromium counts layouts" }, async () => {
  const { page } = await browser.open("/try"), session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const layouts = async () => (await session.send("Performance.getMetrics")).metrics.find(m => m.name === "LayoutCount")!.value;
  await page.evaluate(async () => {
    const { dashboard, table } = window.scrutable, all = Array.from({ length: 400 }, (_, i) => i);
    const made = table({ source: "T", asOf: "2026-12", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } },
      { m: all.map(i => `2026-${String(i % 12 + 1).padStart(2, "0")}`), c: all.map(i => ["A", "B", "C"][i % 3]!), n: all });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", table: made, views: Array.from({ length: 30 }, (_, i) => ({ kind: "trend" as const, title: `N ${i}`, value: "n", by: "c" })) });
  });
  await page.waitForTimeout(500);
  const before = await layouts();
  await page.evaluate(async () => { await window.board.filter("c", ["A"]); await new Promise(done => setTimeout(done, 700)); });
  const many = await layouts() - before;
  assert.ok(many <= 12, `it was ${many} times`);
  await page.close();
});
