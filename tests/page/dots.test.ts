// Dots on a map: where they are, how large, what they say, and how people choose one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { placesFrom } from "../../src/data/places.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type City = [name: string, lat: number | null, lon: number | null, n: number | null, members?: number];
const DOTS = { kind: "map", title: "Visits", value: "n", by: "city", at: { latitude: "lat", longitude: "lon" } };
const CITIES: City[] = [["New York", 40.71, -74.01, 900, 300], ["Newark", 40.74, -74.17, 100, 90], ["Denver", 39.74, -104.99, 225, 100], ["Miami", 25.76, -80.19, 400, 100], ["Seattle", 47.61, -122.33, 100, 20], ["Anchorage", 61.22, -149.9, 36, 9], ["Toronto", 43.65, -79.38, 77, 7]];
const show = (page: Page, views: object[] = [DOTS], { cities = CITIES, look, hide }: { cities?: City[]; look?: object; hide?: number } = {}) => page.evaluate(async ({ views, cities, look, hide }) => {
  const { table, dashboard, usStates } = window.scrutable, degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const, sums = { type: "number", format: ",.0f", across: "sum", overTime: "sum" } as const, rows = cities.flatMap(c => [["2026-11", ...c], ["2026-12", ...c]] as const);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Dots", filters: ["city"], look: { motion: "reduced", ...look }, views: views.map(v => "kind" in v && v.kind === "map" ? { places: usStates, ...v } : v) as DashboardSpec["views"],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "members" } }), columns: { month: { type: "date", label: "Month" }, city: { type: "category", label: "City" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, n: { ...sums, label: "Visits" }, members: { ...sums, label: "Members" } }, rates: { share: { label: "Share", format: ".0%", divide: ["members", "n"] } } },
        { month: rows.map(r => r[0]), city: rows.map(r => r[1]), lat: rows.map(r => r[2]), lon: rows.map(r => r[3]), n: rows.map(r => r[4] === null ? null : r[4] / 2), members: rows.map(r => (r[5] ?? 10) / 2) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, cities, look, hide });
const place = (page: Page, name: string, title = "Visits") => view(page, title).locator(`.place[aria-label^="${name}:"]`);
const dot = (page: Page, name: string, title = "Visits") => place(page, name, title).locator("circle").evaluate(c => Object.fromEntries(["cx", "cy", "r"].map(n => [n, Number(c.getAttribute(n))])) as { cx: number; cy: number; r: number });
const now = (page: Page) => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.getAttribute("aria-label")?.split(":")[0]);

test("a dot's area is its number, and its place is on the map", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page), "");
  const [york, denver, seattle, miami] = await Promise.all(["New York", "Denver", "Seattle", "Miami"].map(name => dot(page, name))) as [any, any, any, any];
  assert.ok(Math.abs(york.r / denver.r - 2) < 0.01 && Math.abs(york.r / seattle.r - 3) < 0.01, "four times the number is twice as wide");
  assert.ok(seattle.cx < denver.cx && denver.cx < miami.cx && miami.cx < york.cx && seattle.cy < york.cy && york.cy < miami.cy);
  assert.deepEqual((await view(page, "Visits").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")))).sort(), ["Anchorage: 36", "Denver: 225", "Miami: 400", "New York: 900", "Newark: 100", "Seattle: 100"]);
  const text = await view(page, "Visits").innerText();
  assert.match(text, /Not to scale: Alaska\. Not on the map: Toronto: 77\./);
  assert.match(text, /500\s+100/, "the key has two sizes");
  assert.equal(await view(page, "Visits").locator("[data-summary]").textContent().then(s => s!.startsWith("Highest: New York, at 900. Lowest: Anchorage, at 36.")), true);
  assert.deepEqual(await view(page, "Visits").locator(".land[d]").count() > 45, true);
  await view(page, "Visits").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Visits").innerText(), /A dot covers more area for a larger number\./);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("small dots are over large ones, and names stay clear of dots and of each other", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  const order = await view(page, "Visits").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!.split(":")[0]));
  assert.ok(order.indexOf("New York") < order.indexOf("Newark"));
  await place(page, "Newark").locator("circle").click();
  assert.equal(await place(page, "Newark").getAttribute("aria-pressed"), "true");
  const crowd: City[] = Array.from({ length: 60 }, (_, i) => [`Town ${i}`, 36 + (i % 8) * 0.6, -100 + Math.floor(i / 8) * 1.2, 10 + i * 7]);
  for (const [width, height] of [[1200, 900], [390, 800]] as const) {
    await page.setViewportSize({ width, height }); await show(page, [DOTS], { cities: crowd }); await page.waitForTimeout(100);
    const over = await view(page, "Visits").locator(".map").evaluate(map => {
      const words = [...map.querySelectorAll<SVGTextElement>(".place text")].filter(t => t.textContent).map(t => ({ name: t.textContent!, box: t.getBoundingClientRect() })), dots = [...map.querySelectorAll(".place")].map(p => ({ name: p.getAttribute("aria-label")!.split(":")[0]!, box: p.querySelector("circle")!.getBoundingClientRect() }));
      const hits = words.flatMap(({ name, box }) => dots.filter(d => { const r = d.box.width / 2, x = d.box.left + r, y = d.box.top + r; return d.name !== name && Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top + box.height / 4 - y, 0, y - box.bottom + box.height / 4)) < r - 1; }).map(d => `${name} on ${d.name}`));
      const crossed = words.flatMap(({ name, box }, i) => words.slice(i + 1).filter(({ box: b }) => box.left < b.right - 1 && b.left < box.right - 1 && box.top + box.height / 4 < b.bottom - b.height / 4 && b.top + b.height / 4 < box.bottom - box.height / 4).map(w => `${name} on ${w.name}`));
      return { many: words.length, hits: [...hits, ...crossed] };
    });
    assert.ok(over.many > 0); assert.deepEqual(over.hits, []);
  }
  await page.close();
});

