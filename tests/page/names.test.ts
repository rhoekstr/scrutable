// Bars with more names than they start with, and the button that shows the rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, BROWSER, failed, startOnce, view } from "./open.ts";

const browser = startOnce();

/** Bars for many jobs over three months, beside a chart over time. Each job's number is a little less than the last one's. The first `early` jobs only have rows in the first month. */
const show = (page: Page, many: number, { early = 0, ...more }: { early?: number; [name: string]: unknown } = {}, hide?: { below: number; count: string }) => page.evaluate(async ({ many, early, more, hide }) => {
  const { table, dashboard } = window.scrutable, rows = ["2026-10", "2026-11", "2026-12"].flatMap((month, d) => Array.from({ length: many }, (_, i) => ({ month, job: `Job ${i + 1}`, area: i % 2 ? "North" : "South", people: (many - i) * 10 + d })).filter((_, i) => !d || i >= early));
  window.board = await dashboard(document.getElementById("charts")!, {
    title: "City jobs", look: { motion: "reduced" },
    table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide }), columns: { month: { type: "date", label: "Month" }, job: { type: "category", label: "Job" }, area: { type: "category", label: "Area" }, people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } }, rows),
    views: [{ kind: "trend", title: "Over time", value: "people" }, { kind: "bars", title: "Jobs", value: "people", by: "job" }, { kind: "bars", title: "Areas", value: "people", by: "area" }],
    ...more,
  });
}, { many, early, more, hide });
const button = (page: Page) => view(page, "Jobs").locator(".more"), bars = (page: Page) => view(page, "Jobs").locator(".bars > li"), notes = (page: Page) => view(page, "Jobs").locator("[data-summary]");
/** Presses it, and waits for what it says. */
async function press(page: Page, words: string) { await button(page).click(); await page.locator("#charts [role=status]", { hasText: words }).waitFor(); }

for (const worker of [undefined, "/scrutable-worker.js"]) test(`bars start with the largest names, and a button shows the rest, counting ${worker ? "in a worker" : "in the page"}`, async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, 70, worker ? { worker } : {});
  assert.equal(await bars(page).count(), 11); assert.equal(await button(page).textContent(), "Show more names (11 of 70)");
  assert.match((await notes(page).textContent())!, /Lowest shown: Job 11,.*Others \(59\), not drawn: 17,818\.$/, "the note is there before any filter");
  await press(page, "Jobs: Showing 61 of 70 names.");
  assert.equal(await bars(page).count(), 62, "the last one is Others"); assert.match((await bars(page).last().textContent())!, /^✓?\s*Others \(9\)/);
  await press(page, "Jobs: Showing 70 of 70 names.");
  assert.equal(await bars(page).count(), 70); assert.equal(await button(page).textContent(), "Show fewer names");
  assert.match((await notes(page).textContent())!, /Lowest: Job 70, with 12\.$/, "nothing is left out now");
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  // It's the same list after a filter, and when one date shows.
  await page.evaluate(() => window.board.filter("area", ["North"]));
  assert.equal(await bars(page).count(), 35); assert.equal(await button(page).textContent(), "Show fewer names");
  await page.evaluate(() => window.board.clear());
  await view(page, "Over time").getByRole("button", { name: "Go through the dates: Over time" }).click();
  await page.locator("#charts [role=status]", { hasText: "Oct 2026" }).waitFor();
  assert.equal(await bars(page).count(), 70); assert.match((await bars(page).first().textContent())!, /700$/);
  await press(page, "Jobs: Showing 11 of 70 names.");
  assert.equal(await bars(page).count(), 11); assert.match((await bars(page).first().textContent())!, /700$/, "it still shows that date");
  assert.ok(await button(page).evaluate(e => { const { top, bottom } = e.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight && (e.getRootNode() as ShadowRoot).activeElement === e; }), "the button keeps focus, and stays in sight");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("once every name shows, one date shows all of its own", async () => {
  const { page } = await browser.open("/try");
  await show(page, 90, { early: 30 });
  assert.equal(await button(page).textContent(), "Show more names (11 of 60)");
  await press(page, "Jobs: Showing 60 of 60 names.");
  await view(page, "Over time").getByRole("button", { name: "Go through the dates: Over time" }).click();
  await page.locator("#charts [role=status]", { hasText: "Oct 2026" }).waitFor();
  assert.equal(await bars(page).count(), 90); assert.equal(await button(page).textContent(), "Show fewer names");
  await page.close();
});

