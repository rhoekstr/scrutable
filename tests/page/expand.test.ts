// A row that opens to a set of charts, under it or over the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, opener, pickIn, said, SCREENS, startOnce } from "./open.ts";

const browser = startOnce();

const AREAS = { kind: "bars", title: "People by area", value: "people", by: "area" }, MONTHS = { kind: "trend", title: "People by month", value: "people", by: "team" };
const ROW = { kind: "expand", title: "Staff", text: "Who works here.", columns: [{ kind: "number", value: "people" }, { kind: "trend", value: "people", title: "This year" }], views: [AREAS, MONTHS] };
const POPUP = { ...ROW, title: "Over", opens: "popup" }, WORDS = { kind: "expand", title: "Notes", text: "How it's counted.", views: [{ ...AREAS, title: "Counted" }] }, BELOW = { ...AREAS, title: "Below" };
/** North has 10 people on each team in January and 1 more every month. South has twice as many. */
const show = (page: Page, views: object[] = [ROW, BELOW], more: object = {}, look: object = { motion: "reduced" }) => page.evaluate(async ({ views, more, look }) => {
  const { table, dashboard } = window.scrutable, rows = Array.from({ length: 6 }, (_, m) => ["North", "South"].flatMap((area, a) => ["Red", "Blue"].map(team => ({ month: `2026-0${m + 1}`, area, team, people: (10 + m) * (a + 1), rows: a ? 9 : 2 })))).flat();
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "City", look, filters: ["area"], views, table: table({
      source: "Test", asOf: "2026-06-30", date: "month", ...more,
      columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" }, rows: { type: "number", label: "Rows", format: ",.0f", across: "sum", overTime: "sum" } },
    }, rows) } as never);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, more, look });
/** A row also has the headings of the charts in it, so this asks for a chart. */
const chart = (page: Page, title: string) => page.locator("#charts [data-view]", { has: page.getByRole("heading", { name: title, exact: true }) });
const row = (page: Page, title: string) => page.getByRole("region", { name: title, exact: true });
const toggle = (page: Page, title: string) => page.getByRole("button", { name: `Charts: ${title}`, exact: true });
const amounts = (page: Page, title: string) => chart(page, title).locator(".bar .amount").allTextContents();
const numbers = (page: Page, title: string) => row(page, title).locator(".glance .amount").allTextContents();

for (const [name, options] of SCREENS) test(`an expanding card passes both checkers in ${name}, closed, open and as a pop-up`, async () => {
  const { page, complaints } = await browser.open("/try", options), passes = async () => { assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []); };
  assert.equal(await show(page, [ROW, { ...POPUP, views: [{ ...AREAS, title: "Areas" }, { ...MONTHS, title: "Months" }] }, WORDS, BELOW]), "");
  await passes();
  await toggle(page, "Staff").click(); await toggle(page, "Notes").click();
  await passes();
  await toggle(page, "Over").click();
  assert.deepEqual(await axe(page), []);
  for (const title of ["Areas", "Months"]) { // The dashboard's own check would close it.
    await page.getByRole("button", { name: `Menu: ${title}`, exact: true }).click(); await page.getByRole("button", { name: "Check 508", exact: true }).click();
    const found = page.getByRole("region", { name: `508 check: ${title}`, exact: true }); await found.waitFor();
    assert.doesNotMatch(await found.innerText(), /failed/i, title);
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("open charts keep up when a filter changes while the dashboard is off the page", async () => {
  const { page } = await browser.open("/try");
  await show(page); await toggle(page, "Staff").click();
  const before = await amounts(page, "People by area");
  await page.evaluate(async () => { const charts = document.getElementById("charts")!, { parentElement } = charts; charts.remove(); await window.board!.filter("area", ["North"]); parentElement!.append(charts); });
  const [inside, below] = [await chart(page, "People by month").locator(".amount").allTextContents(), await chart(page, "Below").locator(".key, .bar").count()];
  assert.ok(below); assert.equal((await chart(page, "People by month").innerText()).includes("45"), false, `${before} ${inside}`);
  await page.close();
});

test("a row shows its numbers, and its charts open under it and push the rest down", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page), "");
  assert.deepEqual(await numbers(page, "Staff"), ["90", "90"]);
  assert.match((await row(page, "Staff").textContent())!, /Who works here\./);
  assert.equal(await chart(page, "People by area").isVisible(), false);
  // A closed chart costs nothing to draw.
  assert.equal(await chart(page, "People by area").locator(".bar").count(), 0);
  const button = toggle(page, "Staff"), top = async () => (await chart(page, "Below").boundingBox())!.y, was = await top();
  assert.equal(await button.getAttribute("aria-expanded"), "false");
  await button.click();
  assert.equal(await button.getAttribute("aria-expanded"), "true");
  assert.equal(await button.evaluate(b => (b.getRootNode() as ShadowRoot).getElementById(b.getAttribute("aria-controls")!)!.contains(b.closest(".view")!.querySelector("[data-view]"))), true);
  assert.deepEqual(await amounts(page, "People by area"), ["60", "30"]);
  assert.equal(await chart(page, "People by month").locator(".chart svg").first().isVisible(), true);
  assert.ok(await top() > was + 200);
  // One heading level under the row.
  assert.deepEqual(await page.locator("#charts :is(h3, h4)").evaluateAll(all => all.map(h => `${h.localName} ${h.textContent}`)), ["h3 Staff", "h4 People by area", "h4 People by month", "h3 Below"]);
  await button.click();
  assert.equal(await button.getAttribute("aria-expanded"), "false"); assert.equal(await top(), was);
  await page.close();
});