test("the keyboard goes from dot to dot, and choosing one filters the other charts", async () => {
  const { page } = await browser.open("/try");
  await show(page, [DOTS, { kind: "number", title: "All", value: "n" }]);
  assert.equal(await view(page, "Visits").locator(".place[tabindex='0']").count(), 1);
  await place(page, "Anchorage").focus();
  await page.keyboard.press("PageDown"); assert.equal(await now(page), "Denver");
  await page.keyboard.press("ArrowLeft"); assert.equal(await now(page), "Seattle");
  await page.keyboard.type("mi"); assert.equal(await now(page), "Miami");
  assert.match(await page.locator("#charts .tip:not([hidden])").innerText(), /Miami\s+Visits\s+400/);
  assert.equal(await view(page, "Visits").locator(".map > svg > g:last-child").getAttribute("hidden"), null, "its outline shows");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => /400/.test([...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view")].at(-1)!.textContent!));
  assert.equal(await place(page, "Miami").getAttribute("aria-pressed"), "true"); assert.equal(await now(page), "Miami");
  assert.deepEqual(await failed(page), []);
  await page.close();
});

test("a tap near a small dot counts, and one far from any doesn't", async () => {
  const { page } = await browser.open("/try", { hasTouch: true, viewport: { width: 390, height: 800 } });
  await show(page);
  const box = (await place(page, "Anchorage").locator("circle").boundingBox())!;
  await page.touchscreen.tap(box.x - 6, box.y + box.height / 2); await page.waitForTimeout(300);
  assert.equal(await place(page, "Anchorage").getAttribute("aria-pressed"), "true");
  assert.match(await page.locator("#charts .tip:not([hidden])").innerText(), /Anchorage\s+Visits\s+36/);
  await page.evaluate(() => window.board!.clear()); await page.keyboard.press("Escape");
  const map = (await view(page, "Visits").locator(".map > svg").boundingBox())!;
  await page.touchscreen.tap(map.x + map.width * 0.4, map.y + 4); await page.waitForTimeout(300);
  assert.equal(await view(page, "Visits").locator(".place[aria-pressed=true]").count(), 0);
  await page.close();
});

test("a rate shades dots of one size, and the others have a look of their own", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...DOTS, value: "share" }], { hide: 25 });
  const [york, newark, anchorage] = await Promise.all(["New York", "Newark", "Anchorage"].map(name => dot(page, name)));
  const [low, high] = await Promise.all(["New York", "Newark"].map(name => place(page, name).locator("circle").evaluate(c => getComputedStyle(c).fill))); assert.notEqual(low, high, "33% and 90% have their own shades");
  assert.equal(york!.r, newark!.r); assert.ok(anchorage!.r < york!.r, "a hidden one is small");
  const text = await view(page, "Visits").innerText(); assert.match(text, /25%[\s\S]*90%[\s\S]*Hidden/);
  assert.match((await place(page, "Seattle").getAttribute("aria-label"))!, /hidden|fewer/i);
  await show(page, [DOTS], { cities: [["Boise", 43.62, -116.2, -50], ["Denver", 39.74, -104.99, 200], ["Miami", 25.76, -80.19, 0], ["Reno", 39.53, -119.81, null]] });
  assert.match(await view(page, "Visits").innerText(), /Below zero[\s\S]*No data/);
  assert.ok(Math.abs((await dot(page, "Denver")).r / (await dot(page, "Boise")).r - 2) < 0.01);
  assert.equal((await dot(page, "Miami")).r, 3, "zero still shows");
  await page.close();
});

