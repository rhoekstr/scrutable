// Pointing at a chart, by mouse, touch and keyboard. And bars that stand up.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, failed, pick, SCREENS, start, TAB } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type View = Record<string, unknown>;
const NAMES = ["North", "South", "East"];
/** Three areas over a year. East has a gap in March, with a note about it. */
const show = (page: Page, views: View[], change: { names?: string[]; sign?: number } = {}) => page.evaluate(async ({ views, names, sign }) => {
  const { table, dashboard } = window.scrutable, count = { type: "number", across: "sum", overTime: "sum", format: ",.0f" } as const, rows: [string, string, number | null, number, string | null, string][] = [];
  for (let m = 1; m <= 12; m++) names.forEach((area, i) => rows.push([`2026-${String(m).padStart(2, "0")}`, area, i === 2 && m === 3 ? null : (100 - i * 30 + m * (i + 1)) * (i === 1 ? sign : 1), 80, i === 2 && m === 3 ? "Closed for repairs" : null, `${area} is an area`]));
  const column = (i: number) => rows.map(r => r[i]);
  try {
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Small", filters: ["area"], views: views as never,
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, n: { ...count, label: "Visits" }, plan: { ...count, label: "Plan" }, note: { type: "text", label: "Note" }, about: { type: "text", label: "About" } } },
        { day: column(0), area: column(1), n: column(2), plan: column(3), note: column(4), about: column(5) }),
    });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, names: change.names ?? NAMES, sign: change.sign ?? 1 });

const BARS = { kind: "bars", title: "Bars", value: "n", by: "area" }, TREND = { kind: "trend", title: "Trend", value: "n", by: "area" };
const tip = (page: Page) => page.locator("#charts .tip:not([hidden])");
/** What the tooltip says, a line for each part. */
const words = async (page: Page) => (await tip(page).locator("p, .tip-name, strong, .soft, dt, dd").allTextContents());
const plot = async (page: Page) => (await page.locator("#charts .trend > svg").boundingBox())!;

test("pointing at a bar says its name, number, target and description", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [{ ...BARS, target: { min: "plan" }, description: "about" }]), "");
  await page.locator("#charts .bar", { hasText: "South" }).hover();
  assert.deepEqual(await words(page), ["South", "Visits", "996", "South is an area", "Minimum", "960", "Target", "Met"]);
  await page.evaluate(() => window.board.dates("2026-01", "2026-06"));
  assert.deepEqual((await words(page)).slice(0, 3), ["South", "Visits", "462"], "it keeps up with the filters");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a tooltip stays while the pointer is on it, and Escape closes it without moving", async () => {
  const { page } = await browser.open("/try");
  await show(page, [BARS]);
  const bar = page.locator("#charts .bar").nth(1), box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 4);
  const over = (await tip(page).boundingBox())!;
  await page.mouse.move(over.x + over.width / 2, over.y + over.height / 2, { steps: 3 });
  await page.waitForTimeout(400);
  assert.equal(await tip(page).count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await tip(page).count(), 0);

  await page.locator("#charts .bar").nth(2).hover();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(await tip(page).count(), 1);
  await page.keyboard.press("Escape");
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
  assert.equal(await tip(page).count(), 0, "it doesn't come back until people point at something else");
  await page.locator("#charts .bar").nth(2).hover();
  assert.equal(await tip(page).count(), 1);
  await page.mouse.move(2, 2);
  await tip(page).waitFor({ state: "detached" });
  await page.close();
});

test("sliding along a trend gives every line's number on that date, the same ones as the table", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TREND, tooltip: "all", description: "note" }]);
  const box = await plot(page);
  await page.mouse.move(box.x + box.width * 0.98, box.y + 90);
  assert.deepEqual(await words(page), ["Dec 2026", "North", "112", "South", "94", "East", "76"]);
  assert.equal(await page.locator("#charts .spot").count(), 3);

  // By keyboard, over every date.
  await page.locator("#charts .slide").focus();
  await page.keyboard.press("Home");
  const said: string[] = [];
  for (let d = 0; d < 12; d++) { said.push((await page.locator("#charts .slide").getAttribute("aria-valuetext"))!); await page.keyboard.press("ArrowRight"); }
  await page.locator("#charts .tools button[aria-label^=Table]").click();
  const more = page.getByRole("button", { name: /Show more/ });
  await more.click();
  const [head, ...rows] = await page.locator("#charts tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent!)));
  assert.deepEqual(head, ["Date", "North", "South", "East", "East: Note"]);
  assert.deepEqual(said, rows.map(([date, a, b, c, note]) => `${date}. North: ${a}. South: ${b}. East: ${c}${note ? `, ${note}` : ""}`));
  assert.ok(said[2]!.endsWith("East: No data, Closed for repairs"));
  await page.close();
});

