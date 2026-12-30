// Targets, comparisons and projections: what they draw, what they say, and what they refuse.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, SCREENS, start } from "./open.ts";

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
      table: table({ source: "Test", asOf: "2026-04-30", date: "day", columns: { day: { type: "date", label: "Day" }, area: { type: "category", label: "Area" }, n: number("Cases"), of: number("Out of"), plan: number("Plan"), guess: number("Expected"), low: number("Low"), high: number("High"), hires: { ...number("Hires"), overTime: "sum" } },
        rates: { rate: { label: "Share", format: ".0%", divide: ["n", "of"] } } }, { day: [...DATES, ...DATES], area: [...DATES.map(() => "North"), ...DATES.map(() => "South")], ...data, hires: [...DATES, ...DATES].map(() => 1) }),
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
  assert.equal(await says(page), "The target is for the total without these filters, so it's hidden.");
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
  assert.deepEqual(await page.locator("#charts .trend > svg .path").evaluateAll(all => all.map(p => p.nextElementSibling?.matches(".inlay") ? getComputedStyle(p.nextElementSibling).strokeDasharray : "solid")), ["solid", "none"], "projected numbers are hollow");
  await page.evaluate(() => window.board.dates("2026-01", "2026-03"));
  assert.equal(await page.locator("#charts .future").count(), 0, "they only follow the newest real date");
  await page.close();
});

test("shading changes sides exactly where the lines cross", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...trend, value: "n", compare: "plan" }]);
  await north(page);
  // 10 against 12 in January, then 20 against 18 in February: they're both 15 halfway between.
  const { over, under, line } = await page.evaluate(() => {
    const points = (path: Element) => [...path.getAttribute("d")!.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const), root = document.querySelector("#charts")!.shadowRoot!;
    return { over: points(root.querySelector(".trend > svg .over")!), under: points(root.querySelector(".trend > svg .under")!), line: points(root.querySelector(".trend > svg .path")!) };
  });
  const middle = [(line[0]![0] + line[1]![0]) / 2, (line[0]![1] + line[1]![1]) / 2];
  for (const side of [over, under]) assert.ok(side.some(p => Math.hypot(p[0] - middle[0]!, p[1] - middle[1]!) < 0.2), JSON.stringify({ side, middle }));
  await page.close();
});

/** One row for each date, with a missing number wherever there's a null. */
type Row = [day: string, area: string, n: number | null, plan: number | null, guess?: number | null, low?: number | null, high?: number | null];
const draw = (page: Page, rows: Row[], views: object[], more: { look?: object; format?: string } = {}) => page.evaluate(async ({ rows, views, look, format }) => {
  const { table, dashboard } = window.scrutable, names = ["n", "plan", "guess", "low", "high"], pick = (i: number) => rows.map(r => r[i] ?? null);
  const number = { type: "number", format: format ?? ",.0f", across: "sum", overTime: "last" } as const;
  window.board = await dashboard(document.getElementById("charts")!, {
    title: "Small", views: views as DashboardSpec["views"], filters: ["area"], look,
    table: table({ source: "Test", asOf: "2026-03-31", date: "day", columns: { day: { type: "date", label: "Day" }, area: { type: "category", label: "Area" }, ...Object.fromEntries(names.map(n => [n, { ...number, label: n }])) } },
      { day: pick(0) as string[], area: pick(1) as string[], ...Object.fromEntries(names.map((n, i) => [n, pick(i + 2) as (number | null)[]])) }),
  });
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
}, { rows, views, ...more });
const ahead = { ...trend, value: "n", projection: { value: "guess", ranges: [{ level: 95, low: "low", high: "high" }] } };

