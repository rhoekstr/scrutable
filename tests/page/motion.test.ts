// Growing when a chart first shows, shifting when its numbers change, and holding still for people who ask.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { openLook, pick, startOnce } from "./open.ts";

const browser = startOnce();

const MOVING = { reducedMotion: "no-preference" } as const;
const TRAILS = { sample: "Trail repairs", act: `window.board.filter("reasons", ["Safety"])` }, LIBRARIES = { sample: "Library visits", act: `window.board.filter("time", ["Evening"])` };
/** The first sample is already moving when the page opens, so it goes away and comes back. */
const open = async (sample: string) => { const opened = await browser.open("/playground/#chart-types", MOVING); if (sample === "City jobs") { await pick(opened.page, "Staff survey"); await opened.page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=survey]")); } await pick(opened.page, sample); await opened.page.waitForFunction(sample => { const root = document.querySelector("#charts")!.shadowRoot!; return root.querySelector(".title")!.textContent !== (sample === "City jobs" ? "" : "Who works for the city") && (sample !== "City jobs" || root.querySelector("[data-view=change]")) && root.getAnimations().length; }, sample); return opened; };
/** Stops everything part of the way along. */
const stopAt = (page: Page, share: number) => page.evaluate(share => { for (const a of document.querySelector("#charts")!.shadowRoot!.getAnimations()) { a.pause(); a.currentTime = share * Number(a.effect!.getTiming().duration); } }, share);
const finish = (page: Page) => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().forEach(a => a.finish()));
/** Does something, and waits until just after its motion starts. */
const act = (page: Page, code: string) => page.evaluate(`(async () => { await ${code}; await new Promise(done => requestAnimationFrame(() => setTimeout(done))); })()`);
const widths = (page: Page) => page.locator("#charts .bars:not(.upright) .fill").evaluateAll(bars => bars.map(b => Math.round(b.getBoundingClientRect().width)));
const line = (page: Page) => page.locator("#charts .trend > svg .path").last().evaluate(p => getComputedStyle(p).getPropertyValue("d").match(/[\d.]+/g)!.map(Number));
/** Scrolls to a chart, and waits until the dashboard knows it's on the screen. */
const scrollTo = (page: Page, chart: string) => page.locator(`#charts ${chart}`).first().evaluate(async e => { e.scrollIntoView({ block: "center" }); for (let i = 0; i < 3; i++) await new Promise(done => requestAnimationFrame(() => setTimeout(done))); });
/** How much of the trend's lines is uncovered, from 0 to 100. */
const uncovered = (page: Page) => page.locator("#charts .trend > svg > g[data-grow]").last().evaluate(g => 100 - Number(getComputedStyle(g).clipPath.match(/([\d.]+)%/)?.[1] ?? 0));

test("bars grow, lines run across, and a donut opens", async () => {
  const { page, complaints } = await open("Library visits");
  await stopAt(page, 0);
  assert.ok((await widths(page)).every(w => w <= 3), "only a border");
  assert.equal(await uncovered(page), 0);
  await stopAt(page, 0.4);
  const half = await widths(page), some = await uncovered(page);
  assert.ok(some > 20 && some < 90, `${some}% of the lines show`);
  await finish(page);
  const whole = await widths(page);
  assert.ok(half.every((w, i) => w > 0 && w < whole[i]!), `${half} then ${whole}`);

  const { page: other } = await open("Trail repairs"), wide = () => other.locator("#charts .piece").first().evaluate(p => p.getBoundingClientRect().width);
  await stopAt(other, 0.4);
  const small = await wide();
  await finish(other);
  assert.ok(small < await wide() * 0.9);
  assert.deepEqual(complaints, []);
  await page.close(); await other.close();
});

