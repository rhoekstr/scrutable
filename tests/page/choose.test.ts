// The filters over the charts: menus that take several names, the search, and the dates.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Page } from "playwright";
import { axe, failed, opener, SCREENS, start, TAB, typeDate } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const PLACES = Array.from({ length: 300 }, (_, i) => `Place ${String(i + 1).padStart(3, "0")}`), AREAS = ["North", "South", "East", "West"];
/** Every month or day has each area once, and the places take turns. */
async function show(page: Page, { days = false, count = 24, places = 12, find, filters = ["area", "place"], by = "area", worker }: { days?: boolean; count?: number; places?: number; find?: boolean; filters?: string[]; by?: string; worker?: string } = {}) {
  await page.evaluate(async ({ days, count, names, areas, find, filters, by, worker }) => {
    const { table, dashboard } = window.scrutable, dates = Array.from({ length: count }, (_, i) => days ? new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10) : `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);
    const rows = dates.flatMap((date, d) => (names.length > 50 ? names : areas).map((_, i) => ({ date, area: areas[i % 4]!, place: names[(d + i) % names.length]! })));
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Visits", filters, ...find !== undefined && { find }, ...worker && { worker }, views: [{ kind: "number", title: "All", value: "n" }, { kind: "bars", title: "Each", value: "n", by }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "date", columns: { date: { type: "date", label: "Date" }, area: { type: "category", label: "Area" }, place: { type: "category", label: "Place" }, n: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" } } },
        { date: rows.map(r => r.date), area: rows.map(r => r.area), place: rows.map(r => r.place), n: rows.map(() => 1) }),
    });
  }, { days, count, names: PLACES.slice(0, places), areas: AREAS, find, filters, by, worker });
}
const charts = (page: Page) => page.locator("#charts"), box = (page: Page, name: string) => charts(page).getByRole("checkbox", { name, exact: true });
const total = (page: Page, n: number) => page.locator("#charts .number", { hasText: new RegExp(`^${n}$`) }).waitFor();
const focus = (page: Page) => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return e?.getAttribute("aria-label") ?? e?.textContent; });
const boxes = (page: Page) => charts(page).getByRole("checkbox").allTextContents();

test("a menu takes several names, says how many, and gives them all back", async () => {
  const { page, complaints } = await browser.open("/try"), menu = opener(page, "Area");
  await show(page);
  assert.equal(await menu.textContent(), "All"); assert.equal(await charts(page).getByRole("button", { name: "Area All", exact: true }).count(), 1);
  await menu.click();
  assert.deepEqual(await boxes(page), ["East", "North", "South", "West"]);
  await box(page, "North").click(); await total(page, 24); assert.equal(await menu.textContent(), "North");
  await box(page, "West").click(); await total(page, 48); assert.equal(await menu.textContent(), "2 chosen");
  assert.deepEqual(await charts(page).locator("[aria-checked=true]").allTextContents(), ["North", "West"]);
  await box(page, "North").click(); await total(page, 24); assert.equal(await menu.textContent(), "West");
  await charts(page).getByRole("button", { name: "Show all", exact: true }).click(); await total(page, 96);
  assert.deepEqual([await menu.textContent(), await menu.getAttribute("aria-expanded"), await charts(page).getByRole("checkbox").count()], ["All", "false", 0]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("menus work by keyboard: Down opens one and goes through it, and Escape goes back", async () => {
  const { page } = await browser.open("/try"), menu = opener(page, "Area");
  await show(page);
  await menu.focus(); await page.keyboard.press("ArrowDown"); assert.equal(await menu.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("ArrowDown"); assert.equal(await focus(page), "East");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("Space"); await total(page, 24); assert.equal(await focus(page), "North");
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowDown");
  assert.equal(await focus(page), "Show all", "it stops at the end");
  await page.keyboard.press("ArrowUp"); assert.equal(await focus(page), "West");
  await page.keyboard.press("Escape"); assert.equal(await focus(page), "North", "the button, which says what's chosen");
  // Tab goes through it too, and closes it on the way out.
  await page.keyboard.press("Enter"); for (let i = 0; i < 6; i++) await page.keyboard.press(TAB);
  await charts(page).getByRole("checkbox").first().waitFor({ state: "hidden" });
  await page.close();
});

test("without a menu, a filter brings its own list, which stays open until people are done", async () => {
  const { page } = await browser.open("/try"), add = charts(page).getByRole("button", { name: "Add another: Area" });
  await show(page, { filters: [] }); assert.equal(await add.count(), 0);
  await page.locator("#charts .bar", { hasText: "North" }).click(); await total(page, 24);
  await add.click(); await box(page, "South").click(); await total(page, 48);
  for (const name of ["North", "South"]) await box(page, name).click();
  await total(page, 96); assert.equal(await focus(page), "South", "its last name is gone, and it's still open");
  assert.equal(await charts(page).locator("[aria-checked=true]").count(), 0);
  await page.keyboard.press("Escape"); assert.equal(await add.count(), 0);
  assert.ok(await focus(page), "focus goes to a button that's still there");
  await page.close();
});

test("a long menu has its own search, and shows a hundred names at once with the chosen ones first", async () => {
  const { page } = await browser.open("/try"), menu = opener(page, "Place");
  await show(page, { places: 300, count: 1 });
  await page.evaluate(() => window.board.filter("place", ["Place 250"])); await total(page, 1);
  await menu.click();
  const names = await boxes(page); assert.deepEqual([names.length, names[0], names[1]], [100, "Place 250", "Place 001"]);
  await charts(page).getByText("200 more. Type to find them.").waitFor();
  const field = charts(page).getByRole("searchbox", { name: "Find: Place" });
  await field.fill("29"); assert.deepEqual(await boxes(page), ["Place 290", "Place 291", "Place 292", "Place 293", "Place 294", "Place 295", "Place 296", "Place 297", "Place 298", "Place 299", "Place 029", "Place 129", "Place 229"]);
  await field.press("Enter"); await total(page, 2); assert.equal(await menu.textContent(), "2 chosen");
  await field.fill("zz"); await charts(page).getByText("Nothing found").first().waitFor(); assert.deepEqual(await boxes(page), []);
  await page.close();
});

test("the search finds names in every column, and shows by itself when there are many", async () => {
  const { page, complaints } = await browser.open("/try"), field = charts(page).getByRole("searchbox", { name: "Find a name", exact: true });
  await show(page); assert.equal(await field.count(), 0, "16 names");
  await show(page, { places: 30 }); assert.equal(await field.count(), 1, "34 names");
  await show(page, { places: 30, find: false }); assert.equal(await field.count(), 0);
  await show(page, { find: true });
  await field.fill("p"); assert.equal(await charts(page).getByRole("group", { name: "Place", exact: true }).getByRole("checkbox").count(), 12);
  assert.match((await page.locator("#charts [role=status]").textContent())!, /^12 found$/);
  await field.fill("th"); assert.deepEqual(await boxes(page), ["North", "South"]);
  await page.keyboard.press("ArrowDown"); assert.equal(await focus(page), "North");
  await page.keyboard.press("Space"); await total(page, 24);
  await field.fill("place 01"); await field.press("Enter"); await total(page, 2);
  assert.match((await page.locator("#charts .active").textContent())!, /Area: North ✕.*Place: Place 010 ✕/);
  await page.keyboard.press("Escape"); assert.equal(await charts(page).getByRole("checkbox").count(), 0);
  await field.press("Enter"); await page.waitForTimeout(50); assert.equal(await opener(page, "Area").textContent(), "North", "Enter does nothing while the list is closed");
  await page.waitForFunction(() => /^Filtered to North; Place 010/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!));
  assert.deepEqual(complaints, []);
  await page.close();
});

test("dates can be typed, and a mistake says what to type", async () => {
  const { page } = await browser.open("/try"), dates = opener(page, "Dates");
  await show(page);
  await typeDate(page, "From", "2026"); await total(page, 48); assert.equal(await dates.textContent(), "Jan 2026 to Dec 2026");
  await typeDate(page, "To", "q1 2026"); await total(page, 12); assert.equal(await dates.textContent(), "Jan 2026 to Mar 2026");
  const to = charts(page).getByRole("textbox", { name: "To" });
  assert.equal(await to.inputValue(), "Mar 2026", "it's written out");
  await typeDate(page, "To", "soon"); assert.equal(await to.getAttribute("aria-invalid"), "true");
  assert.equal(await page.locator(`#charts #${await to.getAttribute("aria-describedby")}`).textContent(), "Type a date such as Dec 2026."); await total(page, 12);
  assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  await typeDate(page, "From", "2031"); await charts(page).getByText("The dates go from Jan 2025 to Dec 2026.").waitFor();
  await typeDate(page, "To", "2020"); await charts(page).getByText("The dates go from Jan 2025 to Dec 2026.").waitFor();
  await typeDate(page, "From", "Jan 2026"); assert.equal(await charts(page).locator(".pair + p").isVisible(), false);
  await typeDate(page, "From", "2020"); assert.equal(await dates.textContent(), "Jan 2025 to Mar 2026", "it moves to the first date there is");
  await typeDate(page, "From", "soon"); await charts(page).getByRole("button", { name: "All dates", exact: true }).click(); await charts(page).getByRole("button", { name: "All dates", exact: true }).click();
  await typeDate(page, "From", "never"); assert.equal(await charts(page).getByRole("textbox", { name: "From" }).evaluate(e => getComputedStyle(e).borderTopWidth), "2px");
  await charts(page).getByRole("button", { name: "All dates", exact: true }).click();
  assert.deepEqual([await charts(page).getByRole("textbox", { name: "From" }).inputValue(), await charts(page).locator(".pair + p").isVisible()], ["Jan 2025", false], "the same dates again still tidy up");
  await typeDate(page, "To", "Dec 2020"); await typeDate(page, "To", "Feb 2025"); await total(page, 8);
  await page.close();
});

test("the slider has two handles that stop at each other, and the charts follow them", async () => {
  const { page } = await browser.open("/try"), dates = opener(page, "Dates"), handle = (name: string) => charts(page).getByRole("slider", { name, exact: true });
  await show(page); await dates.click();
  await handle("From").focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await total(page, 88);
  assert.deepEqual([await dates.textContent(), await handle("From").getAttribute("aria-valuetext"), await charts(page).getByRole("textbox", { name: "From" }).inputValue()], ["Mar 2025 to Dec 2026", "Mar 2025", "Mar 2025"]);
  await handle("To").focus(); await page.keyboard.press("Home"); await total(page, 4); assert.equal(await dates.textContent(), "Mar 2025");
  await page.keyboard.press("End"); await handle("From").focus(); await page.keyboard.press("End"); await total(page, 4); assert.equal(await dates.textContent(), "Dec 2026");
  // Both are at the end now, and only From can still move, so it's the one that a pointer gets.
  const { x, y, width, height } = (await handle("From").boundingBox())!;
  await page.mouse.move(x + width - 12, y + height / 2); await page.mouse.down(); await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 }); await page.mouse.up();
  assert.match((await dates.textContent())!, /^(Dec 2025|Jan 2026) to Dec 2026$/);
  await charts(page).getByRole("button", { name: "All dates", exact: true }).click(); await total(page, 96);
  await charts(page).getByRole("button", { name: "Latest 12 months" }).click(); await total(page, 48); assert.equal(await dates.textContent(), "Jan 2026 to Dec 2026");
  await page.close();
});

