// The process map: a box for each phase, as tall and as wide as its two numbers, how one plays, and how it works with the charts around it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, startOnce, view } from "./open.ts";

const browser = startOnce();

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
  assert.equal(await show(page, [{ ...MAP, wide: "nothing" }]), '"Map": "nothing" isn\'t a number column or a rate. Choose one of: time, here, finished, left, average.');
  assert.match(await show(page, [{ ...MAP, wide: 5 }]), /needs wide: "\.\.\.".* Without it, that's "average", which phasesFrom\(\) makes/);
  for (const by of ["time", "started"]) assert.match(await show(page, [{ ...MAP, by }]), new RegExp(`^"${MAP.title}": "${by}" isn't a category or groups column.* These are: item, phase, shop`));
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

/** The same bikes, with a row for each move, so the map can play. */
const showMoving = (page: Page, views: object[], more: object = {}, look: object = { motion: "reduced" }) => page.evaluate(async ({ views, more, look }) => {
  const { table, dashboard, phasesFrom } = window.scrutable, actions: { item: string[]; phase: string[]; time: string[] } = { item: [], phase: [], time: [] }, long = [1, 2, 8, 1];
  for (let i = 0; i < 120; i++) {
    let at = Date.UTC(2026, 0, 1 + i % 60);
    const go = (phase: string, days: number) => { actions.item.push(`Bike ${i}`); actions.phase.push(phase); actions.time.push(new Date(at).toISOString().slice(0, 10)); at += days * 864e5; };
    ["Arrive", "Check", "Repair", "Pay"].forEach((step, k) => { if (k < 3 || i % 5) go(step, long[k]!); if (step === "Repair" && i % 3 === 0) { go("Check", 1); go("Repair", 4); } });
    go("Done", 0);
  }
  try {
    const { data, ...spec } = phasesFrom(actions, { asOf: "2026-03-31", dates: "moved", done: ["Done"], labels: { item: "Bike" } }), { each = "week", ...rest } = more as { each?: "week" };
    window.board = await dashboard(document.getElementById("charts")!, { title: "Bikes", views: views as DashboardSpec["views"], filters: ["phase"], look, each, table: table({ source: "Test", asOf: "2026-03-31", ...spec, ...rest }, data) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, more, look });
const step = async (page: Page) => { const said = view(page, "Map").locator(".player span").first(), was = await said.textContent(); await view(page, "Map").getByRole("button", { name: /^(Go through|Next)/ }).click(); await page.waitForFunction(([was]) => { const player = [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view")].find(v => v.querySelector(".process"))!.querySelector(".player span"); return player!.textContent !== was; }, [was]); };
/** How many bubbles there are, the last one counting for less when it's smaller. */
const bubbled = (page: Page) => view(page, "Map").locator(".bubbles").evaluateAll(all => all.reduce((sum, e) => { const r = [...e.querySelectorAll("circle")].map(c => Number(c.getAttribute("r"))); return sum + r.length - 1 + (r.at(-1)! / Math.max(4.4, ...r)) ** 2; }, 0));
const cells = (page: Page) => view(page, "Map").locator("tbody tr").evaluateAll(all => all.map(row => [...row.children].map(c => c.textContent!)));

test("going through the dates shows every move as bubbles, and the table has the same ones", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }]), "");
  const map = view(page, "Map"); assert.equal(await map.locator(".bubbles").count(), 0); assert.doesNotMatch(await map.locator(".notes").innerText(), /moves/);
  await map.getByRole("button", { name: "Table: Map" }).click();
  assert.deepEqual(await map.locator("thead th").allTextContents(), ["Phase", "There now", "Average days", "Arrived", "Left", "Went to"]);
  assert.deepEqual((await cells(page)).map(row => row.slice(3)), [["120", "120", "Check: 120"], ["160", "160", "Repair: 160"], ["160", "160", "Pay: 96, Check: 40, Done: 24"], ["96", "96", "Done: 96"]]);
  await map.getByRole("button", { name: "Table: Map" }).click();
  const units = new Set<string>();
  for (let i = 0; i < 9; i++) {
    await step(page);
    const unit = Number(/(\d+) moves?\b/.exec(await map.locator(".notes").innerText())![1]), drawn = await bubbled(page); units.add(`${unit}`);
    await map.getByRole("button", { name: "Table: Map" }).click();
    const all = await cells(page), left = all.reduce((sum, row) => sum + Number(row[4]), 0), came = all.reduce((sum, row) => sum + Number(row[3]), 0), between = all.flatMap(row => [...row[5]!.matchAll(/(\w+): (\d+)/g)]).reduce((sum, [, to, n]) => sum + (to === "Done" ? 0 : Number(n)), 0);
    await map.getByRole("button", { name: "Table: Map" }).click();
    // Each small one is a little off, because none is too small to see.
    assert.ok(Math.abs(drawn * unit - (left + came - between)) < unit * 1.5, `${drawn} bubbles of ${unit}, for ${left} that left, ${came} that arrived and ${between} between`);
  }
  assert.equal(units.size, 1); assert.ok(await map.locator(".bubbles circle").count() > 5);
  await map.getByRole("button", { name: /^Show all dates/ }).click(); await map.locator(".bubbles").first().waitFor({ state: "detached" });
  await page.close();
});

test("a box can show the most there at once, or whether its phase is filling or emptying", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  assert.equal(await showMoving(page, [{ ...MAP, valueAs: "change", wide: "here", wideAs: "most", width: "full" }]), "");
  const map = view(page, "Map"), signs = new Set<string>(); let most = [0, 0, 0, 0];
  assert.match(await map.innerText(), /Height: filling or emptying\s+Most at once/);
  const high = await map.locator(".phase .track").first().evaluate(e => e.clientHeight);
  for (let i = 0; i < 9; i++) {
    await step(page);
    const all = await rows(page), sizes = await boxes(page), usual = Math.max(...sizes.map(b => b.height)); assert.ok(usual <= high);
    all.forEach(([, change], k) => { signs.add(change!.replace(/\d+/, "n")); if (/^\+/.test(change!)) assert.ok(sizes[k]!.height > 0.26 * high, change); });
    const now = all.map(r => Number(r[2])); now.forEach((n, k) => assert.ok(n >= most[k]!, `${i}: ${now}, after ${most}`)); most = now;
    const [up, down] = [/^\+/, /^\u2212/].map(way => sizes.filter((_, k) => way.test(all[k]![1]!)).map(b => b.height)); if (up!.length && down!.length) assert.ok(Math.min(...up!) > Math.max(...down!));
  }
  await phase(page, "Repair").locator(".box").hover(); await page.locator("#charts .tip:not([hidden])").first().waitFor();
  assert.match(await page.locator("#charts .tip:not([hidden])").first().innerText(), /Filling or emptying\s+([+\u2212]\d+|0)\s+Most at once\s+\d+\s+Arrived\s+\d+\s+Left\s+\d+\s+Went to\s+/);
  assert.deepEqual([...signs].sort(), ["+n filling", "No change", "\u2212n emptying"].sort());
  // With less room, the signs are enough, and the boxes stay side by side.
  await page.setViewportSize({ width: 600, height: 900 }); await page.waitForTimeout(400);
  assert.equal(await map.locator(".process.stacked").count(), 0);
  assert.doesNotMatch(await map.locator(".process").innerText(), /\d (filling|emptying)|No change/); assert.match(await map.locator(".process").innerText(), /[+\u2212]\d/);
  assert.match(await map.locator(".notes").innerText(), /(^|[^+\d])\d+ moves?\b/);
  await page.setViewportSize({ width: 420, height: 900 }); await page.waitForTimeout(400);
  assert.match(await map.locator(".process.stacked").innerText(), /\d (filling|emptying)|No change/);
  for (const [views, why] of [[{ ...MAP, valueAs: "least" }, /valueAs: "least"\. Use most or change/], [{ ...MAP, wideAs: "most" }, /"average" isn't a running number/], [{ ...MAP, moves: "left", value: "arrived" }, /needs both to/], [{ ...BARS, by: "phase", valueAs: "most" }, /valueAs|another way/], [{ ...MAP, value: "here", wide: "here", valueAs: "most", wideAs: "most" }, /^"Map" uses "here" the same way/], [{ ...MAP, to: "phase", moves: "left" }, /two different columns/], [{ ...MAP, to: "next", moves: "arrived" }, /"arrived" went from ".*" to the same phase/], [{ ...MAP, value: "\0most here" }, /uses a column that isn't in the table/], [{ ...MAP, to: "next", moves: "average" }, /it's a rate/], [{ ...MAP, arrivals: "arrived", value: "arrived" }, /arrivals can only go with/]] as const) assert.match(await showMoving(page, [views]), why);
  await page.close();
});

for (const [name, options] of SCREENS) test(`with its bubbles it passes both checkers, wide and narrow, in ${name}`, async () => {
  const { page } = await browser.open("/try", { ...options, viewport: { width: 1100, height: 900 } });
  for (const width of [1100, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); assert.equal(await showMoving(page, [{ ...MAP, width: "full" }]), ""); for (let i = 0; i < 5; i++) await step(page);
    assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
    // No bubble touches a word or a box, or leaves the card.
    const touching = await view(page, "Map").evaluate(card => {
      const box = card.getBoundingClientRect(), hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const all = [...card.querySelectorAll(".bubbles circle")].map(c => c.getBoundingClientRect()), others = [...card.querySelectorAll(".phase :is(.label, .fact, .box), h2, h3, .key, .player")].map(e => [e.className, e.getBoundingClientRect()] as const);
      return { many: all.length, bad: all.flatMap(c => [...others.filter(([, r]) => hit(c, r)).map(([name]) => name), ...(c.left < box.left || c.right > box.right ? ["the card"] : [])]) };
    });
    assert.deepEqual(touching.bad, [], `${width}`); assert.ok(touching.many > 2, `${width}: ${touching.many}`);
  }
  await page.close();
});

/** Where every bubble that's on its way starts and ends, each from its own animation, and the boxes they go between. */
const flights = (page: Page) => page.waitForFunction(() => {
  const ol = document.querySelector("#charts")!.shadowRoot!.querySelector(".process")!, { left, top } = ol.getBoundingClientRect(), all = [...ol.querySelectorAll(".bubbles.live circle")].flatMap(c => c.getAnimations());
  if (all.length < 5) return;
  const at = (frame: Keyframe) => /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(String(frame.transform))!.slice(1).map(Number) as [number, number];
  return { width: ol.clientWidth, boxes: [...ol.querySelectorAll(".well")].map(e => { const box = e.getBoundingClientRect(); return [box.left - left, box.right - left, box.top - top, box.bottom - top] as const; }),
    all: all.map(a => { const frames = (a.effect as KeyframeEffect).getKeyframes(), { duration, delay } = a.effect!.getTiming(); return { from: at(frames[0]!), to: at(frames.at(-1)!), ends: Number(duration) + delay! }; }) };
}, undefined, { polling: "raf", timeout: 8000 }).then(found => found.jsonValue()) as Promise<{ width: number; boxes: [number, number, number, number][]; all: { from: [number, number]; to: [number, number]; ends: number }[] }>;

for (const width of [1100, 390]) test(`while dates play at ${width} pixels, bubbles leave one box and go into the next, and wait halfway after Pause`, async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width, height: 1400 }, reducedMotion: "no-preference" });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }], {}, {}), "");
  const map = view(page, "Map"); await page.waitForTimeout(900);
  await map.getByRole("button", { name: /^Play/ }).click();
  const { width: whole, boxes: wells, all } = await flights(page), inside = ([x, y]: [number, number]) => wells.findIndex(([left, right, top, bottom]) => x >= left && x <= right && y >= top - 1 && y <= bottom + 6), pairs = new Set(all.map(({ from, to }) => `${inside(from)} ${inside(to)}`));
  // What's new comes from outside, and each other one comes out of a box. Every one goes into a box, unless it left for good.
  assert.ok(all.every(({ from, to }) => inside(from) >= 0 || inside(to) >= 0), [...pairs].join(", "));
  assert.ok(pairs.has("-1 0"), [...pairs].join(", ")); assert.ok(pairs.has("0 1") || pairs.has("1 2"), [...pairs].join(", "));
  assert.ok(all.every(({ from, to }) => [from, to].every(([x]) => x > 0 && x < whole)), "none leaves the card");
  assert.ok(all.every(({ ends }) => ends <= 901), "they're all in before the next date");
  await map.getByRole("button", { name: /^Pause/ }).click(); await map.locator(".sky .bubbles").first().waitFor({ state: "attached" });
  const [live, groups, ways] = await map.evaluate(card => { const all = [...card.querySelectorAll<SVGElement>(".sky .bubbles")]; return [card.querySelectorAll(".live").length, all.length, new Set(all.map(e => `${e.parentElement!.parentElement!.textContent} ${e.style.left} ${e.style.top}`)).size]; });
  assert.equal(live, 0); assert.ok(groups > 1); assert.equal(groups, ways); assert.deepEqual(complaints, []);
  await page.close();
});