test("one row's range never stands in for the total's, and a missing one isn't called added up", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [["2026-03", "North", 20, 0], ["2026-03", "South", 40, 0], ["2026-04", "North", null, null, 28, 18, 38], ["2026-04", "South", null, null, 56]], [ahead]);
  assert.match((await says(page))!, /Projected to be 84 in Apr 2026\. Ranges can't be added up/);
  await north(page);
  assert.match((await says(page))!, /with a 95% range of 18 to 38/);
  await draw(page, [["2026-03", "North", 20, 0], ["2026-04", "North", null, null, 28]], [ahead]);
  assert.doesNotMatch((await says(page))!, /added up/);
  assert.deepEqual((await cells(page))[2], ["Apr 2026 (projected)", "28", "No data", "No data"]);
  await page.close();
});

test("the narrower range is never mixed up with the wider one, whatever order they're in", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...trend, value: "n", projection: { value: "guess", ranges: [{ level: 80, low: "guess", high: "guess" }, { level: 95, low: "low", high: "high" }] } }]);
  await north(page);
  assert.match((await says(page))!, /95% range of 18 to 38/);
  assert.deepEqual((await cells(page)).filter((_, i) => i === 0 || i === 6), [["Date", "Cases", "95% range, low", "95% range, high", "80% range, low", "80% range, high"], ["Feb 2027 (projected)", "28", "18", "38", "28", "28"]]);
  await show(page, [{ ...one, value: "n", target: { min: "plan", max: "of" } }]);
  assert.match((await says(page))!, /^Within the target range of 60 to 120\.$/);
  await page.close();
});

test("a plan with missing parts says so", async () => {
  const { page } = await browser.open("/try"), rows: Row[] = [["2026-03", "N", 20, 22], ["2026-03", "S", 40, null]];
  await draw(page, rows, [{ ...one, value: "n", compare: "plan" }]);
  assert.match((await says(page))!, /Some of the numbers behind the comparison with plan are missing\.$/);
  assert.deepEqual((await cells(page))[1]!.slice(1), ["60", "22 (some missing)", "+38"]);
  await draw(page, rows, [{ ...one, value: "n", target: { min: "plan" } }]);
  assert.match((await says(page))!, /Some of the numbers behind the target are missing\.$/);
  await page.close();
});

test("tiny errors from adding decimals don't change a verdict, and one hidden by rounding is explained", async () => {
  const { page } = await browser.open("/try"), rows: Row[] = [["2026-03", "N", 0.1, 0.3], ["2026-03", "S", 0.2, 0]];
  await draw(page, rows, [{ ...one, value: "n", target: { max: 0.3 } }], { format: ",.1f" });
  assert.equal(await says(page), "Within the maximum of 0.3.");
  await draw(page, rows, [{ ...one, value: "n", compare: "plan" }], { format: ",.1f" });
  assert.equal(await says(page), "The same as plan.");
  assert.equal((await cells(page))[1]!.at(-1), "0.0");
  await draw(page, [["2026-03", "N", 0.8996, null]], [{ ...one, value: "n", target: { min: 0.9 } }], { format: ".0%" });
  assert.equal(await says(page), "Less than 1 point below the minimum of 90 percent.");
  assert.equal((await cells(page))[1]!.at(-1), "Just below");
  await page.close();
});

test("a name with nothing but projections is still on the chart", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [["2026-02", "Old", 20, 0], ["2026-03", "Old", 22, 0], ["2026-04", "Old", null, null, 31], ["2026-04", "New", null, null, 60]], [{ ...trend, value: "n", by: "area", projection: { value: "guess" } }]);
  assert.deepEqual((await cells(page)).at(-1), ["Apr 2026 (projected)", "31", "60"]);
  await page.close();
});

