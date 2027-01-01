// An Expanding Card with a row for each name, and one set of charts for whichever row is open.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, opener, pickIn, said, SCREENS, startOnce } from "./open.ts";

const browser = startOnce();

const TEAMS = { kind: "bars", title: "By team", value: "people", by: "team" }, MONTHS = { kind: "trend", title: "{area} by month", value: "people" };
const ROWS = { kind: "expand", title: "Areas", text: "How each one is doing.", by: "area", columns: [{ kind: "trend", value: "people" }, { kind: "number", title: "Now", value: "people" }], views: [TEAMS, MONTHS] };
const POPUP = { ...ROWS, title: "Over", opens: "popup" }, BELOW = { ...TEAMS, title: "Below" };
const AREAS = ["North", "South", "East"];
/** Red has 10 people in the first area in January, and 1 more every month. Blue has 5 more. Each area has that many times its place in the list. */
const show = (page: Page, views: object[] = [ROWS, BELOW], more: object = {}, rest: object = {}, areas = AREAS) => page.evaluate(async ({ views, more, rest, areas }) => {
  const { table, dashboard } = window.scrutable, rows = Array.from({ length: 6 }, (_, m) => areas.flatMap((area, a) => ["Red", "Blue"].map((team, t) => ({ month: `2026-0${m + 1}`, area, team, people: (10 + m + t * 5) * (a + 1), rows: a ? 9 : 2 })))).flat();
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "City", look: { motion: "reduced" }, filters: ["area", "team"], views, ...rest, table: table({
      source: "Test", asOf: "2026-06-30", date: "month", ...more,
      columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" }, rows: { type: "number", label: "Rows", format: ",.0f", across: "sum", overTime: "sum" } },
    }, rows) } as never);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, more, rest, areas });
const chart = (page: Page, title: string) => page.locator("#charts [data-view]:not([data-view=expand])", { has: page.getByRole("heading", { name: title, exact: true }) });
const toggle = (page: Page, name: string) => page.getByRole("button", { name: `Charts: ${name}`, exact: true });
const amounts = (page: Page, title: string) => chart(page, title).locator(".bar .amount").allTextContents();
const names = (page: Page) => page.locator("#charts [data-view=expand] .cell-name").allTextContents().then(all => all.map(name => name.replace("✓ ", "")));
/** The rows that are open, by what their buttons say. */
const open = (page: Page) => page.locator("#charts [aria-expanded=true][aria-label^='Charts: ']").evaluateAll(all => all.map(b => b.getAttribute("aria-label")));

for (const [name, options] of SCREENS) test(`a card with a row for each name passes both checkers in ${name}, closed, open and as a pop-up`, async () => {
  const { page, complaints } = await browser.open("/try", options), passes = async () => { assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []); };
  assert.equal(await show(page, [{ ...ROWS, views: [TEAMS, MONTHS, { kind: "table", title: "Table", by: "team", columns: [{ kind: "trend", value: "people" }] }] }, { ...POPUP, views: [{ ...TEAMS, title: "Teams" }] }, BELOW]), "");
  await passes();
  await toggle(page, "South").first().click(); await chart(page, "By team").waitFor();
  await passes();
  await toggle(page, "South").last().click(); await page.getByRole("dialog").waitFor();
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a row opens to charts about its own name, and nothing else on the page changes", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page), "");
  assert.deepEqual(await names(page), ["East", "South", "North"]);
  assert.equal(await chart(page, "By team").count(), 0); // Closed rows have no charts.
  assert.match(await page.evaluate(() => window.board!.check().find(r => r.rule === "In words and as a table")!.detail), /^2 charts.*Charts in closed cards aren't checked/s);
  const below = await amounts(page, "Below"), button = toggle(page, "South");
  assert.equal(await button.getAttribute("aria-expanded"), "false");
  await button.click(); await chart(page, "By team").waitFor();
  assert.equal(await button.getAttribute("aria-expanded"), "true");
  assert.equal(await button.evaluate(b => (b.getRootNode() as ShadowRoot).getElementById(b.getAttribute("aria-controls")!)!.getAttribute("aria-label")), "Charts: South");
  assert.equal(await button.evaluate(b => !!b.closest("tr")!.nextElementSibling!.querySelector(".opened")), true);
  assert.deepEqual(await amounts(page, "By team"), ["40", "30"]); assert.deepEqual(await amounts(page, "Below"), below);
  assert.equal(await chart(page, "South by month").count(), 1);
  assert.doesNotMatch(await said(page) ?? "", /Filtered/); // It isn't a filter.
  // What the charts inside say about themselves has the row's name in it.
  await page.getByRole("button", { name: "Info: By team", exact: true }).click();
  assert.match(await chart(page, "By team").innerText(), /Area: South/);
  await page.evaluate(() => window.board.dates("2026-02", "2026-05"));
  assert.match(await chart(page, "By team").innerText(), /Area: South\W+(February|Feb).*2026/);
  await page.evaluate(() => window.board.clear());
  // One is open at a time.
  await toggle(page, "North").click(); await chart(page, "North by month").waitFor();
  assert.deepEqual(await open(page), ["Charts: North"]); assert.deepEqual(await amounts(page, "By team"), ["20", "15"]);
  await toggle(page, "North").click();
  assert.deepEqual(await open(page), []); assert.equal(await chart(page, "By team").count(), 0);
  await page.close();
});

