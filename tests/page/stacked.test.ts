// One bar, split by category.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, failed, SCREENS, startOnce, TAB, view } from "./open.ts";

const browser = startOnce();

type Row = [gender: string, area: string, people: number | null];
const ROWS: Row[] = [["Female", "North", 50], ["Female", "South", 30], ["Male", "North", 7], ["Male", "South", 10], ["Unknown", "North", 1], ["Unknown", "South", 2]];
const SHARE = { kind: "stacked", title: "Shares", value: "people", by: "gender" }, UP = { ...SHARE, title: "Up", upright: true };
const show = (page: Page, views: object[] = [SHARE], { rows = ROWS, spec = {} }: { rows?: Row[]; spec?: object } = {}) => page.evaluate(async ({ views, rows, spec }) => {
  const { table, dashboard } = window.scrutable;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "People", look: { motion: "reduced" }, views, table: table({
      source: "Test", asOf: "2026-12-31", ...spec,
      columns: { gender: { type: "category", label: "Gender" }, area: { type: "category", label: "Area" }, skills: { type: "groups", label: "Skills" }, people: { type: "number", label: "People", format: ",.0f" }, half: { type: "number", label: "Half", format: ",.0f" } },
      rates: { rate: { label: "Rate", format: ".0%", divide: ["half", "people"] } },
    }, { gender: rows.map(r => r[0]), area: rows.map(r => r[1]), skills: rows.map(() => ["A"]), people: rows.map(r => r[2]), half: rows.map(r => r[2]) }) } as never);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, rows, spec });
/** Each piece that shows: where it starts and how long it is, as shares of the bar. */
const pieces = (page: Page, title = "Shares") => view(page, title).locator(".rod").evaluate(rod => {
  const all = rod.getBoundingClientRect(), isUp = all.height > all.width, round = (n: number) => Math.round(n * 1000) / 10;
  return [...rod.querySelectorAll(".fill")].map(c => c.getBoundingClientRect()).filter(c => c.width).map(c => isUp ? [round((c.top - all.top) / all.height), round(c.height / all.height)] : [round((c.left - all.left) / all.width), round(c.width / all.width)]);
});
const names = (page: Page, title = "Shares") => view(page, title).locator(".line-name").allTextContents().then(all => all.map(t => t.replace(/^✓ /, "")));
const about = (found: number[][], wanted: number[][]) => { assert.equal(found.length, wanted.length, JSON.stringify(found)); found.forEach((pair, i) => pair.forEach((n, j) => assert.ok(Math.abs(n - wanted[i]![j]!) < 0.3, `${JSON.stringify(found)} isn't ${JSON.stringify(wanted)}`))); };
/** As many names as asked, each with a little less than the one before. */
const many = (count: number): Row[] => Array.from({ length: count }, (_, i) => [`Name ${i + 1}`, "North", 100 - i]);

