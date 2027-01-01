// Before and after: two dots for each name, their numbers, and what they say.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, startOnce, TAB, view } from "./open.ts";

const browser = startOnce();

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
  assert.deepEqual(await view(page, "Changes").locator(".heads > *").allTextContents().then(t => t.filter(Boolean)), ["Prior year", "People", "Change"]);
  assert.deepEqual(await view(page, "Changes").locator(".marks li").allTextContents(), ["Prior year (as of Dec 2025)", "People (as of Dec 2026)", "Up", "Down"]);
  assert.equal(await summary(page), "Largest rise shown: North, up 50 to 150. Largest fall shown: South, down 30 to 90. 1 of 3 rows are above the prior year.");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("it can compare with another column, and doesn't call that a change", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [PLAN, { ...CHANGE, title: "Rate", value: "rate" }]), "");
  assert.deepEqual((await rowsIn(page, "Against the plan"))[0], ["North", "120", "150", "+30"]);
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
  assert.match((await summary(page))!, /^None have two numbers to compare\./); assert.deepEqual(await failed(page), []);
  await page.close();
});

test("bars leave out Others when it would be the longest one, and a note has its number", async () => {
  const { page } = await browser.open("/try"), bars = [{ kind: "bars", title: "Bars", value: "n", by: "area" }], shown = view(page, "Bars"), many = (rest: number): Record<string, Pair> => Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`Area ${i + 1}`, [1, i < 11 ? 100 - i : rest]]));
  const read = () => shown.locator(".bar").evaluateAll(all => all.map(bar => { const fill = bar.querySelector<HTMLElement>(".fill")!; return [bar.querySelector(".label > :last-child")!.textContent, Math.round(fill.offsetWidth / (fill.parentElement as HTMLElement).offsetWidth * 100)]; }));
  await show(page, bars, { areas: many(50) });
  assert.deepEqual([(await read()).length, (await read())[0]], [11, ["Area 1", 100]], "the longest name has the whole width");
  assert.match(await shown.locator(".caveats").innerText(), /Others \(3\), not drawn: 150\.$/);
  await shown.getByRole("button", { name: "Table: Bars" }).click();
  await shown.getByRole("button", { name: /^Show more rows/ }).click();
  assert.match(await shown.locator("table").innerText(), /Others \(3\)\s+150/, "the table still has it");
  await show(page, bars, { areas: many(30) });
  assert.deepEqual([(await read()).length, (await read()).at(-1)], [12, ["Others (3)", 90]], "a shorter one is drawn");
  assert.doesNotMatch(await shown.innerText(), /not drawn/);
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
  assert.match((await tip.innerText()).replace(/\s+/g, " "), /North People 150 Prior year 100 Difference \+50 Change \(%\) \+50\.0%/);
  await first.locator(".dot.was").hover();
  assert.match((await tip.innerText()).replace(/\s+/g, " "), /Prior year \(as of Dec 2025\) 100/);
  await page.mouse.move(0, 0); await page.keyboard.press(TAB);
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
  const rise = [{ ...CHANGE, sentence: "{name.rise} rose the most." }];
  await show(page, rise, { areas: { North: [10, 20], South: [30, 40], East: [5, 5] } });
  assert.match((await summary(page))!, /^Largest rise: South and North, up 10 each\./, "two that tie are both named");
  await show(page, rise, { areas: { ...areas, West: [null, 60] } });
  assert.equal(await summary(page), "North rose the most.", "there's nothing to know about one that's new");
  await show(page, rise, { areas: { ...areas, West: [3, 90] }, hide: 10 });
  assert.match((await summary(page))!, /^Largest rise shown: /, "a hidden one could be larger");
  await show(page, rise, { areas: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`Area ${i}`, [50, 60 + i]])) });
  assert.match((await summary(page))!, /^Largest rise shown: /, "so could one in Others");
  await page.close();
});

test("small ones work in a table, and open as the whole chart", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [SMALL]), "");
  const cell = view(page, "Small").locator("button.cell").first();
  assert.match((await cell.textContent())!, /North, people: 150\. .*Up 50\.0% from 100 in Dec 2025\./);
  assert.deepEqual(await cell.locator("svg [class]").evaluateAll(all => all.map(e => e.getAttribute("class"))), ["dot-way", "dot-was", "dot-now"]);
  assert.deepEqual(await cell.locator("svg circle").evaluateAll(all => all.map(e => e.getAttribute("r"))), ["4", "4"], "smaller than on the whole chart");
  const [was, now] = await cell.locator("circle").evaluateAll(all => all.map(e => Number(e.getAttribute("cx"))));
  assert.ok(now! > was!, "it goes to the right when it rises");
  await cell.click();
  assert.equal((await page.locator("#charts [data-view=change] .asked > li").count()), 4);
  await page.close();
});

