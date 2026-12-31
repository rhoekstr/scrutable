// Trends of different numbers on a page: several on one scale, or two that each have their own.
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, letters, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const DUAL = { kind: "dual", title: "People and money", values: ["people", "money"] }, LINES = { kind: "lines", title: "Riders", values: ["bus", "train", "ferry"] };
type More = { hide?: object; loss?: boolean; motion?: "auto" | "reduced" };
/** Two towns over 24 months. Returns why, when the views are refused. */
const show = (page: Page, views: object[] = [DUAL, LINES], more: More = {}) => page.evaluate(async ({ views, hide, loss, motion = "reduced" }) => {
  const { table, dashboard } = window.scrutable;
  const rows = Array.from({ length: 48 }, (_, i) => ({ month: `${2025 + Math.floor(i / 24)}-${String(Math.floor(i / 2) % 12 + 1).padStart(2, "0")}`, town: i % 2 ? "Ash" : "Elm", d: Math.floor(i / 2) }));
  const count = (label: string, format = ",.0f") => ({ type: "number", label, format, across: "sum", overTime: "last" }) as const, make = (from: number, step: number) => rows.map(({ d }) => from + d * step);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Numbers", views: views as DashboardSpec["views"], filters: ["town"], look: { motion },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: hide as never }),
        columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, people: count("Population"), money: count("Money spent", "$,.1f millions"), bus: count("Bus riders"), train: count("Train riders"), ferry: count("Ferry riders"), bikes: count("Bike riders"), walkers: count("Walkers"), taxis: count("Taxi riders"), again: count("Bus riders") },
        rates: { each: { label: "Money per person", format: "$,.0f", divide: ["money", "people"] } } },
        { month: rows.map(r => r.month), town: rows.map(r => r.town), people: make(50_000, 100), money: rows.map(({ d }) => loss && d < 6 ? -1.5e6 : 2e6 + d * 1e5), bus: make(900, 10), train: rows.map(({ d }) => d === 5 ? null : 700 + d * 5), ferry: make(2, 0), bikes: make(50, 1), walkers: make(60, 1), taxis: make(70, 1), again: make(1, 1) }) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, ...more });

for (const [name, options] of SCREENS) test(`trends of different numbers pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const more of [{}, { loss: true }, { hide: { below: 5, count: "ferry" } }]) {
    assert.equal(await show(page, [DUAL, LINES], more), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  }
  await page.evaluate(() => window.board.look({ textures: true, contrast: "high" }));
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("each of two scales is on its own side, under its own name, with zero at the same height", async () => {
  const { page } = await browser.open("/try");
  for (const loss of [false, true]) {
    await show(page, [{ ...DUAL, zero: true }], { loss });
    const seen = await view(page, "People and money").evaluate(chart => {
      const box = (e: Element) => e.getBoundingClientRect(), svg = chart.querySelector(".trend > svg")!, all = [...svg.querySelectorAll("text")].map(t => ({ text: t.textContent!, x: box(t).x, y: box(t).y })), middle = box(svg).x + box(svg).width / 2;
      const names = [...chart.querySelectorAll(".line-name")].map(n => ({ text: n.textContent!, x: box(n).x + box(n).width / 2 < middle, isOver: box(n).bottom <= box(svg).top + 1 }));
      const edges = [...svg.querySelectorAll(".edge")].map(e => (e as SVGElement).style.stroke), lines = [...svg.querySelectorAll(".path:not(.edge)")].map(e => (e as SVGElement).style.stroke);
      return { left: all.filter(t => !/20\d\d/.test(t.text) && t.x < middle), right: all.filter(t => !/20\d\d/.test(t.text) && t.x > middle), names, edges, lines };
    });
    assert.deepEqual(seen.names.map(n => [n.x, n.isOver]), [[true, true], [false, true]], "the first name is on the left, and both are over the chart");
    assert.match(seen.names[0]!.text, /Population: 104,600$/); assert.match(seen.names[1]!.text, /Money spent: \$8\.6M$/);
    assert.equal(seen.left.length, seen.right.length, "one line behind them for both scales");
    const zero = (all: typeof seen.left) => all.find(t => /^\$?0(\.0)?M?$/.test(t.text))!.y;
    assert.equal(zero(seen.left), zero(seen.right));
    assert.equal(seen.right.some(t => t.text.startsWith("−$")), loss);
    assert.deepEqual([new Set(seen.edges).size, seen.edges.toSorted()], [2, seen.lines.toSorted()], "each edge is drawn like its line");
  }
  // On a phone, the names can need a line each. The second is still on the right.
  await page.setViewportSize({ width: 320, height: 700 });
  // The two scales keep apart, even with text twice as large.
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}%`; }, size);
    await page.waitForTimeout(100);
    const picture = view(page, "People and money").locator(".trend > svg"), all = await letters(picture.locator("text"));
    const room = await picture.evaluate((svg, all) => {
      const [left, right] = [...svg.querySelectorAll(".edge")].map(e => e.getBoundingClientRect().x) as [number, number], box = svg.getBoundingClientRect();
      return { plot: (right - left) / box.width, isIn: all.every(t => t.left >= box.left - 1 && t.right <= box.right + 1) };
    }, all);
    assert.ok(room.plot > 0.2 && room.isIn, `${JSON.stringify(room)} at ${size}%`);
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await page.waitForFunction(() => { const [left, right] = [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".line-name")].map(n => n.getBoundingClientRect()); return right!.top > left!.top && right!.right > left!.right + 40; });
  await page.close();
});

