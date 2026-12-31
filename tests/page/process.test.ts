// The process map: a box for each phase, as tall and as wide as its two numbers, and how it works with the charts around it.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const STEPS = ["Arrive", "Check", "Repair", "Pay"];
const MAP = { kind: "process", title: "Map", by: "phase", order: STEPS }, TIME = { kind: "distribution", title: "Time", value: "time", per: "item" }, BARS = { kind: "bars", title: "Waiting", value: "here", by: "shop" }, ONE = { kind: "number", title: "All", value: "here" };
/** 120 bikes. Each is in every phase for 1, 2, 8 and 1 days, and every third one goes back for another 4 days of repair. The last 30 stop in a phase. Returns why, when the views are refused. */
const show = (page: Page, views: object[], look: object = { motion: "reduced" }, steps = STEPS, more: object = {}) => page.evaluate(async ({ views, look, steps, more }) => {
  const { table, dashboard, phasesFrom } = window.scrutable, actions: { item: string[]; phase: string[]; time: string[] } = { item: [], phase: [], time: [] }, shops: string[] = [], long = [1, 2, 8, 1];
  for (let i = 0; i < 120; i++) {
    let at = Date.UTC(2026, 0, 1 + i % 60), left = i < 90 ? 99 : 1 + i % 4;
    const go = (phase: string, days: number) => { if (left-- <= 0) return; actions.item.push(`Bike ${i}`); actions.phase.push(phase); actions.time.push(new Date(at).toISOString().slice(0, 10)); shops.push(i % 4 ? "East" : "West"); at += days * 864e5; };
    steps.forEach((step, k) => { go(step, long[k % 4]!); if (step === "Repair" && i % 3 === 0 && i < 90) { go("Check", 1); go("Repair", 4); } });
    go("Done", 0);
  }
  try {
    const { data, ...spec } = phasesFrom(actions, { asOf: "2026-06-30", done: ["Done"], labels: { item: "Bike" }, also: { shop: { label: "Shop", names: shops } } });
    window.board = await dashboard(document.getElementById("charts")!, { title: "Bikes", views: views as DashboardSpec["views"], filters: ["phase", "shop"], look, table: table({ source: "Test", asOf: "2026-06-30", ...spec, ...more }, data) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, look, steps, more });
const phase = (page: Page, name: string) => view(page, "Map").getByRole("button", { name: new RegExp(`^${name}`) });
const boxes = (page: Page) => view(page, "Map").locator(".phase .box").evaluateAll(all => all.map(e => { const { x, y, width, height } = e.getBoundingClientRect(); return { x, y, width, height, middle: y + height / 2 }; }));
/** Each phase's name and its two numbers, as they're written. */
const rows = (page: Page) => view(page, "Map").locator(".phase").evaluateAll(all => all.map(p => [p.querySelector(".label")!.textContent!.replace("✓", "").trim(), ...[...p.querySelectorAll(".fact > :last-child")].map(n => n.textContent!)]));
const waiting = async (page: Page) => (await view(page, "Waiting").locator(".amount").allTextContents()).reduce((sum, n) => sum + Number(n), 0);

test("a box is as tall as how many are there and as wide as the average time, in the order asked for", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  assert.equal(await show(page, [{ ...MAP, width: "full" }]), "");
  // Repair is 8 days for two of three, and 12 for the ones that came back, whose second check adds a day.
  const table = await rows(page), numbers = table.map(r => r.slice(1).map(Number)), all = await boxes(page);
  assert.deepEqual(table.map(r => r[0]), STEPS); assert.deepEqual(numbers.map(r => r[0]), [7, 7, 8, 8]);
  assert.ok(numbers[2]![1]! > 9 && numbers[2]![1]! < 9.6 && numbers[0]![1] === 1);
  const [, , widest] = all;
  all.forEach((b, i) => {
    assert.ok(Math.abs(b.width / widest!.width - numbers[i]![1]! / numbers[2]![1]!) < 0.02, `${i} is ${b.width} wide`); assert.ok(Math.abs(b.height / widest!.height - numbers[i]![0]! / 8) < 0.02, `${i} is ${b.height} tall`);
    if (i) assert.ok(b.x > all[i - 1]!.x + all[i - 1]!.width && Math.abs(b.middle - all[0]!.middle) < 1);
  });
  assert.equal(await phase(page, "Repair").getAttribute("aria-pressed"), "false"); assert.match((await phase(page, "Repair").textContent())!, /Repair\s*Here now: 8\s*Average days: 9\.\d/);
  assert.equal(await view(page, "Map").locator("ol.process").getAttribute("aria-label"), "Phases: Map");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("choosing a phase by keyboard gives its own times beside it, and every phase stays", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [MAP, TIME, BARS, ONE]);
  await view(page, "Time").getByRole("button", { name: /^Info/ }).click(); assert.match(await view(page, "Time").getByRole("region", { name: "Info: Time" }).innerText(), /Missing numbers\s+Some are missing/); await page.keyboard.press("Escape");
  const middle = () => view(page, "Time").innerText(), whole = await middle(), before = await boxes(page);
  assert.match(whole, /Middle: 12\.\d/); assert.match(await view(page, "Time").innerText(), /No total yet: 30\./);
  await phase(page, "Pay").focus(); await page.keyboard.press("Enter");
  assert.notEqual(await middle(), whole); assert.match(await view(page, "Time").innerText(), /No total yet: 8\./);
  assert.deepEqual(await boxes(page), before); assert.equal(await view(page, "Map").locator("[aria-pressed=true]").count(), 1);
  // Nothing in these two says which phase, and the filter still reaches them.
  assert.equal(await waiting(page), 8); assert.match(await view(page, "All").innerText(), /\b8\b/);
  await phase(page, "Pay").click(); assert.equal(await middle(), whole);
  await page.close();
});

test("a filter on something the map doesn't show changes its boxes", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [MAP, BARS]);
  const before = (await rows(page)).map(r => Number(r[1]));
  await view(page, "Waiting").getByRole("button", { name: /^West/ }).click();
  const after = (await rows(page)).map(r => Number(r[1]));
  assert.equal(after.length, 4); assert.ok(after.every((n, i) => n <= before[i]!) && after.reduce((a, b) => a + b) < before.reduce((a, b) => a + b));
  await page.close();
});