test("by keyboard, focus stays on the button, and the button stays where it was when a row above it closes", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1000, height: 500 }, reducedMotion: "reduce" });
  await show(page);
  await toggle(page, "East").click(); await chart(page, "East by month").waitFor();
  await toggle(page, "North").focus();
  const top = () => toggle(page, "North").evaluate(b => b.getBoundingClientRect().top), was = await top();
  await page.keyboard.press("Enter"); await chart(page, "North by month").waitFor();
  assert.ok(Math.abs(await top() - was) < 2, `${was} ${await top()}`);
  assert.equal(await toggle(page, "North").evaluate(b => b.matches(":focus")), true);
  await page.close();
});

test("its charts follow every filter, and a row that's filtered out closes", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page);
  await toggle(page, "South").click(); await chart(page, "South by month").waitFor();
  await pickIn(opener(page, "Team"), "Red");
  await page.waitForFunction(() => window.board && document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=expand] .amount")!.textContent === "45");
  assert.match((await chart(page, "South by month").textContent())!, /30/); assert.deepEqual(await open(page), ["Charts: South"]);
  await pickIn(opener(page, "Team"), "Red");
  await page.evaluate(() => window.board!.filter("area", ["South", "East"]));
  assert.deepEqual(await open(page), ["Charts: South"]); assert.deepEqual(await amounts(page, "By team"), ["40", "30"]); assert.equal(await chart(page, "South by month").count(), 1);
  await page.evaluate(() => window.board!.filter("area", ["North"]));
  assert.deepEqual(await open(page), []); assert.deepEqual(await names(page), ["North"]); assert.equal(await chart(page, "By team").count(), 0);
  await page.evaluate(() => window.board!.clear());
  assert.deepEqual(await open(page), []);
  await toggle(page, "East").click(); await chart(page, "East by month").waitFor();
  assert.deepEqual(await amounts(page, "By team"), ["60", "45"]);
  // A name in an open chart filters the page, as anywhere else.
  await chart(page, "By team").getByRole("button", { name: /^Red/ }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=expand] .amount")!.textContent === "45");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a pop-up is about one name too, and another row opens with its own numbers", async () => {
  const { page } = await browser.open("/try");
  await show(page, [POPUP, BELOW]);
  for (const [name, all] of [["South", ["40", "30"]], ["East", ["60", "45"]]] as const) {
    assert.equal(await toggle(page, name).getAttribute("aria-haspopup"), "dialog");
    await toggle(page, name).click();
    const dialog = page.getByRole("dialog", { name: `${name}: Over`, exact: true }); await dialog.waitFor();
    assert.equal(await dialog.getByRole("heading", { name: `${name}: Over`, exact: true }).count(), 1); assert.equal(await page.getByRole("button", { name: `Close: ${name}: Over`, exact: true }).evaluate(b => b.matches(":focus")), true);
    assert.deepEqual(await amounts(page, "By team"), all);
    await page.keyboard.press("Escape");
    assert.equal(await toggle(page, name).evaluate(b => b.matches(":focus")), true);
  }
  // A filter from code can take its row away.
  await toggle(page, "East").click(); await page.getByRole("dialog").waitFor();
  await page.evaluate(() => window.board!.filter("area", ["North"]));
  assert.equal(await page.getByRole("dialog").count(), 0); assert.deepEqual(await names(page), ["North"]);
  await page.close();
});