test("a target with one fixed number is put away whole, and a date filter can do it too", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...one, value: "n", target: { min: 30, max: "of" } }]);
  await north(page);
  assert.equal(await says(page), "The target is for the total without these filters, so it's hidden.");
  await page.evaluate(() => window.board.filter("area", []));
  // Only the latest date counts here, so earlier dates going away changes nothing.
  await page.evaluate(() => window.board.dates("2026-03", "2026-04"));
  assert.match((await says(page))!, /^Within the target range/);
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", views: [{ kind: "number", title: "One", value: "n", target: { min: 10 } }],
      table: table({ source: "T", asOf: "2026-02-28", date: "m", columns: { m: { type: "date", label: "Month" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01", "2026-02"], n: [6, 7] }) });
    await window.board.dates("2026-02", "2026-02");
  });
  assert.match((await says(page))!, /so it's hidden\.$/);
  await page.close();
});

test("shading and goal lines stay off dates without data, and other names' marks don't stretch the bars", async () => {
  const { page } = await browser.open("/try");
  await draw(page, Array.from({ length: 60 }, (_, i): Row => [`${2021 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`, "N", i === 30 || i === 32 ? null : 20 + i % 3, 15]), [{ ...trend, value: "n", compare: "plan" }]);
  const widths = await page.locator("#charts .trend > svg .over").evaluateAll(all => all.flatMap(p => p.getAttribute("d")!.split("M").slice(1).map(d => { const x = [...d.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map(m => Number(m[1])); return Math.max(...x) - Math.min(...x); })));
  assert.equal(widths.length, 3);
  // The first part is 30 dates long, so this is how far apart they are.
  assert.ok(widths[1]! < widths[0]! / 29 * 1.15, `the date on its own is ${widths[1]} wide`);
  await draw(page, Array.from({ length: 14 }, (_, i): Row => ["2026-03", `A${i}`, i > 11 ? 1 : 100 - i, i > 11 ? 4000 : 90]), [{ ...bars, value: "n", compare: "plan" }]);
  assert.match((await page.locator("#charts .fill").first().getAttribute("style"))!, /, 100%/);
  await page.close();
});

test("the key matches the chart in high contrast, and focus stays put when a chart is redrawn", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...trend, value: "n", compare: "plan" }, { ...trend, title: "Lines", value: "rate", by: "area", target: { min: 0.5 } }]);
  await page.evaluate(() => window.board.look({ contrast: "high" }));
  const fills = await page.evaluate(() => [".trend > svg .over", ".key .over", ".trend > svg .under", ".key .under"].map(s => getComputedStyle(document.querySelector("#charts")!.shadowRoot!.querySelector(s)!).fill));
  assert.equal(fills[0], fills[1]);
  assert.equal(fills[2], fills[3]);
  await page.getByRole("button", { name: /^North/ }).focus();
  await page.evaluate(() => { const w = window as unknown as { left: number }; w.left = 0; document.querySelector("#charts")!.shadowRoot!.addEventListener("focusout", () => { w.left++; }); });
  await page.evaluate(() => window.board.look({ textures: true }));
  assert.equal(await page.evaluate(() => (window as unknown as { left: number }).left), 0);
  await page.close();
});