test("up and down have their own colors, and no change has neither", async () => {
  const { page } = await browser.open("/try");
  await show(page, [CHANGE]);
  assert.deepEqual(await view(page, "Changes").locator(".pairs li .track").evaluateAll(all => all.map(e => (e as HTMLElement).style.getPropertyValue("--color"))), ["var(--series-1)", "var(--series-2)", "var(--others)", "var(--others)"]);
  assert.deepEqual(await view(page, "Changes").locator(".marks line").evaluateAll(all => all.map(e => (e as SVGElement).style.stroke)), ["var(--series-1)", "var(--series-2)"]);
  await page.close();
});

test("a short chart keeps the room for the numbers on its scale", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [{ ...CHANGE, height: "short" }]), "");
  assert.equal(await page.locator("#charts .pairs .axis .track").evaluate(track => track.getBoundingClientRect().height), 22);
  await page.close();
});

test("going from date to date, the scale only gets longer, until the filters change", async () => {
  const { page } = await browser.open("/try"), months = ["2025-10", "2025-11", "2025-12", "2026-10", "2026-11", "2026-12"];
  await page.evaluate(async ({ months }) => {
    const { table, dashboard } = window.scrutable, rows = months.flatMap((month, m) => ["Big", "Small"].flatMap((job, j) => Array.from({ length: 14 }, (_, i) => ({ month, job, area: `Area ${i}`, n: (1000 + i * 10 + m * 100) / (j ? 100 : 1) })))), read = (name: "month" | "job" | "area" | "n") => rows.map(r => r[name]);
    window.board = await dashboard(document.getElementById("charts")!, { title: "Sums", look: { motion: "reduced" }, filters: ["job"], views: [{ kind: "change", title: "Changes", value: "n", by: "area" }, { kind: "trend", title: "Trend", value: "n" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, job: { type: "category", label: "Job" }, area: { type: "category", label: "Area" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: read("month"), job: read("job"), area: read("area"), n: read("n") }) } as unknown as DashboardSpec);
    await window.board.dates("2026-10", "2026-12");
  }, { months });
  const ends = () => view(page, "Changes").locator(".axis .track > span").evaluateAll(all => [all[0], all.at(-1)].map(e => Number(e!.textContent!.replace(/,/g, "")))), step = async () => { await page.getByRole("button", { name: /^(Go through the dates|Next date): Trend/ }).click(); };
  assert.ok((await ends())[1]! > 3000, "three months together");
  await step(); await page.waitForFunction(() => /Oct 2026/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".pairs")!.closest(".view")!.textContent!));
  const first = await ends();
  assert.ok(first[1]! < 2000, `one month isn't on the scale of all three: ${first}`);
  await step(); await page.waitForFunction(() => /Nov 2026/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".pairs")!.closest(".view")!.textContent!));
  const second = await ends();
  assert.ok(second[0]! <= first[0]! && second[1]! >= first[1]!);
  await page.evaluate(() => window.board.filter("job", ["Small"]));
  assert.ok((await ends())[1]! < 100, "the old filter's scale is gone");
  await page.close();
});

test("numbers that only differ by a rounding error share a place, and long words aren't cut", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    await dashboard(document.getElementById("charts")!, { title: "Close", look: { motion: "reduced" }, views: [{ kind: "change", title: "Changes", value: "n", by: "area" }], table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, n: { type: "number", label: "Hours", format: ",.2f", across: "sum", overTime: "last" } } },
      { month: ["2025-12", "2026-12", "2026-12"], area: ["Transportation", "Transportation", "Transportation"], n: [6.06, 3.34, 2.72] }) });
  });
  const place = await view(page, "Changes").locator(".pairs .dot").evaluateAll(all => all.map(e => (e as HTMLElement).style.insetInlineStart));
  assert.deepEqual(place, ["75.75%", "75.75%"], "nothing changed, so zero stays on the scale");
  const name = view(page, "Changes").locator(".ask");
  assert.ok((await name.boundingBox())!.height < 40, "it's on one line");
  await page.close();
});

test("a picture has each number once, with nothing on top of it", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [{ ...CHANGE, width: "full" }]);
  assert.equal(await view(page, "Changes").locator(".pairs.stacked").count(), 0);
  await view(page, "Changes").getByRole("button", { name: /^Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), view(page, "Changes").getByRole("button", { name: "Download picture (SVG)" }).click()]), text = await readFile(await file.path(), "utf8");
  const words = [...text.matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1]);
  assert.deepEqual(["Prior year", "People", "Change"].map(word => words.filter(w => w === word).length), [1, 1, 1], words.join(" | "));
  await page.close();
});

test("settings it can't use are refused", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, why] of [
    [{ ...CHANGE, earlier: false }, /needs something to compare with/], [{ ...CHANGE, target: { min: 5 } }, /is a Before\/After, which can't have a target/], [{ ...PLAN, earlier: true }, /and not both/],
    [{ ...CHANGE, by: undefined }, /needs by/], [{ ...CHANGE, sentence: "{name.jump}" }, /Use .*\{name\.rise\}/], [{ ...PLAN, value: "rate" }, /one is a rate/], [{ ...CHANGE, kind: ["change"] }, /isn't a kind of chart/],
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