test("its table takes the place of the rows, and its files have the numbers and not the buttons", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await toggle(page, "South").click(); await chart(page, "By team").waitFor();
  await page.getByRole("button", { name: "Table: Areas", exact: true }).click();
  assert.equal(await chart(page, "By team").count(), 0);
  const table = page.getByRole("region", { name: "Table: Areas", exact: true });
  assert.deepEqual(await table.locator("tbody tr").first().locator("th, td").allTextContents(), ["East", "75", "105", "105"]);
  await page.getByRole("button", { name: "Table: Areas", exact: true }).click();
  await toggle(page, "South").click(); await chart(page, "By team").waitFor();
  assert.deepEqual(await amounts(page, "By team"), ["40", "30"]);
  // A picture has the rows, without what one of them opened.
  const [saved] = await Promise.all([page.waitForEvent("download"), (async () => { await page.getByRole("button", { name: "Menu: Areas", exact: true }).click(); await page.getByRole("button", { name: "Download picture (SVG)", exact: true }).click(); })()]);
  const words = await (await import("node:fs/promises")).readFile(await saved.path(), "utf8");
  assert.match(words, />East</); assert.doesNotMatch(words, />By team</);
  await page.close();
});

test("more rows show on request, and one of those can open too", async () => {
  const { page } = await browser.open("/try"), many = Array.from({ length: 12 }, (_, i) => `Area ${i + 1}`);
  await show(page, [ROWS], {}, {}, many);
  assert.equal(await toggle(page, "Area 1").count(), 0);
  await page.getByRole("button", { name: "Show more rows (10 of 12)", exact: true }).click();
  await toggle(page, "Area 1").click(); await chart(page, "Area 1 by month").waitFor();
  assert.deepEqual(await amounts(page, "By team"), ["20", "15"]);
  await page.getByRole("button", { name: "Show fewer rows", exact: true }).click();
  assert.deepEqual(await open(page), []); assert.equal(await chart(page, "By team").count(), 0);
  await page.close();
});

test("going through the dates moves an open row's charts", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await toggle(page, "South").click(); await chart(page, "By team").waitFor();
  await page.getByRole("button", { name: "Go through the dates: Areas", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".opened .bar .amount")!.textContent === "30");
  assert.deepEqual(await amounts(page, "By team"), ["30", "20"]);
  await toggle(page, "North").click(); await chart(page, "North by month").waitFor();
  assert.deepEqual(await amounts(page, "By team"), ["15", "10"]);
  await page.close();
});

test("the newest press wins when two rows are pressed at once, with a worker and without", async () => {
  const { page } = await browser.open("/try");
  for (const rest of [{}, { worker: "/scrutable-worker.js" }]) {
    await show(page, [ROWS, { ...ROWS, title: "Others", views: [{ ...TEAMS, title: "Also" }] }], {}, rest);
    await page.evaluate(() => { const all = [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll<HTMLElement>("[aria-label^='Charts: ']")]; all[0]!.click(); all[1]!.click(); all[5]!.click(); });
    await chart(page, "Also").waitFor();
    assert.deepEqual(await open(page), ["Charts: South", "Charts: North"]);
    assert.deepEqual(await amounts(page, "By team"), ["40", "30"]); assert.deepEqual(await amounts(page, "Also"), ["20", "15"]);
  }
  await page.close();
});

