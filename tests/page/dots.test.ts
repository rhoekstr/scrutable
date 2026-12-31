// Dots on a map: where they are, how large, what they say, and how people choose one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { placesFrom } from "../../src/data/places.ts";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type City = [name: string, lat: number | null, lon: number | null, n: number | null, members?: number];
const DOTS = { kind: "map", title: "Visits", value: "n", by: "city", at: { latitude: "lat", longitude: "lon" } };
const CITIES: City[] = [["New York", 40.71, -74.01, 900, 300], ["Newark", 40.74, -74.17, 100, 90], ["Denver", 39.74, -104.99, 225, 100], ["Miami", 25.76, -80.19, 400, 100], ["Seattle", 47.61, -122.33, 100, 20], ["Anchorage", 61.22, -149.9, 36, 9], ["Toronto", 43.65, -79.38, 77, 7]];
const show = (page: Page, views: object[] = [DOTS], { cities = CITIES, look, hide, isLast }: { cities?: City[]; look?: object; hide?: number; /** Members are counted at a moment. */ isLast?: boolean } = {}) => page.evaluate(async ({ views, cities, look, hide, isLast }) => {
  const { table, dashboard, usStates } = window.scrutable, degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const, sums = { type: "number", format: ",.0f", across: "sum", overTime: "sum" } as const, rows = cities.flatMap(c => [["2026-11", ...c], ["2026-12", ...c]] as const);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Dots", filters: ["city"], look: { motion: "reduced", ...look }, views: views.map(v => "kind" in v && v.kind === "map" ? { places: usStates, ...v } : v) as DashboardSpec["views"],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "members" } }), columns: { month: { type: "date", label: "Month" }, city: { type: "category", label: "City" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, n: { ...sums, label: "Visits" }, members: { ...sums, label: "Members", ...(isLast && { overTime: "last" }) } }, rates: { share: { label: "Share", format: ".0%", divide: ["members", "n"] } } },
        { month: rows.map(r => r[0]), city: rows.map(r => r[1]), lat: rows.map(r => r[2]), lon: rows.map(r => r[3]), n: rows.map(r => r[4] === null ? null : r[4] / 2), members: rows.map(r => (r[5] ?? 10) / 2) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, cities, look, hide, isLast });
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

test("dots move with their region, and say which one it is", async () => {
  const { page } = await browser.open("/try");
  await show(page); const names = ["New York", "Denver", "Miami"], together = await Promise.all(names.map(n => dot(page, n)));
  assert.equal(await show(page, [{ ...DOTS, regions: true }]), "");
  const labels = await view(page, "Visits").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!));
  for (const words of ["New York, Northeast: 900", "Denver, West: 225", "Miami, South: 400", "Anchorage, West: 36"]) assert.ok(labels.includes(words), labels.join("; "));
  const [york, denver, miami] = await Promise.all(["New York, Northeast", "Denver, West", "Miami, South"].map(n => dot(page, n)));
  assert.ok(york!.cx - denver!.cx > together[0]!.cx - together[1]!.cx - 1 && miami!.cy > york!.cy);
  await place(page, "Miami, South").focus(); assert.match(await view(page, "Visits").locator(":scope > .tip").innerText(), /Miami\s+Visits\s+400\s+Region\s+South/);
  await view(page, "Visits").getByRole("button", { name: /^Table/ }).click();
  const rows = await view(page, "Visits").locator("table").last().locator("tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent).join()));
  assert.equal(rows[0], "City,Region,Visits"); assert.ok(["Miami,South,400", "Toronto,,77"].every(row => rows.includes(row)), rows.join("; "));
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

test("choosing a dot's name works like choosing the dot", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  const box = (await place(page, "Denver").locator("text").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await view(page, "Visits").locator('.place[aria-label^="Denver:"][aria-pressed=true]').waitFor();
  assert.match(await view(page, "Visits").locator(":scope > .tip").innerText(), /Denver/);
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".place").length === 1); // Only the chosen one is left.
  assert.equal(await view(page, "Visits").locator(".frame").count(), 0, "it zooms in to Colorado, so the small maps are gone");
  await page.evaluate(() => window.board.clear()); await place(page, "Miami").waitFor();
  // A tooltip never covers the name of its dot.
  for (const name of ["Anchorage", "Miami", "Seattle"]) {
    await place(page, name).locator("circle").hover(); await view(page, "Visits").locator(":scope > .tip", { hasText: name }).waitFor();
    const [tip, text] = await Promise.all([view(page, "Visits").locator(":scope > .tip").boundingBox(), place(page, name).locator("text").boundingBox()]);
    assert.ok(tip!.x >= text!.x + text!.width || tip!.x + tip!.width <= text!.x || tip!.y >= text!.y + text!.height || tip!.y + tip!.height <= text!.y, name);
  }
  await page.close();
});

