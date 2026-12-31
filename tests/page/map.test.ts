// Maps: their places, their shades, what they say, and how a keyboard moves through them.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { usStates } from "../../src/places/us-states.ts";
import { axe, failed, SCREENS, start, TAB, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const MAP = { kind: "map", title: "Grants", value: "n", by: "state" }, SOME = { Maryland: 10, "District of Columbia": 20, Virginia: 30, Delaware: 40, "North Carolina": 70, Alaska: 50, Hawaii: 60 };
type Options = { cells?: Record<string, number | null>; hide?: number; look?: object; own?: object };
/** A number for each state. Gives back why, when the views are refused. */
const show = (page: Page, views: object[], { cells = SOME, hide, look, own }: Options = {}) => page.evaluate(async ({ views, cells, hide, look, own }) => {
  const { table, dashboard, placesFrom, usStates } = window.scrutable, names = Object.keys(cells), many = names.length;
  try {
    const places = own ? placesFrom({ data: own, name: "name", source: "City of Test", what: "district" }) : usStates;
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", views: views.map(v => "kind" in v && v.kind === "map" ? { places, ...v } : v) as DashboardSpec["views"], filters: ["state"], look: { motion: "reduced", ...look }, table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "n" } }),
      columns: { month: { type: "date", label: "Month" }, state: { type: "category", label: "State" }, n: { type: "number", label: "Grants", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: Array(many).fill("2026-12"), state: names, n: Object.values(cells) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, cells, hide, look, own });
const place = (page: Page, name: string, title = "Grants") => view(page, title).locator(`.place[aria-label^="${name}"]`);
const now = (page: Page) => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.getAttribute("aria-label")?.split(/[,:]/)[0]);
const shade = (page: Page, name: string) => place(page, name).locator("path").first().getAttribute("data-shade");

test("every place has a stronger shade for more, a name, and its number", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [MAP]), "");
  assert.deepEqual(await view(page, "Grants").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!.replace(/, [A-Z]{2}:/, ":"))), ["Alaska: 50", "Delaware: 40", "District of Columbia: 20", "Hawaii: 60", "Maryland: 10", "North Carolina: 70", "Virginia: 30"]);
  const all = await Promise.all(Object.keys(SOME).sort((a, b) => SOME[a as keyof typeof SOME] - SOME[b as keyof typeof SOME]).map(name => shade(page, name))), steps = all.map(s => Number(s!.split("-").at(-1)));
  assert.deepEqual(steps, steps.toSorted((a, b) => a - b)); assert.deepEqual([steps[0], steps.at(-1)], [1, 7]);
  const text = await view(page, "Grants").innerText();
  assert.match(text, /Not to scale: Alaska and Hawaii\./); assert.match(text, /No data/, "the states without a number are there too");
  assert.equal(await view(page, "Grants").locator("[data-summary]").textContent(), "Highest: North Carolina, at 70. Lowest: Maryland, at 10. Not to scale: Alaska and Hawaii.");
  await view(page, "Grants").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Grants").innerText(), /US Census Bureau, 2025/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("choosing a place filters the other charts, and zooms the map in to it", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP, { kind: "number", title: "All", value: "n" }]);
  const card = view(page, "Grants"), wide = async (name: string) => place(page, name).locator("path").evaluate(p => (p as SVGPathElement).getBBox().width), high = async () => (await card.locator(".map > svg").boundingBox())!.height, before = [await wide("Delaware"), await high(), await place(page, "Maryland").locator("path").getAttribute("d")];
  await place(page, "Delaware").click();
  assert.match(await view(page, "All").innerText(), /\b40\b/);
  assert.equal(await place(page, "Delaware").getAttribute("aria-pressed"), "true");
  assert.ok(await wide("Delaware") > 3 * Number(before[0])); assert.equal(await high(), before[1], "the card stays the same size");
  assert.match((await place(page, "Maryland").getAttribute("aria-label"))!, /Filtered out/, "its neighbors are still there to choose");
  assert.equal(await place(page, "Alaska").count(), 0); assert.doesNotMatch(await card.innerText(), /Not to scale/);
  // A second one brings back only the room it needs, and a small map when it's far away.
  await page.evaluate(() => window.board.filter("state", ["Delaware", "Alaska"]));
  assert.match(await card.innerText(), /Not to scale: Alaska\./); assert.equal(await high(), before[1]);
  await page.evaluate(() => window.board.filter("state", ["Delaware"]));
  assert.equal(await now(page), "Delaware"); await page.keyboard.press("Enter");
  assert.deepEqual([await wide("Delaware"), await high(), await place(page, "Maryland").locator("path").getAttribute("d")], before, "everything is back where it was");
  assert.equal(await card.locator(".place").count(), 7);
  assert.match(await view(page, "All").innerText(), /\b280\b/);
  await page.close();
});