for (const [name, options] of SCREENS) test(`it passes both checkers, narrow and wide, with a phase chosen and twelve of them, in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options), twelve = Array.from({ length: 12 }, (_, i) => `Step number ${i + 1}`);
  for (const [steps, look] of [[STEPS, { motion: "reduced" }], [twelve, { motion: "reduced", textures: true, contrast: "high" }]] as const) for (const width of ["third", "full"]) {
    assert.equal(await show(page, [{ ...MAP, order: steps, width }, TIME], look, [...steps]), "");
    await view(page, "Map").locator(".phase").nth(1).click();
    assert.deepEqual(await failed(page), [], `${width}, ${steps.length}`); assert.deepEqual(await axe(page), [], `${width}, ${steps.length}`);
    // No box or word is outside its card.
    assert.equal(await view(page, "Map").evaluate(card => { const { left, right } = card.getBoundingClientRect(); return [...card.querySelectorAll(".phase, .phase .box, .phase .label, .phase .fact")].filter(e => { const b = e.getBoundingClientRect(); return b.left < left || b.right > right + 0.5; }).length; }), 0);
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("while the dates play, every box stays on one scale and in one place", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 700, height: 900 } });
  assert.equal(await show(page, [{ ...MAP, value: "left", width: "full" }, { kind: "trend", title: "Started", value: "here" }]), "");
  // How many pixels each one is for each whole number, wherever it's large enough to measure.
  const seen: [number, number][] = [], places = new Set<string>(), dates = new Set<string>();
  for (let i = 0; i < 6; i++) {
    await view(page, "Started").getByRole("button", { name: /^(Go through|Next)/ }).click(); await page.waitForTimeout(60);
    const all = await boxes(page), words = await rows(page);
    dates.add(await view(page, "Started").locator(".player").innerText()); places.add(String(all.map(b => Math.round(b.x + b.width / 2))));
    all.forEach((b, k) => { const [tall, wide] = words[k]!.slice(1).map(Number); if (b.height > 10 && b.width > 10) seen.push([b.height / tall!, b.width / wide!]); });
  }
  assert.equal(dates.size, 6); assert.ok(seen.length > 8, `${seen.length} boxes`); assert.equal(places.size, 1, [...places].join(" | "));
  for (const i of [0, 1] as const) { const all = seen.map(s => s[i]); assert.ok(Math.max(...all) / Math.min(...all) < 1.06, `${i}: ${all}`); }
  await page.close();
});

test("other numbers can set the height and the width, and mistakes say what to do", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [{ ...MAP, value: "average", wide: "here" }]), "");
  assert.match(await view(page, "Map").innerText(), /Height: average days\s+Width: here now/);
  assert.equal(await show(page, [{ ...MAP, wide: "nothing" }]), '"nothing" isn\'t a number column or a rate. Choose one of: time, here, finished, left, average.');
  assert.match(await show(page, [{ ...MAP, wide: 5 }]), /needs wide: "\.\.\.".* Without it, that's "average", which phasesFrom\(\) makes/);
  for (const by of ["time", "started"]) assert.match(await show(page, [{ ...MAP, by }]), new RegExp(`^"${by}" isn't a category or groups column.* These are: item, phase, shop`));
  assert.equal(await show(page, [{ ...MAP, order: ["Pay"] }]), ""); assert.deepEqual((await rows(page)).map(r => r[0]), ["Pay", "Arrive", "Check", "Repair"], "ones that aren't in the order come after it");
  assert.match(await show(page, [{ ...MAP, by: undefined }]), /needs by: /);
  assert.match(await show(page, [{ ...MAP, order: undefined }], {}, Array.from({ length: 13 }, (_, i) => `S${i}`)), /12/);
  assert.match(await show(page, [{ ...TIME, per: "time" }]), /category/);
  await page.close();
});