test("Pause in the moment a date appears still leaves its bubbles waiting", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 }, reducedMotion: "no-preference" });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }], {}, {}), "");
  const map = view(page, "Map"); await map.getByRole("button", { name: /^Play/ }).click(); await flights(page);
  // Before the browser draws the next date, which is when bubbles set off.
  const [waiting, live] = await map.evaluate(card => new Promise<[number, number]>(done => {
    const pause = card.querySelector<HTMLElement>("[aria-label^=Pause]")!, before = card.querySelector(".player")!.textContent;
    const watch = new MutationObserver(() => {
      if (card.querySelector(".player")!.textContent === before) return;
      watch.disconnect(); pause.click();
      setTimeout(() => done([card.querySelectorAll(".sky .bubbles").length, card.querySelectorAll(".live").length]), 200);
    });
    watch.observe(card, { childList: true, characterData: true, subtree: true });
  }));
  assert.ok(waiting > 0); assert.equal(live, 0);
  await page.close();
});

test("boxes that play are all one width, stand on one floor, and only their height says how many are there", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }]), "");
  const map = view(page, "Map"), places = new Set<string>(), ratios: number[] = [];
  assert.match(await map.locator(".notes").innerText(), /Height: there now\s+Average days/); assert.doesNotMatch(await map.locator(".notes").innerText(), /Width/);
  for (let i = 0; i < 9; i++) {
    await step(page);
    const all = await boxes(page), words = await rows(page);
    assert.equal(new Set(all.map(b => Math.round(b.width))).size, 1); assert.equal(new Set(all.map(b => Math.round(b.y + b.height))).size, 1);
    places.add(all.map(b => [Math.round(b.x), Math.round(b.width), Math.round(b.y + b.height)].join()).join(" "));
    all.forEach((b, k) => { if (b.height > 12) ratios.push(b.height / Number(words[k]![1])); });
  }
  assert.equal(places.size, 1); assert.ok(ratios.length > 8); assert.ok(Math.max(...ratios) / Math.min(...ratios) < 1.05, String(ratios));
  await map.getByRole("button", { name: "Info: Map" }).click(); assert.match(await map.innerText(), /The other number is average days/);
  // One that can't play still says how long with its width.
  await show(page, [{ ...MAP, width: "full" }]); assert.match(await view(page, "Map").innerText(), /Width: average days/); assert.ok(new Set((await boxes(page)).map(b => Math.round(b.width))).size > 1);
  await page.close();
});