test("the charts keep up while someone drags, even when counting is slower than their hand", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(() => { const send = Worker.prototype.postMessage; Worker.prototype.postMessage = function (this: Worker, message: unknown) { setTimeout(() => send.call(this, message), 60); }; });
  await show(page, { worker: "/scrutable-worker.js" });
  assert.equal(await page.evaluate(() => window.board.background), true);
  await opener(page, "Dates").click();
  const seen = await charts(page).getByRole("slider", { name: "To" }).evaluate(async slider => {
    const input = slider as HTMLInputElement, seen = new Set<string>(), number = () => document.querySelector("#charts")!.shadowRoot!.querySelector(".number")!.textContent!;
    for (let i = 22; i > 2; i--) { input.value = String(i); input.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 25)); seen.add(number()); }
    return seen.size;
  });
  assert.ok(seen > 3, `the number changed ${seen} times during the drag`);
});

test("days work like months, and one date has nothing to choose", async () => {
  const { page } = await browser.open("/try"), dates = opener(page, "Dates");
  await show(page, { days: true, count: 90 }); await dates.click();
  assert.deepEqual(await charts(page).locator(".quick button").allTextContents(), ["Latest 7 days", "Latest 30 days", "All dates"]);
  await typeDate(page, "From", "Feb 2026"); await typeDate(page, "To", "Feb 2026"); await total(page, 112); assert.equal(await dates.textContent(), "Feb 1, 2026 to Feb 28, 2026");
  await show(page, { count: 1 }); assert.equal(await dates.count(), 0);
  await page.close();
});