for (const [name, options] of SCREENS) test(`a stacked bar passes both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options), passes = async () => { assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []); };
  assert.equal(await show(page, [SHARE, UP, { ...SHARE, title: "Areas", by: "area" }]), "");
  await passes();
  await view(page, "Shares").getByRole("button", { name: /^Female/ }).click();
  await passes();
  assert.equal(await show(page, [SHARE, UP], { rows: many(6) }), "");
  await passes(); assert.deepEqual(complaints, []);
  await page.close();
});

test("each piece is as long as its share, and its name says the percent", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SHARE, { ...UP, order: ["Unknown", "Male"] }]);
  assert.deepEqual(await names(page), ["Female: 80%", "Male: 17%", "Unknown: 3%"]);
  about(await pieces(page), [[0, 80], [80, 17], [97, 3]]);
  assert.deepEqual(await names(page, "Up"), ["Unknown: 3%", "Male: 17%", "Female: 80%"], "any that are left out go last");
  about(await pieces(page, "Up"), [[0, 3], [3, 17], [20, 80]]);
  assert.match((await view(page, "Shares").locator("[data-summary]").textContent())!, /Largest: Female, with 80% of 100\./);
  await view(page, "Shares").getByRole("button", { name: "Table: Shares" }).click();
  assert.deepEqual(await view(page, "Shares").locator("tr").evaluateAll(all => all.map(row => [...row.children].map(c => c.textContent))), [["Gender", "Share (%)", "People"], ["Female", "80%", "80"], ["Male", "17%", "17"], ["Unknown", "3%", "3"]]);
  await page.close();
});

test("a file has every share in full", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SHARE], { rows: [["A", "North", 2], ["B", "North", 1]] });
  await view(page, "Shares").getByRole("button", { name: "Menu: Shares" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), view(page, "Shares").getByRole("button", { name: "Download numbers (CSV)" }).click()]);
  assert.match(await readFile(await file.path(), "utf8"), /Gender,Share \(%\),People\r?\nA,66\.6666666666667,2\r?\nB,33\.3333333333333,1/);
  await page.close();
});

test("more than 6 names become 5 and Others, and a tiny piece can still be seen inside the bar", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SHARE], { rows: many(7) });
  assert.equal((await names(page)).at(-1), "Others (2): 28%"); assert.equal(await pieces(page).then(p => p.length), 6);
  assert.equal(await view(page, "Shares").locator("button.line-name").count(), 5, "Others can't be chosen");
  await show(page, [SHARE], { rows: [["A", "North", 1e6], ["B", "North", 1]] });
  assert.deepEqual(await names(page), ["A: 100%", "B: <1%"]);
  const [bar, last] = await view(page, "Shares").locator(".rod").evaluate(rod => [rod, rod.lastElementChild!].map(e => e.getBoundingClientRect().toJSON() as DOMRect)) as [DOMRect, DOMRect];
  assert.ok(last.width >= 3 && last.right <= bar.right + 0.1, `${last.width} wide, ${last.right} of ${bar.right}`);
  await page.close();
});

test("thin pieces don't cover each other, whichever way the bar goes", async () => {
  const { page } = await browser.open("/try");
  for (const upright of [false, true]) for (const order of [["A", "B", "c", "d"], ["A", "c", "B", "d"]]) {
    await show(page, [{ ...SHARE, upright, order }], { rows: [["A", "North", 1e6], ["B", "North", 1e6], ["c", "North", 1], ["d", "North", 1]] });
    const ends = await view(page, "Shares").locator(".rod").evaluate((rod, upright) => [...rod.querySelectorAll(".fill"), rod].map(c => c.getBoundingClientRect()).map(c => upright ? [c.top, c.bottom] : [c.left, c.right]), upright), whole = ends.pop()!;
    ends.forEach(([from, to], i) => assert.ok(to! - from! > 2.9 && from! >= (ends[i - 1]?.[1] ?? whole[0]!) - 0.1 && to! <= whole[1]! + 0.1, JSON.stringify(ends)));
  }
  await page.close();
});

test("six names each have a pattern of their own, without colors too", async () => {
  const { page } = await browser.open("/try", { forcedColors: "active" });
  await show(page, [SHARE], { rows: many(6) });
  const looks = await view(page, "Shares").locator(".rod .fill").evaluateAll(all => all.map(p => { const { backgroundImage, maskImage } = getComputedStyle(p, "::after"); return `${backgroundImage} ${maskImage}`; }));
  assert.equal(new Set(looks).size, 6); assert.ok(looks.every(look => look.includes("gradient")), looks.join("\n"));
  const icons = await view(page, "Shares").locator(".line-name .texture").evaluateAll(all => all.map(t => t.getAttribute("fill"))), bars = await view(page, "Shares").locator(".rod .fill").evaluateAll(all => all.map(p => `url(#texture-${(p as HTMLElement).dataset.texture})`));
  assert.deepEqual(icons, bars, "each name has its piece's pattern");
  await page.close();
});