test("a box keeps its height while dates play, whatever the average time is", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [{ ...MAP, width: "full" }, { kind: "trend", title: "Days", value: "here" }], undefined, STEPS);
  const tallest = async () => Math.max(...(await boxes(page)).map(b => b.height)), whole = await tallest();
  await page.locator("#charts .player button").last().click(); await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent);
  // The highest on any day is as tall as a box gets, so some day reaches it.
  let most = 0;
  for (let i = 0; i < 61; i++) { most = Math.max(most, await tallest()); await page.locator("#charts .player button").last().click(); }
  assert.ok(Math.abs(most - whole) < 1, `${most} isn't ${whole}`);
  await page.close();
});

test("a very long word breaks, and an arrow meets the middle of its box", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } }), steps = ["Rechtsschutzversicherungsgesellschaftenunterlagenprüfung", "Pay"];
  for (const width of ["third", "full"]) {
    assert.equal(await show(page, [{ ...MAP, order: steps, width }], undefined, steps), "");
    assert.deepEqual(await failed(page), [], width);
  }
  assert.ok(await view(page, "Map").locator(".phase").last().evaluate(phase => { const middle = (part: string) => { const { top, height } = phase.parentElement!.querySelector(part)!.getBoundingClientRect(); return top + height / 2; }; return Math.max(...[".box", ".tip-of"].map(part => Math.abs(middle(part) - middle(":scope > .way")))) < 0.6; }));
  await page.close();
});

test("hidden small counts have an outline and say so, in the box and in the table", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [MAP], { motion: "reduced" }, STEPS, { hide: { below: 8, count: "here" } }), "");
  assert.ok(await view(page, "Map").locator(".box.empty").count() >= 2); assert.match(JSON.stringify(await rows(page)), /Hidden/);
  await view(page, "Map").getByRole("button", { name: "Table: Map" }).click();
  assert.match((await view(page, "Map").locator("table").innerText()), /Arrive\s+Hidden/);
  await page.close();
});

test("boxes grow from a line, and shift when a filter changes", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" });
  await show(page, [MAP, BARS], {});
  const moving = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".process")!.getAnimations({ subtree: true }).length);
  assert.ok(await moving() > 0); await page.waitForTimeout(1100); assert.equal(await moving(), 0);
  await view(page, "Waiting").getByRole("button", { name: /^West/ }).click();
  // The counting takes a moment first.
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".process")!.getAnimations({ subtree: true }).length, undefined, { polling: "raf", timeout: 3000 });
  await page.close();
});

test("the buttons on a card go table, full size, Info, Menu", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP]);
  assert.deepEqual((await view(page, "Map").locator(".tools > button:visible").evaluateAll(all => all.map(b => b.getAttribute("aria-label")))), ["Table: Map", "Full size: Map", "Info: Map", "Menu: Map"]);
  await page.close();
});

test("the tooltip, the table, Info and the numbers file all have both numbers, and say what they're in", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  const showCosts = (by: string) => page.evaluate(async by => {
    const { table, dashboard } = window.scrutable, money = (label: string) => ({ type: "number", label, across: "sum", overTime: "sum", format: "$,.1f millions" }) as const;
    try {
      window.board = await dashboard(document.getElementById("charts")!, { title: "Costs", filters: ["stage"], look: { motion: "reduced" }, views: [{ kind: "process", title: "Map", by, value: "plan", wide: "cost", description: "note" }],
        table: table({ source: "Test", asOf: "2026-01-31", date: "day", columns: { day: { type: "date", label: "Day" }, stage: { type: "category", label: "Stage" }, teams: { type: "groups", label: "Teams" }, plan: money("Plan"), cost: money("Cost"), note: { type: "text", label: "Note" } } },
          { day: ["2026-01-01", "2026-01-01"], stage: ["Dig", "Build"], teams: [["A", "B"], ["B"]], plan: [4e6, 9e6], cost: [3e6, 1e6], note: ["Slow", "Fast"] }) });
      return "";
    } catch (error) { return (error as Error).message; }
  }, by);
  assert.equal(await showCosts("stage"), "");
  const map = view(page, "Map");
  assert.match(await map.innerText(), /Plan in millions of dollars and cost in millions of dollars\. /);
  await phase(page, "Dig").locator(".box").hover();
  assert.deepEqual((await page.locator("#charts .tip:not([hidden])").innerText()).split(/\n+/), ["Dig", "Plan", "$4.0M", "Slow", "Cost", "$3.0M"]);
  await phase(page, "Dig").click(); await map.getByRole("button", { name: "Info: Map" }).click();
  assert.match(await map.innerText(), /A box's height is plan, and its width is cost\.[^]*The other phases stay, to compare with\./);
  await page.keyboard.press("Escape"); await map.getByRole("button", { name: "Menu: Map" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), map.getByRole("button", { name: "Download numbers (CSV)" }).click()]), csv = await readFile(await file.path(), "utf8");
  assert.match(csv, /Stage,Plan,Cost,Note\r?\nBuild,9000000,1000000,Fast\r?\nDig,4000000,3000000,Slow/);
  assert.match(await showCosts("teams"), /"teams", a groups column, and a row can be in only one phase\. Use a category column/);
  await page.close();
});
