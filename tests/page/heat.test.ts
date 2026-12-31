// Heat tables: their numbers, their shades, and what they say.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, opener, pickIn, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const JOBS = { kind: "heat", title: "Jobs", value: "n", by: "area", across: "job" }, DATES = { kind: "heat", title: "Dates", value: "n", by: "area" };
type Options = { cells?: Record<string, (number | null)[]>; months?: string[]; hide?: number; look?: object };
/** A number for each area and job, the same on every date. Gives back why, when the views are refused. */
const show = (page: Page, views: object[], { cells = { North: [10, 20, 30], South: [40, 50, 60] }, months = ["2026-11", "2026-12"], hide, look }: Options = {}) => page.evaluate(async ({ views, cells, months, hide, look }) => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
  const rows = months.flatMap((month, m) => Object.entries(cells).flatMap(([area, all]) => all.map((n, i) => ({ month, area, job: ["Cook", "Driver", "Nurse"][i % 3]! + (i > 2 ? Math.floor(i / 3) : ""), n, step: n === null ? null : n + m }))));
  const read = <K extends keyof typeof rows[number]>(name: K) => rows.map(r => r[name]);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Heat", views: views as DashboardSpec["views"], filters: ["area", "job"], look: { motion: "reduced", ...look }, table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "n" } }),
      columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, job: { type: "category", label: "Job" }, n: number("People"), step: number("Steps") }, rates: { share: { label: "Share", format: ".0%", divide: ["n", "step"] } } }, { month: read("month"), area: read("area"), job: read("job"), n: read("n"), step: read("step") }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, cells, months, hide, look });
const grid = (page: Page, title = "Jobs") => view(page, title).locator(".heat tr").evaluateAll(all => all.map(tr => [...tr.children].map(c => (c.querySelector("strong") ?? c.querySelector(".ask span:not(.tick)") ?? c).textContent!.replace("✓ ", ""))));
const shades = (page: Page, title = "Jobs") => view(page, title).locator(".heat tbody tr").evaluateAll(all => all.map(tr => [...tr.querySelectorAll("td")].map(td => td.dataset.shade)));
const summary = (page: Page, title = "Jobs") => view(page, title).locator("[data-summary]").textContent();
const months = (many: number) => Array.from({ length: many }, (_, i) => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);

test("every name has a number in every column, with a stronger shade for more", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [JOBS]), "");
  assert.deepEqual(await grid(page), [["Area", "Cook", "Driver", "Nurse"], ["South", "40", "50", "60"], ["North", "10", "20", "30"]]);
  const all = (await shades(page)).flat().map(s => Number(s!.split("-").at(-1)));
  assert.deepEqual(all.toSorted((a, b) => b - a), [all[2], all[1], all[0], all[5], all[4], all[3]], "more is never paler");
  assert.deepEqual([Math.min(...all), Math.max(...all)], [1, 7]);
  assert.equal(await summary(page), "Highest: South, Nurse, at 60. Lowest: North, Cook, at 10.");
  assert.match((await view(page, "Jobs").locator(".shades").textContent())!, /^Shades: \d+ to \d+$/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("dates are joined to fit, and one that isn't whole says so", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...DATES, value: "step" }], { months: months(14) });
  // The last date in each quarter counts, because people are counted at a moment.
  assert.deepEqual(await grid(page, "Dates"), [["Area", "Q1 2025", "Q2 2025", "Q3 2025", "Q4 2025", "Q1 2026"], ["South", "156", "165", "174", "183", "189"], ["North", "66", "75", "84", "93", "99"]]);
  assert.match(await view(page, "Dates").locator(".caveats").innerText(), /Q1 2026 has only Jan 2026 to Feb 2026\./);
  await page.evaluate(() => window.board.dates("2025-01", "2025-03"));
  assert.deepEqual((await grid(page, "Dates"))[0], ["Area", "Jan 2025", "Feb 2025", "Mar 2025"]);
  await show(page, [{ ...DATES, each: "year" }], { months: months(14) });
  assert.deepEqual((await grid(page, "Dates"))[0], ["Area", "2025", "2026"]);
  await page.close();
});