test("the table, and bars at full size, have the same names as the chart", async () => {
  const { page } = await browser.open("/try");
  await show(page, 18);
  const rows = view(page, "Jobs").locator("tbody tr");
  await view(page, "Jobs").getByRole("button", { name: "Table: Jobs" }).click();
  assert.equal(await rows.count(), 12); assert.match(await rows.last().innerText(), /^Others \(7\)\s+294$/);
  await press(page, "Jobs: Showing 18 of 18 names.");
  assert.equal(await rows.count(), 18); assert.doesNotMatch((await view(page, "Jobs").locator("caption").textContent())!, /First/);
  await view(page, "Jobs").getByRole("button", { name: "Table: Jobs" }).click();
  assert.equal(await bars(page).count(), 18);
  await view(page, "Jobs").getByRole("button", { name: "Full size: Jobs" }).click();
  await press(page, "Jobs: Showing 11 of 18 names."); await press(page, "Jobs: Showing 18 of 18 names.");
  assert.equal(await bars(page).count(), 18); assert.deepEqual(await failed(page), []);
  await page.close();
});

test("a card beside a long list keeps its own height, and a short list has no button", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1280, height: 800 } }), high = (title: string) => view(page, title).evaluate(e => (e as HTMLElement).offsetHeight);
  await show(page, 30);
  const before = await high("Over time");
  await press(page, "Jobs: Showing 30 of 30 names.");
  assert.ok(await high("Jobs") > 2 * before, "the list is much longer"); assert.ok(await high("Over time") <= before);
  assert.ok(!await view(page, "Areas").locator(".more").isVisible());
  // Cards in another row still match each other.
  const people = { value: "people", width: "half" }, all = ["One", "Two", "Three"].map(title => ({ kind: title === "Two" ? "number" : "trend", title, ...people }));
  await show(page, 30, { views: [...all, { kind: "bars", title: "Jobs", by: "job", ...people }] });
  await press(page, "Jobs: Showing 30 of 30 names.");
  assert.equal(await high("One"), await high("Two")); assert.ok(await high("Three") < await high("Jobs") / 2);
  await show(page, 12);
  assert.equal(await bars(page).count(), 12); assert.ok(!await button(page).isVisible());
  await page.close();
});

test("a picture of a very long list is less sharp, and one that's too long says to use SVG", async () => {
  const { page } = await browser.open("/try"), menu = () => view(page, "Jobs").getByRole("button", { name: "Menu: Jobs" }).click();
  const choose = (name: string) => view(page, "Jobs").getByRole("button", { name }).click();
  await show(page, 1000);
  for (let many = 61; many < 550; many += 50) await press(page, `Jobs: Showing ${many} of 1,000 names.`);
  const file = page.waitForEvent("download"); await menu(); await choose("Download picture (PNG)");
  const body = await readFile(await (await file).path()), card = await view(page, "Jobs").evaluate(e => (e as HTMLElement).offsetWidth);
  assert.ok(body.readUInt32BE(20) > 16_000); assert.ok(body.readUInt32BE(16) <= card, "one dot for each pixel");
  for (let many = 561; many < 1000; many += 50) await press(page, `Jobs: Showing ${many} of 1,000 names.`);
  await press(page, "Jobs: Showing 1,000 of 1,000 names.");
  await menu(); await choose("Download picture (PNG)");
  await page.locator("#charts [role=status]", { hasText: "Jobs: The chart is too large for this kind of picture. Download an SVG instead." }).waitFor();
  await page.close();
});