test("its charts follow every filter, and choosing in one filters the rest", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...ROW, title: "{area:areas}", text: "People in {area:areas}." }, BELOW]);
  await pickIn(opener(page, "Area"), "North");
  assert.equal(await said(page), "Filtered to North. 2 charts updated."); // The row and the chart after it. The closed ones aren't counted.
  assert.deepEqual(await numbers(page, "North"), ["30", "30"]); assert.match((await row(page, "North").textContent())!, /People in North\./);
  await toggle(page, "North").click();
  assert.deepEqual(await amounts(page, "People by area"), ["60", "30"]); assert.equal(await chart(page, "People by area").locator("[aria-pressed=true]").first().textContent(), "✓ North30");
  await chart(page, "People by area").getByRole("button", { name: /^South/ }).click();
  assert.equal(await said(page), "Filtered to North, South. 4 charts updated.");
  assert.deepEqual(await numbers(page, "Selected areas (2)"), ["90", "90"]);
  // The row's own funnel clears them, and focus goes to the button beside it.
  await row(page, "Selected areas (2)").getByRole("button", { name: /^Clear filters: Selected areas \(2\)/ }).click();
  assert.deepEqual(await numbers(page, "All areas"), ["90", "90"]);
  assert.equal(await toggle(page, "All areas").evaluate(b => b.matches(":focus")), true);
  await page.close();
});

test("a pop-up opens over the page, keeps focus, and goes back with Escape or Close", async () => {
  const { page } = await browser.open("/try");
  await show(page, [POPUP, BELOW]);
  const button = toggle(page, "Over"), dialog = page.getByRole("dialog", { name: "Over", exact: true }), close = page.getByRole("button", { name: "Close: Over", exact: true });
  assert.equal(await button.getAttribute("aria-haspopup"), "dialog"); assert.equal(await button.getAttribute("aria-expanded"), null);
  await button.focus(); await page.keyboard.press("Enter");
  await dialog.waitFor();
  assert.equal(await close.evaluate(b => b.matches(":focus")), true);
  assert.deepEqual(await amounts(page, "People by area"), ["60", "30"]);
  await page.keyboard.press("Escape");
  assert.equal(await dialog.isVisible(), false); assert.equal(await button.evaluate(b => b.matches(":focus")), true);
  await button.click(); await close.click();
  assert.equal(await dialog.isVisible(), false); assert.equal(await button.evaluate(b => b.matches(":focus")), true);
  await page.close();
});

test("a chart in a pop-up can fill the window, and then goes back to the pop-up", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [POPUP, BELOW]);
  await toggle(page, "Over").click();
  const full = page.getByRole("button", { name: "Full size: People by area", exact: true });
  await full.click();
  assert.equal(await page.getByRole("dialog", { name: "People by area", exact: true }).isVisible(), true);
  assert.equal(await chart(page, "People by month").isVisible(), false);
  // The ones that went away meanwhile have the new numbers when they come back.
  await chart(page, "People by area").getByRole("button", { name: /^North/ }).click();
  await full.click();
  assert.equal(await page.getByRole("dialog", { name: "Over", exact: true }).isVisible(), true); assert.equal(await full.evaluate(b => b.matches(":focus")), true);
  assert.match((await chart(page, "People by month").textContent())!, /Blue: ?15/);
  await page.keyboard.press("Escape");
  assert.equal(await toggle(page, "Over").evaluate(b => b.matches(":focus")), true); assert.deepEqual(await numbers(page, "Over"), ["30", "30"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a small chart in the row opens as a whole one, with the row's other charts left as they are", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  const small = page.getByRole("button", { name: /^This year: 90 in Jun 2026/ });
  await small.click();
  const dialog = page.getByRole("dialog", { name: "This year", exact: true });
  await dialog.waitFor(); assert.equal(await dialog.getByRole("button", { name: "Table: This year", exact: true }).isVisible(), true);
  await page.keyboard.press("Escape");
  assert.equal(await small.evaluate(b => b.matches(":focus")), true); assert.equal(await toggle(page, "Staff").getAttribute("aria-expanded"), "false");
  await page.close();
});