test("the table, the tooltip, the files and the sentences have every number in its own unit", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...DUAL, tooltip: "all" }, LINES]);
  const chart = view(page, "People and money"), slider = chart.locator(".slide");
  assert.match((await chart.locator("p.soft", { hasText: "Jan 2025" }).first().textContent())!, /^Population and money spent in millions of dollars\. Jan 2025 to Dec 2026/);
  await slider.focus(); await page.keyboard.press("Home");
  assert.match((await slider.getAttribute("aria-valuetext"))!, /Jan 2025.*Population: 100,000.*Money spent: \$4\.0M/);
  assert.match((await chart.locator("p[data-summary]").textContent())!, /Population: 104,600 in Dec 2026, up from 100,000 in Jan 2025\. Money spent: 8\.6 million dollars in Dec 2026, up from 4\.0 million dollars/);
  await chart.locator(".tools button[aria-label^=Table]").click();
  assert.deepEqual(await chart.locator("tr").evaluateAll(rows => rows.slice(0, 2).map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent))), [["Date", "Population", "Money spent"], ["Jan 2025", "100,000", "$4.0M"]]);
  await chart.getByRole("button", { name: /Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: /CSV/ }).click()]);
  assert.match(await readFile(await file.path(), "utf8"), /2025-01,100000,4000000/);
  // A missing number breaks only its own line.
  const pieces = await view(page, "Riders").locator(".trend > svg path.path").evaluateAll(all => all.map(p => p.getAttribute("d")!.match(/M/g)!.length));
  assert.deepEqual(pieces, [1, 2, 1]);
  assert.match((await view(page, "Riders").locator("p[data-summary]").textContent())!, /Train riders: 1,630 in Dec 2026/);
  await page.close();
});

test("a number has the same color in every chart, and a filter keeps it", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [LINES, { kind: "lines", title: "Two", values: ["ferry", "bus"] }, { kind: "dual", title: "Rate", values: ["each", "ferry"] }]), "");
  const colors = () => page.locator("#charts .view").evaluateAll(all => all.map(v => Object.fromEntries([...v.querySelectorAll(".line-name")].map(n => [n.querySelector(".text")!.firstChild!.textContent!, (n.querySelector("path") as SVGElement).style.stroke]))));
  const before = await colors();
  assert.deepEqual([before[1]!["Bus riders"], before[1]!["Ferry riders"], before[2]!["Ferry riders"]], [before[0]!["Bus riders"], before[0]!["Ferry riders"], before[0]!["Ferry riders"]]);
  await page.evaluate(() => window.board.filter("town", ["Ash"]));
  assert.deepEqual(await colors(), before);
  assert.match((await view(page, "Two").locator(".line-name").first().textContent())!, /Ferry riders: 2$/);
  // Six numbers that all meet can't each have a pattern of their own everywhere, so one changes in a chart where it has to.
  assert.equal(await show(page, [{ kind: "lines", title: "A", values: ["bus", "train", "ferry", "bikes", "walkers"] }, { kind: "lines", title: "B", values: ["bus", "train", "ferry", "bikes", "taxis"] }, { kind: "dual", title: "C", values: ["walkers", "taxis"] }]), "");
  assert.deepEqual([await failed(page), (await colors()).map(c => new Set(Object.values(c)).size)], [[], [5, 5, 2]]);
  await page.close();
});

test("too many numbers, or ones that don't fit together, are refused with what to do", async () => {
  const { page } = await browser.open("/try"), riders = ["bus", "train", "ferry", "bikes", "walkers", "taxis"];
  for (const [view, why] of [
    [{ ...LINES, values: riders }, /has 6 numbers, and people can follow up to 5 lines\. Different numbers can't be added up as "Others"/],
    [{ ...LINES, values: ["people", "money"] }, /can't show "money" on the same scale as "people", because they're in different units\. Use dual/],
    [{ ...LINES, values: ["bus"] }, /needs values: \["\.\.\.", "\.\.\."\], two to 5 numbers/],
    [{ ...DUAL, values: ["bus", "train", "ferry"] }, /two numbers\. The first has the scale on the left/],
    [{ kind: "dual", title: "One", value: "bus" }, /needs values/],
    [{ ...DUAL, value: "money" }, /has both value and values\. Leave out value: "money"/],
    [{ ...DUAL, values: ["bus", "bus"] }, /same number twice/],
    [{ ...DUAL, values: ["bus", "again"] }, /two numbers labeled "Bus riders"/],
    [{ ...DUAL, values: ["bus", "town"] }, /"town" isn't a number column or a rate/],
    [{ ...DUAL, by: "town" }, /can't be split by "town"/],
    [{ kind: "bars", title: "Bars", value: "bus", by: "town", values: ["bus", "train"] }, /can't have several numbers\. Use lines or dual/],
  ] as [object, RegExp][]) assert.match(await show(page, [view]), why);
  assert.equal(await show(page, [{ ...LINES, values: riders.slice(0, 5) }]), "");
  await page.close();
});