test("names from the data can't become markup or formulas in any copy or file", async () => {
  const { page } = await browser.open("/try");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const nasty = ["![x](https://example.invalid/p.png)", "</text><script>alert(1)</script>", "a;\"=1+1;b", "[click](https://example.invalid)\n=1+1"];
  await draw(page, nasty.map((name, i): Row => ["2026-03", name, 40 - i, 20]), [{ ...bars, value: "n", compare: "plan" }]);
  const choose = async (choice: string) => { await page.getByRole("button", { name: "Menu: Bars" }).click(); await page.getByRole("button", { name: choice }).click(); };
  const save = async (choice: string) => { const [file] = await Promise.all([page.waitForEvent("download"), choose(choice)]); return readFile(await file.path(), "utf8"); };
  await choose("Copy as Markdown");
  await page.locator("#charts [role=status]", { hasText: "Markdown copied" }).waitFor();
  const markdown = await page.evaluate(() => navigator.clipboard.readText());
  assert.doesNotMatch(markdown, /(^|[^\\])(!\[|\[click|<script)|^=/m);
  await choose("Copy table");
  await page.locator("#charts [role=status]", { hasText: "Table copied" }).waitFor();
  const copied = await page.evaluate(async () => { const [item] = await navigator.clipboard.read(); return Promise.all(["text/html", "text/plain"].map(async type => (await item!.getType(type)).text())); });
  assert.doesNotMatch(copied[0]!, /<script/);
  assert.match(copied[1]!, /\t\+20(\t|\n)/, "a plain difference has no stray quote mark");
  const picture = await save("Download picture (SVG)");
  assert.doesNotMatch(picture, /<script/);
  assert.doesNotMatch(await save("Download numbers (CSV)"), /;[ "]*=/);
  await page.close();
});

for (const [name, options] of SCREENS)
  test(`targets, comparisons and projections pass both checkers in ${name}`, async () => {
    const { page, complaints } = await browser.open("/try", options);
    const views = [
      { ...trend, value: "rate", target: { min: 0.4, max: 0.6 } }, { ...trend, title: "Lines", value: "n", by: "area", target: { max: 60 }, projection: { value: "guess" } }, { ...trend, title: "Plan", value: "n", compare: "plan" },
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
  assert.equal(await show(page, [{ ...bars, value: "n", projection: null }, { ...trend, value: "n", upright: false }]), "", "a setting that's off does no harm");
  assert.match(await show(page, [{ ...bars, value: "n", upright: true, goal: 5 }]), /It can have: kind, title, value, by, target, compare, earlier, upright, tooltip, description\./);
  const range = { level: 95, low: "low", high: "high" };
  for (const [view, words] of [
    [{ ...trend, value: "n", target: { min: 1 }, compare: "plan" }, /a target or a comparison, and not both/], [{ ...trend, value: "n", target: {} }, /needs a min, a max or both/],
    [{ ...trend, value: "n", target: { min: 5, max: 1 } }, /min above its max/], [{ ...trend, value: "n", target: { min: "nope" } }, /"nope" isn't a number column/], [{ ...trend, value: "n", target: { min: NaN } }, /Use a number/],
    [{ ...trend, value: "n", by: "area", compare: "plan" }, /use bars/], [{ ...trend, value: "n", by: "area", target: { min: "plan" } }, /one number for all of them/], [{ ...bars, value: "n", projection: { value: "guess" } }, /can't have projections\. Use trend\./],
    [{ ...trend, value: "n", by: "area", projection: { value: "guess", ranges: [range] } }, /no room for ranges/], [{ ...trend, value: "n", projection: { value: "guess", ranges: [range, range, range] } }, /up to 2 ranges/],
    [{ ...trend, value: "n", projection: { value: "guess", ranges: [{ ...range, level: 100 }] } }, /such as 95/], [{ ...trend, value: "n", projection: { value: "guess", ranges: [{ ...range, low: "rate" }] } }, /is a rate/], [{ ...trend, value: "n", goal: 5 }, /isn't a setting/],
    [{ ...trend, value: "n", compare: "rate" }, /one is a rate and the other is an amount/], [{ ...one, value: "n", target: { min: "rate" } }, /one is a rate/], [{ ...one, value: "n", compare: "hires" }, /same overTime/],
  ] as const) assert.match(await show(page, [view]), words, JSON.stringify(view));
  await page.close();
});

test("projected dates count toward the most a dashboard can have", async () => {
  const { page } = await browser.open("/try");
  const why = await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, days = Array.from({ length: 10_001 }, (_, i) => new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10));
    const number = { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } as const;
    try {
      await dashboard(document.getElementById("charts")!, { title: "T", views: [{ kind: "trend", title: "Days", value: "n", projection: { value: "guess" } }],
        table: table({ source: "T", asOf: "2000-01-01", date: "d", columns: { d: { type: "date", label: "Day" }, n: number, guess: number } }, { d: days, n: days.map((_, i) => i ? null : 1), guess: days.map((_, i) => i ? 1 : null) }) });
      return "";
    } catch (error) { return (error as Error).message; }
  });
  assert.match(why, /^The table has 10001 dates/);
  await page.close();
});

/** Two years of hires in three areas. East has almost none. */
const years = (page: Page, views: object[], range: [string, string] | null = ["2026-01", "2026-03"], hide?: object) => page.evaluate(async ({ views, range, hide }) => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "sum" }) as const;
  const rows = ["2025", "2026"].flatMap((y, i) => ["01", "02", "03"].flatMap(m => [["North", 100 + i * 10], ["South", 50 - i * 5], ["East", 1]].map(([a, n]) => [`${y}-${m}`, a, n] as [string, string, number])));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Years", views: views as DashboardSpec["views"], filters: ["area"],
      table: table({ source: "Test", asOf: "2026-03-31", date: "day", hide: hide as { below: number }, columns: { day: { type: "date", label: "Day" }, area: { type: "category", label: "Area" }, n: number("Hires"), of: number("Applications") }, rates: { rate: { label: "Share", format: ".1%", divide: ["n", "of"] } } },
        { day: rows.map(r => r[0]), area: rows.map(r => r[1]), n: rows.map(r => r[2]), of: rows.map(() => 200) }) });
    if (range) await window.board.dates(...range);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, range, hide });