test("when a filter changes, bars and lines shift from where they were", async () => {
  const { page } = await open(LIBRARIES.sample);
  await finish(page);
  await scrollTo(page, ".bars:not(.upright)");
  const before = { widths: (await widths(page))[0]!, line: await line(page), top: await page.locator("#charts .bar", { hasText: "Lakeview" }).evaluate(b => b.getBoundingClientRect().top) };
  await act(page, LIBRARIES.act);
  await stopAt(page, 0);
  assert.deepEqual((await line(page)).map(Math.round), before.line.map(Math.round), "the line starts where it was");
  assert.equal(await page.locator("#charts .bar", { hasText: "Lakeview" }).evaluate(b => b.getBoundingClientRect().top), before.top, "a row that moves up starts where it was");
  await stopAt(page, 0.3);
  const between = await line(page);
  await finish(page);
  assert.notDeepEqual(await line(page), before.line);
  assert.notDeepEqual(await line(page), between);

  // Changing it again halfway starts from halfway, and doesn't jump.
  await act(page, `window.board.clear()`);
  await stopAt(page, 0.3);
  const halfway = await line(page);
  await act(page, LIBRARIES.act);
  await stopAt(page, 0);
  assert.deepEqual((await line(page)).map(Math.round), halfway.map(Math.round));
  await page.close();
});

test("before and after goes from the old number to the new one, and then shifts", async () => {
  const { page } = await open("City jobs"), dots = () => page.locator("#charts .pairs .asked > li").evaluateAll(all => Object.fromEntries(all.map(li => { const [was, now, link] = [".was", ".dot:not(.was)", ".link"].map(name => li.querySelector(name)!.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect]; return [li.querySelector(".ask")!.textContent!, [was.left, now.left, link.width].map(Math.round) as [number, number, number]]; })));
  await stopAt(page, 0);
  assert.ok(Object.values(await dots()).every(([was, now, link]) => was === now && link === 0), "both dots start where it was");
  await finish(page);
  const first = await dots();
  assert.ok(Object.values(first).every(([was, now, link]) => now > was && Math.abs(now - was - link) <= 1), "the line joins them");
  await scrollTo(page, "[data-view=change]");
  await act(page, `window.board.filter("area", ["North"])`);
  await stopAt(page, 0);
  assert.ok(Object.entries(await dots()).every(([name, row]) => row.every((n, j) => Math.abs(n - first[name]![j]!) <= 1)), "each one starts where it was");
  await finish(page);
  assert.notDeepEqual(await dots(), first);
  await page.close();
});

test("a survey's bars grow, and then shift from where they were, both ways", async () => {
  const { page } = await open("Staff survey"), bars = () => page.locator("#charts .survey .fill:not([hidden])").evaluateAll(all => all.map(b => { const { x, y, width, height } = b.getBoundingClientRect(); return [x, y, width, height].map(Math.round); })), sizes = async () => (await bars()).map(([, , width, height]) => Math.min(width!, height!));
  await stopAt(page, 0);
  assert.ok((await sizes()).every(size => size <= 3), "only a border");
  await finish(page);
  const before = await bars();
  assert.equal(before.length, 40);
  await act(page, `window.board.filter("office", ["Health"])`);
  await stopAt(page, 0);
  const start = await bars();
  assert.ok(start.every((bar, i) => bar.every((n, j) => Math.abs(n - before[i]![j]!) <= 1)), "each one starts where it was");
  await stopAt(page, 0.4);
  const between = await bars();
  await finish(page);
  assert.notDeepEqual(await bars(), before);
  assert.notDeepEqual(await bars(), between);
  // A narrower card can lay them down. They go there at once, and nothing is left over from standing up.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".survey.stacked").length === 2);
  assert.ok(await page.locator("#charts .survey.each .fill").evaluateAll(all => all.every(b => !(b as HTMLElement).style.height && (b as HTMLElement).style.width)));
  await page.close();
});