test("a dot's second number says why it isn't there, and Info says how it's made", async () => {
  const { page } = await browser.open("/try"), cells = (name: string) => view(page, "Visits").locator("tbody tr", { hasText: name }).locator("th, td").allInnerTexts();
  // Reno's visits are missing, and Miami's share would divide by zero.
  await show(page, [{ ...DOTS, value: "members", shade: "share" }], { cities: [["Denver", 39.74, -104.99, 200, 40], ["Miami", 25.76, -80.19, 0, 30], ["Reno", 39.53, -119.81, null, 30]] });
  assert.equal(await place(page, "Miami").getAttribute("aria-label"), "Miami: 30, Share: Can't divide by 0");
  await place(page, "Miami").focus(); assert.match(await view(page, "Visits").locator(":scope > .tip").innerText(), /Share\s*Can't divide by 0/);
  assert.match(await view(page, "Visits").innerText(), /Some numbers are missing\./);
  await view(page, "Visits").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual(await cells("Miami"), ["Miami", "30", "Can't divide by 0"]); assert.deepEqual(await cells("Denver"), ["Denver", "40", "20%"]);
  await view(page, "Visits").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Visits").innerText(), /Members, added up from the rows that match\. Share is members divided by Visits\. Each is added up first\./);
  await page.close();
});

test("a second number shades the dots while the first sizes them", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [{ ...DOTS, shade: "share" }]), "");
  const [york, denver] = await Promise.all([dot(page, "New York"), dot(page, "Denver")]), fill = (name: string) => place(page, name).locator("circle").evaluate(c => getComputedStyle(c).fill);
  assert.ok(Math.abs(york.r / denver.r - 2) < 0.01, "the size is still the first number"); assert.notEqual(await fill("New York"), await fill("Newark"));
  assert.equal(await place(page, "Newark").getAttribute("aria-label"), "Newark: 100, Share: 90%");
  const text = await view(page, "Visits").innerText(); assert.match(text, /Visits:\s*500\s+100\s+Share:\s*0%[\s\S]*90%/);
  assert.match((await view(page, "Visits").locator("[data-summary]").textContent())!, /^Highest: New York, at 900\. Lowest: Anchorage, at 36\. Share\. Highest: Newark, at 90%\./);
  await place(page, "Newark").focus(); assert.match(await view(page, "Visits").locator(":scope > .tip").innerText(), /Newark[\s\S]*100[\s\S]*Share\s*90%/);
  await view(page, "Visits").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual(await view(page, "Visits").locator("tbody tr", { hasText: "Newark" }).locator("th, td").allInnerTexts(), ["Newark", "100", "90%"]);
  assert.deepEqual([await axe(page), await failed(page), complaints], [[], [], []]);
  // A dot below zero, one with no share, and one that's hidden all look different.
  await show(page, [{ ...DOTS, shade: "share" }], { cities: [["Boise", 43.62, -116.2, -50, 20], ["Denver", 39.74, -104.99, 200, 40], ["Miami", 25.76, -80.19, 0, 30], ["Reno", 39.53, -119.81, null, 30]] });
  assert.match(await view(page, "Visits").innerText(), /Below zero[\s\S]*No share[\s\S]*No data/);
  assert.equal(await place(page, "Boise").locator("circle").evaluate(c => getComputedStyle(c).fillOpacity), "1", "its shade is the one in the key");
  assert.match(await show(page, [{ ...DOTS, value: "share", shade: "n" }]), /it's a rate/); assert.match(await show(page, [{ ...DOTS, shade: "n" }]), /Use two different numbers/); assert.match(await show(page, [{ ...DOTS, shade: "nope" }]), /nope/);
  assert.match(await show(page, [{ ...DOTS, across: "month" }]), /color by category is for filled places/); assert.equal(await show(page, [{ ...DOTS, shade: "share", scale: { from: 0, to: 1 } }]), "");
  await page.close();
});

