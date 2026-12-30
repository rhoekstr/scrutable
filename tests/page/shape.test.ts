// Distributions and density fields on a page: what they draw, how people read them, and what they refuse.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, SCREENS, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const VIEWS = [{ kind: "distribution", title: "Years", value: "years" }, { kind: "distribution", title: "Years by branch", value: "years", by: "branch" }, { kind: "density", title: "Pay", value: "pay", along: "years" }, { kind: "density", title: "Pay by branch", value: "pay", along: "years", by: "branch" }];
/** 1,500 people in three branches, where pay goes up with years, apart from 15 who are paid far more. Returns why, when the views are refused. */
const show = (page: Page, views: object[] = VIEWS, more: { hide?: object; motion?: "auto" | "reduced"; tiny?: boolean } = {}) => page.evaluate(async ({ views, hide, motion = "reduced", tiny }) => {
  const { table, dashboard } = window.scrutable;
  let seed = 9;
  const next = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296, rows = tiny ? 3 : 1500, branch = Array.from({ length: rows }, (_, i) => ["Main", "Hill", "River"][i % 3]!);
  const years = branch.map(() => Math.round((next() + next() + next()) * 100) / 10), pay = years.map((y, i) => Math.round(40_000 + y * 1500 + (next() + next()) * 8000 + (i % 100 === 7 ? 60_000 : 0)));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Shapes", views: views as DashboardSpec["views"], filters: ["branch"], look: { motion },
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", ...(hide && { hide: hide as never }), columns: { day: { type: "date", label: "Day" }, branch: { type: "category", label: "Branch" }, years: { type: "number", label: "Years worked", format: ",.1f", across: "none", overTime: "all" }, pay: { type: "number", label: "Pay", format: "$,.0f", across: "none", overTime: "all" }, staff: { type: "number", label: "Staff", format: ",.0f", across: "sum", overTime: "sum" } } },
        { day: branch.map(() => "2026-12"), branch, years, pay, staff: branch.map(() => 1) }) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, ...more });
const view = (page: Page, title: string) => page.locator("#charts .view", { has: page.getByRole("heading", { name: title, exact: true }) });
const failed = (page: Page) => page.evaluate(() => window.board.check().filter(r => r.result === "failed"));