test("what's open closes with a press outside, or when the dashboard goes", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page); await opener(page, "Area").click(); await page.mouse.click(5, 5);
  await page.locator("#charts .opener[aria-expanded=true]").waitFor({ state: "detached" });
  await opener(page, "Area").click(); await opener(page, "Dates").click();
  await charts(page).getByRole("checkbox").first().waitFor({ state: "hidden" }); assert.equal(await charts(page).getByRole("slider").count(), 2);
  assert.equal(await page.evaluate(() => { const box = document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".drop-box:not([hidden])")!; window.board.remove(); return box.hidden; }), true);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a press that closes a list also does what it was for", async () => {
  const { page } = await browser.open("/try");
  await show(page); await page.evaluate(() => { const below = document.createElement("button"); below.id = "below"; below.textContent = "Below"; below.onclick = () => { below.textContent = "Pressed"; }; document.querySelector("#charts")!.after(below); });
  await opener(page, "Area").click();
  const { x, y } = (await page.locator("#below").boundingBox())!;
  await page.mouse.move(x + 8, y + 8); await page.mouse.down(); await page.waitForTimeout(50); await page.mouse.up();
  assert.equal(await page.locator("#below").textContent(), "Pressed");
  await page.close();
});

test("lists work in a page that hides them in a closed shadow root", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await page.evaluate(() => { const charts = document.querySelector("#charts")!, around = document.createElement("div"); charts.before(around); around.attachShadow({ mode: "closed" }).append(charts); (window as unknown as { inner: Element }).inner = charts; });
  const press = async (selector: string) => {
    const [x, y] = await page.evaluate(selector => { const { left, top, width, height } = (window as unknown as { inner: Element }).inner.shadowRoot!.querySelector(selector)!.getBoundingClientRect(); return [left + width / 2, top + height / 2] as const; }, selector);
    await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(50); await page.mouse.up();
  };
  await press(".opener[aria-labelledby]:not(.field:first-child .opener)"); await press(".option");
  await page.waitForFunction(() => (window as unknown as { inner: Element }).inner.shadowRoot!.querySelector(".number")!.textContent === "24");
  await page.close();
});

