// Small charts: in the cells of a table, and one for each name. Each opens as a whole chart.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, said, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const ALL = { kind: "table", title: "All", by: "area", columns: [
  { kind: "trend", title: "Over time", value: "n" }, { kind: "bars", title: "Now", value: "n", compare: "plan" }, { kind: "gauge", value: "rate", target: { min: 0.5 } },
  { kind: "level", title: "Off by", value: "n", compare: "plan" }, { kind: "distribution", value: "size" }, { kind: "number", title: "Count", value: "n" }] };
const EACH = { kind: "multiples", title: "Each", by: "area", chart: { kind: "trend", value: "n" } };
type Options = { sizes?: number[]; hide?: boolean; look?: object; names?: string[] };
/** Twelve months. North grows from 100 to 210, and each name after it is this share of that. Gives back why, when the views are refused. */
const show = (page: Page, views: object[], options: Options = {}) => page.evaluate(async ({ views, options: { sizes = [1, 0.8, 0.6, 0.5], hide, look, names = ["North", "South", "East", "West"] } }) => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
  const rows = Array.from({ length: 12 }, (_, m) => names.flatMap((area, i) => ["Red", "Blue"].map((team, t) => ({ area, team, month: `2026-${String(m + 1).padStart(2, "0")}`, n: Math.round((50 + 5 * m) * (sizes[i % sizes.length] ?? 1)), size: 10 + i * 3 + (m * 7 + t * 5) % 9 })))).flat();
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Grid", views: views as DashboardSpec["views"], filters: ["team"], look: { motion: "reduced", ...look },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: 40, count: "n" } }), columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, team: { type: "category", label: "Team" }, n: number("People"), plan: number("Plan"), size: number("Size") }, rates: { rate: { label: "Share of plan", format: ".0%", divide: ["n", "plan"] } } },
        { month: rows.map(r => r.month), area: rows.map(r => r.area), team: rows.map(r => r.team), n: rows.map(r => r.n), plan: rows.map((r, i) => r.n + (i % 3 ? 10 : -10)), size: rows.map(r => r.size) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, options });
const cell = (page: Page, title: string, name: string, column = 0) => view(page, title).locator(`button.cell[data-column="${column}"][data-name="${name}"]`);
const dialog = (page: Page) => page.locator("#charts dialog[open]"), opened = (page: Page) => dialog(page).locator("h3").innerText();

test("a table has a row for each name, with its number beside each chart", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [ALL]), "");
  const rows = view(page, "All").locator("tbody tr");
  assert.deepEqual(await rows.locator("th").allInnerTexts(), ["North", "South", "East", "West"]);
  assert.deepEqual(await rows.first().locator(".amount").allInnerTexts(), ["210", "210", "91%", "−20", "11", "210"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("each small chart says its name, its number and what it shows", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL]);
  const names = await view(page, "All").locator("tbody tr").first().getByRole("button").evaluateAll(all => all.map(b => b.querySelector(".said")?.textContent ?? b.textContent));
  assert.match(names[1]!, /^North, over time: 210 in Dec 2026, up from 100 in Jan 2026\.$/);
  assert.match(names[2]!, /^North, now: 210\. /);
  assert.match(names[5]!, /^North, size: Middle: /);
  await page.close();
});

test("a small chart opens at full size with everything a chart has, and closing it goes back", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [ALL]);
  for (const [column, title, kind] of [[0, "North: Over time", "trend"], [1, "Now by area", "bars"], [2, "North: Share of plan", "gauge"], [3, "North: Off by", "level"], [4, "North: Size", "distribution"]] as const) {
    await cell(page, "All", "North", column).focus();
    await page.keyboard.press("Enter");
    assert.equal(await opened(page), title);
    assert.equal(await dialog(page).locator(".view").getAttribute("data-view"), kind);
    for (const name of ["Table", "Info", "Full size", "Menu"]) assert.equal(await dialog(page).getByRole("button", { name: `${name}: ${title}` }).count(), 1, `${name}: ${title}`);
    await page.keyboard.press("Escape");
    assert.equal(await dialog(page).count(), 0);
    assert.equal(await cell(page, "All", "North", column).evaluate(e => (e.getRootNode() as ShadowRoot).activeElement === e), true, title);
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("one that opens right after another closes stays open", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL]);
  assert.equal(await page.evaluate(async () => {
    const root = document.querySelector("#charts")!.shadowRoot!, cells = root.querySelectorAll<HTMLElement>("button.cell"), dialog = root.querySelector("dialog")!;
    cells[0]!.click(); dialog.querySelector<HTMLElement>("[aria-label^='Full size']")!.click(); cells[1]!.click();
    await new Promise(done => setTimeout(done, 100));
    return dialog.open && dialog.querySelector("h3")!.textContent;
  }), "Now by area");
  await page.close();
});