test("pointing at one line picks the nearest, and skips a line with no number there", async () => {
  const { page } = await browser.open("/try");
  await show(page, [TREND]);
  const box = await plot(page), at = async (date: string, name: string) => {
    // Finds where the page drew it, from a dot it put there itself.
    await page.locator("#charts .slide").evaluate((s, d) => { (s as HTMLInputElement).value = String(d); s.dispatchEvent(new Event("input")); }, Number(date) - 1);
    const dot = (await page.locator("#charts .spot").nth(NAMES.indexOf(name)).boundingBox())!;
    await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2 + 1);
    return words(page);
  };
  assert.deepEqual(await at("06", "South"), ["South", "Jun 2026", "Visits", "82"]);
  assert.deepEqual(await at("09", "East"), ["East", "Sep 2026", "Visits", "67"]);
  await page.mouse.move(box.x + box.width - 3, box.y + box.height - 40);
  assert.deepEqual((await words(page)).slice(0, 2), ["East", "Dec 2026"]);
  assert.equal(await page.locator("#charts .spot").count(), 1);
  await page.close();
});

test("a tap opens it, and a tap somewhere else closes it", async () => {
  const { page } = await browser.open("/try", { hasTouch: true, viewport: { width: 390, height: 800 } });
  await show(page, [{ ...TREND, tooltip: "all" }, BARS]);
  const box = await plot(page);
  await page.touchscreen.tap(box.x + box.width * 0.6, box.y + 80);
  await page.waitForTimeout(400);
  assert.equal(await tip(page).count(), 1);
  await page.locator("#charts .title").tap();
  assert.equal(await tip(page).count(), 0);
  // A tap on a bar filters by it too, and the tooltip follows.
  await page.locator("#charts .bar", { hasText: "East" }).tap();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".bar[aria-pressed=true]"));
  assert.equal((await words(page))[0], "East");
  await page.close();
});

test("the keyboard gets the same words, and a button points to what it doesn't say itself", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...BARS, target: { min: 900 } }]);
  await page.locator("#charts .opener").last().focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press(TAB);
  const focused = page.locator("#charts .bar:focus");
  assert.match((await focused.textContent())!, /North/);
  assert.equal((await words(page))[0], "North");
  const id = await focused.getAttribute("aria-describedby");
  assert.equal(await page.locator(`#charts #${id}`).textContent(), "Minimum900TargetMet");
  await page.keyboard.press(TAB);
  assert.equal((await words(page))[0], "South");
  assert.equal(await page.locator("#charts .views [aria-describedby]").count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await tip(page).count(), 0);
  assert.equal(await page.locator("#charts .bar:focus").count(), 1);
  // A description isn't on the button either.
  await show(page, [{ ...BARS, target: { min: 900 }, description: "about" }]);
  await page.locator("#charts .opener").last().focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press(TAB);
  const ids = (await page.locator("#charts .bar:focus").getAttribute("aria-describedby"))!.split(" ");
  assert.deepEqual(await Promise.all(ids.map(id => page.locator(`#charts #${id}`).textContent())), ["North is an area", "Minimum900TargetMet"]);
  await page.close();
});