test("a new size, look or date while it's closed shows when it opens", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [ROW, POPUP, WORDS, BELOW]);
  await page.setViewportSize({ width: 500, height: 800 });
  await page.evaluate(() => window.board.look({ mode: "dark", textures: true }));
  await page.getByRole("button", { name: /^(Play|Next date|Go through the dates): Staff$/ }).count().then(n => assert.equal(n, 0)); // The charts inside have the play button.
  await toggle(page, "Staff").click();
  await chart(page, "People by month").getByRole("button", { name: "Go through the dates: People by month", exact: true }).click();
  assert.match(await row(page, "Staff").locator(".about").first().textContent() ?? "", /Jan 2026/);
  assert.deepEqual(await numbers(page, "Staff"), ["60", "60"]); assert.deepEqual(await amounts(page, "People by area"), ["40", "20"]);
  await toggle(page, "Notes").click();
  assert.deepEqual(await amounts(page, "Counted"), ["40", "20"]);
  const wide = (title: string) => chart(page, title).evaluate(c => c.scrollWidth - c.clientWidth);
  assert.equal(await wide("People by area"), 0); assert.deepEqual(complaints, []);
  await page.evaluate(() => window.board.remove()); assert.deepEqual(complaints, []);
  await page.close();
});

test("small counts are hidden in the row too", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [ROW, BELOW], { hide: { below: 5, count: "rows" } }), "");
  await pickIn(opener(page, "Area"), "North");
  assert.match((await numbers(page, "Staff"))[1]!, /Hidden/);
  await page.close();
});

test("the 508 check says which charts it couldn't see", async () => {
  const { page } = await browser.open("/try"), words = () => page.evaluate(() => { const { result, detail } = window.board.check().find(r => r.rule === "In words and as a table")!; return [result, detail]; });
  await show(page, [ROW, WORDS]);
  assert.deepEqual(await words(), ["unknown", "No charts are showing. Charts in closed cards aren't checked. Open a card, then choose Check 508 in each chart's menu."]);
  await toggle(page, "Staff").click();
  assert.deepEqual(await words(), ["included", "2 charts with a name, a summary and a table with headers. Charts in closed cards aren't checked. Open a card, then choose Check 508 in each chart's menu."]);
  await page.close();
});

test("a chart that opens after a filter has the scale it would have had", async () => {
  const { page } = await browser.open("/try"), trend = { kind: "trend", title: "Inside", value: "people" };
  const scale = (title: string) => chart(page, title).locator("svg text").allTextContents();
  await show(page, [{ kind: "expand", title: "Staff", views: [trend, { kind: "multiples", title: "Each", by: "area", chart: { kind: "trend", value: "people" } }] }, { ...trend, title: "Outside" }, { kind: "multiples", title: "Each outside", by: "area", chart: { kind: "trend", value: "people" } }]);
  await page.evaluate(() => window.board!.dates("2026-05", "2026-06"));
  await toggle(page, "Staff").click();
  for (const narrowed of [true, false]) {
    if (!narrowed) await page.evaluate(() => window.board!.clear());
    assert.deepEqual(await scale("Inside"), await scale("Outside"));
    assert.deepEqual(await chart(page, "Each").locator(".notes").innerText(), await chart(page, "Each outside").locator(".notes").innerText());
  }
  await page.close();
});

test("dates stop when the only chart with a play button closes", async () => {
  for (const view of [ROW, POPUP]) for (const motion of ["reduced", "auto"]) {
    const { page } = await browser.open("/try", { reducedMotion: "no-preference" }), close = () => view === POPUP ? page.keyboard.press("Escape") : toggle(page, view.title).click();
    await show(page, [view, BELOW]);
    await page.evaluate(motion => window.board!.look({ motion: motion as "auto" }), motion);
    const all = await amounts(page, "Below");
    await toggle(page, view.title).click();
    await page.getByRole("button", { name: motion === "auto" ? "Play: People by month" : "Go through the dates: People by month", exact: true }).click();
    const below = (isSame: boolean) => page.waitForFunction(([all, isSame]) => ([...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".board > .views > [data-view=bars] .amount")].map(e => e.textContent).join() === all) === isSame, [all.join(), isSame] as const);
    await below(false);
    await close();
    await below(true);
    assert.doesNotMatch((await said(page))!, /Playing/);
    await page.close();
  }
});