test("on a phone, every row of a process that plays stays where it is", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 390, height: 1200 } });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }]), "");
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) { await step(page); seen.add(await view(page, "Map").locator(".process > li").evaluateAll(all => all.map(e => Math.round(e.getBoundingClientRect().height)).join())); }
  assert.equal(await view(page, "Map").locator(".process.stacked").count(), 1); assert.equal(seen.size, 1, [...seen].join(" | "));
  await page.close();
});

test("with small counts hidden, bubbles don't give any away", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }], { hide: { below: 9 } }), "");
  for (let i = 0; i < 4; i++) await step(page);
  const map = view(page, "Map"); assert.match(await map.innerText(), /Small numbers of moves are hidden\./);
  await map.getByRole("button", { name: "Table: Map" }).click(); assert.match(await map.locator("tbody").innerText(), /: Hidden/);
  await page.close();
});

test("the boxes are side by side at the same widths on every date, even when nothing has left a phase yet", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  assert.equal(await showMoving(page, [{ ...MAP, width: "full" }]), "");
  const map = view(page, "Map"), WIDTHS = Array.from({ length: 20 }, (_, i) => 420 + i * 10), seen = new Map<string, string>(); let empty = 0;
  for (let i = 0; i < 4; i++) {
    await page.setViewportSize({ width: 1100, height: 900 }); await step(page);
    const said = await map.locator(".player").innerText(), ways: boolean[] = [];
    if (/No data/.test(await map.locator(".process").innerText())) empty++;
    for (const width of WIDTHS) { await page.setViewportSize({ width, height: 900 }); await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); ways.push(await map.locator(".process.stacked").count() > 0); }
    seen.set(said, WIDTHS.filter((_, k) => ways[k]).join());
  }
  assert.ok(empty, "one of the dates has to have a phase that nothing left"); assert.equal(new Set(seen.values()).size, 1, JSON.stringify([...seen]));
  assert.ok(seen.values().next().value, "some of these widths have to be too narrow");
  await page.close();
});