test("an opened chart has the same numbers as its cell, and follows the filters", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL]);
  await cell(page, "All", "South").click();
  await dialog(page).getByRole("button", { name: "Table: South: Over time" }).click();
  assert.match(await dialog(page).locator("tbody tr").last().innerText(), /Oct 2026\s+152/);
  await page.evaluate(() => window.board.filter("team", ["Red"]));
  assert.match(await dialog(page).locator("tbody tr").last().innerText(), /Oct 2026\s+76/);
  await dialog(page).getByRole("button", { name: "Info: South: Over time" }).click();
  assert.match(await dialog(page).locator(".panel").first().innerText(), /Area: South; Team: Red/);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  assert.equal(await cell(page, "All", "South").locator(".amount").innerText(), "84");
  await page.close();
});

test("a chart opens over a table that's at full size, and Escape goes back one at a time", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [ALL, EACH]);
  await page.getByRole("button", { name: "Full size: All" }).click();
  await dialog(page).locator("button.cell").first().click();
  assert.equal(await opened(page), "North: Over time");
  await page.keyboard.press("Escape");
  assert.equal(await opened(page), "All");
  await page.keyboard.press("Escape");
  assert.equal(await dialog(page).count(), 0);
  assert.equal(await page.locator("#charts .views > .view").count(), 2);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("charts share a scale while all of them can be read on it, and say so when they don't", async () => {
  const { page } = await browser.open("/try"), key = () => view(page, "Each").locator(".marks").textContent();
  const top = (name: string) => cell(page, "Each", name).locator("path.path").evaluate(p => (p as SVGPathElement).getBBox().y);
  await show(page, [EACH]);
  assert.equal(await key(), "");
  assert.ok(await top("West") > await top("North") + 5, "West is lower on a shared scale");
  await show(page, [EACH], { sizes: [1, 0.8, 0.6, 0.05] });
  assert.equal(await key(), "Each chart has its own scale");
  await show(page, [{ ...EACH, scales: "shared" }], { sizes: [1, 0.8, 0.6, 0.05] });
  assert.equal(await key(), "");
  await show(page, [{ ...EACH, scales: "separate" }]);
  assert.equal(await key(), "Each chart has its own scale");
  await show(page, [ALL], { sizes: [1, 0.8, 0.6, 0.05] });
  const heads = () => view(page, "All").locator("thead .soft").allTextContents().then(all => all.map(t => t.endsWith(". Each row has its own scale"))), note = () => view(page, "All").locator(".marks").textContent();
  assert.deepEqual(await heads(), [true, false, false, false, false, false], "over the lines, not under the table");
  assert.doesNotMatch((await note())!, /own scale/);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".stacked .cells"));
  assert.match((await note())!, /Each row has its own scale: Over time/, "a phone has no headings");
  await page.close();
});

test("a name filters the other charts, and the table keeps every row", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL, { kind: "number", title: "One", value: "n" }]);
  await view(page, "All").getByRole("button", { name: "South", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=number] .number")!.textContent === "168");
  assert.equal(await view(page, "All").locator("tbody tr").count(), 4);
  assert.equal(await view(page, "All").locator("[aria-pressed=true].cell-name").innerText(), "✓ South");
  assert.match((await said(page))!, /Filtered to South/);
  await page.close();
});

test("a long list starts with 10 rows, and shows more when asked", async () => {
  const { page } = await browser.open("/try"), names = Array.from({ length: 23 }, (_, i) => `Area ${String(i + 1).padStart(2, "0")}`);
  await show(page, [ALL, EACH], { names, sizes: names.map((_, i) => 1 - i * 0.02) });
  for (const [title, row] of [["All", "tbody tr"], ["Each", ".tiles > li"]] as const) {
    const card = view(page, title), more = card.locator(".more");
    assert.equal(await card.locator(row).count(), 10);
    assert.equal(await more.innerText(), "Show more rows (10 of 23)");
    await more.click();
    assert.equal(await card.locator(row).count(), 23);
    assert.equal(await card.locator(`${row} path`).last().evaluate(p => !!p.getAttribute("d")), true);
    await more.click();
    assert.equal(await card.locator(row).count(), 10);
  }
  await page.close();
});