for (const [name, options] of SCREENS) test(`distributions and density fields pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const hide of [undefined, { below: 5 }]) {
    assert.equal(await show(page, VIEWS, { hide }), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
    await page.evaluate(() => window.board.filter("branch", ["Hill"]));
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  }
  await page.evaluate(() => window.board.look({ textures: true, contrast: "high" }));
  assert.deepEqual(await failed(page), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the keyboard reaches every range and every dot, and hears what the table says", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await show(page);
  for (const title of ["Years", "Pay", "Pay by branch"]) {
    const one = view(page, title), slider = one.locator("input[type=range]"), heard: string[] = [];
    await slider.focus(); await page.keyboard.press("Home");
    const last = Number(await slider.getAttribute("max"));
    for (let i = 0; i <= last; i++) { heard.push((await slider.getAttribute("aria-valuetext"))!); if (i < last) await page.keyboard.press("ArrowRight"); }
    assert.equal(new Set(heard).size > last * 0.9, true, `${title}: each place says something else`);
    await one.locator(".tools button[aria-pressed=false]").click();
    const more = one.locator(".more");
    while (await more.isVisible() && /more/.test((await more.textContent())!)) await more.click();
    const rows = await one.locator("tbody tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent!)));
    assert.equal(rows.length, last + 1, `${title}: a row for each place`);
    if (title === "Pay") rows.forEach((row, i) => { for (const cell of [row[0]!, row[2]!]) assert.ok(heard[i]!.includes(cell), `${cell} in ${heard[i]}`); });
  }
  await page.close();
});

test("pointing at a dot says whose it is, and it's really far from the rest", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await show(page);
  const dots = view(page, "Pay by branch").locator(".trend path.far");
  assert.ok(await dots.count() >= 10, `${await dots.count()}`);
  const box = (await dots.first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const words = (await page.locator("#charts .tip:not([hidden])").textContent())!;
  assert.match(words, /^(Main|Hill|River)Far from the restPay\$[\d,]+Years worked[\d.]+$/);
  assert.equal(await page.locator("#charts .ring").count(), 1);
  // Each name's dots have a shape of their own.
  assert.equal(await dots.evaluateAll(all => new Set(all.map(d => d.getAttribute("d"))).size === new Set(all.map(d => getComputedStyle(d).fill)).size), true);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("with small counts hidden, no dots are drawn, listed or downloaded", async () => {
  const { page } = await browser.open("/try");
  await show(page, VIEWS, { hide: { below: 5 } });
  assert.equal(await page.locator("#charts path.far").count(), 0);
  assert.doesNotMatch((await page.locator("#charts .view").nth(2).textContent())!, /Farthest from the rest/);
  await page.close();
});

test("a filter counts again, clicking a name keeps its rows, and motion ends where it should", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" });
  await show(page, [...VIEWS, { kind: "number", title: "Everyone", value: "staff" }], { motion: "auto" });
  await view(page, "Pay by branch").locator("button.line-name", { hasText: "Hill" }).click();
  await view(page, "Everyone").getByText("500", { exact: true }).waitFor();
  await page.waitForTimeout(900);
  const drawn = () => page.locator("#charts .trend > svg").evaluateAll(all => all.map(s => s.innerHTML)), moved = await drawn();
  await page.evaluate(() => window.board.look({ motion: "reduced" }));
  assert.deepEqual(await drawn(), moved);
  assert.equal(await page.locator("#charts .trend > svg").evaluateAll(all => all.flatMap(s => s.getAnimations({ subtree: true })).length), 0);
  await page.close();
});

test("very few rows are still drawn, and settings that can't work are refused in plain words", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, VIEWS, { tiny: true }), "");
  assert.doesNotMatch(await page.locator("#charts .view").evaluateAll(all => all.map(v => v.outerHTML).join()), /NaN|undefined|Infinity/);
  const field = { kind: "density", title: "Pay", value: "pay" };
  for (const [views, words] of [
    [[field], /needs along: "\.\.\."/], [[{ ...field, along: "pay" }], /both ways/], [[{ ...field, along: "branch" }], /branch/], [[{ ...field, along: "years", target: { min: 1 } }], /can't have a target/],
    [[{ kind: "bars", title: "Bars", value: "staff", by: "branch", along: "years" }], /can't have a number to go along\. Use density/], [[{ ...field, along: "years", alongScale: { from: 5, to: 1 } }], /alongScale of "Pay" has to end above/],
    [[{ kind: "bars", title: "Bars", value: "years", by: "branch" }], /only a distribution or a density field/], [[{ kind: "distribution", title: "Years", value: "years", count: "pay" }], /can't say how many/],
  ] as const) assert.match(await show(page, [...views]), words);
  await page.close();
});

test("a picture of each one can be downloaded, and nothing in it is missing", async () => {
  const { page } = await browser.open("/try", { acceptDownloads: true, reducedMotion: "no-preference", viewport: { width: 1100, height: 900 } });
  await show(page, VIEWS, { motion: "auto" });
  for (const [title, words] of [["Years", ["Middle: "]], ["Pay by branch", ["Years worked", "Farthest from the rest", "River"]]] as const) for (const kind of ["Download picture (SVG)", "Download moving picture (SVG)"]) {
    await view(page, title).getByRole("button", { name: /Menu/ }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), view(page, title).getByRole("button", { name: kind }).click()]);
    const chunks: Buffer[] = []; for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString("utf8");
    for (const word of words) assert.ok(text.includes(word), word);
    assert.doesNotMatch(text, /="var\(|NaN|undefined/);
  }
  await page.close();
});
