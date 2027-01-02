// A table with more than one date: one that the charts go over, and others to split and filter by.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, startOnce, view } from "./open.ts";

const browser = startOnce();
/** Cases that close 0 to 4 months after they open, and some that are still open. */
const show = (page: Page) => page.evaluate(async () => {
  const { table, dashboard } = window.scrutable, day = (month: number) => `${2025 + Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, "0")}-15`;
  const rows = Array.from({ length: 600 }, (_, i) => { const at = i % 20; return { opened: day(at), closed: i % 5 === 4 ? null : day(at + i % 4), office: i % 3 ? "North" : "South", cases: 1 }; });
  const views = [
    { kind: "bars", title: "Closed in", value: "cases", by: "closed" }, { kind: "heat", title: "Offices", value: "cases", by: "office", across: "closed" }, { kind: "trend", title: "Opened", value: "cases" }, { kind: "number", title: "Cases", value: "cases" },
  ];
  window.board = await dashboard(document.getElementById("charts")!, { title: "Cases", look: { motion: "reduced" }, menu: { setup: true }, filters: ["closed"], views: views as DashboardSpec["views"],
    table: table({ source: "Test", asOf: "2026-08-31", date: "opened", columns: { opened: { type: "date", label: "Opened" }, closed: { type: "date", label: "Closed", each: "quarter" }, office: { type: "category", label: "Office" }, cases: { type: "number", label: "Cases", format: ",.0f", overTime: "sum" } } }, rows) });
});
const QUARTERS = ["Q1 2025", "Q2 2025", "Q3 2025", "Q4 2025", "Q1 2026", "Q2 2026", "Q3 2026", "Q4 2026"];

test("a second date splits and filters like a category, with its dates in order", async () => {
  const { page, complaints } = await browser.open("/try"); await show(page);
  const bars = (await view(page, "Closed in").innerText()).split("\n"), inBars = bars.filter(line => /^(Q\d \d{4}|No date)$/.test(line)); assert.deepEqual(inBars, [...QUARTERS, "No date"].filter(name => inBars.includes(name))); assert.ok(inBars.length > 6 && inBars.at(-1) === "No date", inBars.join());
  assert.deepEqual((await view(page, "Offices").locator("thead th").allInnerTexts()).map(t => t.trim()).filter(t => /\d{4}/.test(t)), QUARTERS.filter(name => inBars.includes(name)));
  await view(page, "Closed in").getByRole("button", { name: /^Q1 2026/ }).click(); await page.waitForFunction(() => !/^600$/m.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".views")!.lastElementChild!.textContent!.trim()));
  const number = Number(/^\d+$/m.exec(await view(page, "Cases").innerText())![0]); let want = 0; for (let i = 0; i < 600; i++) if (i % 5 !== 4 && [12, 13, 14].includes(i % 20 + i % 4)) want++; assert.equal(number, want);
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []); assert.deepEqual(complaints, []); await page.close();
});
test("its setup code has the second date as the app wrote it", async () => {
  const { page } = await browser.open("/try"); await show(page);
  await view(page, "Closed in").getByRole("button", { name: /^Menu/ }).click(); await page.getByRole("button", { name: "Setup code" }).click();
  const code = (await page.locator("pre.code").allInnerTexts()).join("\n"); assert.match(code, /closed: \{\s*type: "date",\s*label: "Closed",\s*each: "quarter",?\s*\}/); assert.match(code, /closed: "20\d\d-\d\d-15"/); await page.close();
});
test("what it says about a second date is right, and its setup code runs when a chart lists some of its dates", async () => {
  const { page, complaints } = await browser.open("/try");
  const code = await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, place = document.getElementById("charts")!, rows = [["2026-02-15", 1], ["2026-03-15", 16], ["2026-04-15", 6], [null, 3]].flatMap(([closed, n]) => ["2026-01", "2026-02"].map(opened => ({ opened, closed, kind: "A", n })));
    const columns = { opened: { type: "date", label: "Opened" }, closed: { type: "date", label: "Closed", each: "month" }, kind: { type: "category", label: "Kind" }, n: { type: "number", label: "N", format: ",.0f", overTime: "sum" } } as const;
    window.board = await dashboard(place, { title: "Cases", look: { motion: "reduced" }, menu: { setup: true }, table: table({ source: "Test", asOf: "2026-04-30", date: "opened", columns }, rows), views: [{ kind: "trend", title: "Lines", value: "n", by: "closed" }, { kind: "heat", title: "Heat", value: "n", by: "kind", across: "closed", order: ["Mar 2026", "No date"] }] });
    const card = [...place.shadowRoot!.querySelectorAll<HTMLElement>(".view")][1]!; [...card.querySelectorAll<HTMLButtonElement>(".menu button")].find(b => b.textContent === "Setup code")!.click(); return [...card.querySelectorAll(".code")].at(-1)!.textContent!;
  });
  const said = await view(page, "Lines").evaluate(card => card.textContent!); assert.match(said, /Mar 2026 is highest, with 16 in/); assert.doesNotMatch(said, /Feb 2026 is highest/);
  const body = code.replace(/^import .*\n/gm, "").replace(/document\.querySelector\("#charts"\)/, "document.getElementById('charts')");
  const drew = await page.evaluate(`(async () => { const { dashboard, table } = window.scrutable; try { ${body}\n return document.getElementById("charts").shadowRoot.querySelector("thead").textContent; } catch (error) { return error.message; } })()`);
  assert.match(String(drew), /Mar 2026.*No date/); assert.deepEqual(complaints, []); await page.close();
});