test("one place is in the Tab order, and keys reach every other one", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP]);
  assert.equal(await view(page, "Grants").locator(".place[tabindex='0']").count(), 1);
  await view(page, "Grants").locator(".place[tabindex='0']").focus();
  const seen = new Set<string>();
  for (let i = 0; i < 7; i++) { seen.add((await now(page))!); await page.keyboard.press("PageDown"); }
  assert.equal(seen.size, 7); assert.equal(await now(page), "Alaska", "it goes around");
  await page.keyboard.press("End"); assert.equal(await now(page), "Virginia");
  await page.keyboard.press("ArrowDown"); assert.equal(await now(page), "North Carolina");
  await page.keyboard.press("ArrowUp"); assert.notEqual(await now(page), "North Carolina");
  await page.keyboard.type("dis"); assert.equal(await now(page), "District of Columbia");
  await page.waitForTimeout(850);
  await page.keyboard.press("d"); assert.equal(await now(page), "Delaware"); await page.keyboard.press("d"); assert.equal(await now(page), "District of Columbia");
  await page.keyboard.press(TAB); assert.notEqual(await now(page), "Hawaii");
  // Its outline is over its neighbors.
  await page.keyboard.press("Shift+Tab"); assert.equal(await now(page), "District of Columbia");
  assert.equal(await view(page, "Grants").locator(".focus").getAttribute("d"), await place(page, "District of Columbia").locator("path").getAttribute("d"));
  await page.close();
});

test("pointing at a place says its number, and so does focus", async () => {
  const { page } = await browser.open("/try"), tip = page.locator("#charts .tip:not([hidden])"), text = async () => (await tip.innerText()).replace(/\s+/g, " ");
  await show(page, [MAP]);
  await place(page, "North Carolina").locator("path").hover();
  assert.equal(await text(), "North Carolina Grants 70");
  await page.mouse.move(0, 0);
  await place(page, "Alaska").focus();
  assert.equal(await text(), "Alaska Grants 50");
  await page.close();
});

test("missing, hidden and unknown places say so", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP], { cells: { Maryland: null, Virginia: 30, Delaware: 40, Overseas: 5 } });
  assert.equal(await place(page, "Maryland").getAttribute("aria-label"), "Maryland, MD: No data");
  assert.match(await view(page, "Grants").innerText(), /Not on the map: Overseas: 5\./);
  await show(page, [MAP], { hide: 5, cells: { Maryland: 3, Virginia: 30, Delaware: 40, "North Carolina": 50 } });
  assert.match((await place(page, "Maryland").getAttribute("aria-label"))!, /: Hidden$/);
  assert.equal(await shade(page, "Maryland"), "");
  const fill = (name: string) => place(page, name).locator("path").first().evaluate(e => getComputedStyle(e).fill), keyed = view(page, "Grants").locator(".marks li", { hasText: "Hidden" }).locator(".gone");
  assert.equal(await fill("Maryland"), await keyed.evaluate(e => getComputedStyle(e).fill), "it looks the way the key says");
  await page.close();
});

test("your own shapes work, and anything it can't draw is refused with a reason", async () => {
  const { page } = await browser.open("/try"), square = (name: string, x: number) => ({ type: "Feature", properties: { name }, geometry: { type: "Polygon", coordinates: [[[x, 10], [x + 1, 10], [x + 1, 11], [x, 11], [x, 10]]] } });
  const own = { type: "FeatureCollection", features: [square("Harbor", 0), square("Hill", 1)] };
  assert.equal(await show(page, [MAP], { own, cells: { Harbor: 1, Hill: 2 } }), "");
  assert.deepEqual(await view(page, "Grants").locator(".place text").allTextContents(), ["Harbor", "Hill"]);
  assert.match(await show(page, [MAP], { cells: { Mordor: 1, Gondor: 2 } }), /can't find any names from "state" on its map, such as Gondor, Mordor\./);
  assert.match(await show(page, [MAP], { cells: { NC: 1, "North Carolina": 2 } }), /"NC" and "North Carolina" in "state", which are the same state/);
  assert.match(await show(page, [{ ...MAP, places: undefined }]), /needs places, the shapes to fill/);
  assert.match(await show(page, [{ ...MAP, apart: ["Narnia"] }]), /puts places apart that aren't on its map: Narnia/);
  assert.match(await show(page, [{ kind: "bars", title: "Bars", value: "n", by: "state", places: {} }]), /places/);
  await page.close();
});

test("places too far apart are refused before the dashboard that's there goes away", async () => {
  const { page } = await browser.open("/try"), square = (name: string, x: number) => ({ type: "Feature", properties: { name }, geometry: { type: "Polygon", coordinates: [[[x, 0], [x + 10, 0], [x + 10, 10], [x, 10], [x, 0]]] } });
  const own = { type: "FeatureCollection", features: [square("Here", 0), square("There", 170)] }, cells = { Here: 1, There: 2 };
  assert.equal(await show(page, [MAP]), "");
  assert.match(await show(page, [MAP], { own, cells }), /more of the globe than one side can show/);
  assert.equal(await view(page, "Grants").locator(".place").count(), 7);
  assert.equal(await show(page, [{ ...MAP, apart: ["There"] }], { own, cells }), "");
  assert.equal(await view(page, "Grants").locator(".frame").count(), 1);
  await page.close();
});

test("the checker doesn't mind how small a place is, and labels are the codes", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...MAP, apart: ["Alaska"] }], { cells: { ...SOME, California: 1, Maine: 2, Washington: 3, Florida: 4 } });
  await place(page, "District of Columbia").focus();
  assert.deepEqual(await page.evaluate(() => window.board!.check().filter(r => r.rule === "Target size").map(r => r.result)), ["passed"]);
  assert.ok((await view(page, "Grants").locator(".place text").allTextContents()).includes("NC"));
  await page.close();
});