test("a double click on the button doesn't choose the bar that's there now", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 1100 } });
  await show(page, 70);
  await page.evaluate(() => { const all: string[] = [], status = document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!; new MutationObserver(() => all.push(status.textContent!)).observe(status, { childList: true }); Object.assign(window, { all }); });
  await button(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await button(page).boundingBox())!, at = [x + width / 2, y + height / 2] as const;
  await page.mouse.move(...at); await page.mouse.down(); await page.mouse.up();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll("[data-view=bars] .bars > li").length > 60);
  assert.ok(await page.evaluate(([x, y]) => !!document.querySelector("#charts")!.shadowRoot!.elementFromPoint(x, y)!.closest(".bars"), at), "a bar is there now");
  await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 });
  await page.evaluate(() => new Promise(done => setTimeout(done, 300)));
  assert.deepEqual(await page.evaluate(() => (window as unknown as { all: string[] }).all), ["Jobs: Showing 61 of 70 names."], "and it says one thing");
  // A bar takes a click of its own.
  await page.mouse.down(); await page.mouse.up();
  await page.locator("#charts [role=status]", { hasText: "Filtered to Job" }).waitFor();
  await page.close();
});

test("small counts stay hidden when more names show", async () => {
  const { page } = await browser.open("/try");
  await show(page, 65, {}, { below: 35, count: "people" }); // The last three have 32, 22 and 12.
  const hidden = bars(page).filter({ hasText: "Hidden" });
  await press(page, "Jobs: Showing 61 of 65 names.");
  assert.equal(await hidden.count(), 0); assert.match((await bars(page).last().textContent())!, /Others \(4\)\s*108$/, "one that isn't small is added up with them");
  await press(page, "Jobs: Showing 65 of 65 names.");
  assert.deepEqual(await hidden.locator(".label").allTextContents().then(all => all.map(t => t.replace(/^\W*/, ""))), ["Job 63", "Job 64", "Job 65"]);
  await page.close();
});

test("rows that leave a chart are let go, however many times the filters change", { skip: BROWSER !== "chromium" && "Only Chromium counts what a page holds" }, async () => {
  for (const view of [{ kind: "bars" }, { kind: "change", compare: "half" }, { kind: "heat", across: "area" }, { kind: "stacked" }]) {
    const { page } = await browser.open("/try"), session = await page.context().newCDPSession(page);
    await page.evaluate(async view => {
      const { table, dashboard } = window.scrutable, rows = Array.from({ length: 1200 }, (_, i) => ({ name: `Name ${i % 100}`, area: `Area ${(i * i >> 3) % 7}`, part: `Part ${(i * i >> 5) % 5}`, people: 101 - i % 100 + i * i % 97, half: 20 }));
      const number = (label: string) => ({ type: "number", label, format: ",.0f" }) as const, category = (label: string) => ({ type: "category", label }) as const;
      window.board = await dashboard(document.getElementById("charts")!, { title: "Names", look: { motion: "reduced" }, filters: ["area", "part"], views: [{ title: "All", value: "people", by: "name", ...view }] as never, table: table({ source: "Test", asOf: "2026-12-31", columns: { name: category("Name"), area: category("Area"), part: category("Part"), people: number("People"), half: number("Half") } }, rows) });
    }, view);
    const held = async () => {
      await page.evaluate(async () => { for (let i = 0; i < 12; i++) for (const [column, names] of [["area", ["Area 1"]], ["part", ["Part 2"]], ["name", ["Name 53", "Name 79"]], ["area", []], ["part", []], ["name", []]] as [string, string[]][]) await window.board.filter(column, names); });
      await session.send("HeapProfiler.collectGarbage"); await session.send("HeapProfiler.collectGarbage");
      return (await session.send("Memory.getDOMCounters")).nodes;
    };
    const before = await held(), after = await held();
    assert.ok(after < before * 1.1, `${view.kind}: ${before}, then ${after}`);
    await page.close();
  }
});