test("a name that comes back grows in its own place", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" });
  await show(page, [SHARE, { kind: "bars", title: "Areas", value: "people", by: "area" }], { rows: [["A", "North", 60], ["A", "South", 60], ["B", "North", 40]] });
  await page.evaluate(() => { window.board.look({ motion: "auto" }); });
  await page.evaluate(() => window.board.filter("area", ["South"]));
  await page.evaluate(async () => { await window.board.filter("area", []); await new Promise(done => requestAnimationFrame(() => setTimeout(done))); for (const a of document.querySelector("#charts")!.shadowRoot!.getAnimations()) { a.pause(); a.currentTime = 100; } });
  const [[first], [, second]] = [await pieces(page), await pieces(page)] as [number[][], number[][]];
  assert.ok(second![1]! < 24 && Math.abs(second![0]! - first![1]!) < 0.5, JSON.stringify([first, second]));
  await page.close();
});

test("an upright bar has room for its names, with large text or with nothing to draw", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await show(page, [UP]);
  assert.deepEqual(await failed(page), []);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await show(page, [UP], { rows: [["Alpha Group", "North", 10], ["Beta Group", "North", -5]] });
  assert.ok((await view(page, "Up").locator(".line-name").first().boundingBox())!.height < 40);
  await page.close();
});

test("a piece or its name filters the other charts, and this one keeps every piece", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [SHARE, { kind: "number", title: "All", value: "people" }, { kind: "bars", title: "Areas", value: "people", by: "area" }]);
  const now = () => view(page, "All").locator(".number, .chart").first().textContent(), before = await pieces(page), male = view(page, "Shares").getByRole("button", { name: /^Male/ });
  await view(page, "Shares").locator(".rod .fill").nth(1).click();
  assert.match((await now())!, /17/); assert.equal(await male.getAttribute("aria-pressed"), "true");
  about(await pieces(page), before);
  assert.deepEqual(await view(page, "Shares").locator(".rod .fill").evaluateAll(all => all.map(p => p.classList.contains("dimmed"))), [true, false, true]);
  await male.focus(); await page.keyboard.press("Enter");
  assert.match((await now())!, /100/); assert.equal(await male.getAttribute("aria-pressed"), "false");
  // Another column's filter does change the shares.
  await view(page, "Areas").getByRole("button", { name: /^South/ }).click();
  assert.deepEqual(await names(page), ["Female: 71%", "Male: 24%", "Unknown: 5%"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a pop-up has the percent and the number, and covers none of the names", async () => {
  const { page } = await browser.open("/try"), tip = (title: string) => view(page, title).locator(".tip:visible");
  await show(page, [SHARE, UP, { ...SHARE, title: "Every", tooltip: "all" }]);
  for (const title of ["Shares", "Up"]) for (const at of [0, 1]) {
    await page.mouse.move(1, 1);
    await view(page, title).locator(".rod .fill").nth(at).hover();
    assert.match(await tip(title).innerText(), at ? /^Male\s+Share of people\s+17%\s+People\s+17$/ : /^Female\s+Share of people\s+80%\s+People\s+80$/);
    const box = (await tip(title).boundingBox())!, list = (await view(page, title).locator(".lines").boundingBox())!;
    assert.ok(box.x + box.width <= list.x || box.x >= list.x + list.width || box.y + box.height <= list.y || box.y >= list.y + list.height, `${title}: ${JSON.stringify([box, list])}`);
  }
  await view(page, "Every").locator(".rod .fill").first().hover();
  assert.match(await tip("Every").innerText(), /^Gender\s+Female\s+80%\s+Male\s+17%\s+Unknown\s+3%\s+People in all\s+100$/);
  await page.mouse.move(1, 1); await view(page, "Shares").getByRole("button", { name: "Menu: Shares" }).focus(); await page.keyboard.press(TAB);
  assert.match(await tip("Shares").innerText(), /^Female/, "the keyboard opens it too");
  await page.close();
});