test("regions can be pulled apart, and each place says which one it's in", async () => {
  const { page, complaints } = await browser.open("/try"), left = async (name: string) => (await view(page, "Grants").locator(`.place[aria-label^="${name}"] path`).first().boundingBox())!.x, all = { cells: { ...SOME, California: 1, Maine: 2, Washington: 3, Florida: 4 } };
  await show(page, [MAP], all); const before = await left("Maine") - await left("California");
  assert.equal(await show(page, [{ ...MAP, regions: true }], all), "");
  assert.match((await view(page, "Grants").locator('.place[aria-label^="Maine"]').getAttribute("aria-label"))!, /^Maine(, ME)?, Northeast: 2$/);
  assert.ok(Math.abs(await left("Maine") - await left("California") - before) < before * 0.1, "the whole map still fits");
  await view(page, "Grants").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Grants").innerText(), /Its regions are pulled apart: Northeast, Midwest, South and West\. Each one keeps its shape/);
  assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  for (const [regions, why] of [[["Maine"], /regions that aren't names with a list/], [{}, /regions that aren't names with a list/], [{ "": ["Maine"] }, /regions that aren't names with a list/], [{ North: ["Narnia"] }, /places that aren't on its map: Narnia/], [{ North: ["Maine"], East: ["ME"] }, /ME more than once/]] as const) assert.match(await show(page, [{ ...MAP, regions }]), why);
  // Places from a file can have regions of their own that don't fit them.
  assert.match(await show(page, [{ ...MAP, regions: true, places: { ...usStates, regions: { North: ["Narnia"] } } }]), /places that aren't on its map: Narnia/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the tooltip, the table and the file say each place's region too, on every kind of map", async () => {
  const { page } = await browser.open("/try"), rows = (title: string) => view(page, title).locator("table").last().locator("tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].slice(0, 3).map(c => c.textContent)));
  await show(page, [{ ...MAP, regions: { Bay: ["MD", "VA"] } }]);
  await place(page, "Virginia").hover(); assert.match(await view(page, "Grants").locator(":scope > .tip").innerText(), /Virginia\s+Grants\s+30\s+Region\s+Bay/);
  await view(page, "Grants").getByRole("button", { name: /^Table/ }).click();
  const all = await rows("Grants"); assert.deepEqual(all[0], ["State", "Region", "Grants"]);
  for (const row of [["Virginia", "Bay", "30"], ["Alaska", "", "50"]]) assert.ok(all.some(r => r.join() === row.join()), JSON.stringify(all));
  await view(page, "Grants").getByRole("button", { name: /^(Menu|More)/ }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), view(page, "Grants").getByRole("button", { name: /Download.*CSV/ }).click()]);
  assert.match(await readFile((await csv.path())!, "utf8"), /State,Region,Grants[\s\S]*Virginia,Bay,30/);
  await byKind(page, [{ ...LED, regions: true }]);
  await place(page, "Texas", "Most").hover(); assert.match(await view(page, "Most").locator(":scope > .tip").innerText(), /Region\s+South/);
  await view(page, "Most").getByRole("button", { name: /^Table/ }).click();
  const led = await rows("Most"); assert.deepEqual(led[0], ["State", "Region", "Largest"]); assert.ok(led.some(r => r.join() === "Texas,South,Oak"), JSON.stringify(led));
  await byKind(page); await view(page, "Most").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual((await rows("Most"))[0]!.slice(0, 2), ["State", "Largest"], "a map in one piece has no column for it");
  await page.close();
});