for (const [name, options] of SCREENS) test(`an open tooltip and upright bars pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  await show(page, [{ ...TREND, tooltip: "all", description: "note" }, { ...BARS, upright: true, description: "about", target: { min: 900, max: 1000 } }]);
  await page.locator("#charts .slide").focus();
  assert.equal(await tip(page).count(), 1);
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(await failed(page), []);
  assert.equal(await tip(page).count(), 1, "checking puts it back");
  await page.locator("#charts .bar").first().hover();
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a tooltip can be turned off, and its mark is never in a picture", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TREND, tooltip: "none" }, { ...BARS, tooltip: "none" }]);
  assert.equal(await page.locator("#charts .slide").count(), 0);
  await page.locator("#charts .bar").first().hover();
  assert.equal(await page.locator("#charts .view > .tip").count(), 0);

  const save = async () => {
    // A click by code leaves the tooltip open, unlike one by a person.
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#charts .menu button", { hasText: "Download picture (SVG)" }).evaluate(b => (b as HTMLElement).click())]);
    return readFile(await file.path(), "utf8");
  };
  await show(page, [TREND]);
  const plain = await save();
  await page.locator("#charts .slide").focus();
  assert.equal(await page.locator("#charts .guide").count(), 1);
  assert.equal(await save(), plain);
  await page.close();
});

test("settings that can't work are refused in plain words", async () => {
  const { page } = await browser.open("/try");
  for (const [view, why] of [
    [{ ...TREND, upright: true }, /"Trend" is a trend, which can't have upright bars\. Use bars\./], [{ ...BARS, upright: "yes" }, /Use true or false/], [{ ...BARS, tooltip: "both" }, /Use one, all or none/],
    [{ ...BARS, description: "n" }, /"n" can't be a description\. Use a text or category column\./], [{ ...BARS, description: "nope" }, /"nope" isn't a column/],
    [{ kind: "number", title: "One", value: "n", description: "about" }, /is one number, which can't have a description\. Use trend, bars, change, overlap or process\./], [{ ...BARS, by: "about" }, /"about" isn't a category or groups column/],
  ] as [View, RegExp][]) assert.match(await show(page, [view]), why);
  await page.close();
});

test("upright bars line up, are as tall as their numbers, and lie down when there's no room", async () => {
  const { page } = await browser.open("/try");
  const measure = () => page.locator("#charts .bar").evaluateAll(all => all.map(b => {
    const box = (s: string) => { const { top, bottom, height } = b.querySelector(s)!.getBoundingClientRect(); return { top, bottom, height }; };
    return { track: box(".track"), fill: box(".fill"), number: Number(b.querySelector(".amount")!.textContent!.replace("−", "-").replace(",", "")) };
  }));
  await show(page, [{ ...BARS, upright: true }], { names: ["North", "South", "The far east side"] });
  const bars = await measure(), most = Math.max(...bars.map(b => b.number));
  assert.equal(new Set(bars.map(b => b.track.top)).size, 1, "a long name doesn't push its bar out of line");
  for (const { track, fill, number } of bars) { assert.ok(Math.abs(fill.height / track.height - number / most) < 0.01); assert.ok(Math.abs(fill.bottom - track.bottom) < 0.5); }

  // Below zero, bars hang from the zero line.
  await show(page, [{ ...BARS, upright: true }], { sign: -1 });
  const mixed = await measure(), zero = mixed[0]!.fill.bottom;
  assert.ok(mixed.at(-1)!.number < 0 && Math.abs(mixed.at(-1)!.fill.top - zero) < 1);

  await show(page, [{ ...BARS, upright: true }], { names: ["Northumberland", "Southamptonshire", "Eastbournemouth"] });
  assert.equal(await page.locator("#charts .upright").count(), 1);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForFunction(() => !document.querySelector("#charts")!.shadowRoot!.querySelector(".upright"));
  assert.equal(await page.locator("#charts .fill").first().evaluate(f => f.getAttribute("style")!.includes("bottom")), false);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.locator("#charts .upright").waitFor();
  assert.deepEqual(await failed(page), []);
  await page.close();
});

test("upright bars take the whole row before they lie down", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1280, height: 900 } }), names = Array.from({ length: 10 }, (_, i) => `Office ${"ABCDEFGHIJ"[i]}`);
  const upright = page.locator("#charts .view").nth(1), wide = () => upright.evaluate(v => Math.round(100 * v.clientWidth / v.parentElement!.clientWidth));
  await show(page, [BARS, { ...BARS, upright: true }, BARS], { names });
  assert.equal(await upright.locator(".upright").count(), 1);
  assert.ok(await wide() > 95);
  await show(page, [BARS, { ...BARS, upright: true }, BARS], { names: names.slice(0, 3) });
  assert.equal(await upright.locator(".upright").count(), 1);
  assert.ok(await wide() < 55, "it shares the row when there's room");
  await page.setViewportSize({ width: 390, height: 800 });
  await show(page, [BARS, { ...BARS, upright: true }, BARS], { names });
  assert.equal(await page.locator("#charts .upright, #charts .whole").count(), 0);
  await page.close();
});

test("after a new width, bars grow and shrink but don't slide in from their old places", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference", viewport: { width: 1200, height: 800 } });
  for (const [upright, width] of [[true, 700], [false, 320]] as const) {
    await page.setViewportSize({ width: 1200, height: 800 });
    await show(page, [{ ...BARS, upright }]);
    await page.waitForTimeout(800);
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.board.dates("2026-01", "2026-06"));
    const moved = () => page.locator("#charts").evaluate(charts => charts.shadowRoot!.getAnimations().map(a => (a.effect as KeyframeEffect).target!.className));
    await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().length > 0);
    assert.deepEqual([...new Set(await moved())], ["fill"]);
  }
  await page.close();
});

test("a tooltip that's open doesn't get in the way when the page hides the charts, or takes them away", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [TREND, BARS]);
  await page.locator("#charts .bar").nth(1).hover();
  assert.equal(await tip(page).count(), 1);
  await page.evaluate(async () => { const charts = document.getElementById("charts")!; charts.style.display = "none"; await window.board.filter("area", ["North"]); charts.style.display = ""; });
  assert.equal(await tip(page).count(), 0);
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".bar[aria-pressed=true]").length === 1);
  await page.mouse.move(0, 0);
  await page.locator("#charts .bar").first().hover();
  assert.equal(await tip(page).count(), 1);
  assert.equal(await page.evaluate(() => { let heard = 0; document.addEventListener("keydown", () => heard++); window.board.remove(); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return heard; }), 1, "the page gets its Escape back");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a tooltip is wide enough for its words, and only wraps them when the chart has no room", async () => {
  const { page } = await browser.open("/playground/", { viewport: { width: 1280, height: 900 } });
  /** What's on more than one line in the open tooltip. */
  const wrapped = () => page.evaluate(() => [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".tip:not([hidden]) :is(.tip-title, .tip-name, strong, dt, dd)")].filter(e => { const words = document.createRange(); words.selectNodeContents(e); return new Set([...words.getClientRects()].map(r => Math.round(r.top))).size > 1; }).map(e => e.textContent));
  for (const [sample, part, words] of [["Tree planting", '.place[aria-label^="Phoenix"] circle', "Share still alive"], ["Bus service", ".bar", "Minimum"], ["City jobs", '[data-view=level] [data-mark=before]', "Prior Year"]] as const) {
    await pick(page, sample); await page.locator("#charts h2", { hasText: { "Tree planting": "Trees", "Bus service": "buses", "City jobs": "city" }[sample] }).waitFor();
    await page.locator(`#charts ${part}`).first().hover();
    assert.match((await page.locator("#charts .tip:not([hidden])").textContent())!, new RegExp(words)); assert.deepEqual(await wrapped(), [], sample);
  }
  // In a narrow chart there isn't room, and nothing goes past its side.
  await page.setViewportSize({ width: 320, height: 800 }); await pick(page, "Tree planting"); await page.waitForTimeout(100); // The charts settle at the new width.
  const dot = page.locator('#charts .place[aria-label^="Phoenix"] circle'); await dot.hover();
  const [left, right] = await page.locator("#charts .tip:not([hidden])").evaluate(t => [t.getBoundingClientRect().left, t.getBoundingClientRect().right]) as [number, number];
  assert.ok(left >= 0 && right <= 320, `${left} to ${right}`);
  await page.close();
});