test("the table and the file have every column in full", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL]);
  await view(page, "All").getByRole("button", { name: "Table: All" }).click();
  const heads = await view(page, "All").locator(".scroll thead th").allInnerTexts();
  for (const head of ["Area", "Over time, Jan 2026", "Over time, Dec 2026", "Now", "Now: plan", "Share of plan", "Size: middle", "Size: middle half", "Count"]) assert.ok(heads.includes(head), `${head} is in ${heads.join(" | ")}`);
  assert.match(await view(page, "All").locator(".scroll tbody tr").first().innerText(), /^North\s+100\s+210\s+210/);
  await view(page, "All").getByRole("button", { name: "Menu: All" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), view(page, "All").getByRole("button", { name: "Download numbers (CSV)" }).click()]);
  const text = await readFile((await file.path())!, "utf8");
  assert.match(text, /Over time, 2026-01/); assert.match(text, /North,100,210,210/);
  await page.close();
});

test("pointing at a trend reads the date there, and the pop-up never covers the chart", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL]);
  const box = (await cell(page, "All", "East").locator("svg").boundingBox())!;
  await page.mouse.move(box.x + 6, box.y + box.height / 2);
  const tip = view(page, "All").locator(".tip");
  assert.match(await tip.innerText(), /East\s+Jan 2026\s+People\s*60/);
  await page.mouse.move(box.x + box.width - 6, box.y + box.height / 2);
  assert.match(await tip.innerText(), /East\s+Dec 2026\s+People\s*126/);
  const over = (await tip.boundingBox())!, whole = (await cell(page, "All", "East").boundingBox())!;
  assert.ok(over.y >= whole.y + whole.height || over.y + over.height <= whole.y || over.x >= whole.x + whole.width || over.x + over.width <= whole.x);
  await page.close();
});

test("the play button moves the small charts too", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL, EACH]);
  const amounts = (column: number) => cell(page, "All", "North", column).locator(".amount").innerText();
  await view(page, "Each").getByRole("button", { name: "Go through the dates: Each" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("button.cell .amount")!.textContent === "100");
  assert.deepEqual([await amounts(0), await amounts(1)], ["100", "100"]);
  assert.match(await view(page, "All").locator(".player").innerText(), /Jan 2026/);
  // Opened while one date shows, a chart is on that date too, and its own button goes on from there.
  await cell(page, "All", "North").click();
  assert.match(await dialog(page).locator(".player").innerText(), /Jan 2026: 100/);
  await dialog(page).getByRole("button", { name: "Next date: North: Over time" }).click();
  await page.waitForFunction(() => /Feb 2026: 110/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("dialog .player")!.textContent!));
  await page.keyboard.press("Escape");
  assert.equal(await amounts(0), "110");
  await page.close();
});

test("a chart opened from a long list says what it leaves out, and one name keeps its own words", async () => {
  const { page } = await browser.open("/try"), names = Array.from({ length: 14 }, (_, i) => `N${String(i + 1).padStart(2, "0")}`);
  await show(page, [ALL], { names, sizes: names.map((_, i) => 1 - i * 0.05) });
  await cell(page, "All", "N02", 1).click();
  const text = (await dialog(page).locator("[data-summary]").textContent())!;
  assert.match(text, /10 of 14 are shown/); assert.match(text, /Lowest shown: N10/);
  await page.keyboard.press("Escape");
  await show(page, [ALL], { names: ["Only"], sizes: [1] });
  await cell(page, "All", "Only", 1).click();
  assert.doesNotMatch((await dialog(page).locator("[data-summary]").textContent())!, /Only ,|are shown/);
  await page.close();
});