test("regions from a file are checked, and their names are only words", async () => {
  const { page, complaints } = await browser.open("/try"), asked: string[] = [], bad = '<img src=x onerror="document.title=1">', from = async (regions: object, hide?: number) => show(page, [{ ...MAP, regions: true, places: { ...usStates, regions } }], { ...(hide && { hide }), cells: { Maine: 3, Texas: 50, Ohio: 60 } });
  page.on("request", r => asked.push(r.url()));
  assert.match(await from({ North: ["Narnia"] }), /regions with places that aren't on its map: Narnia/);
  assert.match(await from({ North: ["Maine"], East: ["ME"] }), /regions with ME more than once/);
  assert.match(await from({}), /needs places/);
  assert.equal(await from({ [bad]: ["Maine"], ["\u0001" + "long ".repeat(2000)]: ["Texas"], constructor: ["Ohio"] }, 5), "");
  const labels = await view(page, "Grants").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!));
  // A region never says how many a hidden place has.
  assert.ok(labels.some(l => l.startsWith("Maine") && l.includes(bad) && /: Hidden/i.test(l)) && !labels.some(l => /: 3\b/.test(l)), labels.map(l => l.slice(0, 90)).join("; "));
  await view(page, "Grants").getByRole("button", { name: /^Info/ }).click();
  assert.ok((await view(page, "Grants").innerText()).includes(`pulled apart: ${bad}, `));
  assert.deepEqual([await view(page, "Grants").locator("img").count(), asked, complaints], [0, [], []]);
  await page.close();
});

test("a view chooses its small maps, and Info says how to read the shades", async () => {
  const { page } = await browser.open("/try"), frames = view(page, "Grants").locator(".frame");
  await show(page, [MAP]); assert.equal(await frames.count(), 2);
  await show(page, [{ ...MAP, apart: [] }]); assert.equal(await frames.count(), 0);
  await show(page, [MAP], { cells: { Maryland: 1, Virginia: 10, Delaware: 100, "North Carolina": 100000, Georgia: 1000000 } });
  await view(page, "Grants").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Grants").innerText(), /A stronger shade is a larger number\. Each shade covers numbers that are several times the ones before/);
  await page.close();
});

test("zero has a fill of its own, and a place inside another shows", async () => {
  const { page } = await browser.open("/try"), ring = (x: number, w: number) => [[x, x], [x + w, x], [x + w, x + w], [x, x + w], [x, x]];
  await show(page, [MAP], { cells: { Virginia: -7, Texas: 7, Ohio: 0 } });
  assert.notEqual(await place(page, "Ohio").locator("path").evaluate(p => getComputedStyle(p).fill), "rgb(0, 0, 0)");
  // Both rings go the same way around, which GeoJSON files often do.
  const own = { type: "FeatureCollection", features: [["Zone", [ring(0, 4), ring(1, 2)]], ["Core", [ring(1, 2)]]].map(([name, coordinates]) => ({ type: "Feature", properties: { name }, geometry: { type: "Polygon", coordinates } })) };
  await show(page, [MAP], { own, cells: { Zone: 1, Core: 9 } });
  await place(page, "Core").locator("path").click();
  assert.equal(await place(page, "Core").getAttribute("aria-pressed"), "true");
  await page.close();
});

test("a tap filters by a place, and says its number", async () => {
  const { page } = await browser.open("/try", { hasTouch: true, viewport: { width: 390, height: 800 } });
  await show(page, [MAP], { cells: { Texas: 6, Ohio: 9, Maine: 1 } });
  for (const [name, n] of [["Texas", 6], ["Ohio", 9]] as const) {
    await place(page, name).locator("path").tap(); await page.waitForTimeout(400);
    assert.equal(await place(page, name).getAttribute("aria-pressed"), "true");
    assert.match(await page.locator("#charts .tip:not([hidden])").innerText(), new RegExp(`${name}\\s+Grants\\s+${n}`));
    await page.evaluate(() => window.board.clear()); // It zoomed in, and the next one is far away.
  }
  await page.close();
});

test("with patterns on, a stronger shade has more dots, and numbers below zero have rings", async () => {
  const { page, complaints } = await browser.open("/try"), cells = { Texas: 70, Ohio: 10, Maine: -70, Utah: 0, Iowa: 40 };
  await show(page, [MAP], { cells });
  const dots = (name: string) => place(page, name).locator(".texture"), color = async () => (await page.evaluate(() => window.board.check())).find(r => r.rule === "More than color")!.result;
  assert.equal(await dots("Texas").count(), 0); assert.equal(await color(), "unknown");
  await page.evaluate(() => window.board.look({ textures: true }));
  for (const name of ["Texas", "Ohio", "Maine", "Iowa"]) assert.equal(await dots(name).getAttribute("data-texture"), await shade(page, name));
  assert.equal(await dots("Utah").count(), 0, "zero has a look of its own");
  const wide = async (name: string) => Number(await page.locator(`#charts .patterns #texture-${await shade(page, name)}`).getAttribute("width"));
  assert.ok(await wide("Texas") < await wide("Iowa") && await wide("Iowa") < await wide("Ohio"));
  assert.equal(await view(page, "Grants").locator(".ramp .texture").count(), 14);
  assert.deepEqual([await color(), await failed(page), complaints], ["passed", [], []]);
  await page.close();
});