test("what's missing, hidden or below zero isn't in the percents, and a note says so", async () => {
  const { page } = await browser.open("/try"), note = () => view(page, "Shares").locator(".caveats").textContent();
  await show(page, [SHARE], { rows: [["A", "North", 30], ["B", "North", 10], ["C", "North", null]] });
  assert.deepEqual(await names(page), ["A: 75%", "B: 25%", "C: No data"]); assert.match((await note())!, /Not in the percents: C\./);
  await show(page, [SHARE], { rows: [["A", "North", 30], ["B", "North", 10], ["C", "North", 2]], spec: { hide: { below: 5, count: "people" } } });
  assert.deepEqual(await names(page), ["A: 100%", "B: Hidden", "C: Hidden"]); assert.match((await note())!, /Not in the percents: B and C\./);
  assert.ok(!/\b(10|2|12|42)\b/.test(await view(page, "Shares").innerText()), "nothing gives them away");
  await show(page, [{ ...SHARE, tooltip: "all" }], { rows: [["A", "North", 30], ["B", "North", 10], ["C", "North", null]] });
  await view(page, "Shares").locator(".rod .fill").first().hover();
  assert.match(await view(page, "Shares").locator(".tip:visible").innerText(), /People shown\s+40$/);
  await show(page, [SHARE], { rows: [["A", "North", 30], ["B", "North", -10]] });
  assert.deepEqual(await names(page), ["A: –", "B: –"]); assert.match((await note())!, /below zero/); assert.equal(await view(page, "Shares").locator(".rod").isVisible(), false);
  assert.deepEqual(await failed(page), []);
  await show(page, [SHARE], { rows: [["A", "North", 0], ["B", "North", 0]] });
  assert.match((await note())!, /Everything here is zero\./);
  await page.close();
});

test("a name in an order keeps its place when a filter leaves it nothing", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...SHARE, order: ["C", "B", "A"] }, { kind: "bars", title: "Areas", value: "people", by: "area" }], { rows: [["A", "North", 60], ["B", "North", 20], ["C", "South", 20]] });
  await view(page, "Areas").getByRole("button", { name: /^North/ }).click();
  assert.deepEqual(await names(page), ["C: No data", "B: 25%", "A: 75%"]);
  about(await pieces(page), [[0, 25], [25, 75]]);
  await page.close();
});

test("the words name the largest one, and say nothing of shorter numbers that aren't there", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SHARE], { rows: many(20).map(([name, area, n]) => [name, area, n! * 1e9]) });
  assert.match((await view(page, "Shares").locator("[data-summary]").textContent())!, /Largest: Name 1, with 6% of/);
  await view(page, "Shares").getByRole("button", { name: "Info: Shares" }).click();
  assert.ok(!/in billions/.test(await view(page, "Shares").innerText()));
  await page.close();
});

test("what it can't show is refused, with what to do", async () => {
  const { page } = await browser.open("/try");
  for (const [more, words] of [
    [{ by: "skills" }, /groups column.*Use bars, or overlap/], [{ value: "rate" }, /a rate can't be split into shares that add up/], [{ by: undefined }, /needs by/], [{ zero: false }, /always starts at zero/], [{ target: { min: 1 } }, /a Stacked Bar, which can't have a target/],
    [{ order: ["Female", "Nobody"] }, /aren't in "gender": "?Nobody/], [{ order: "Female" }, /isn't a list/], [{ by: "nothing" }, /"nothing" isn't a category/], [{ kind: "pie" }, /Did you mean "?stacked/],
  ] as [object, RegExp][]) assert.match(await show(page, [{ ...SHARE, ...more }]), words);
  assert.match(await show(page, [{ ...SHARE, by: { toString: 1, valueOf: 1 } }]), /^"Shares"/, "what can't be made into words");
  assert.match(await show(page, [{ ...SHARE, order: ["Name 1"] }], { rows: many(7) }), /has 7 names\. An order works with 6 at most/);
  await page.close();
});