test("while one date shows, the sentence for screen readers says that date's number", async () => {
  const { page } = await browser.open("/try"), sentence = () => cell(page, "All", "North").locator(".said").textContent();
  await show(page, [ALL, EACH]);
  assert.match((await sentence())!, /Dec 2026/);
  await view(page, "Each").getByRole("button", { name: "Go through the dates: Each" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("button.cell .amount")!.textContent === "100");
  assert.match((await sentence())!, /100 in Jan 2026/); assert.doesNotMatch((await sentence())!, /Dec 2026|210/);
  await page.close();
});

test("small trends take a comparison, a target from the data and the year before", async () => {
  const { page, complaints } = await browser.open("/try");
  for (const more of [{ compare: "plan" }, { target: { min: "plan" } }, { earlier: true }]) assert.equal(await show(page, [{ ...EACH, chart: { ...EACH.chart, ...more } }]), "", JSON.stringify(more));
  assert.deepEqual(complaints, []);
  await page.close();
});

test("filters that leave nothing don't break a table with a distribution, and it can still be read as a table", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [ALL]);
  await view(page, "All").getByRole("button", { name: "Table: All" }).click();
  await page.evaluate(async () => { await window.board.filter("team", ["Red"]); await window.board.filter("area", ["North"]); await window.board.filter("team", []); });
  assert.deepEqual(await page.evaluate(async () => { try { await window.board.dates("2026-01", "2026-02"); await window.board.filter("team", ["Nobody"]); return ""; } catch (e) { return (e as Error).message.includes("others") ? "crashed" : ""; } }), "");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("closing a chart leaves the play button of another one with the same title alone", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL, { kind: "trend", title: "North: Over time", value: "n" }]);
  await cell(page, "All", "North").click();
  await page.keyboard.press("Escape");
  const chart = page.locator('#charts .views > .view[data-view="trend"]');
  await chart.getByRole("button", { name: /^Go through the dates/ }).click();
  await chart.getByRole("button", { name: /^Show all dates/ }).waitFor();
  await page.close();
});

test("hidden counts stay hidden in small charts, in their sentences and when they open", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL], { hide: true, sizes: [1, 0.9, 0.1, 0.1] });
  const row = view(page, "All").locator("tbody tr", { hasText: "West" });
  assert.deepEqual((await row.locator(".amount").allInnerTexts()).slice(0, 4), ["Hidden", "Hidden", "Hidden", "Hidden"]);
  assert.doesNotMatch((await row.textContent())!, /\b(10|11|20|21)\b/);
  await cell(page, "All", "West").click();
  assert.doesNotMatch(await dialog(page).locator(".view").innerText(), /\b(10|11|20|21)\b(?! )/);
  await page.close();
});

test("what can't be a small chart is refused, with what to use", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, message] of [
    [{ ...ALL, columns: [] }, /"All" needs columns: .*one to 6/], [{ ...EACH, chart: undefined }, /"Each" needs chart: /], [{ ...ALL, by: undefined }, /"All" needs by/],
    [{ ...ALL, columns: [{ kind: "sankey", value: "n" }] }, /"All" can't use a Sankey chart as a small chart, because it can't be read at that size\. Use trend, bars/],
    [{ ...EACH, chart: { kind: "number", value: "n" } }, /has nothing to draw/], [{ ...ALL, columns: [{ kind: "pie", value: "n" }] }, /small chart of the kind "pie"/],
    [{ ...ALL, columns: [{ kind: "trend", value: "n" }, { kind: "bars", value: "n" }] }, /two columns called "People"/], [{ ...ALL, columns: [{ kind: "trend", value: "n", by: "team" }] }, /has by for "People"/],
    [{ ...ALL, scales: "same" }, /scales: "same"\. Use shared or separate/], [{ ...ALL, columns: [{ kind: "trend", value: "x" }] }, /"x"/], [{ ...EACH, columns: [] }, /can't have columns/], [{ ...ALL, target: { min: 1 } }, /can't have a target/],
    [{ ...ALL, columns: [{ kind: "level", value: "n" }] }, /needs something to be level with/],
  ] as const) assert.match(await show(page, [spec]), message, JSON.stringify(spec));
  await page.close();
});

describe("small charts pass both checkers", { concurrency: 4 }, () => {
  for (const [name, options] of SCREENS) test(`in ${name}, on the page, as a table, at full size and opened`, async () => {
    const { page, complaints } = await browser.open("/try", options);
    assert.equal(await show(page, [ALL, EACH, { ...EACH, title: "Bars", width: "third", height: "short", chart: { kind: "bars", value: "n" } }]), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "it doesn't scroll sideways");
    await cell(page, "All", "North").click();
    await page.waitForTimeout(350);
    assert.deepEqual(await axe(page), []);
    await page.keyboard.press("Escape");
    await view(page, "All").getByRole("button", { name: "Table: All" }).click();
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
    assert.deepEqual(complaints, []);
    await page.close();
  });
});