test("a distribution stands up from its floor, and a filter turns one curve into the next", async () => {
  const { page, complaints } = await browser.open("/try", MOVING);
  await page.evaluate(async () => {
    const { dashboard, table } = window.scrutable, rows = Array.from({ length: 900 }, (_, i) => ({ day: `2026-0${i % 2 + 1}-01`, size: i % 3 ? 20 + i % 17 : 60 + i % 23, team: i % 3 ? "Low" : "High", area: i % 5 ? "East" : "West" }));
    const columns = { day: { type: "date", label: "Day" }, size: { type: "number", label: "Size", format: ",.0f", across: "none", overTime: "last" }, team: { type: "category", label: "Team" }, area: { type: "category", label: "Area" } } as const;
    window.board = await dashboard(document.querySelector("#charts")!, { title: "Sizes", filters: ["team", "area"], views: [{ kind: "distribution", title: "One", value: "size", boxplot: true }, { kind: "distribution", title: "Split", value: "size", by: "team" }],
      table: table({ source: "Made up", asOf: "2026-12-31", date: "day", columns }, Object.fromEntries(Object.keys(columns).map(c => [c, rows.map(r => r[c as "team"])])) as never) });
    await new Promise(done => requestAnimationFrame(() => setTimeout(done)));
  });
  const curves = page.locator("#charts .distribution > svg > g:first-of-type, #charts [data-view=distribution] svg > g[data-grow=rise]:not(:empty)"), box = () => page.locator("#charts .path").first().evaluate(p => { const { top, bottom, left, right } = p.getBoundingClientRect(); return { high: bottom - top, bottom, wide: right - left }; });
  assert.ok(await curves.count() > 0);
  const path = (k: number) => page.locator("#charts .path").nth(k).evaluate(p => getComputedStyle(p).getPropertyValue("d").match(/-?[\d.]+/g)!.map(Number));
  await stopAt(page, 0.4);
  const half = await box();
  await finish(page);
  const whole = await box();
  assert.ok(half.high > 5 && half.high < whole.high * 0.9, `${half.high} of ${whole.high} high`);
  assert.ok(Math.abs(half.bottom - whole.bottom) < 3 && Math.abs(half.wide - whole.wide) < 3, "from the floor, at its full width");

  const before = await path(0), many = await page.locator("#charts .path").count();
  await act(page, `window.board.filter("team", ["High"])`);
  await stopAt(page, 0);
  assert.deepEqual((await path(0)).map(Math.round), before.map(Math.round), "it starts as it was");
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().filter(a => (a.effect as KeyframeEffect).getKeyframes().some(k => k.clipPath)).length), 0, "nothing is uncovered from left to right");
  await stopAt(page, 0.3);
  const between = await path(0);
  await finish(page);
  const after = await path(0);
  assert.equal(after.length, before.length);
  assert.ok(between.every((n, i) => n >= Math.min(before[i]!, after[i]!) - 0.2 && n <= Math.max(before[i]!, after[i]!) + 0.2), "every point is on its way from one to the other");
  assert.ok(between.some((n, i) => Math.abs(n - before[i]!) > 2 && Math.abs(n - after[i]!) > 2));
  assert.ok(many >= 3);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a chart that's off the screen goes right to where it belongs, and moves again when it's back", async () => {
  const { page } = await open("City jobs"), moving = () => page.evaluate(() => [...new Set(document.querySelector("#charts")!.shadowRoot!.getAnimations().map(a => (a.effect as KeyframeEffect).target!.closest<HTMLElement>(".view")!.dataset.view))]), width = () => page.locator("#charts [data-view=change] .link").first().evaluate(link => link.getBoundingClientRect().width);
  assert.ok((await moving()).includes("change"), "every chart grows when it loads");
  await finish(page);
  await page.evaluate(async () => { window.scrollTo(0, 0); for (let i = 0; i < 3; i++) await new Promise(done => requestAnimationFrame(() => setTimeout(done))); });
  const before = await width();
  await act(page, `window.board.filter("area", ["North"])`);
  const now = await moving();
  assert.ok(now.length && !now.includes("change"), now.join());
  assert.notEqual(await width(), before, "it has its new numbers already");
  await finish(page);
  await scrollTo(page, "[data-view=change]");
  await act(page, `window.board.filter("area", ["South"])`);
  assert.ok((await moving()).includes("change"));
  await page.close();
});

test("a donut's pieces fit together all the way", async () => {
  const { page } = await open(TRAILS.sample);
  await finish(page);
  await act(page, `window.board.dates("2024-01", "2024-03")`);
  // Each piece has to start where another one ends.
  const gaps = () => page.locator("#charts .piece").evaluateAll(pieces => {
    const ends = pieces.map(p => (getComputedStyle(p).getPropertyValue("d").match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number)).filter(n => n.length >= 20).map(n => ({ from: Math.atan2(n[3]!, n[2]!), to: Math.atan2(n[10]!, n[9]!) }));
    return ends.map(e => Math.min(...ends.map(o => Math.abs(Math.sin((e.to - o.from) / 2)))));
  });
  for (const share of [0, 0.15, 0.4, 0.8]) {
    await stopAt(page, share);
    const found = await gaps();
    assert.ok(found.length > 3 && found.every(g => g < 0.03), `${share}: ${found}`);
  }
  await page.close();
});