const early = { value: "n", earlier: true };

test("a number says how it changed from the same dates a year earlier", async () => {
  const { page } = await browser.open("/try");
  await years(page, [{ ...one, ...early }]);
  assert.equal(await says(page), "Up 3.3% from 453 for Jan 2025 to Mar 2025.");
  assert.equal(await page.locator("#charts .change").textContent(), "▲ 3.3%");
  assert.deepEqual((await cells(page))[1], ["Jan 2026 to Mar 2026", "468", "453", "+15", "+3.3%"]);
  await years(page, [{ ...one, value: "rate", earlier: true, target: { min: 0.2 } }]);
  assert.equal(await says(page), "Meets the minimum of 20.0 percent. Up 0.8 points from 25.2 percent for Jan 2025 to Mar 2025.");
  // Two years can't be compared with the two before them, so there's no number that looks like a comparison.
  await years(page, [{ ...one, ...early }], null);
  assert.match((await says(page))!, /doesn't go back far enough/);
  assert.equal(await page.locator("#charts .change").isVisible(), false);
  await page.close();
});

test("bars and a line show the year before, and pass both checkers", async () => {
  for (const [name, screen] of SCREENS) {
    const { page, complaints } = await browser.open("/try", screen);
    await years(page, [{ ...one, ...early }, { ...bars, ...early }, { ...trend, ...early }], undefined, { below: 5, count: "n" });
    assert.deepEqual(await axe(page), [], name);
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], name);
    assert.match((await page.locator("#charts [data-view=bars] p[data-summary]").textContent())!, /^Shown: North, with 330\. .*Hidden: any number from fewer than 5 hires, and any that would give one away\.$/);
    assert.deepEqual(complaints, []);
    await page.close();
  }
  const { page } = await browser.open("/try");
  await years(page, [{ ...bars, ...early }], undefined, { below: 5, count: "n" });
  assert.deepEqual(await cells(page), [["Area", "Hires", "The year before", "Difference", "Change (%)"], ["North", "330", "300", "+30", "+10.0%"], ["East", "Hidden", "Hidden", "Hidden", ""], ["South", "Hidden", "Hidden", "Hidden", ""]]);
  await page.close();
});

test("an earlier period is refused where it wouldn't be clear", async () => {
  const { page } = await browser.open("/try");
  for (const [view, why] of [
    [{ ...trend, ...early, by: "area" }, /a line for each name/], [{ ...bars, ...early, target: { min: 5 } }, /a target or an earlier period/], [{ ...trend, ...early, compare: "of" }, /and not both/], [{ ...one, value: "n", earlier: "yes" }, /Use true or false/],
  ] as const) assert.match(await years(page, [view]), why);
  await page.close();
});

