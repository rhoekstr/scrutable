// Choosing a name leaves only that name in the charts it helps, and bars keep the rest to compare with.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, said, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const DEPARTMENTS = ["Fire", "Health", "Libraries", "Housing", "Parks", "Police", "Public works", "Water", "Schools", "Transit"], NAME = "Health";
const BARS = ["Largest departments"];
/** Waits until the charts have changed, and gives back what the page says about it. */
const choose = async (page: Page, names: string[], column = "department") => { await page.evaluate(([column, names]) => window.board.filter(column, names), [column, names] as const); return said(page); };
/** Every department that any chart shows, by its title. The filters and menus over the charts don't count. */
const shown = (page: Page) => page.evaluate(names => Object.fromEntries([...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view")].flatMap(v => {
  const text = [...v.querySelectorAll(".line-name, .stage-name, th, h4, button[aria-pressed]")].map(e => e.textContent!.replace("✓", "").trim()), found = names.filter(n => text.some(t => new RegExp(`^${n}(?![a-z])`).test(t)));
  const others = text.some(t => /^Others/.test(t)) && v.getAttribute("data-view") !== "sankey" ? ["Others"] : [];
  return found.length ? [[v.querySelector("h3")!.textContent!, [...found, ...others]]] : [];
})), DEPARTMENTS);

test("choosing a name leaves only that one, except in bars", async () => {
  const { page, complaints } = await browser.open("/playground/", { reducedMotion: "reduce" });
  const before = await shown(page), titles = Object.keys(before);
  assert.ok(titles.length >= 7, titles.join(", "));
  for (const title of ["Pay and years worked, team by team", "Jobs filled, before and after", "Employees in each department", "Where people came from, and the hours they work"]) assert.ok(before[title]!.length > 1, title);
  await view(page, "Largest departments").getByRole("button", { name: /^Health/ }).click();
  await page.locator("#charts [role=status]", { hasText: "Filtered to Health" }).waitFor();
  assert.deepEqual(await shown(page), Object.fromEntries(titles.map(t => [t, BARS.includes(t) ? before[t] : [NAME]])));
  // The Sankey chart has everyone in that department, on both sides.
  assert.equal(await view(page, "Where people came from, and the hours they work").locator(".stages > :nth-child(2) .stage-name").count(), 1);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  // Choosing it again brings the rest back, just as they were.
  await view(page, "Largest departments").getByRole("button", { name: /^✓?\s*Health/ }).click();
  await page.locator("#charts [role=status]", { hasText: "Showing all" }).waitFor();
  assert.deepEqual(await shown(page), before);
  await page.close();
});

test("a second name comes from beside the filter, by keyboard, and its color doesn't change", async () => {
  const { page } = await browser.open("/playground/", { reducedMotion: "reduce" }), focus = () => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return e?.getAttribute("aria-label") ?? e?.textContent; });
  const color = (name: string) => view(page, "Largest departments").locator(".bar", { hasText: name }).locator(".fill").evaluate(f => getComputedStyle(f).backgroundColor), was = [await color("Health"), await color("Fire")];
  await choose(page, [NAME]);
  assert.equal(await color("Health"), was[0]);
  const add = page.getByRole("button", { name: "Add another: Department" });
  await add.focus(); await page.keyboard.press("Enter");
  assert.equal(await focus(), "Add another: Department", "focus goes to the menu");
  const menu = page.getByRole("combobox", { name: "Add another: Department" });
  assert.deepEqual(await menu.locator("option").allTextContents().then(all => all.toSorted()), DEPARTMENTS.filter(n => n !== NAME).toSorted());
  assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  await page.getByRole("button", { name: "Cancel" }).press("Enter");
  assert.equal(await focus(), "Add another: Department"); assert.equal(await menu.count(), 0);
  await page.keyboard.press("Enter"); await menu.selectOption("Fire"); await page.getByRole("button", { name: "Add", exact: true }).press("Enter");
  await page.locator("#charts [role=status]", { hasText: /Filtered to (Fire, Health|Health, Fire)/ }).waitFor();
  assert.equal(await focus(), "Add another: Department");
  assert.deepEqual([await color("Health"), await color("Fire")], was);
  assert.deepEqual((await shown(page))["Employees over time"], ["Fire", "Health"]);
  // With every name chosen, there's nothing left to add.
  await choose(page, DEPARTMENTS); assert.equal(await add.count(), 0);
  await page.close();
});