test("a tooltip follows what's under the pointer when a filter draws it again", async () => {
  const { page } = await browser.open("/playground/", { hasTouch: true });
  await pick(page, "Trail repairs");
  await page.locator("#charts h3", { hasText: "Why repairs are open" }).waitFor();
  const piece = page.locator("#charts .piece").first();
  await piece.waitFor();
  await piece.scrollIntoViewIfNeeded();
  const spot = await piece.evaluate(p => { const root = p.getRootNode() as ShadowRoot, box = p.getBoundingClientRect(); for (let x = box.left + 2; x < box.right; x += 3) for (let y = box.top + 2; y < box.bottom; y += 3) if ([[0, 0], [-6, 0], [6, 0], [0, -6], [0, 6]].every(([a, b]) => root.elementFromPoint(x + a!, y + b!) === p)) return { x, y }; throw new Error("covered"); }); // Well inside it, because a finger isn't exact.
  await page.touchscreen.tap(spot.x, spot.y);
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".overlap [aria-pressed=true]"));
  assert.equal(await tip(page).count(), 1);
  await page.close();
});

test("focus on a line's name survives a new order and fewer dates", async () => {
  const { page, complaints } = await browser.open("/try");
  // Up is last in January and first in March.
  await page.evaluate(async trend => {
    const { table, dashboard } = window.scrutable, rows = [1, 2, 3].flatMap(m => [["Up", m * 40], ["Flat", 60], ["Down", 100 - m * 20]].map(([area, n]) => [`2026-0${m}`, area, n] as const));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Small", views: [trend] as never, table: table({ source: "Test", asOf: "2026-03-31", date: "day", columns: { day: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, n: { type: "number", label: "Visits", across: "sum", overTime: "sum", format: ",.0f" } } }, { day: rows.map(r => r[0]), area: rows.map(r => r[1]), n: rows.map(r => r[2]) }) });
  }, TREND);
  await page.keyboard.press(TAB); // Focus shows, so the tooltip opens.
  await page.locator("#charts button.line-name", { hasText: "Up" }).focus();
  const name = (await words(page))[0];
  assert.equal(name, "Up");
  await page.evaluate(() => window.board.dates("2026-01", "2026-01"));
  assert.equal(await page.locator("#charts button.line-name").first().textContent().then(t => /Down/.test(t!)), true);
  assert.equal((await words(page))[0], name);
  assert.equal(await page.locator("#charts button.line-name:focus").count(), 1);
  assert.deepEqual(complaints, []);
  await page.close();
});