test("a shade of zero, a size below zero and a missing number each look and read as they should", async () => {
  const { page } = await browser.open("/try"), cities: City[] = [["Boise", 43.62, -116.2, -50, 20], ["Denver", 39.74, -104.99, 200, 40], ["Miami", 25.76, -80.19, 0, 30], ["Reno", 39.53, -119.81, 100, 0], ["Seattle", 47.61, -122.33, null, 30]];
  const look = (name: string) => place(page, name).locator("circle").evaluate(c => { const { fill, fillOpacity, strokeDasharray } = getComputedStyle(c); return { fill, fillOpacity, isDashed: strokeDasharray !== "none" }; }), white = "rgb(255, 255, 255)";
  await show(page, [{ ...DOTS, shade: "share" }], { cities });
  assert.equal((await look("Reno")).fill, white, "with shades on both sides of zero, zero has none, and it isn't black");
  const boise = await look("Boise"); assert.notEqual(boise.fill, white); assert.deepEqual([boise.fillOpacity, boise.isDashed], ["1", true], "its shade is the one in the key");
  const icon = view(page, "Visits").locator(".marks li", { hasText: "Below zero" }).locator("circle"); assert.notEqual(await icon.evaluate(c => getComputedStyle(c).strokeDasharray), "none", "the key looks like the dot");
  await view(page, "Visits").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual(await view(page, "Visits").locator("tbody tr", { hasText: "Miami" }).locator("th, td").allInnerTexts(), ["Miami", "0", "Can't divide by 0"]);
  // Only the shade is missing in one, and only the size in another.
  await show(page, [{ ...DOTS, value: "members", shade: "n" }], { cities: [["Denver", 39.74, -104.99, 200, 40], ["Seattle", 47.61, -122.33, null, 30]] });
  assert.match(await view(page, "Visits").innerText(), /No visits[\s\S]*Some numbers are missing\./);
  await view(page, "Visits").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Visits").innerText(), /Members, added up from the rows that match\. Visits, added up[\s\S]*Some are missing/);
  await show(page, [{ ...DOTS, shade: "members" }], { cities, isLast: true }); await view(page, "Visits").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Visits").innerText(), /Things counted at a moment use only the latest date/);
  assert.equal((await look("Seattle")).fill, white, "the key says that no data is white");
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

test("the key only has sizes its numbers can say", async () => {
  const { page } = await browser.open("/try");
  const sizes = async (...numbers: number[]) => { await show(page, [DOTS], { cities: numbers.map((n, i): City => [`City ${i}`, 40, -100 + i * 5, n]) }); return view(page, "Visits").locator(".marks li").evaluateAll(all => all.map(li => [li.textContent, Number(li.querySelector("circle")!.getAttribute("r"))])); };
  assert.deepEqual(await sizes(1, 1), [["1", 24]], "there's nothing smaller than 1 to show");
  const [two, one] = await sizes(2, 1); assert.deepEqual([two, one![0]], [["2", 24], "1"]);
  assert.equal(one![1], (await dot(page, "City 1")).r, "1 in the key is as large as 1 on the map");
  await page.close();
});

test("a large dot at the edge of the map, or off its coast, is all in the picture", async () => {
  const cities: City[] = [["Eastport", 44.91, -66.99, 900], ["Key West", 24.56, -81.78, 900], ["Neah Bay", 48.37, -124.6, 900]], island: City[] = [["San Juan", 18.4, -66.06, 5], ["Off the coast", 18.55, -66.4, 9]];
  for (const viewport of [{ width: 1200, height: 900 }, { width: 360, height: 800 }]) for (const all of [cities, island]) {
    const { page } = await browser.open("/try", { viewport });
    assert.equal(await show(page, [{ ...DOTS, width: "full" }], { cities: all }), "");
    const past = await view(page, "Visits").locator(".map > svg").evaluate(map => { const edge = map.getBoundingClientRect(); return [...map.querySelectorAll("circle")].filter(c => { const b = c.getBoundingClientRect(); return b.left < edge.left || b.right > edge.right || b.top < edge.top || b.bottom > edge.bottom; }).map(c => c.parentElement!.getAttribute("aria-label")); });
    assert.deepEqual(past, [], `${viewport.width} pixels wide`);
    await page.close();
  }
});

test("names on the large map stay out of the small ones", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 390, height: 900 } });
  await show(page, [DOTS], { cities: [["San Juan", 18.4, -66.06, 9], ["San Diego", 32.72, -117.16, 700], ["El Paso", 31.76, -106.49, 300], ["Tucson", 32.2, -110.9, 900], ["Key West", 24.555, -81.78, 100], ["Miami", 25.76, -80.19, 2000], ["New Orleans", 29.95, -90.07, 800], ["Anchorage", 61.2, -149.9, 9], ["Hagatna", 13.47, 144.75, 5], ["Honolulu", 21.31, -157.86, 5], ["Los Angeles", 34.05, -118.24, 3000], ["Brownsville", 25.9, -97.5, 1200], ["Corpus Christi", 27.8, -97.4, 700], ["Houston", 29.76, -95.4, 1500], ["Laredo", 27.5, -99.5, 600]] });
  const inside = await view(page, "Visits").locator(".map").evaluate(map => {
    const frames = [...map.querySelectorAll(".frame")].map(f => f.getBoundingClientRect());
    return [...map.querySelectorAll(".place text")].filter(t => t.textContent && !["Anchorage", "Hagatna", "Honolulu", "San Juan"].includes(t.textContent)).filter(t => { const b = t.getBoundingClientRect(), y = (b.top + b.bottom) / 2; return frames.some(f => b.left < f.right && b.right > f.left && y > f.top && y < f.bottom); }).map(t => t.textContent);
  });
  assert.deepEqual(inside, []);
  await page.close();
});