test("choosing names leaves only their row and column, and choosing them again brings the rest back", async () => {
  const { page } = await browser.open("/try");
  await show(page, [JOBS, { kind: "number", title: "All", value: "n" }]);
  const chart = view(page, "Jobs"), before = await grid(page);
  await chart.getByRole("button", { name: "Driver", exact: true }).click();
  assert.match(await view(page, "All").innerText(), /\b70\b/);
  assert.equal(await chart.getByRole("button", { name: "Driver", exact: true }).getAttribute("aria-pressed"), "true");
  await chart.getByRole("button", { name: "North", exact: true }).click();
  assert.match(await view(page, "All").innerText(), /\b20\b/);
  assert.deepEqual(await grid(page), [["Area", "Driver"], ["North", "20"]]);
  for (const name of ["Driver", "North"]) await chart.getByRole("button", { name, exact: true, pressed: true }).click();
  await view(page, "All").getByText("210", { exact: true }).first().waitFor();
  assert.deepEqual(await grid(page), before);
  await page.close();
});

test("pointing at a cell says what it is, and a name says its whole row", async () => {
  const { page } = await browser.open("/try"), tip = page.locator("#charts .tip:not([hidden])"), text = async () => (await tip.innerText()).replace(/\s+/g, " ");
  await show(page, [JOBS]);
  await view(page, "Jobs").locator("td").nth(1).hover();
  assert.equal(await text(), "South Driver People 50");
  assert.equal(await view(page, "Jobs").locator(".pointed").count(), 1);
  await page.mouse.move(0, 0);
  await view(page, "Jobs").getByRole("button", { name: "North", exact: true }).focus();
  assert.equal(await text(), "North People Cook 10 Driver 20 Nurse 30");
  await show(page, [{ ...JOBS, tooltip: "all" }]);
  await view(page, "Jobs").locator("td").nth(1).hover();
  assert.equal(await text(), "South People Cook 40 Driver 50 Nurse 60");
  await page.close();
});

test("on both sides of zero, each side has its own color, and zero has none", async () => {
  const { page } = await browser.open("/try");
  await show(page, [JOBS], { cells: { North: [-30, 0, 30], South: [-10, 5, 10] } });
  assert.deepEqual(await shades(page), [["shade-2-7", "", "shade-1-7"], ["shade-2-3", "shade-1-2", "shade-1-3"]].toSorted((a, b) => a[1]! < b[1]! ? 1 : -1), "as far below as above gets the same strength");
  await view(page, "Jobs").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Jobs").innerText(), /farther from zero, with one color above it and another below/);
  await page.close();
});

test("missing, hidden and empty cells say so, and have no shade", async () => {
  const { page } = await browser.open("/try");
  await show(page, [JOBS], { cells: { North: [10, null, 30], South: [40, 50, 60], East: [7] } });
  assert.deepEqual((await grid(page)).slice(1).toSorted(), [["East", "7", "No data", "No data"], ["North", "10", "No data", "30"], ["South", "40", "50", "60"]].toSorted());
  assert.equal((await shades(page)).flat().filter(s => !s).length, 3);
  await show(page, [JOBS], { hide: 5, cells: { North: [10, 3, 30], South: [40, 50, 60], East: [20, 30, 40] } });
  const text = await view(page, "Jobs").innerText();
  assert.doesNotMatch(text, /(^|\s)3(\s|$)/);
  // One hidden alone could be worked out from the totals, so its row and column each have another.
  assert.ok((await grid(page)).flat().filter(t => t === "Hidden").length >= 4);
  assert.match((await summary(page))!, /^Highest shown: /);
  await page.close();
});

test("going through the dates marks a column, and a table of names changes its numbers", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...DATES, value: "step" }, { ...JOBS, value: "step" }], { months: months(3) });
  assert.equal(await view(page, "Jobs").getByRole("button", { name: /Go through the dates/ }).count(), 0, "names aren't dates");
  await view(page, "Dates").getByRole("button", { name: /Go through the dates|Next date/ }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".heat .now"));
  assert.deepEqual(await view(page, "Dates").locator("thead .now").allTextContents(), ["Jan 2025"]);
  assert.deepEqual((await grid(page))[1], ["South", "40", "50", "60"]);
  await view(page, "Dates").getByRole("button", { name: /Next date/ }).click();
  await page.waitForFunction(() => /Feb 2025/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".heat thead .now")!.textContent!));
  assert.deepEqual((await grid(page))[1], ["South", "41", "51", "61"]);
  await page.close();
});