test("taking the dashboard away while someone types is quiet, and focus has somewhere to go when the last filter does", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page); await opener(page, "Dates").click();
  await charts(page).getByRole("textbox", { name: "From" }).focus(); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.type("2026");
  await page.evaluate(() => window.board.remove()); await page.waitForTimeout(50);
  assert.deepEqual(complaints, []);
  await show(page, { count: 1, filters: [] });
  await page.locator("#charts .bar", { hasText: "North" }).click(); await charts(page).getByRole("button", { name: /^Remove filter/ }).press("Enter");
  await charts(page).getByText("Showing all. Choose").waitFor();
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.className), "board");
  await page.close();
});

for (const [name, options] of SCREENS) test(`everything that opens passes both checkers, and stays on the screen: ${name}`, async () => {
  const { page } = await browser.open("/try", options);
  await show(page, { places: 30 });
  const passes = async (what: string) => {
    assert.deepEqual([await failed(page), await axe(page)], [[], []], what);
    const { left, right, wide } = await page.locator("#charts .drop-box:not([hidden])").evaluate(b => { const { left, right } = b.getBoundingClientRect(); return { left, right, wide: innerWidth }; });
    assert.ok(left >= 0 && right <= wide, `${what}: ${left} to ${right} of ${wide}`);
  };
  await opener(page, "Dates").click(); await passes("dates"); await page.keyboard.press("Escape");
  await opener(page, "Place").click(); await box(page, "Place 003").click(); await passes("menu");
  await page.keyboard.press("Escape");
  await charts(page).getByRole("searchbox", { name: "Find a name" }).fill("p"); await passes("search");
  await page.close();
});