const above = (page: Page) => view(page, "Jobs").locator(".above"), jobs = (page: Page) => bars(page).locator(".label").allTextContents(), choose = (page: Page, names: string[]) => page.evaluate(names => window.board!.filter("job", names), names);
const list = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `✓ Job ${from + i}`);
const pressed = (page: Page) => bars(page).locator("[aria-pressed=true]").allTextContents();

for (const worker of [undefined, "/scrutable-worker.js"]) test(`choosing a name further down shows the ones around it, where they are in the list, counting ${worker ? "in a worker" : "in the page"}`, async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, 70, worker ? { worker } : {});
  await choose(page, ["Job 5"]); // It already shows, so the list stays as it is.
  assert.deepEqual(await jobs(page), list(1, 11)); assert.equal(await above(page).isVisible(), false);
  await choose(page, ["Job 25"]);
  assert.deepEqual(await jobs(page), list(20, 30)); assert.match((await pressed(page)).join(), /^✓?\s*Job 25/);
  assert.equal(await above(page).textContent(), "Show more names above (19)"); assert.equal(await button(page).textContent(), "Show more names below (40)");
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  // Its neighbors keep their own numbers, and the other charts are about it alone.
  assert.match((await bars(page).first().textContent())!, /512$/);
  await press(page, "Jobs: Showing 51 of 70 names."); assert.deepEqual(await jobs(page), list(20, 70));
  assert.equal(await button(page).textContent(), "Show fewer names"); await press(page, "Jobs: Showing 11 of 70 names."); assert.deepEqual(await jobs(page), list(20, 30));
  // The ones above come in over what people were looking at, which stays where it is.
  const first = bars(page).filter({ hasText: "Job 20" }), top = () => first.evaluate(e => Math.round(e.getBoundingClientRect().top)), was = await top();
  await above(page).focus(); await page.keyboard.press("Enter"); await page.locator("#charts [role=status]", { hasText: "Jobs: Showing 30 of 70 names." }).waitFor();
  assert.deepEqual(await jobs(page), list(1, 30)); assert.equal(await above(page).isVisible(), false); assert.ok(Math.abs(await top() - was) <= 1, `${was} ${await top()}`);
  assert.match(await first.evaluate(e => (e.getRootNode() as ShadowRoot).activeElement?.textContent ?? ""), /Job 20/, "focus isn't lost with the button");
  // The last one has nothing after it.
  await press(page, "Jobs: Showing 70 of 70 names."); await press(page, "Jobs: Showing 11 of 70 names.");
  await choose(page, ["Job 70"]); assert.deepEqual(await jobs(page), list(60, 70)); assert.equal(await above(page).textContent(), "Show more names above (59)"); assert.equal(await button(page).isVisible(), false);
  // Two that are close show together. Two that are far apart are both in the short list.
  await choose(page, ["Job 22", "Job 26"]); assert.deepEqual(await jobs(page), list(19, 29));
  await choose(page, ["Job 2", "Job 60"]); assert.deepEqual(await jobs(page), [...list(1, 10), "✓ Job 60"]); assert.equal(await above(page).isVisible(), false);
  await choose(page, []); assert.deepEqual(await jobs(page), list(1, 11));
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the list stays around a chosen name while dates play, in its table and in its file", async () => {
  const { page } = await browser.open("/try");
  await show(page, 70); await choose(page, ["Job 25"]);
  await view(page, "Over time").getByRole("button", { name: "Go through the dates: Over time" }).click(); await page.locator("#charts [role=status]", { hasText: "Oct 2026" }).waitFor();
  assert.deepEqual(await jobs(page), list(20, 30)); assert.equal(await above(page).textContent(), "Show more names above (19)");
  await view(page, "Jobs").getByRole("button", { name: "Table: Jobs" }).click();
  assert.deepEqual(await view(page, "Jobs").locator("tbody th").allTextContents().then(all => all.slice(0, 2)), ["Job 20", "Job 21"]);
  await above(page).click(); await page.locator("#charts [role=status]", { hasText: "Jobs: Showing 30 of 70 names." }).waitFor();
  assert.equal(await view(page, "Jobs").locator("tbody th").first().textContent(), "Job 1");
  await page.close();
});