test("the table, its copy for spreadsheets and the picture have every number", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...DATES, value: "step" }], { months: months(14) });
  const chart = view(page, "Dates");
  await chart.getByRole("button", { name: /^Menu/ }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: /Download.*CSV/ }).click()]);
  const text = await readFile(await csv.path(), "utf8");
  assert.match(text, /Area,2025-Q1,2025-Q2,2025-Q3,2025-Q4,2026-Q1\r?\nSouth,156,165,174,183,189/);
  await chart.getByRole("button", { name: /^Menu/ }).click();
  const [svg] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: "Download picture (SVG)" }).click()]), picture = await readFile(await svg.path(), "utf8");
  assert.equal([...picture.matchAll(/>Q\d 20\d\d</g)].length, 5, "each column's name is there once");
  await page.close();
});

test("settings it can't use are refused", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, why] of [
    [{ ...JOBS, by: undefined }, /needs by/], [{ ...JOBS, across: "area" }, /uses "area" both ways/], [{ ...JOBS, across: "month" }, /which is the dates\. Leave it out/], [{ ...JOBS, across: "nothing" }, /nothing/],
    [{ ...JOBS, each: "year" }, /That's for dates/], [{ ...DATES, each: "fortnight" }, /Use date, week, month, quarter or year/], [{ ...DATES, each: "week" }, /has each: "week", and the table's dates are months/], [{ ...DATES, order: ["Cook"] }, /which are always in order/],
    [{ ...JOBS, order: [] }, /isn't a list of different names/], [{ ...JOBS, order: ["Cook", "Cook"] }, /isn't a list of different names/], [{ ...JOBS, order: ["Pilot"] }, /aren't in "job": Pilot/], [{ ...JOBS, target: { min: 1 } }, /is a Heat Table, which can't have a target/],
  ] as const) assert.match(await show(page, [spec]), why);
  assert.match(await show(page, [JOBS], { cells: { North: Array.from({ length: 14 }, (_, i) => i) } }), /would have 14 columns, and there's room for 13\. Use order to say which ones/);
  assert.match(await show(page, [{ kind: "table", title: "Small", by: "area", columns: [{ kind: "heat", value: "n" }] }]), /can't use a Heat Table as a small chart/);
  await page.close();
});

test("it passes both checkers on every screen", async () => {
  for (const [name, screen] of SCREENS) {
    const { page, complaints } = await browser.open("/try", screen);
    assert.equal(await show(page, [JOBS, { ...DATES, value: "step" }, { ...JOBS, title: "Below", by: "job", across: "area", value: "share" }], { months: months(12) }), "");
    assert.deepEqual(await axe(page), [], name); assert.deepEqual(await failed(page), [], name); assert.deepEqual(complaints, [], name);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    await page.close();
  }
});

test("on a narrow screen, screen readers still get the name of each number's column", async () => {
  const { page } = await browser.open("/try");
  await page.setViewportSize({ width: 320, height: 800 });
  await show(page, [JOBS]);
  assert.match(await view(page, "Jobs").locator(".heat").ariaSnapshot(), /cell "Cook 40"/);
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.waitForFunction(() => !document.querySelector("#charts")!.shadowRoot!.querySelector(".heat.stacked"));
  assert.match(await view(page, "Jobs").locator(".heat").ariaSnapshot(), /cell "40"/, "with the columns' names at the top, they aren't said twice");
  await page.close();
});

