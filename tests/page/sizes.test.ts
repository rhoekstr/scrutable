// How large charts are and where things go in a card: widths, heights, full size, borders, and dates along a trend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, said, SCREENS, startOnce, view } from "./open.ts";

const browser = startOnce();

const BARS = { kind: "bars", title: "Bars", value: "n", by: "area" }, TREND = { kind: "trend", title: "Trend", value: "n", by: "area" }, ONE = { kind: "number", title: "One", value: "n" };
const EVERY = [BARS, TREND, ONE, { kind: "bars", title: "Upright", value: "n", by: "area", upright: true }, { kind: "gauge", title: "Gauge", value: "rate" }, { kind: "level", title: "Level", value: "n", target: { min: 500 } },
  { kind: "distribution", title: "Curve", value: "size" }, { kind: "density", title: "Field", value: "size", along: "n" }, { kind: "sankey", title: "Flow", value: "n", stages: ["area", "team"] }, { kind: "lines", title: "Lines", values: ["n", "m"] }, { kind: "dual", title: "Dual", values: ["n", "m"] }, { kind: "overlap", title: "Overlap", value: "n", by: "groups" }, { kind: "stacked", title: "Stacked", value: "n", by: "area" }, { kind: "stacked", title: "Standing", value: "n", by: "area", upright: true }];
/** Five years of months for four areas. Returns why, when the views are refused. */
const show = (page: Page, views: object[], look: object = { motion: "reduced" }) => page.evaluate(async ({ views, look }) => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const, category = (label: string) => ({ type: "category", label }) as const;
  const months = Array.from({ length: 60 }, (_, i) => `${2022 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`), rows = months.flatMap((month, m) => Array.from({ length: 24 }, (_, i) => ({ month, m, i })));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Sizes", views: views as DashboardSpec["views"], filters: ["area"], look,
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, area: category("Area"), team: category("Team"), groups: { type: "groups", label: "Groups" }, n: number("People"), m: number("Places"), size: { ...number("Size"), across: "none" } }, rates: { rate: { label: "Share", format: ".0%", divide: ["n", "m"] } } },
        { month: rows.map(r => r.month), area: rows.map(r => ["North", "South", "East", "West"][r.i % 4]!), team: rows.map(r => ["Red", "Blue", "Green"][r.i % 3]!), groups: rows.map(r => [["Bus"], ["Rail"], ["Bus", "Rail"]][r.i % 3]!), n: rows.map(r => 20 + r.i + r.m % 7), m: rows.map(r => 60 + r.i), size: rows.map(r => 100 + r.i * 7 % 50 + r.m) }) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, look });
const boxes = (page: Page) => page.locator("#charts .view").evaluateAll(all => all.map(v => { const { x, y, width, height } = v.getBoundingClientRect(); return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }; }));
const full = (page: Page, title: string) => page.getByRole("button", { name: `Full size: ${title}`, exact: true });
const isOpen = (page: Page) => page.locator("#charts dialog").evaluate(d => (d as HTMLDialogElement).open);

test("a view is as wide and as tall as it asks, and a small screen gives each one a row", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [{ ...TREND, title: "A", width: "third" }, { ...TREND, title: "B", width: "third" }, { ...TREND, title: "C", width: "third" }, { ...TREND, title: "D" }, { ...TREND, title: "E", width: "half" }, { ...TREND, title: "F", width: "full" }]);
  const [a, b, c, d, e, f] = await boxes(page) as [Box, Box, Box, Box, Box, Box];
  assert.ok(a.y === b.y && b.y === c.y && d.y === e.y && d.y > a.y && f.y > d.y);
  assert.ok(Math.abs(a.width * 3 + 48 - f.width) < 4 && Math.abs(d.width * 2 + 24 - f.width) < 4, `${a.width}, ${d.width}, ${f.width}`);
  for (const [width, rows] of [[700, 5], [390, 6]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(80);
    assert.equal(new Set((await boxes(page)).map(b => b.y)).size, rows, `${width} px`);
  }
  await page.setViewportSize({ width: 1200, height: 900 });
  const high = async (view: object, part: string) => { await show(page, [view]); return page.locator(`#charts ${part}`).first().evaluate(e => e.getBoundingClientRect().height); };
  for (const [kind, part] of [["Trend", ".trend > svg"], ["Upright", ".upright .track"], ["Curve", ".trend > svg"], ["Field", ".trend > svg"], ["Flow", ".sankey > svg"], ["Overlap", ".donut svg, .overlap svg"], ["Bars", ".bar"], ["Lines", ".trend > svg"], ["Dual", ".trend > svg"], ["Gauge", ".figure"], ["Level", ".figure"], ["One", ".number"]] as const) {
    const spec = EVERY.find(v => v.title === kind)!, [short, medium, tall] = [await high({ ...spec, height: "short" }, part), await high(spec, part), await high({ ...spec, height: "tall" }, part)];
    assert.ok((kind === "Flow" ? short <= medium : short < medium) && medium * 1.2 < tall, `${kind}: ${short}, ${medium}, ${tall}`);
  }
  assert.match(await show(page, [{ ...TREND, width: "wide" }]), /"Trend" has the width "wide"\. Use third, half or full\./);
  assert.match(await show(page, [{ ...TREND, height: 300 }]), /"Trend" has the height "300"\. Use short, medium or tall\./);
  assert.deepEqual(complaints, []);
  await page.close();
});
type Box = { x: number; y: number; width: number; height: number };

