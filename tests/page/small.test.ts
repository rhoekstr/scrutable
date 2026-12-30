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
  const path = await page.locator("#charts .path[d]").getAttribute("d"), [a, b, c] = [...path!.matchAll(/[ML]([\d.]+)/g)].map(m => Number(m[1]));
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

for (const font of [undefined, "Verdana"]) test(`long amounts fit, and bars below zero run the other way, ${font ?? "in the usual font"}`, async () => {
  const { page } = await browser.open("/try");
  for (const width of [320, 400, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    await show(page, { data: { c: ["Up", "Down", "Zero"], n: [1234567890, -900000000, 0], format: "$,.0f" }, views: [bars], look: { font } });
    const boxes = await page.locator("#charts .fill").evaluateAll(all => all.map(b => { const { left, right, width } = b.getBoundingClientRect(); return { left, right, width }; }));
    assert.ok(Math.abs(boxes[0]!.left - boxes[2]!.right) < 1.5 && boxes[2]!.width > 20 && boxes[1]!.width === 0, JSON.stringify(boxes));
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], `at ${width} pixels wide`);
  }
  await page.close();
});

test("mistakes in the dashboard are caught before the old one is touched", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { n: [1] }, views: [number] });
  await page.evaluate(() => { const { table } = window.scrutable; Object.assign(window, { made: table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "M" }, c: { type: "category", label: "C" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01"], c: ["A"], n: [5] }) }); });
  for (const [change, says] of [
    [{ look: { accent: "#fff" } }, /isn't a color/], [{ look: { mode: "drak" } }, /Use light, dark or auto/], [{ look: { contrast: "low" } }, /Use high or auto/], [{ look: { motion: "full" } }, /Use reduced or auto/], [{ look: { textures: "yes" } }, /Use true or false/], [{ colour: 1 }, /"colour", which isn't a setting/], [{ title: " " }, /needs a title/],
    [{ views: [] }, /at least one view/], [{ views: [{ kind: "pie", title: "x", value: "n" }] }, /isn't a kind of chart/], [{ views: [{ kind: "bars", title: "x", value: "n" }] }, /needs by/],
    [{ views: [{ kind: "number", title: "x", value: "n", by: "c" }] }, /can't be split/], [{ worker: "https://example.com/x.js" }, /on this page's own site/], [{ worker: "data:text/javascript,1" }, /on this page's own site/],
  ] as const) {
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

/** Two dates of a number that adds up over time. */
const hires = `{ source: "T", asOf: "2026-04", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Hires", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01", "2026-04"], c: ["A", "B"], n: [100, 52] }`;

test("a total over many dates names all of them in its table", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(`(async () => { window.board = await scrutable.dashboard(document.getElementById("charts"), { title: "T", table: scrutable.table(${hires}), views: [{ kind: "number", title: "Hires", value: "n" }] }); })()`);
  await page.evaluate(() => { window.board.check(); });
  assert.deepEqual(await texts(page, "table tr"), ["DatesHires", "Jan 2026 to Apr 2026152"]);
  assert.match((await texts(page, ".active"))[0]!, /^Showing everything\.$/, "there's no name to choose");
  await page.close();
});

test("a slow, older dashboard can't replace a newer one", async () => {
  const { page } = await browser.open("/try");
  const [older] = await page.evaluate(`(async () => {
    const place = document.getElementById("charts"), made = scrutable.table(${hires}), spec = title => ({ title, table: made, views: [{ kind: "number", title: "Hires", value: "n" }] });
    return (await Promise.allSettled([scrutable.dashboard(place, { ...spec("first"), worker: "/scrutable-worker.js" }), scrutable.dashboard(place, spec("second"))])).map(r => r.status + " " + r.reason?.name);
  })()`) as string[];
  assert.equal(older, "rejected AbortError");
  assert.deepEqual(await texts(page, ".title"), ["second"]);
  await page.close();
});

test("a removed dashboard and the wrong worker file never leave anyone waiting", async () => {
  const { page } = await browser.open("/try");
  for (const worker of [true, false]) {
    await show(page, { data: { c: ["A", "B"], n: [1, 2] }, views: [bars], worker });
    assert.match(await refused(page, `(board.remove(), board.filter("c", ["A"]))`), /was removed/);
    await show(page, { data: { c: ["A", "B"], n: [1, 2] }, views: [bars], worker });
    assert.match(await refused(page, `(() => { const going = board.filter("c", ["A"]); board.remove(); return going; })()`), /was removed/);
  }
  await page.route("**/other.js", route => route.fulfill({ contentType: "text/javascript", body: "1;" }));
  const background = await page.evaluate(`scrutable.dashboard(document.getElementById("charts"), { title: "T", table: scrutable.table(${hires}), views: [{ kind: "number", title: "Hires", value: "n" }], worker: "/other.js" }).then(b => b.background)`);
  assert.equal(background, false);
  assert.deepEqual(await texts(page, ".number"), ["152"]);
  await page.close();
});

test("too many dates are refused before the old dashboard goes away", async () => {
  const { page } = await browser.open("/try");
  await show(page, { data: { n: [1] }, views: [number] });
  const says = await refused(page, `(() => { const days = Array.from({ length: 10001 }, (_, i) => new Date(i * 864e5).toISOString().slice(0, 10));
    return scrutable.dashboard(document.getElementById("charts"), { title: "T", table: scrutable.table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Day" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: days, n: days.map(() => 1) }), views: [{ kind: "number", title: "x", value: "n" }] }); })()`);
  assert.match(says, /^SpecError: The table has 10001 dates/);
  assert.deepEqual(await texts(page, ".number"), ["1"]);
  await page.close();
});

test("with one date, lines keep the marks inside them, and right-to-left pages stay in order", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 400, height: 800 } });
  await page.evaluate(() => { document.documentElement.dir = "rtl"; });
  await show(page, { data: { c: ["A", "B"], n: [10, 20] }, views: [{ ...trend, by: "c" }] });
  assert.deepEqual([await page.locator("#charts .trend > svg .path").count(), await page.locator("#charts .trend > svg .inlay").count()], [2, 1]);
  assert.equal(await page.locator("#charts .trend > svg circle").count(), 0);
  await page.getByRole("button", { name: "Menu: Trend" }).click();
  const menu = (await page.locator("#charts .menu").boundingBox())!;
  assert.ok(menu.x >= 0 && menu.x + menu.width <= 400, JSON.stringify(menu));
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
  await page.close();
});

test("a line breaks only where data is missing, and its marks never do", async () => {
  const { page } = await browser.open("/try");
  const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"], names = ["A", "B", "C", "D", "E"];
  await show(page, { data: { month: names.flatMap(() => months), c: names.flatMap(c => months.map(() => c)), n: names.flatMap((_, k) => months.map((_, i) => k === 1 && i === 2 ? null : 10 * (k + 1) + i)) }, views: [{ ...trend, by: "c" }] });
  const lines = await page.locator("#charts .trend > svg .path").evaluateAll(all => all.map(p => { const next = p.nextElementSibling, inside = next?.matches(".inlay") ? next : undefined, { strokeDasharray: dash, strokeWidth: wide } = getComputedStyle(p); return { dash, wide, parts: p.getAttribute("d")!.match(/M/g)!.length, look: inside ? getComputedStyle(inside).strokeDasharray : "solid", isSame: !inside || inside.getAttribute("d") === p.getAttribute("d") }; }));
  assert.equal(lines.length, 5);
  assert.deepEqual([...new Set(lines.map(l => [l.dash, l.wide, l.isSame].join()))], ["none,4.5px,true"], "every line is whole, and its marks follow it");
  assert.equal(new Set(lines.map(l => l.look)).size, 5, "each has its own marks");
  assert.deepEqual(lines.map(l => l.parts).sort(), [1, 1, 1, 1, 2]);
  await page.close();
});

test("lines nobody chose are thinner", async () => {
  const { page } = await browser.open("/try"), months = ["2026-01", "2026-02", "2026-03"], twice = [...months, ...months];
  const lines = () => page.locator("#charts .trend > svg .path").evaluateAll(all => all.map(p => getComputedStyle(p).strokeWidth));
  await show(page, { data: { month: twice, c: [...months.map(() => "A"), ...months.map(() => "B")], n: [1, 2, 3, 2, 3, 4] }, views: [{ ...trend, by: "c" }], filters: ["c"] });
  await page.evaluate(() => window.board.filter("c", ["A"]));
  assert.deepEqual((await lines()).sort(), ["2.5px", "4.5px"]);
  await page.close();
});

test("a Sankey chart's kept part is never more than the whole, and says when some is missing", async () => {
  const { page } = await browser.open("/try"), flow = { kind: "sankey", title: "Flow", value: "n", stages: ["c", "r", "g"] } satisfies DashboardSpec["views"][number], rest = { c: ["A", "A", "B", "B"], r: ["X", "X", "X", "Y"], g: [["P"], ["Q"], ["Q"], ["P"]] };
  await show(page, { data: { ...rest, n: [10, -4, 6, 6] }, views: [flow] });
  assert.ok(await page.locator("#charts .flow").count() > 0);
  await page.evaluate(() => window.board.filter("g", ["P only"]));
  assert.equal(await page.locator("#charts .flow").count(), 0, "10 of 6 can't be drawn");
  assert.match((await page.locator("#charts [data-summary]").textContent())!, /below zero/);
  await show(page, { data: { ...rest, r: ["X", "Y", "X", "Y"], n: [5, null, 3, 2] }, views: [flow] });
  await page.evaluate(() => window.board.filter("c", ["A"]));
  await page.locator("#charts .stage-name", { hasText: "A" }).first().hover();
  assert.match((await page.locator("#charts .tip:not([hidden])").textContent())!, /Kept by the filters5 \(some missing\)/);
  await page.close();
});

test("high contrast reaches the lines, and fixes come back after a resize", async () => {
  const { page } = await browser.open("/try", { forcedColors: "active", colorScheme: "dark" });
  await show(page, { data: { month: ["2026-01", "2026-02"], c: ["A", "A"], n: [10, 20] }, views: [{ ...trend, by: "c", target: { min: 5 } }], look: { mode: "light" } });
  const failed = () => page.evaluate(() => window.board.check().filter(r => r.result === "failed"));
  const colors = () => page.locator("#charts .trend > svg").evaluate(e => { const box = document.createElement("i"); box.style.color = "CanvasText"; document.body.append(box); const ink = getComputedStyle(box).color; return [[...e.querySelectorAll(".path, .goal")].every(line => getComputedStyle(line).stroke === ink) && !!e.querySelector(".goal"), getComputedStyle(e.querySelector("text")!).fill === ink]; });
  assert.deepEqual([await colors(), await failed()], [[true, true], []]);
  await page.setViewportSize({ width: 700, height: 800 });
  await page.waitForTimeout(400);
  assert.deepEqual(await colors(), [true, true]);
  await page.close();
});

test("a line that breaks for lack of rows says so, and Info does too", async () => {
  const { page } = await browser.open("/try"), months = ["2026-01", "2026-02", "2026-03"];
  const lines = { kind: "trend", title: "Trend", value: "n", by: "c" } as const, sentence = () => page.locator("#charts [data-summary]").first().textContent();
  const data = { month: [...months, ...months], c: ["A", "A", "A", "B", "B", "B"], n: [1, 2, 3, 4, 5, 6] };
  await show(page, { data, views: [lines, bars] });
  assert.doesNotMatch((await sentence())!, /no data/);
  const without = <T>(all: T[]) => all.filter((_, i) => i !== 4);
  await show(page, { data: { month: without(data.month), c: without(data.c), n: without(data.n) }, views: [lines, bars] });
  assert.match((await sentence())!, /Some dates have no data\.$/);
  await page.locator("#charts .view").first().getByRole("button", { name: /Info/ }).click();
  await page.getByText("Some dates have no rows in the data, so the line breaks there.").waitFor();
  assert.doesNotMatch((await page.locator("#charts [data-summary]").nth(1).textContent())!, /no data/, "bars have no line to break");
  await page.close();
});

test("a line on its own is shaded down to zero, and breaks where the data does", async () => {
  const { page } = await browser.open("/try"), months = ["2026-01", "2026-02", "2026-03", "2026-05", "2026-06"];
  await show(page, { data: { month: [...months, "2026-04"], n: [1, 2, 3, 4, 5, null] }, views: [trend] });
  const areas = (await page.locator("#charts .area").getAttribute("d"))!.split("Z").filter(Boolean), y = (part: string) => [...part.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map(m => Number(m[1]));
  assert.equal(areas.length, 2, "one for each side of the break");
  const zero = Math.max(...areas.flatMap(y));
  for (const area of areas) assert.deepEqual([y(area)[0], y(area).at(-1)], [zero, zero]);
  assert.equal(await page.locator("#charts .mark").count(), 5, "a dot for each number, and none for the missing one");
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
  await show(page, { data: { c: ["A", "B"], n: [10, 20] }, views: [{ ...trend, by: "c" }] });
  assert.equal(await page.locator("#charts .area").count(), 0, "two lines would hide each other's shading");
  await page.close();
});