test("the finished chart is there from the start, for the checker and for pictures", async () => {
  const { page } = await open(LIBRARIES.sample);
  await finish(page);
  const summary = () => page.locator("#charts [data-view=bars] [data-summary]").first().textContent();
  await act(page, LIBRARIES.act);
  assert.match((await summary())!, /Lakeview/);
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed" || r.rule === "Nothing keeps moving").map(r => [r.result, r.detail])), [["passed", "Charts move for less than a second when they load or change, and then stop."]]);
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().length), 0, "the check measures where things are going");
  await page.close();
});

test("nothing moves for people who ask, or behind a table", async () => {
  const count = (page: Page) => page.evaluate(() => { const real = Element.prototype.animate; const seen = window as unknown as { moved: number }; seen.moved = 0; Element.prototype.animate = function (...all) { seen.moved++; return real.apply(this, all); }; });
  const moved = (page: Page) => page.evaluate(() => (window as unknown as { moved: number }).moved);
  const { page } = await browser.open("/playground/#chart-types");
  await count(page);
  await pick(page, "Library visits");
  await page.locator("#charts .title", { hasText: "How the libraries are used" }).waitFor();
  await act(page, LIBRARIES.act);
  assert.equal(await moved(page), 0);
  await page.close();

  const { page: other } = await open(LIBRARIES.sample);
  await other.evaluate(() => window.board.look({ motion: "reduced" }));
  assert.equal(await other.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().length), 0, "asking stops what's already moving");
  await other.evaluate(() => window.board.look({ motion: "auto" }));
  for (const table of await other.locator("#charts .tools button[aria-label^=Table]").all()) await table.click();
  await count(other);
  await act(other, `window.board.clear()`);
  await act(other, LIBRARIES.act);
  assert.equal(await moved(other), 0);
  await other.close();
});

const choices = (page: Page, view: string) => page.locator(`#charts [data-view=${view}]`).first().locator(".menu li:not([hidden])").allTextContents();
const MOVING_PICTURES = ["Download moving picture (GIF)", "Download moving picture (SVG)"];

test("moving pictures are offered only for charts that move, while motion is on", async () => {
  const { page } = await open(LIBRARIES.sample);
  const offered = async (view: string) => (await choices(page, view)).filter(c => c.includes("moving"));
  assert.deepEqual(await offered("bars"), MOVING_PICTURES);
  assert.deepEqual(await offered("number"), []);
  await page.locator("#charts [data-view=bars]").first().locator(".tools button[aria-label^=Table]").click();
  assert.deepEqual(await offered("bars"), [], "a table doesn't move");
  await openLook(page);
  await page.getByLabel("Less movement").check();
  assert.deepEqual(await offered("trend"), []);
  assert.match((await page.locator("#code").textContent())!, /motion: "reduced"/);
  await page.getByLabel("Less movement").uncheck();
  assert.deepEqual(await offered("trend"), MOVING_PICTURES);
  await page.evaluate(() => { document.documentElement.dataset.downloads = "off"; });
  await page.waitForFunction(() => ![...document.querySelector("#charts")!.shadowRoot!.querySelectorAll<HTMLElement>("[data-view=trend] .menu li")].some(li => !li.hidden && li.textContent!.startsWith("Download")));
  await page.close();
});