for (const [name, options] of SCREENS) test(`every kind passes both checkers when short and narrow, when tall and wide, and at full size, in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const size of [{ width: "full", height: "tall" }, { width: "third", height: "short" }]) {
    assert.equal(await show(page, EVERY.map(v => ({ ...v, ...size }))), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []], size.width);
  }
  for (const { title } of EVERY) {
    await full(page, title).press("Enter"); // A mouse left over the chart would open its tooltip, and Escape closes that first.
    const { over, tall } = await page.locator("#charts dialog").evaluate(d => ({ over: d.scrollWidth - d.clientWidth, tall: d.querySelector<HTMLElement>(".view")!.getBoundingClientRect().height / innerHeight }));
    assert.ok(over <= 0, `${title} is ${over} px too wide`);
    assert.ok(tall > 0.8, `${title} fills ${tall} of the window`);
    assert.deepEqual(await axe(page), [], title);
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("full size keeps focus, closes only itself, and puts the page back as it was", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1100, height: 800 } });
  await show(page, [ONE, TREND, BARS]);
  const was = await boxes(page), button = full(page, "Trend"), focus = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.getAttribute("aria-label"));
  await button.focus(); await page.keyboard.press("Enter");
  assert.equal(await isOpen(page), true);
  assert.deepEqual([await focus(), await button.getAttribute("aria-pressed")], ["Full size: Trend", "true"]);
  assert.equal(await page.locator("#charts dialog").getAttribute("aria-label"), "Trend");
  // Escape closes what's open on top of it first.
  await page.getByRole("button", { name: "Info: Trend", exact: true }).click();
  await page.keyboard.press("Escape");
  assert.equal(await isOpen(page), true, "only Info closed");
  await view(page, "Trend").locator(".slide").focus(); await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("#charts .tip:not([hidden])").count(), 1);
  await page.keyboard.press("Escape");
  assert.deepEqual([await isOpen(page), await page.locator("#charts .tip:not([hidden])").count()], [true, 0], "only the tooltip closed");
  // Filters still work, and what they did is still said inside.
  await view(page, "Trend").locator("button.line-name", { hasText: "West" }).click();
  await page.waitForFunction(() => /West/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("dialog [role=status]")?.textContent ?? ""));
  // The pointer is still on that name, so its tooltip is open and closes first.
  assert.equal(await page.locator("#charts .tip:not([hidden])").count(), 1);
  await page.keyboard.press("Escape");
  assert.deepEqual([await isOpen(page), await page.locator("#charts .tip:not([hidden])").count()], [true, 0]);
  await page.keyboard.press("Escape");
  assert.deepEqual([await isOpen(page), await focus(), await button.getAttribute("aria-pressed")], [false, "Full size: Trend", "false"]);
  assert.match((await said(page))!, /West/);
  await page.evaluate(() => window.board.filter("area", []));
  assert.deepEqual(await boxes(page), was);
  assert.equal(await page.locator("#charts .view").count(), 3);
  // Its table, a new window size, and closing it with the same button.
  await button.click(); await view(page, "Trend").locator(".tools button[aria-label^=Table]").click();
  assert.equal(await page.locator("#charts dialog table").count(), 1);
  await view(page, "Trend").locator(".tools button[aria-label^=Table]").click();
  const high = () => page.locator("#charts dialog .trend > svg").evaluate(s => s.getBoundingClientRect().height), before = await high();
  await page.setViewportSize({ width: 1100, height: 500 }); await page.waitForTimeout(100);
  assert.ok(await high() < before - 200);
  assert.ok(await page.locator("#charts dialog").evaluate(d => d.scrollHeight <= d.clientHeight));
  await button.click();
  assert.equal(await isOpen(page), false);
  // The checker looks at the whole dashboard, so it puts the chart back first.
  await button.click();
  assert.deepEqual(await failed(page), []);
  assert.equal(await isOpen(page), false);
  await button.click(); await page.evaluate(() => window.board.remove());
  assert.equal(await page.locator("#charts dialog[open]").count(), 0);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("at full size, a filter's words fit under the chart, and a page can move the dashboard", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [TREND, BARS]);
  await full(page, "Trend").click();
  await page.locator("#charts dialog .line-name", { hasText: "West" }).click();
  await page.locator("#charts dialog [role=status]", { hasText: "West" }).waitFor();
  assert.ok(await page.locator("#charts dialog").evaluate(d => d.scrollHeight <= d.clientHeight));
  await page.evaluate(() => { const charts = document.getElementById("charts")!, parent = charts.parentElement!; charts.remove(); parent.append(charts); });
  // The pointer is still on that name, and a tooltip there closes first.
  if (await page.locator("#charts .tip:not([hidden])").count()) await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.ok(await page.evaluate(() => !document.querySelector("#charts")!.shadowRoot!.querySelector("dialog")!.open));
  assert.equal(await page.locator("#charts .view").count(), 2);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("an upright bar of zero keeps its name in line with the others", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, area = ["North", "South", "East"];
    window.board = await dashboard(document.getElementById("charts")!, { title: "Zero", views: [{ kind: "bars", title: "Bars", value: "n", by: "area", upright: true }], look: { motion: "reduced" },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } }, { month: area.map(() => "2026-12"), area, n: [100, 0, 50] }) });
  });
  const names = await page.locator("#charts .upright .bar .label").evaluateAll(all => all.map(n => Math.round(n.getBoundingClientRect().top)));
  assert.deepEqual([names.length, new Set(names).size], [3, 1]);
  await page.close();
});

test("a chart is in the middle of its card, with its title, buttons and notes in the corners", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  await show(page, [ONE, { kind: "level", title: "Level", value: "n", target: { min: 500 } }, { ...BARS, height: "tall" }, { ...ONE, title: "Two", target: { min: 5 } }]);
  for (const title of ["One", "Two", "Level"]) {
    const at = await view(page, title).evaluate(v => { const box = (s: string) => v.querySelector(s)!.getBoundingClientRect(), card = v.getBoundingClientRect(), number = box(".value, .number"), figure = box(".figure"); return { off: Math.abs((figure.left + figure.right) / 2 - (card.left + card.right) / 2), wide: figure.width, number: [number.left - card.left, card.right - number.right], title: box(".name").left - card.left, tools: card.right - box(".tools").right, high: Math.abs((figure.top + figure.bottom) / 2 - (box(".head").bottom + (v.querySelector(".notes")?.getBoundingClientRect().height ? box(".notes").top : card.bottom)) / 2) }; });
    assert.ok(at.off < 3 && at.high < 30 && at.title < 30 && at.tools < 30, `${title}: ${JSON.stringify(at)}`);
    assert.ok(at.number[0]! > 60, `${title}'s number isn't at the left: ${at.number}`);
  }
  const notes = await view(page, "Two").evaluate(v => { const card = v.getBoundingClientRect(), notes = v.querySelector(".notes")!.getBoundingClientRect(); return [notes.left - card.left, card.bottom - notes.bottom]; });
  assert.ok(notes.every(n => n < 30), `${notes}`);
  await page.close();
});

test("filled shapes have a border in a stronger shade, with patterns too, and pictures have it", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  for (const mode of ["light", "dark"]) for (const textures of [false, true]) {
    await show(page, EVERY, { motion: "reduced", mode, textures });
    const found = await page.evaluate(() => {
      const root = document.querySelector("#charts")!.shadowRoot!, pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const light = (color: string) => { pen.fillStyle = color; pen.fillRect(0, 0, 1, 1); const [r, g, b] = pen.getImageData(0, 0, 1, 1).data; return r! + g! + b!; };
      const bars = [...root.querySelectorAll(".bar .fill:not([hidden])")].map(e => { const s = getComputedStyle(e); return [light(s.backgroundColor), light(s.borderTopColor)]; });
      // Each border comes after its shape, or after the pattern over it. The middle of the donut is as dark as it can be already.
      const shapes = [...root.querySelectorAll(".rim")].map(rim => { let shape = rim.previousElementSibling!; while (shape.matches(".texture, .rim")) shape = shape.previousElementSibling!; return [light(getComputedStyle(shape).fill), light(getComputedStyle(rim).stroke)]; });
      return { bars, shapes, kinds: [...root.querySelectorAll(".view")].filter(v => v.querySelector(".rim")).map(v => v.getAttribute("data-view")) };
    });
    assert.ok(found.bars.length === 8 && found.bars.every(([fill, edge]) => mode === "light" ? edge! < fill! - 60 : edge! > fill! + 60), `${mode}: ${JSON.stringify(found.bars)}`);
    assert.ok(found.shapes.length > 8 && found.shapes.filter(([fill, edge]) => fill !== edge).length >= found.shapes.length - 1 && found.shapes.every(([fill, edge]) => fill === edge || (mode === "light" ? edge! < fill! : edge! > fill!)), `${mode}: ${JSON.stringify(found.shapes)}`);
    assert.deepEqual([...new Set(found.kinds)].sort(), ["gauge", "level", "overlap", "sankey", "stacked"]);
    await page.getByRole("button", { name: "Menu: Bars", exact: true }).click();
    const waiting = page.waitForEvent("download");
    await view(page, "Bars").getByRole("button", { name: "Download picture (SVG)" }).click();
    const file = await readFile(await (await waiting).path(), "utf8"), edges = file.match(/fill="none"[^>]* stroke="rgb[^"]*" stroke-width="1(\.5)?"/g) ?? [];
    assert.equal(edges.length, 4, "a picture has each bar's border");
  }
  await page.close();
});

test("a trend has dates between its ends only where there's room to spare", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } });
  const dates = () => page.locator("#charts .trend > svg text").evaluateAll(all => all.filter(t => /^[A-Z][a-z]{2} (\d+, )?\d{4}$/.test(t.textContent!)).map(t => { const { left, right } = t.getBoundingClientRect(); return { text: t.textContent!, left, right }; }).sort((a, b) => a.left - b.left));
  const seen: number[] = [];
  for (const [width, view] of [[1200, { ...TREND, width: "full" }], [1200, TREND], [320, TREND]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await show(page, [view, ONE]);
    const all = await dates(); seen.push(all.length);
    assert.equal(all[0]!.text, "Jan 2022"); assert.equal(all.at(-1)!.text, "Dec 2026");
    all.slice(1).forEach((d, i) => assert.ok(d.left - all[i]!.right >= 16, `${all[i]!.text} and ${d.text} are ${d.left - all[i]!.right} px apart at ${width}`));
  }
  assert.ok(seen[0]! > seen[1]! && seen[1]! >= seen[2]!, `${seen}`);
  await page.setViewportSize({ width: 1200, height: 900 });
  await show(page, [TREND, ONE]);
  const small = (await dates()).length;
  await full(page, "Trend").click();
  assert.ok((await dates()).length > small, "there are more at full size");
  await page.keyboard.press("Escape");
  // Two scales leave little room, but both ends still show.
  for (let width = 320; width <= 460; width += 5) {
    await page.setViewportSize({ width, height: 900 });
    await show(page, [EVERY.find(v => v.title === "Dual")!]);
    const [first, last, ...more] = await dates(), box = (await page.locator("#charts .trend > svg").boundingBox())!;
    assert.deepEqual([first?.text, last?.text, more.length], ["Jan 2022", "Dec 2026", 0], `${width}`);
    assert.ok(last!.left - first!.right >= 8 && first!.left >= box.x - 1 && last!.right <= box.x + box.width + 1, `${width}: ${JSON.stringify([first, last, box])}`);
  }
  await page.close();
});