test("a filter doesn't change how wide the row's small charts are", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  const wide = () => row(page, "Staff").locator(".glance svg").first().evaluate(e => e.getBoundingClientRect().width), before = await wide();
  await page.evaluate(() => window.board!.filter("area", ["South"]));
  assert.ok(Math.abs(await wide() - before) < 0.1, `${before} ${await wide()}`);
  await page.close();
});

test("going back to a pop-up shows the small chart that was open", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1000, height: 420 } });
  await show(page, [{ ...POPUP, views: [AREAS, MONTHS, { kind: "table", title: "Table", by: "area", columns: [{ kind: "trend", value: "people" }] }] }]);
  await toggle(page, "Over").click();
  const cell = chart(page, "Table").getByRole("button", { name: /South/ }).last();
  await cell.click(); await page.keyboard.press("Escape");
  await page.waitForFunction(() => { const { activeElement } = document.querySelector("#charts")!.shadowRoot!, box = activeElement?.getBoundingClientRect(); return box && box.top >= 0 && box.bottom <= innerHeight && activeElement!.closest("[data-view=table]"); });
  await page.close();
});

test("long titles fit in a row, and a filter with nothing open doesn't count charts", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...ROW, title: "Telecommunications" }, { ...ROW, title: "Transportation" }]);
  for (const width of [1000, 760, 700, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(300);
    assert.deepEqual(await row(page, "Telecommunications").locator(".about").evaluate(e => e.scrollWidth > e.clientWidth), false, String(width));
    assert.deepEqual(await failed(page), [], String(width));
  }
  await show(page, [WORDS]); await page.evaluate(() => window.board!.filter("area", ["North"]));
  assert.equal(await said(page), "Filtered to North.");
  await page.close();
});

test("filtering right after loading works while small multiples are still growing, out of sight", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" });
  await page.evaluate(() => { document.body.style.paddingTop = "3000px"; });
  await show(page, [{ kind: "multiples", title: "Each", by: "area", chart: { kind: "trend", value: "people" } }], {}, { motion: "auto" });
  await page.waitForTimeout(100); // They take 0.7 seconds.
  await page.evaluate(() => window.board!.filter("area", ["North"]));
  assert.equal(await page.locator("#charts [data-view=multiples] .tiles > li").count(), 1);
  await page.close();
});

test("mistakes say what to change", async () => {
  const { page } = await browser.open("/try");
  for (const [view, words] of [
    [{ ...ROW, views: undefined }, /"Staff" needs views: \[\.\.\.\], with the charts it opens to\./],
    [{ ...ROW, views: [] }, /needs views/],
    [{ ...ROW, views: [WORDS] }, /another Expanding Card, "Notes", in its views\. Use only charts there\./],
    [{ ...ROW, views: [{ kind: "title", title: "More" }] }, /the heading "More" in its views/],
    [{ ...ROW, views: [{ ...AREAS, by: "nope" }] }, /"People by area".*nope/],
    [{ ...ROW, opens: "up" }, /opens: "up"\. Use down or popup\./],
    [{ ...ROW, text: " " }, /has text that isn't words/],
    [{ ...ROW, text: { toString: null } }, /has text that isn't words/],
    [{ ...ROW, views: [null] }, /One of the views is empty/],
    [{ ...ROW, columns: undefined, zero: false }, /Put it in the column instead/],
    [{ ...ROW, text: "In {nope}" }, /^The text "In \{nope\}" has \{nope\}/],
    [{ ...ROW, columns: [{ kind: "nope", value: "people" }] }, /Use trend, distribution, number, pill, gauge or level\./],
    [{ ...ROW, columns: [{ kind: "trend", value: "people", by: "area" }] }, /A row has no names to split by/],
    [{ ...ROW, width: "third" }, /always as wide as the dashboard/],
    [{ ...ROW, columns: [{ kind: "bars", value: "people" }] }, /can't have a Bar in its row.*or use trend, distribution, number, pill, gauge or level\./],
    [{ ...ROW, columns: Array.from({ length: 7 }, (_, i) => ({ kind: "number", value: "people", title: `N${i}` })) }, /can have up to 6 small charts/],
    [{ ...ROW, value: "people", by: "area" }, /can't be split by "area"/],
    [{ ...AREAS, text: "Words" }, /is a Bar, which can't have text\. Use expand\./],
  ] as const) assert.match(await show(page, [view]), words);
  await page.close();
});