test("it says when numbers are the same, when names are left out, and when some are past the shades", async () => {
  const { page } = await browser.open("/try");
  await show(page, [JOBS], { cells: { North: [10, 10, 30], South: [30, 30, 20] } });
  assert.equal(await summary(page), "Highest: South, Cook, at 30 (and 2 more the same). Lowest: North, Cook, at 10 (and 1 more the same).");
  await show(page, [JOBS], { cells: { North: [10, 10, 10] } });
  assert.equal(await summary(page), "Every number is 10.");
  await show(page, [{ ...JOBS, order: ["Nurse", "Cook"] }]);
  assert.match(await view(page, "Jobs").locator(".caveats").innerText(), /Job: 1 more isn't shown\./);
  assert.match(await summary(page) ?? "", /^Highest shown: South, Nurse/);
  await show(page, [{ ...JOBS, scale: { from: 0, to: 40 } }]);
  assert.match(await view(page, "Jobs").locator(".shades").innerText(), /or more/);
  assert.match(await show(page, [{ ...JOBS, across: "" }]), /has an across that isn't the name of a column/);
  await page.close();
});

test("a later date with a shorter range keeps the shades, and Info agrees with the key", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async views => {
    const { table, dashboard } = window.scrutable, days = ["2026-10", "2026-11", "2026-12"], all = [[-40, 10, 40], [20, 25, 30], [20, 25, 30]];
    window.board = await dashboard(document.getElementById("charts")!, { title: "Heat", views: views as unknown as DashboardSpec["views"], filters: ["area"], look: { motion: "reduced" }, table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, job: { type: "category", label: "Job" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } },
      { month: days.flatMap(d => [d, d, d]), area: days.flatMap(() => ["A", "A", "A"]), job: days.flatMap(() => ["Cook", "Driver", "Nurse"]), n: all.flat() }) });
  }, [{ ...JOBS }, { kind: "trend", title: "Line", value: "n" }]);
  const key = () => view(page, "Jobs").locator(".shades").textContent(), next = view(page, "Line").getByRole("button", { name: /Go through the dates|Next date/ });
  await next.click();
  await page.waitForFunction(() => /-40|−40/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".shades")!.textContent!));
  const first = await key();
  await next.click();
  await page.waitForFunction(() => /20/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".heat tbody strong")!.textContent!));
  assert.equal(await key(), first);
  await view(page, "Jobs").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Jobs").innerText(), /farther from zero, with one color above it and another below/);
  await page.close();
});

test("without any numbers, or with only one, it still draws and still updates", async () => {
  const { page } = await browser.open("/try"), cells = { North: [null, 20, 30], South: [null, 50, 60] };
  assert.equal(await show(page, [JOBS, { ...DATES, title: "Dates" }, { kind: "bars", title: "Bars", value: "n", by: "job" }], { cells }), "");
  await view(page, "Jobs").getByRole("button", { name: "Cook", exact: true }).click();
  assert.deepEqual((await grid(page, "Dates")).slice(1).flat().filter(t => t !== "No data").toSorted(), ["North", "South"]);
  assert.deepEqual((await shades(page, "Dates")).flat().filter(Boolean), []);
  assert.equal(await show(page, [JOBS], { hide: 5, cells: { North: [1, 2, 1] } }), "");
  assert.equal(await show(page, [JOBS], { cells: { North: [40] } }), "");
  assert.equal(await summary(page), "Only one number: North, Cook, at 40.");
  assert.deepEqual(await failed(page), []);
  await page.close();
});

test("focus stays on a name that moves between its column and the key", async () => {
  const { page } = await browser.open("/try"), now = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.textContent), stacked = (isOn: boolean) => page.waitForFunction(isOn => !!document.querySelector("#charts")!.shadowRoot!.querySelector(".heat.stacked") === isOn, isOn);
  await show(page, [JOBS]);
  await view(page, "Jobs").getByRole("button", { name: "Driver", exact: true }).focus();
  for (const width of [320, 1200]) { await page.setViewportSize({ width, height: 800 }); await stacked(width === 320); assert.match((await now())!, /Driver/); }
  // Choosing it in the key draws the key again.
  await page.setViewportSize({ width: 320, height: 800 }); await stacked(true);
  await page.keyboard.press("Enter");
  await view(page, "Jobs").getByRole("button", { name: "Driver", pressed: true }).waitFor();
  assert.match((await now())!, /Driver/);
  await page.close();
});