test("a filtered share is still of everything, in a survey and on a map", async () => {
  const { page, complaints } = await browser.open("/playground/", { reducedMotion: "reduce" });
  await page.getByRole("radio", { name: "Staff survey" }).check();
  const rows = () => view(page, "What people said, on both sides").locator(".asked > li").evaluateAll(all => all.map(li => li.textContent!));
  await page.locator("#charts h2", { hasText: "What people who work" }).waitFor();
  await choose(page, ["Agree"], "answer");
  assert.ok((await rows()).length > 1);
  for (const row of await rows()) { const [, share] = /(\d+)%/.exec(row)!; assert.ok(Number(share) < 60, row); }
  await page.getByRole("radio", { name: "Tree planting" }).check();
  await page.locator("#charts h2", { hasText: "Trees planted" }).waitFor();
  const map = view(page, "Tree planted most in each state"), places = () => map.locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!)), before = await places();
  await choose(page, ["Oak"], "tree");
  assert.deepEqual(await places(), before.map(p => / Oak,/.test(p) ? p : p.replace(/: .*/, ": Filtered out")));
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("on a density field, pointing opens the numbers, a click only filters, and one name gets its outline and middle line", async () => {
  const { page } = await browser.open("/playground/", { reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });
  const card = view(page, "Pay and years worked, team by team"), tip = card.locator(".tip:not([hidden])"), picture = card.locator(".trend > svg"), lines = async () => [await card.locator(".around.on > .outline").count(), await card.locator(".path").count()];
  await picture.scrollIntoViewIfNeeded();
  const point = async (across: number, down: number) => { const box = (await picture.boundingBox())!; await page.mouse.move(box.x + box.width * across, box.y + box.height * down); };
  await point(0.4, 0.6);
  assert.deepEqual([await tip.count(), await lines()], [1, [0, 0]]);
  const said = await tip.innerText(), names = await card.locator(".line-name").count();
  await page.mouse.down(); await page.mouse.up();
  assert.deepEqual([await tip.innerText(), await lines(), await card.locator(".line-name").count()], [said, [0, 0], names], "a click on the shading changes nothing");
  await card.locator(".line-name").nth(1).hover(); assert.match(await tip.innerText(), /In the outline/); assert.deepEqual(await lines(), [0, 0]);
  await card.locator("button.line-name").nth(1).click(); await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll("[data-view=density] .line-name").length === 1);
  assert.deepEqual([await lines(), await card.locator(".line-name").count()], [[1, 1], 1]);
  assert.match(await card.locator(".marks").innerText(), /Outline: \d+%\s*Line: the middle/);
  // They stay while the numbers open and close.
  await point(0.3, 0.6); assert.deepEqual([await tip.count(), await lines()], [1, [1, 1]]);
  await page.mouse.move(1, 1); await tip.waitFor({ state: "detached" }); assert.deepEqual(await lines(), [1, 1]);
  await page.evaluate(() => window.board.clear()); assert.deepEqual(await lines(), [0, 0]);
  await page.close();
});

test("a tap on a density field opens its numbers, and a tap somewhere else closes them", async () => {
  const { page } = await browser.open("/playground/", { reducedMotion: "reduce", hasTouch: true, viewport: { width: 1280, height: 900 } });
  const card = view(page, "Pay and years worked, team by team"), picture = card.locator(".trend > svg"), tips = card.locator(".tip:not([hidden])");
  await picture.scrollIntoViewIfNeeded(); const box = (await picture.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.6); assert.equal(await tips.count(), 1);
  await card.getByRole("heading").tap(); assert.equal(await tips.count(), 0);
  await page.close();
});