test("clicking empty land doesn't give the whole map focus", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP]);
  await place(page, "Virginia").focus();
  const map = (await view(page, "Grants").locator(".map > svg").boundingBox())!;
  await page.mouse.click(map.x + 4, map.y + 4);
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.className), "board");
  await page.close();
});

const LED = { kind: "map", title: "Most", value: "n", by: "state", across: "kind" }, ROWS: Row[] = [["Texas", "Oak", 9], ["Texas", "Pine", 5], ["Ohio", "Pine", 7], ["Ohio", "Oak", 2], ["Utah", "Oak", 4], ["Utah", "Pine", 4], ["Alaska", "Elm", 8], ["Maine", "Oak", null], ["Iowa", "Pine", 6]];
type Row = [state: string, kind: string, n: number | null, month?: string];
const byKind = (page: Page, views: object[] = [LED], { rows = ROWS, look, hide, isGroups = false }: { rows?: Row[]; look?: object; hide?: number; isGroups?: boolean } = {}) => page.evaluate(async ({ views, rows, look, hide, isGroups }) => {
  const { table, dashboard, usStates } = window.scrutable;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", filters: ["state", "kind"], look: { motion: "reduced", ...look }, views: views.map(v => "kind" in v && v.kind === "map" ? { places: usStates, ...v } : v) as DashboardSpec["views"], table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "n" } }),
      columns: { month: { type: "date", label: "Month" }, state: { type: "category", label: "State" }, kind: { type: isGroups ? "groups" : "category", label: "Kind" }, n: { type: "number", label: "Trees", format: ",.0f", across: "sum", overTime: "sum" } }, rates: { r: { label: "Rate", format: ".0%", divide: ["n", "n"] } } }, { month: rows.map(r => r[3] ?? "2026-12"), state: rows.map(r => r[0]), kind: rows.map(r => isGroups ? [r[1]] : r[1]), n: rows.map(r => r[2]) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, rows, look, hide, isGroups });
const look = (page: Page, name: string) => place(page, name, "Most").evaluate(p => { const [shape, texture] = p.querySelectorAll("path"); return `${getComputedStyle(shape!).fill} ${texture?.dataset.texture ?? shape!.getAttribute("class")}`; });