test("a hidden number is never called missing, in the summary, the key or what's announced", async () => {
  const { page } = await browser.open("/try");
  await years(page, [{ ...one, value: "n" }, { kind: "trend", title: "Over time", value: "n", target: { min: "of" } }], undefined, { below: 5, count: "n" });
  await page.evaluate(() => window.board.filter("area", ["East"]));
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!.includes("Hidden"));
  const text = await page.locator("#charts").evaluate(charts => charts.shadowRoot!.querySelector(".board")!.textContent!);
  assert.match(text, /fewer than 5/);
  assert.doesNotMatch(text, /[Nn]o data/);
  await page.close();
});

test("sentences are in Info and for screen readers, and only caveats are in sight", async () => {
  const { page } = await browser.open("/try");
  const seen = () => page.locator("#charts .caveats").evaluateAll(all => all.map(p => [...p.querySelectorAll("span:not(.said)")].map(s => s.getBoundingClientRect().height > 10 ? s.textContent : "").join("")));
  await show(page, [{ ...bars, value: "n" }, { ...one, value: "n", target: { min: 70 } }]);
  assert.deepEqual(await seen(), ["", ""]);
  assert.match((await page.locator("#charts [data-view=bars]").ariaSnapshot()), /Highest: South, with 48\. Lowest: North, with 24\./);
  await page.locator("#charts [data-view=number]").getByRole("button", { name: /Info|About/ }).first().click();
  assert.match((await page.locator("#charts [data-view=number] .panel").first().textContent())!, /In shortMeets the minimum of 70\./);
  assert.deepEqual(await page.locator("#charts [data-view=number] .marks li").allTextContents(), ["Minimum: 70"]);
  await north(page);
  assert.deepEqual(await seen(), ["", "The target is for the total without these filters, so it's hidden."]);
  await page.close();
});

test("a key under the bars says what their marks are", async () => {
  const { page } = await browser.open("/try");
  for (const [more, says] of [[{}, []], [{ target: { min: 30 } }, ["Minimum: 30"]], [{ target: { min: 20, max: 50 } }, ["Minimum: 20", "Maximum: 50"]], [{ target: { min: "plan" } }, ["Minimum"]], [{ target: { min: "plan", max: "of" } }, ["Minimum and maximum"]], [{ compare: "plan" }, ["Plan"]]] as const) for (const upright of [false, true]) {
    assert.equal(await show(page, [{ ...bars, value: "n", upright, ...more }]), "");
    assert.deepEqual(await page.locator("#charts .marks li").allTextContents(), says);
    assert.doesNotMatch((await page.locator("#charts .view").textContent())!, /mark on each bar/);
  }
  await page.close();
});