test("a map with one number left says that number, and not a range around it", async () => {
  const { page, complaints } = await browser.open("/playground/", { reducedMotion: "reduce" });
  await choose(page, ["Nevada"], "state");
  const map = view(page, "Where employees grew up"), number = (await map.locator('.place[aria-label^="Nevada"]').getAttribute("aria-label"))!.split(": ")[1]!;
  assert.equal(await map.locator(".shades").textContent(), `Shades: ${number}`); assert.equal(await map.locator(".shades rect:not(.ramp-edge)").count(), 1);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("before and after gives a name the room it needs, and no more", async () => {
  const { page } = await browser.open("/playground/", { reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });
  const card = view(page, "Jobs filled, before and after"), ends = await card.locator(".asked > li").evaluateAll(all => all.map(li => { const [name, was] = [li.querySelector("button")!, li.querySelector(".track")!].map(e => e.getBoundingClientRect()) as [DOMRect, DOMRect]; return [name.width, was.width]; }));
  assert.ok(ends.every(([name]) => name! < 150), JSON.stringify(ends)); assert.ok(ends.every(([name, track]) => track! > name! * 4), JSON.stringify(ends));
  await page.close();
});

for (const [name, options] of SCREENS) test(`filtered charts pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/playground/", { ...options, reducedMotion: "reduce" });
  for (const names of [[NAME], [NAME, "Water"]]) { await choose(page, names); assert.deepEqual([await failed(page), await axe(page)], [[], []], names.join()); }
  assert.deepEqual(complaints, []);
  await page.close();
});

/** A small dashboard with these charts. Each row is a department, a job, an answer, a state, and how many people. */
const small = async (options: Record<string, unknown> = {}, more: { views?: string[]; below?: number } = {}) => {
  const opened = await browser.open("/try", { reducedMotion: "reduce", ...options });
  await opened.page.evaluate(async ({ views, below }) => {
    const { dashboard, table, usStates } = window.scrutable, cat = (label: string) => ({ type: "category" as const, label });
    const rows = [["Fire", "Field", "Yes", "Ohio", 40], ["Fire", "Office", "No", "Texas", 30], ["Health", "Field", "Yes", "Texas", 35], ["Health", "Office", "Does not apply", "Ohio", 25], ["Parks", "Other", "Does not apply", "Utah", 20], ["Parks", "Field", "No", "Utah", 4]] as const;
    const all = ["2025-01", "2026-01"].flatMap(month => rows.map(r => [month, ...r] as const));
    const data = table({ source: "Test", asOf: "2026-01-31", date: "month", ...(below && { hide: { below, count: "people" } }), columns: { month: { type: "date", label: "Month" }, department: cat("Department"), job: cat("Job"), answer: cat("Answer"), state: cat("State"), people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } },
      Object.fromEntries(["month", "department", "job", "answer", "state", "people"].map((name, i) => [name, all.map(r => r[i])])) as never);
    const every = [
      { kind: "trend", title: "Over time", value: "people", by: "department" },
      { kind: "survey", title: "Asked", value: "people", by: "department", answers: { column: "answer", order: ["No", "Yes"], none: ["Does not apply"] } },
      { kind: "heat", title: "Two jobs", value: "people", by: "department", across: "job", order: ["Field", "Office"] },
      { kind: "heat", title: "Every job", value: "people", by: "department", across: "job" },
      { kind: "map", title: "Most", value: "people", by: "state", across: "job", places: usStates },
      { kind: "map", title: "States", value: "people", by: "state", places: usStates },
      { kind: "table", title: "Each one", by: "department", columns: [{ kind: "trend", value: "people" }, { kind: "bars", title: "Now", value: "people" }] },
    ];
    window.board = await dashboard(document.getElementById("charts")!, { title: "Small", table: data, filters: ["department", "job"], views: every.filter(v => !views || views.includes(v.title)) as never });
  }, more);
  return opened;
};
const summary = (page: Page, title: string) => view(page, title).locator("[data-summary]").textContent();

test("a line that a filter leaves on its own isn't called the highest", async () => {
  const { page } = await small();
  assert.match((await summary(page, "Over time"))!, /^Fire is highest, with 70 in/);
  await choose(page, ["Parks"]);
  assert.match((await summary(page, "Over time"))!, /^Parks: 24 in Jan 2026/);
  await page.close();
});

test("a survey with only an answer that isn't on the scale still has a summary", async () => {
  const { page, complaints } = await small();
  await choose(page, ["Does not apply"], "answer");
  assert.match((await summary(page, "Asked"))!, /^Highest: Health, Does not apply, at 25\. Lowest: Fire, Does not apply, at 0\.$/);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("a heat table counts the names it leaves out from the ones a filter keeps", async () => {
  const { page } = await small(), notes = () => view(page, "Two jobs").locator(".notes").textContent();
  assert.match((await notes())!, /Job: 1 more isn't shown/);
  await choose(page, ["Field"], "job"); assert.doesNotMatch((await notes())!, /shown\./);
  await page.close();
});

test("a filter that leaves nothing doesn't leave an empty table, on a phone too", async () => {
  const { page } = await small({ viewport: { width: 320, height: 700 } });
  await choose(page, ["Parks"]); await choose(page, ["Office"], "job");
  for (const title of ["Every job", "Each one"]) assert.match((await view(page, title).locator(".notes").textContent())!, /Nothing matches these filters/);
  assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  await page.close();
});

test("a place that's hidden stays hidden when a category is chosen, because it could be the largest there", async () => {
  const { page } = await small({}, { below: 10 }), place = () => view(page, "Most").locator(".place", { hasText: "UT" }).getAttribute("aria-label"), before = await place();
  assert.match(before!, /Hidden/);
  await choose(page, ["Field"], "job"); assert.equal(await place(), before);
  await page.close();
});

test("choosing another name isn't interrupted when the dates or the filters change", async () => {
  const { page } = await small(), menu = page.getByRole("combobox", { name: "Add another: Department" }), focus = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.getAttribute("aria-label"));
  await choose(page, ["Fire"]);
  await page.getByRole("button", { name: "Add another: Department" }).click(); await menu.selectOption("Parks");
  // Each press goes on by one date, as playing does.
  await page.evaluate(() => { [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll("button")].find(b => /^Go through the dates/.test(b.getAttribute("aria-label") ?? ""))!.click(); });
  await page.locator("#charts [role=status]", { hasText: "Jan 2025" }).waitFor();
  assert.deepEqual([await menu.inputValue(), await focus()], ["Parks", "Add another: Department"]);
  await choose(page, ["Field"], "job");
  assert.deepEqual([await menu.inputValue(), await focus()], ["Parks", "Add another: Department"]);
  await choose(page, ["Fire", "Parks"]);
  assert.deepEqual([await menu.inputValue(), await focus()], ["Health", "Add another: Department"]);
  await choose(page, []); assert.equal(await menu.count(), 0); assert.match((await focus())!, /^Remove filter: Job/);
  await page.close();
});

test("scrolling over a place with nothing in it doesn't open its tooltip later", async () => {
  const { page } = await small(), tips = page.locator("#charts .tip:not([hidden])");
  await choose(page, ["Parks"]);
  await view(page, "States").locator(".place", { hasText: "TX" }).evaluate(e => { const { x, y, width, height } = e.getBoundingClientRect(), at = { bubbles: true, composed: true, pointerType: "touch", clientX: x + width / 2, clientY: y + height / 2 }; e.dispatchEvent(new PointerEvent("pointerdown", at)); e.dispatchEvent(new PointerEvent("pointercancel", at)); });
  await choose(page, []); assert.equal(await tips.count(), 0);
  await page.close();
});

test("a second name doesn't change the colors that come back afterwards", async () => {
  const { page } = await browser.open("/playground/", { reducedMotion: "reduce" }), colors = () => view(page, "Largest departments").locator(".fill").evaluateAll(all => all.map(f => getComputedStyle(f).backgroundColor)), was = await colors();
  await choose(page, ["Water"]); await choose(page, ["Water", "Fire"]); await choose(page, []);
  assert.deepEqual(await colors(), was);
  await page.close();
});

test("adding a name works whatever a column is called, and isn't offered with too many names for a list", async () => {
  const { page, complaints } = await browser.open("/try"), column = 'a"]\n\\b';
  const offers = (many: number) => page.evaluate(async ({ many, column }) => {
    const { table, dashboard } = window.scrutable, names = Array.from({ length: many }, (_, i) => `<b>${i}</b>`), columns = { day: { type: "date", label: "Day" }, [column]: { type: "category", label: "Name" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "sum" } } as const;
    window.board = await dashboard(document.getElementById("charts")!, { title: "Names", views: [{ kind: "bars", title: "Names", value: "n", by: column }], table: table({ source: "Test", asOf: "2026-12-31", date: "day", columns }, { day: names.map(() => "2026-01-01"), [column]: names, n: names.map((_, i) => i + 1) }) });
    await window.board.filter(column, [names[0]!]);
    const root = document.querySelector("#charts")!.shadowRoot!, add = () => root.querySelector<HTMLElement>("[data-add]");
    if (!add()) return "";
    add()!.click(); [...root.querySelectorAll<HTMLElement>(".adding button")].at(-1)!.click();
    return root.activeElement === add() ? "focus comes back" : "focus is lost";
  }, { many, column });
  assert.deepEqual([await offers(3), await offers(10_002)], ["focus comes back", ""]);
  assert.deepEqual(complaints, []);
  await page.close();
});