test("long names of columns never make the page scroll sideways, and short ones aren't cut in the middle", async () => {
  const { page } = await browser.open("/try");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.evaluate(async views => {
    const { table, dashboard } = window.scrutable, jobs = ["Electroencephalographic Technologists", "Law", "Administration"];
    window.board = await dashboard(document.getElementById("charts")!, { title: "Heat", views: views as unknown as DashboardSpec["views"], filters: ["area"], table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, job: { type: "category", label: "Job" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } },
      { month: jobs.map(() => "2026-12"), area: jobs.map(() => "North"), job: jobs, n: [1, 2, 3] }) });
  }, [JOBS]);
  const spill = () => view(page, "Jobs").evaluate(card => { const { right } = card.getBoundingClientRect(); return [...card.querySelectorAll(".heat *, .marks *")].filter(e => e.getBoundingClientRect().right > right + 1).length; });
  assert.equal(await spill(), 0);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  for (const width of [560, 760, 1200]) {
    await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(150);
    assert.equal(await spill(), 0, String(width));
    assert.equal(await view(page, "Jobs").getByRole("button", { name: "Administration", exact: true }).evaluate(b => Math.round(b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).lineHeight)) < 3), true, String(width));
  }
  await page.close();
});

test("a number past one end of a scale you set gets its last shade, and not another color", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...JOBS, scale: { from: 0, to: 50 } }], { cells: { North: [-20, 25, 80] } });
  assert.deepEqual((await shades(page)).flat().map(s => s!.slice(0, 7)), ["shade-1", "shade-1", "shade-1"]);
  assert.deepEqual([(await shades(page))[0]![0], (await shades(page))[0]![2]], ["shade-1-1", "shade-1-7"]);
  await page.close();
});

test("a picture of a long table says how much of it is there", async () => {
  const { page } = await browser.open("/try");
  await show(page, [JOBS], { cells: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`Area ${i + 1}`, [i, i + 1, i + 2]])) });
  const chart = view(page, "Jobs");
  await chart.getByRole("button", { name: /^Menu/ }).click();
  const [svg] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: "Download picture (SVG)" }).click()]);
  assert.match((await (await import("node:fs/promises")).readFile(await svg.path(), "utf8")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), /First 10 of 30 rows/);
  await page.close();
});

test("a filter never changes whether the shades are logarithmic", async () => {
  const { page } = await browser.open("/try"), isLog = async () => { await view(page, "Jobs").getByRole("button", { name: /^Info/ }).click(); const is = /several times the ones before/.test(await view(page, "Jobs").innerText()); await view(page, "Jobs").getByRole("button", { name: /^Info/ }).click(); return is; };
  await page.evaluate(async views => {
    const { table, dashboard } = window.scrutable, areas = ["A", "B", "C", "D"], jobs = ["x", "y", "z"], rows = ["far", "near"].flatMap(kind => areas.flatMap((area, i) => jobs.map((job, j) => ({ kind, area, job, n: kind === "far" ? 10 ** (1 + (i * 3 + j) / 3) : 0.001 * (100 + i * 3 + j) }))));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Heat", views: views as unknown as DashboardSpec["views"], filters: ["kind"], table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, kind: { type: "category", label: "Kind" }, area: { type: "category", label: "Area" }, job: { type: "category", label: "Job" }, n: { type: "number", label: "People", format: ",.2f", across: "sum", overTime: "last" } } },
      { month: rows.map(() => "2026-12"), kind: rows.map(r => r.kind), area: rows.map(r => r.area), job: rows.map(r => r.job), n: rows.map(r => r.n) }) });
  }, [JOBS]);
  assert.equal(await isLog(), true);
  await pickIn(opener(page, "Kind"), "near");
  assert.equal(await isLog(), true);
  await page.close();
});

test("five columns of pay fit side by side in half of a laptop's width", async () => {
  const { page } = await browser.open("/playground/", { viewport: { width: 1280, height: 900 } });
  const chart = view(page, "Average pay, by department and area");
  await chart.locator("thead th").last().waitFor();
  assert.equal(await chart.locator(".heat.stacked").count(), 0);
  await page.close();
});