for (const [sample, view] of [["Library visits", "trend"], ["Library visits", "bars"], ["Trail repairs", "overlap"], ["Bus service", "gauge"], ["Bus service", "level"], ["Staff survey", "survey"], ["City jobs", "change"]] as const) test(`a moving picture of a ${view} chart grows once, and ends as the finished chart`, async () => {
  const { page, complaints } = await open(sample);
  const chart = page.locator(`#charts [data-view=${view}]`).first();
  const save = async (name: string) => {
    await chart.getByRole("button", { name: /^Menu/ }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name }).click()]);
    return { name: file.suggestedFilename(), data: await readFile(await file.path()) };
  };
  const gif = await save(MOVING_PICTURES[0]!), svg = await save(MOVING_PICTURES[1]!), png = await save("Download picture (PNG)");
  assert.match(gif.name, /\.gif$/); assert.match(svg.name, /-moving-.*\.svg$/);
  assert.ok(!gif.data.includes("NETSCAPE"), "without this note, a GIF plays once");

  // The browser's own decoder reads it back.
  const { page: other } = await browser.open("/try", MOVING);
  const seen = await other.evaluate(async ({ gif, png }) => {
    const bytes = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0)), reader = new ImageDecoder({ data: bytes(gif), type: "image/gif" });
    await reader.tracks.ready; await reader.completed;
    const size = reader.tracks.selectedTrack!.frameCount, still = await createImageBitmap(new Blob([bytes(png)], { type: "image/png" }));
    const pixels = (picture: CanvasImageSource, width: number, height: number) => { const pen = new OffscreenCanvas(width, height).getContext("2d")!; pen.drawImage(picture, 0, 0); return pen.getImageData(0, 0, width, height).data; };
    const last = pixels(still, still.width, still.height), far: number[] = [];
    for (let i = 0; i < size; i++) {
      const { image } = await reader.decode({ frameIndex: i }), now = pixels(image, image.displayWidth, image.displayHeight);
      let different = 0;
      for (let p = 0; p < last.length; p += 4) if (Math.max(Math.abs(last[p]! - now[p]!), Math.abs(last[p + 1]! - now[p + 1]!), Math.abs(last[p + 2]! - now[p + 2]!)) > 40) different++;
      far.push(different); image.close();
    }
    return far;
  }, { gif: gif.data.toString("base64"), png: png.data.toString("base64") });
  assert.equal(seen.length, 25);
  assert.ok(seen[0]! > 1000 && seen[12]! > 200 && seen[12]! < seen[0]!, `${seen}`);
  assert.ok(seen.at(-1)! < 200, `the last frame is the finished chart, and ${seen.at(-1)} dots differ`);

  // The SVG grows by itself, except for someone who asked for less movement.
  const blank = await browser.blank();
  const running = async () => { await blank.setContent(svg.data.toString()); return blank.evaluate(() => document.getAnimations().map(a => a.effect!.getTiming().iterations)); };
  const moving = await running();
  assert.ok(moving.length > 0 && moving.every(times => times === 1));
  await blank.emulateMedia({ reducedMotion: "reduce" });
  assert.deepEqual(await running(), []);
  assert.deepEqual(complaints, []);
  await page.close(); await other.close(); await blank.close();
});

test("a line with thousands of points runs across at first, and then changes at once", async () => {
  const { page } = await browser.open("/try", MOVING);
  const moving = () => page.locator("#charts").evaluate(charts => charts.shadowRoot!.getAnimations().length);
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, days = Array.from({ length: 1100 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10)), rows = days.flatMap((day, d) => ["A", "B", "C", "D", "E"].flatMap((area, a) => ["x", "y"].map(side => [day, area, side, a * 10 + d % 7 + 1] as const)));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Long", filters: ["side"], views: [{ kind: "trend", title: "Days", value: "n", by: "area" }],
      table: table({ source: "Test", asOf: days.at(-1)!, date: "day", columns: { day: { type: "date", label: "Day" }, area: { type: "category", label: "Area" }, side: { type: "category", label: "Side" }, n: { type: "number", label: "Visits", across: "sum", overTime: "sum", format: ",.0f" } } }, { day: rows.map(r => r[0]), area: rows.map(r => r[1]), side: rows.map(r => r[2]), n: rows.map(r => r[3]) }) });
  });
  assert.ok(await moving() > 0);
  await finish(page);
  await act(page, `window.board.filter("side", ["x"])`);
  assert.equal(await moving(), 0);
  await act(page, `window.board.dates("2023-01-01", "2025-12-01")`);
  assert.ok(await moving() > 0, "new dates are a new picture");
  await page.close();
});