test("a map colored by category can pull its regions apart, and keeps its colors and patterns", async () => {
  const { page, complaints } = await browser.open("/try"), looks = () => view(page, "Most").locator(".place").evaluateAll(all => all.map(p => { const [shape, texture] = p.querySelectorAll("path"); return [getComputedStyle(shape!).fill, texture?.dataset.texture]; }));
  await byKind(page); const before = await looks();
  assert.equal(await byKind(page, [{ ...LED, regions: { Middle: ["TX", "IA", "OH"], Edge: ["UT", "ME"] } }]), "");
  assert.deepEqual(await looks(), before);
  assert.deepEqual((await view(page, "Most").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")))), ["Alaska, AK: Elm, 8", "Iowa, IA, Middle: Pine, 6", "Maine, ME, Edge: No data", "Ohio, OH, Middle: Pine, 7", "Texas, TX, Middle: Oak, 9", "Utah, UT, Edge: Tied"]);
  await page.evaluate(() => window.board!.filter("kind", ["Pine"]));
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("a place has the color and pattern of its largest category, and says which it is", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await byKind(page, [LED, { kind: "bars", title: "Kinds", value: "n", by: "kind" }]), "");
  assert.deepEqual((await view(page, "Most").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")))), ["Alaska, AK: Elm, 8", "Iowa, IA: Pine, 6", "Maine: No data", "Ohio, OH: Pine, 7", "Texas, TX: Oak, 9", "Utah, UT: Tied"]);
  const [ohio, iowa, texas, utah, maine] = await Promise.all(["Ohio", "Iowa", "Texas", "Utah", "Maine"].map(name => look(page, name)));
  assert.equal(ohio, iowa); assert.notEqual(ohio!.split(" ").at(-1), texas!.split(" ").at(-1), "the pattern differs, and not only the color"); assert.match(utah!, /tied$/); assert.match(maine!, /empty$/);
  // The bars use the same color for the same name.
  assert.ok(ohio!.startsWith(await view(page, "Kinds").locator(".bar", { hasText: "Pine" }).locator(".fill").evaluate(f => getComputedStyle(f).backgroundColor)));
  const text = await view(page, "Most").innerText(); assert.match(text, /Elm\s+Oak\s+Pine\s+No data\s+Tied/);
  assert.equal(await view(page, "Most").locator("[data-summary]").textContent().then(s => s!.startsWith("Largest in the most places: Pine, in 2 of 6. Then Elm, in 1; Oak, in 1. Tied in 1.")), true);
  await place(page, "Texas", "Most").hover();
  assert.match(await view(page, "Most").locator(":scope > .tip").innerText(), /Texas[\s\S]*Oak\s*9[\s\S]*Pine\s*5[\s\S]*Oak's share\s*64%/);
  await view(page, "Most").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual(await view(page, "Most").locator("tbody tr", { hasText: "Texas" }).locator("th, td").allInnerTexts(), ["Texas", "Oak", "64%", "No data", "9", "5"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a number with some of it missing says so beside every category, as in a heat table", async () => {
  const { page } = await browser.open("/try");
  await byKind(page, [LED], { rows: [...ROWS, ["Texas", "Oak", null]] });
  await place(page, "Texas", "Most").hover();
  assert.match(await view(page, "Most").locator(":scope > .tip").innerText(), /Oak\s*9 \(some missing\)[\s\S]*Pine\s*5(?! \()/);
  await view(page, "Most").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual(await view(page, "Most").locator("tbody tr", { hasText: "Texas" }).locator("th, td").allInnerTexts(), ["Texas", "Oak", "64%", "No data", "9 (some missing)", "5"]);
  await page.close();
});

test("names that look like markup, CSS, addresses or formulas are only text", async () => {
  const { page, complaints } = await browser.open("/try"), asked: string[] = [];
  page.on("request", r => { if (!/^(blob|data):/.test(r.url())) asked.push(r.url()); });
  const names = [`"><img src=x onerror="window.hit=1">`, "red;background:url(//example.com/a)", `=HYPERLINK("https://example.com","b")`, "__proto__", "constructor"], states = ["Texas", "Ohio", "Utah", "Iowa", "Idaho"];
  const rows = states.flatMap((state, i) => names.map((name, j): Row => [state, name, i === j ? 9 : 1]));
  assert.equal(await byKind(page, [LED, { kind: "bars", title: "Kinds", value: "n", by: "kind" }], { rows, look: { colors: { kind: { [names[1]!]: "#1e6b52", constructor: "#7a3b9a" } } } }), "");
  for (const [i, state] of states.entries()) assert.ok((await place(page, state, "Most").getAttribute("aria-label"))!.endsWith(`: ${names[i]}, 9`), state);
  await place(page, "Texas", "Most").hover(); assert.ok((await view(page, "Most").locator(":scope > .tip").innerText()).includes(names[0]!));
  await page.mouse.move(0, 0);
  for (const name of names) { const button = view(page, "Most").locator(".marks").getByRole("button", { name, exact: true }); await button.press("Enter"); assert.equal(await button.getAttribute("aria-pressed"), "true", name); await button.press("Enter"); await page.waitForFunction(() => !document.querySelector("#charts")!.shadowRoot!.querySelector("[aria-pressed=true]")); }
  await view(page, "Most").getByRole("button", { name: /^Table/ }).click();
  const save = async (name: string) => { await view(page, "Most").getByRole("button", { name: /^Menu/ }).click(); const [file] = await Promise.all([page.waitForEvent("download"), view(page, "Most").getByRole("button", { name }).click()]); return readFile(await file.path(), "utf8"); };
  const svg = await save("Download picture (SVG)"), csv = await save("Download numbers (CSV)");
  assert.match(csv, /'=HYPERLINK/); assert.doesNotMatch(csv, /(^|,)"?=/m);
  // Only text may have them. A tag or an attribute that does would be more than that.
  const tags = svg.replace(/<style[\s\S]*?<\/style>/g, "").match(/<[^>]*>/g)!.map(tag => tag.replace(/ aria-label="[^"]*"/g, "")), wrong = tags.filter(tag => /^<(img|image|script|a)\b|example|onerror/.test(tag));
  assert.deepEqual([wrong, await page.evaluate(() => "hit" in window), await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll("img, script").length), asked, complaints], [[], false, 0, [], []]);
  await page.close();
});

test("a category or a shade of the wrong type is refused in words", async () => {
  const { page } = await browser.open("/try");
  for (const across of ["", null, 0, [], ["kind"], {}, true]) assert.match(await byKind(page, [{ ...LED, across }]), /isn't the name of a column/, JSON.stringify(across));
  for (const across of ["__proto__", "constructor", "n", "\0"]) assert.match(await byKind(page, [{ ...LED, across }]), /isn't a category or groups column/, across);
  const at = { latitude: "n", longitude: "n" };
  for (const shade of ["", null, 0, [], ["r"], {}, true]) assert.match(await byKind(page, [{ ...LED, across: undefined, at, shade }]), /isn't the name of a number/, JSON.stringify(shade));
  await page.close();
});

test("choosing a category in the key filters the other charts, and keeps focus", async () => {
  const { page } = await browser.open("/try");
  await byKind(page, [LED, { kind: "number", title: "All", value: "n" }]);
  const pine = view(page, "Most").locator(".marks").getByRole("button", { name: "Pine" }), was = await look(page, "Ohio");
  await pine.focus(); await page.keyboard.press("Enter");
  await view(page, "All").getByText("22", { exact: true }).first().waitFor();
  assert.equal(await pine.getAttribute("aria-pressed"), "true"); assert.equal(await look(page, "Ohio"), was, "its color stays");
  assert.match(await look(page, "Texas"), / out$/);
  assert.deepEqual(await view(page, "Most").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label"))), ["Alaska, AK: Filtered out", "Iowa, IA: Pine, 6", "Maine: Filtered out", "Ohio, OH: Pine, 7", "Texas, TX: Filtered out", "Utah, UT: Filtered out"]);
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.textContent?.includes("Pine")), true);
  await page.close();
});

test("a tied place's label has enough contrast without the checker's help", async () => {
  const { page } = await browser.open("/try");
  await byKind(page, [LED], { rows: [["Texas", "Oak", 5], ["Texas", "Pine", 5]] });
  const label = view(page, "Most").locator(".place:has(.tied) text"); await label.waitFor();
  assert.equal(await label.evaluate(t => getComputedStyle(t).fill), "rgb(255, 255, 255)");
  await page.close();
});

test("a chosen category stays in the key when it no longer leads anywhere", async () => {
  const { page } = await browser.open("/try");
  await byKind(page, [LED], { rows: [["Alaska", "Elm", 9, "2026-11"], ["Alaska", "Oak", 2, "2026-12"], ["Texas", "Oak", 5, "2026-12"]] });
  const elm = view(page, "Most").locator(".marks").getByRole("button", { name: "Elm" });
  await elm.click(); await page.evaluate(() => window.board.dates("2026-12", "2026-12"));
  await view(page, "Most").locator('.place[aria-label="Alaska, AK: Filtered out"]').waitFor();
  assert.equal(await elm.getAttribute("aria-pressed"), "true"); await elm.click(); await elm.waitFor({ state: "detached" });
  await page.close();
});

test("a map of categories says no to what it can't show", async () => {
  const { page } = await browser.open("/try"), many: Row[] = Array.from({ length: 14 }, (_, i) => ["Texas", `K${i}`, i + 1]);
  assert.match(await byKind(page, [{ ...LED, across: "state" }]), /uses "state" both ways/); assert.match(await byKind(page, [{ ...LED, across: "month" }]), /which is the dates\. Leave it out\.$/);
  assert.match(await byKind(page, [{ ...LED, across: "species" }]), /species/); assert.match(await byKind(page, [{ ...LED, across: 3 }]), /isn't the name of a column/);
  assert.match(await byKind(page, [{ ...LED, scale: { from: 0 } }]), /its colors are categories/); assert.match(await byKind(page, [LED], { rows: many }), /would compare 14 names from "kind"/); assert.match(await byKind(page, [LED], { isGroups: true }), /a groups column, and a row can be in several/);
  assert.match(await byKind(page, [{ ...LED, across: undefined, shade: "r" }]), /which is for dots/);
  assert.match(await byKind(page, [{ kind: "bars", title: "B", value: "n", by: "state", across: "kind" }]), /can't have a second category\. Use heat or map\./);
  await page.close();
});

test("Others stays gray and has one pattern, even when another chart colors its names", async () => {
  const { page } = await browser.open("/try"), states = ["Texas", "Ohio", "Utah", "Iowa", "Maine", "Idaho", "Nevada"];
  await byKind(page, [LED, { kind: "trend", title: "T", value: "n", by: "kind" }], { rows: states.map((s, i) => [s, `K${i}`, 9 + i]), look: { colors: { kind: { K5: "#2266aa", K6: "#aa3311" } } } });
  assert.equal(await look(page, "Idaho"), await look(page, "Nevada"));
  const all = await Promise.all(states.map(s => look(page, s))); assert.equal(new Set(all.map(l => l.split(" ").at(-1))).size, 6, "each color has a pattern of its own");
  await page.close();
});

test("past five categories, the rest share one look", async () => {
  const { page } = await browser.open("/try"), states = ["Texas", "Ohio", "Utah", "Iowa", "Maine", "Idaho", "Nevada"], rows: Row[] = states.map((s, i) => [s, `K${i}`, 9]);
  await byKind(page, [LED], { rows });
  const looks = await Promise.all(states.map(s => look(page, s)));
  assert.equal(new Set(looks).size, 6); assert.equal(looks.filter(l => l.endsWith("others")).length, 2);
  assert.match(await view(page, "Most").locator(".marks").innerText(), /K0[\s\S]*Others \(2\)/);
  await page.close();
});

test("a place that isn't on the map says its largest category, and doesn't use up a color", async () => {
  const { page } = await browser.open("/try"), rows: Row[] = [["Atlantis", "A", 9], ["Atlantis", "B", 4], ["Lemuria", "A", 3], ...["Texas", "Ohio", "Utah", "Iowa", "Maine"].map((s, i): Row => [s, `K${i}`, 9])];
  await byKind(page, [LED], { rows });
  assert.match(await view(page, "Most").innerText(), /Not on the map: Atlantis: A, 9; Lemuria: A, 3\./, "the total isn't in its table");
  assert.doesNotMatch(await view(page, "Most").locator(".marks").innerText(), /Others/, "five categories lead on the map, and there are five colors");
  await page.close();
});

test("from date to date, a trend's lines keep the colors that their names have in the other charts", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard, usStates } = window.scrutable, states = ["Texas", "Ohio", "Utah", "Iowa", "Maine", "Idaho", "Nevada", "Oregon"], months = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
    // Who leads changes on every date.
    const rows = months.flatMap((month, m) => states.flatMap((state, s) => Array.from({ length: 9 }, (_, k) => ({ month, state, kind: `K${k}`, n: (s * 7 + k * 13 + m * 5 + s * k * m) % 31 }))));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", look: { motion: "reduced" }, table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, state: { type: "category", label: "State" }, kind: { type: "category", label: "Kind" }, n: { type: "number", label: "Trees", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: rows.map(r => r.month), state: rows.map(r => r.state), kind: rows.map(r => r.kind), n: rows.map(r => r.n) }),
      views: [{ kind: "map", title: "Most", value: "n", by: "state", across: "kind", places: usStates }, { kind: "trend", title: "Lines", value: "n", by: "kind" }] });
  });
  const lines = () => view(page, "Lines").locator(".line-name svg path:first-child").evaluateAll(all => all.map(p => getComputedStyle(p).stroke));
  for (let date = 0; date < 5; date++) {
    await view(page, "Lines").locator(".player button").last().click(); await page.waitForTimeout(100);
    const now = await lines(); await page.evaluate(() => window.board.look({})); // Draws everything again.
    assert.deepEqual(now, await lines(), `date ${date + 1}`);
  }
  await page.close();
});

test("a map of categories passes the checks on every screen, in every look, and its picture has the patterns", async () => {
  for (const [name, screen] of SCREENS) {
    const { page, complaints } = await browser.open("/try", screen);
    for (const look of [{}, { contrast: "high" }, { textures: true }, { colors: { kind: { Oak: "#ffee00" } } }]) {
      await byKind(page, [LED], { look });
      assert.deepEqual([await axe(page), await failed(page)], [[], []], `${name} ${JSON.stringify(look)}`);
    }
    assert.ok(complaints.every(c => /ffee00|Oak/.test(c)), complaints.join());
    if (name === "light") {
      await view(page, "Most").getByRole("button", { name: /^Menu/ }).click();
      const [svg] = await Promise.all([page.waitForEvent("download"), view(page, "Most").getByRole("button", { name: "Download picture (SVG)" }).click()]), picture = await readFile(await svg.path(), "utf8");
      assert.ok((picture.match(/<pattern/g) ?? []).length >= 3); assert.match(picture, />Tied</);
    }
    await page.close();
  }
});

test("the checker fixes a label that can't be read on its place", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP], { cells: { Texas: 6, Ohio: 9, Maine: 1 } });
  await place(page, "Texas").locator("path").evaluate(p => { (p as SVGElement).style.fill = "#000"; });
  assert.match((await page.evaluate(() => window.board!.check().filter(r => r.rule === "Text contrast").map(r => `${r.result}: ${r.detail}`))).join(), /^fixed: .*"TX" was 1\.\d+ to 1/);
  await page.close();
});

test("the picture has the map, and its table has every number", async () => {
  const { page } = await browser.open("/try");
  await show(page, [MAP]);
  const chart = view(page, "Grants");
  await chart.getByRole("button", { name: /^Menu/ }).click();
  const [svg] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: "Download picture (SVG)" }).click()]), picture = await readFile(await svg.path(), "utf8");
  assert.ok((await place(page, "Alaska").locator("path").getAttribute("d"))!.length > 200); assert.match(picture, />NC</); assert.match(picture, /Not to scale/);
  assert.equal(await chart.getByRole("button", { name: /moving picture/i }).count(), 0);
  await chart.getByRole("button", { name: /^Menu/ }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: /Download.*CSV/ }).click()]);
  assert.match(await readFile(await csv.path(), "utf8"), /North Carolina,70\r?\n/);
  await page.close();
});

test("a map passes the checks on every screen, in every look", async () => {
  for (const [name, screen] of SCREENS) {
    const { page, complaints } = await browser.open("/try", screen);
    for (const look of [{}, { contrast: "high" }, { textures: true }]) {
      await show(page, [MAP], { look });
      assert.deepEqual([await axe(page), await failed(page), complaints], [[], [], []], `${name} ${JSON.stringify(look)}`);
    }
    await page.close();
  }
});