test("a dot on the far side of the globe is listed, and not drawn at the edge", async () => {
  const { page } = await browser.open("/try"), box = (left: number, bottom: number, right: number, top: number) => [[[left, bottom], [right, bottom], [right, top], [left, top], [left, bottom]]];
  const places = placesFrom({ name: "name", source: "Test", what: "country", data: { features: [{ properties: { name: "France" }, geometry: { type: "MultiPolygon", coordinates: [box(-4, 43, 8, 51), box(-150, -18, -149, -17), box(55, -22, 56, -20)] } }] } });
  assert.equal(await show(page, [{ ...DOTS, places }], { cities: [["Paris", 48.8, 2.3, 5], ["Papeete", -17.5, -149.5, 9]] }), "");
  assert.deepEqual(await view(page, "Visits").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label"))), ["Paris: 5"]);
  assert.match(await view(page, "Visits").innerText(), /Not on the map: Papeete: 9\./);
  assert.match(await show(page, [{ ...DOTS, places }], { cities: [["Papeete", -17.5, -149.5, 9]] }), /can't show any of its dots/);
  await page.close();
});

test("a tap near a dot keeps its tooltip when another dot had focus", async () => {
  const { page } = await browser.open("/try", { hasTouch: true, viewport: { width: 390, height: 800 } });
  await show(page);
  await place(page, "Denver").focus();
  const box = (await place(page, "Miami").locator("circle").boundingBox())!;
  await page.touchscreen.tap(box.x - 10, box.y + box.height / 2); await page.waitForTimeout(400);
  assert.equal(await place(page, "Miami").getAttribute("aria-pressed"), "true"); assert.equal(await now(page), "Miami");
  assert.match(await page.locator("#charts .tip:not([hidden])").innerText({ timeout: 2000 }), /Miami\s+Visits\s+400/);
  await page.close();
});