test("a row that a filter takes away as it's pressed doesn't leave its numbers under the one that was open", async () => {
  const { page } = await browser.open("/try"), areas = ["North", "South"];
  await page.evaluate(async areas => {
    const { table, dashboard } = window.scrutable, data = { area: [areas[0], areas[0], areas[1]], team: ["Red", "Blue", "Blue"], people: [10, 20, 500] };
    window.board = await dashboard(document.getElementById("charts")!, { title: "City", look: { motion: "reduced" }, filters: ["team"], views: [{ kind: "expand", title: "Areas", by: "area", columns: [{ kind: "number", value: "people" }], views: [{ kind: "bars", title: "By team", value: "people", by: "team" }] }], table: table({ source: "Test", asOf: "2026-06-30", columns: { area: { type: "category", label: "Area" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", across: "sum" } } }, data as never) } as never);
  }, areas);
  await toggle(page, "North").click(); await chart(page, "By team").waitFor(); assert.deepEqual(await amounts(page, "By team"), ["20", "10"]);
  await page.evaluate(async () => { document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>("[aria-label='Charts: South']")!.click(); await window.board!.filter("team", ["Red"]); });
  assert.deepEqual(await open(page), []);
  await page.evaluate(() => window.board!.clear()); await toggle(page, "North").click(); await chart(page, "By team").waitFor();
  assert.deepEqual(await amounts(page, "By team"), ["20", "10"]);
  await page.close();
});

for (const opens of ["down", "popup"]) test(`a filter that takes the open row away closes its chart at full size, opening ${opens}`, async () => {
  const { page, complaints } = await browser.open("/try");
  await page.evaluate(async opens => {
    const { table, dashboard } = window.scrutable, pairs = [["North", "Red"], ["North", "Blue"], ["South", "Red"], ["East", "Blue"]];
    window.board = await dashboard(document.getElementById("charts")!, { title: "City", look: { motion: "reduced" }, filters: ["team"], views: [
      { kind: "expand", title: "Areas", by: "area", opens, columns: [{ kind: "number", value: "people" }], views: [{ kind: "bars", title: "{area} teams", value: "people", by: "team" }, { kind: "number", title: "Total", value: "people" }] },
      { kind: "bars", title: "Below", value: "people", by: "team" },
    ], table: table({ source: "Test", asOf: "2026-06-30", columns: { area: { type: "category", label: "Area" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", across: "sum" } } }, pairs.map(([area, team], i) => ({ area, team, people: 10 + i })) as never) } as never);
  }, opens);
  const dialog = page.locator("#charts dialog[open]"), filter = (names: string[]) => page.evaluate(names => window.board!.filter("team", names), names);
  await toggle(page, "South").click(); await page.getByRole("button", { name: "Full size: South teams", exact: true }).click(); await dialog.waitFor();
  await filter(["Blue"]);
  assert.equal(await dialog.count(), 0); assert.deepEqual(await names(page), ["East", "North"]); assert.deepEqual(await open(page), []);
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.getAttribute("aria-label")), "Clear filters: Areas. Filtered to Team: Blue");
  // Another chart at full size stays there.
  await filter([]); await toggle(page, "South").click();
  if (opens === "down") { await page.getByRole("button", { name: "Full size: Below", exact: true }).click(); await filter(["Blue"]); assert.equal(await page.getByRole("dialog", { name: "Below" }).count(), 1); }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a row's pop-up has its charts when its card is at full size, and closes back to it", async () => {
  const { page } = await browser.open("/try");
  await show(page, [POPUP]);
  await page.getByRole("button", { name: "Full size: Over", exact: true }).click(); await toggle(page, "South").click();
  await page.getByRole("dialog", { name: "South: Over" }).waitFor(); assert.deepEqual(await amounts(page, "By team"), ["40", "30"]);
  await page.getByRole("button", { name: "Full size: By team", exact: true }).click(); assert.deepEqual(await amounts(page, "By team"), ["40", "30"]);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Over", exact: true }).waitFor(); assert.deepEqual(await names(page), ["East", "South", "North"]);
  await page.close();
});

test("a pop-up's heading follows the filters", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...POPUP, title: "Over, {team}" }]);
  await toggle(page, "South").click(); await page.getByRole("dialog").waitFor();
  await page.evaluate(() => window.board!.filter("team", ["Red"]));
  assert.equal(await page.getByRole("dialog", { name: "South: Over, Red", exact: true }).getByRole("heading").first().textContent(), "South: Over, Red");
  assert.equal(await page.getByRole("button", { name: "Close: South: Over, Red", exact: true }).count(), 1);
  await page.close();
});

test("small counts stay hidden in the row and in what it opens", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ROWS], { hide: { below: 5, count: "rows" } });
  await toggle(page, "North").click(); await chart(page, "North by month").waitFor();
  assert.deepEqual(await amounts(page, "By team"), ["Hidden", "Hidden"]);
  await page.close();
});

test("mistakes say what to change", async () => {
  const { page } = await browser.open("/try");
  for (const [view, words] of [
    [{ ...ROWS, columns: undefined }, /"Areas" needs columns/],
    [{ ...ROWS, columns: [] }, /"Areas" needs columns/],
    [{ ...ROWS, views: [{ ...TEAMS, by: "area" }] }, /a row for each name in "area", and "By team", in its views, is split by "area" too/],
    [{ ...ROWS, views: [{ kind: "heat", title: "Heat", value: "people", by: "team", across: "area" }] }, /"Heat", in its views, is split by "area" too/],
    [Array.from({ length: 30 }, (_, i) => ({ ...ROWS, title: `Card ${i}` })), /room for 31 filters/],
    [{ ...ROWS, by: "nope" }, /nope/],
    [{ ...ROWS, scales: "nope" }, /Use shared or separate/],
    [{ ...ROWS, by: undefined, scales: "shared" }, /scales/],
  ] as const) assert.match(await show(page, [view].flat()), words);
  // The kinds that compare names have some here, as in a Chart Table.
  assert.equal(await show(page, [{ ...ROWS, columns: [{ kind: "bars", value: "people" }], scales: "separate" }]), "");
  await page.close();
});