test("new dates change the numbers and never move a dot, and a new width does", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" }); await show(page, [DOTS, { kind: "trend", title: "Over time", value: "n" }], { look: { motion: "auto" } });
  const before = await dot(page, "Denver"); await page.evaluate(() => window.board!.dates("2026-12", "2026-12")); await page.waitForTimeout(700);
  const after = await dot(page, "Denver"); assert.deepEqual([after.cx, after.cy], [before.cx, before.cy]);
  assert.equal(await place(page, "Denver").getAttribute("aria-label"), "Denver: 113");
  await page.setViewportSize({ width: 700, height: 800 }); await page.waitForTimeout(200);
  assert.notEqual((await dot(page, "Denver")).cx, before.cx);
  await page.close();
});

test("what can't be drawn is refused with a reason", async () => {
  const { page } = await browser.open("/try");
  assert.match(await show(page, [{ ...DOTS, at: { latitude: "lat" } }]), /needs at: \{ latitude/);
  assert.match(await show(page, [{ ...DOTS, scale: { log: true } }]), /has a scale, and the size of its dots always starts at zero/);
  assert.equal(await show(page, [{ ...DOTS, value: "share", scale: { from: 0, to: 1 } }]), "");
  assert.match(await show(page, [{ kind: "bars", title: "Bars", value: "n", by: "city", at: DOTS.at }]), /a bar chart, which can't have a latitude and longitude\. Use map/);
  assert.match(await show(page, [{ ...DOTS, by: "town" }]), /town/);
  assert.match(await show(page, [{ ...DOTS, spots: {} }]), /spots/);
  await page.close();
});

test("dots too far apart are refused before the dashboard that's there goes away", async () => {
  const { page } = await browser.open("/try"), square = (name: string, x: number) => ({ type: "Feature", properties: { name }, geometry: { type: "Polygon", coordinates: [[[x, 0], [x + 10, 0], [x + 10, 10], [x, 10], [x, 0]]] } });
  const places = placesFrom({ data: { features: [square("Here", 0), square("There", 170)] }, name: "name", source: "Test", what: "area" }), cities: City[] = [["Near", 5, 5, 1], ["Far", 5, 175, 2]];
  assert.equal(await show(page), "");
  assert.match(await show(page, [{ ...DOTS, places }], { cities }), /more of the globe than one side can show/);
  assert.equal(await view(page, "Visits").locator(".place").count(), 6);
  assert.equal(await show(page, [{ ...DOTS, places, apart: ["There"] }], { cities }), "");
  await page.close();
});

test("its picture has the dots and the land, and it passes the checks on every screen", async () => {
  const { page } = await browser.open("/try");
  await show(page, [DOTS, { ...DOTS, title: "Share", value: "share" }]);
  await view(page, "Visits").getByRole("button", { name: /^Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), view(page, "Visits").getByRole("button", { name: /Download picture \(SVG/ }).click()]), svg = await readFile(await file.path(), "utf8");
  assert.match(svg, /Seattle/); assert.ok(svg.split("<path").length > 50);
  assert.ok(svg.match(/a[\d.]+ [\d.]+ 0 1 0/g)!.length >= 12, "each of the 6 dots is two arcs");
  for (const [look] of [[{}], [{ mode: "dark", contrast: "high" }], [{ contrast: "high" }]] as const) {
    await show(page, [DOTS, { ...DOTS, title: "Share", value: "share" }], { look }); await page.waitForTimeout(100);
    assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  }
  await page.close();
  for (const [name, options] of SCREENS) {
    const { page } = await browser.open("/try", options);
    await show(page, [DOTS, { ...DOTS, title: "Share", value: "share" }]);
    assert.deepEqual(await failed(page), [], name); assert.deepEqual(await axe(page), [], name);
    await page.close();
  }
});