test("a chart shortens long numbers, and its table, tooltip and files keep them in full", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1000, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    window.board = await dashboard(document.getElementById("charts")!, { title: "Money", views: [{ kind: "bars", title: "Bars", value: "n", by: "a" }, { kind: "number", title: "One", value: "n" }, { kind: "trend", title: "Trend", value: "n" }, { kind: "bars", title: "Up", value: "n", by: "a", upright: true }],
      table: table({ source: "Test", asOf: "2026-02-28", date: "day", columns: { day: { type: "date", label: "Day" }, a: { type: "category", label: "Area" }, n: { type: "number", label: "Spending", format: "$,.2f", across: "sum", overTime: "sum" } } },
        { day: ["2026-01", "2026-02", "2026-02"], a: ["North", "North", "South"], n: [3e9 + 0.25, 2989204113.02, 86123456.5] }) });
  });
  const view = (title: string) => page.locator("#charts .view", { has: page.locator("h3", { hasText: title }) });
  assert.deepEqual(await view("Bars").locator(".amount").allTextContents(), ["$5,989M", "$86M"]);
  assert.match((await view("Bars").textContent())!, /Spending, in millions of dollars\./);
  assert.equal(await view("One").locator(".number").textContent(), "$6,075M");
  await view("Bars").locator(".bar").first().hover();
  assert.match((await page.locator("#charts .tip:not([hidden])").first().textContent())!, /\$5,989,204,113\.27/);
  await page.mouse.move(0, 0);
  await view("Bars").locator(".tools button[aria-pressed=false]").click();
  assert.match((await view("Bars").locator("table").textContent())!, /\$5,989,204,113\.27.*\$86,123,456\.50/);
  assert.doesNotMatch((await view("Bars").textContent())!, /in millions/);
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("one number can be held up against a plan and the year before together", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1000, height: 900 } });
  const tip = page.locator("#charts .tip:not([hidden])");
  for (const kind of ["level", "gauge", "number"]) {
    assert.equal(await years(page, [{ kind, title: "Both", value: "n", compare: "of", earlier: true }]), "");
    assert.deepEqual(await page.locator("#charts .marks li").allTextContents(), ["Applications: 1,800", "The year before: 453"]);
    assert.match((await page.locator("#charts .view [data-summary]").last().textContent())!, /1,332 below applications\. Up 3\.3% from 453 for Jan 2025 to Mar 2025\./);
    if (kind !== "number") {
    // The triangle is always the year before, and a line is always the plan.
    assert.deepEqual([await page.locator("#charts [data-mark=before] .before").count(), await page.locator("#charts [data-mark=compare] .before").count()], [1, 0]);
    const box = (await page.locator("#charts [data-mark=before] .hit").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    assert.match((await tip.textContent())!, /The year before \(Jan 2025 to Mar 2025\)453.*Change\+15Change \(%\)\+3\.3%$/);
    await page.mouse.move(0, 0);
    }
    assert.deepEqual(await cells(page), [["Dates", "Hires", "Applications", "Difference", "The year before", "Change", "Change (%)"], ["Jan 2026 to Mar 2026", "468", "1,800", "−1,332", "453", "+15", "+3.3%"]]);
  }
  assert.match(await years(page, [{ ...bars, value: "n", by: "area", compare: "of", earlier: true }]), /not both\. Use number, gauge or level/);
  assert.deepEqual([await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), complaints], [[], []]);
  await page.close();
});

test("pointing at a mark says what it is and its number, and the keyboard hears it with the bar", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1000, height: 900 } });
  const tip = page.locator("#charts .tip:not([hidden])"), words = () => tip.evaluate(e => [...e.querySelectorAll("p, .tip-name, strong, dt, dd")].map(x => x.textContent));
  for (const upright of [false, true]) {
    await show(page, [{ ...bars, value: "n", upright, target: { min: 20, max: "of" } }]);
    for (const [mark, says] of [["min", ["South", "Minimum", "20", "Cases", "48", "Target", "Met"]], ["max", ["South", "Maximum", "80", "Cases", "48", "Target", "Met"]]] as const) {
      await page.locator(`#charts .bar .goal[data-mark=${mark}]`).first().hover();
      assert.deepEqual(await words(), says);
    }
    await page.locator("#charts .bar .label").first().hover();
    assert.deepEqual((await words()).slice(0, 3), ["South", "Cases", "48"]);
    await page.mouse.move(0, 0); await tip.waitFor({ state: "detached" }).catch(() => {});
  }
  await years(page, [{ ...bars, value: "n", by: "area", earlier: true }], undefined);
  await page.locator("#charts .goal[data-mark=compare]:not([hidden])").first().hover();
  assert.match((await words())[1]!, /^The year before \(Jan 2025 to Mar 2025\)$/);
  for (const kind of ["gauge", "level"]) {
    await show(page, [{ kind, title: "Dial", value: "n", compare: "plan" }]);
    const box = (await page.locator("#charts .hit").first().boundingBox())!; // A line has no width of its own.
    await page.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2);
    assert.deepEqual(await words(), ["Cases", "Plan", "60", "Cases", "72", "Difference", "+12"]);
    assert.deepEqual(await page.locator("#charts .marks li").allTextContents(), ["Plan: 60"], "the keyboard doesn't need the tooltip, because the key says it");
  }
  assert.deepEqual(complaints, []);
  await page.close();
});
