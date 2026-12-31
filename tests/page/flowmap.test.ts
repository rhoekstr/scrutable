// Flow maps: arrows between places, alone and in a map stack.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, said, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type Trip = [from: string, to: string, n: number, kind?: string];
const SITES: Record<string, [lat: number, lon: number]> = { Capital: [35.78, -78.64], Garner: [35.7, -78.6], Asheville: [35.6, -82.55], Dallas: [32.78, -96.8], Austin: [30.27, -97.74], Boise: [43.6, -116.2] };
const TRIPS: Trip[] = [["Capital", "Dallas", 500, "Bus"], ["Dallas", "Capital", 200, "Train"], ["Dallas", "Austin", 90, "Bus"], ["Austin", "Dallas", 60, "Bus"], ["Capital", "Garner", 40, "Bus"], ["Asheville", "Boise", 30, "Train"], ["Boise", "Austin", 10, "Bus"], ["Capital", "Asheville", 25, "Bus"]];
const HOMES: Record<string, string> = { Capital: "North Carolina", Garner: "North Carolina", Asheville: "North Carolina", Dallas: "Texas", Austin: "Texas", Boise: "Idaho" };
const siteOf = (name: string) => SITES[name] ?? SITES.Austin!;
const DEGREES = { type: "number", format: ".2f", across: "none", overTime: "all" };
const FLOW = { kind: "map", title: "Trips", value: "n" }, NAMED = { ...FLOW, by: "left", to: "arrived", places: "states" }, SPOTS = { ...FLOW, by: "from", to: "to", at: { latitude: "lat", longitude: "lon" }, toAt: { latitude: "lat2", longitude: "lon2" } };
const DEEP = { ...SPOTS, layers: [{ places: "states" }, { places: "counties" }, { dots: true }] };
/** Draws a flow map with other charts beside it, or gives back why it can't. */
const show = (page: Page, map: object = NAMED, { trips = TRIPS, months = trips.map(() => "2026-12"), look = {}, more = {}, title = "Travel", views = [] }: { trips?: Trip[]; months?: string[]; look?: object; more?: object; title?: string; views?: object[] } = {}) => page.evaluate(async ({ map, data, look, more, title, views, degrees }) => {
  const { table, dashboard, usStates } = window.scrutable, { usCounties } = await import("/us-counties.js" as string), places = new Map<unknown, unknown>([["states", usStates], ["counties", usCounties]]), named = (label: string) => ({ type: "category", label });
  const columns = { month: { type: "date", label: "Month" }, from: named("From"), to: named("To"), left: named("State they left"), arrived: named("State they reached"), kind: named("Kind"), n: { type: "number", label: "Trips", format: ",.0f", across: "sum", overTime: "sum" }, rate: { ...degrees, label: "Rate" }, lat: { ...degrees, label: "Lat" }, lon: { ...degrees, label: "Lon" }, lat2: { ...degrees, label: "Lat 2" }, lon2: { ...degrees, label: "Lon 2" } };
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title, look: { motion: "reduced", ...look }, views: JSON.parse(JSON.stringify([map, ...views, { kind: "number", title: "All", value: "n" }, { kind: "bars", title: "Kinds", value: "n", by: "kind" }, { kind: "bars", title: "Reached", value: "n", by: "arrived" }, ...new Set(data.month).size > 1 ? [{ kind: "trend", title: "Months", value: "n" }] : []]), (_, v) => places.get(v) ?? v), table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns, ...more } as never, data as never) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { map, look, more, title, views, degrees: DEGREES, data: { month: months, from: trips.map(t => t[0]), to: trips.map(t => t[1]), left: trips.map(t => HOMES[t[0]] ?? "Texas"), arrived: trips.map(t => HOMES[t[1]] ?? "Texas"), kind: trips.map(t => t[3] ?? "Bus"), n: trips.map(t => t[2]), rate: trips.map(() => 1), lat: trips.map(t => siteOf(t[0])[0]), lon: trips.map(t => siteOf(t[0])[1]), lat2: trips.map(t => siteOf(t[1])[0]), lon2: trips.map(t => siteOf(t[1])[1]) } });
const map = (page: Page) => view(page, "Trips"), place = (page: Page, name: string) => map(page).locator(`.place[aria-label^="${name}"]`), arrows = (page: Page) => map(page).locator(".arrow").count();
const label = (page: Page, name: string) => place(page, name).getAttribute("aria-label");
const rows = async (page: Page) => { const button = map(page).getByRole("button", { name: "Table: Trips" }); if (await button.getAttribute("aria-pressed") === "false") await button.click(); return map(page).locator("table").evaluateAll(all => (all as HTMLTableElement[]).filter(t => t.checkVisibility()).map(t => [...t.rows].map(r => [...r.cells].map(c => c.textContent!)))); };
const total = async (page: Page) => (await view(page, "All").locator(".value, .number").first().innerText()).trim();
const tip = (page: Page) => map(page).locator(":scope > .tip");

test("the largest flows are arrows, and each place is shaded by its net", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page), "");
  assert.equal(await arrows(page), 4, "one each way, and none for what stayed");
  assert.match((await label(page, "Texas"))!, /^Texas, TX: Net \+310$/); assert.match((await label(page, "North Carolina"))!, /Net −330$/); assert.match((await label(page, "Idaho"))!, /Net \+20$/);
  assert.match(await map(page).locator(".marks").innerText(), /4 flows, up to 500/);
  const [first, second] = await rows(page);
  assert.deepEqual(first, [["State", "In", "Out", "Net", "Stayed"], ["Texas", "510", "200", "+310", "150"], ["Idaho", "30", "10", "+20", "0"], ["North Carolina", "200", "530", "−330", "65"]]);
  assert.deepEqual(second!.slice(0, 3), [["From", "To", "Trips"], ["North Carolina", "Texas", "500"], ["Texas", "North Carolina", "200"]]);
  assert.match(await map(page).locator("[data-summary]").innerText(), /Largest flow: North Carolina to Texas, 500\. Gained the most: Texas, \+310\. Lost the most: North Carolina, −330\./);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("choosing a place keeps what starts or ends there, in every chart, and choosing it again lets go", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await place(page, "Idaho").click();
  assert.equal(await total(page), "40"); assert.match((await said(page))!, /Filtered to Idaho/);
  assert.equal(await arrows(page), 2);
  assert.match((await label(page, "North Carolina"))!, /Net −30$/, "the others say what they exchanged with it");
  assert.equal(await place(page, "Idaho").getAttribute("aria-pressed"), "true");
  assert.equal(await place(page, "Idaho").locator("path").first().getAttribute("data-shade"), "", "its own number doesn't stretch the shades");
  await place(page, "Idaho").click();
  assert.equal(await total(page), "955"); assert.equal(await arrows(page), 4);
  // Another chart's filter reaches the arrows.
  await view(page, "Kinds").getByRole("button", { name: /Train/ }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".arrow").length === 2);
  await page.close();
});

test("a keyboard and a pointer can read a place and an arrow", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await place(page, "Texas").focus();
  assert.match((await tip(page).innerText()).replace(/\s+/g, " "), /Texas Trips Net \+310 In 510 Out 200 Stayed 150 From North Carolina 500 To North Carolina 200 From Idaho 10/);
  await page.keyboard.press("Escape");
  const at = await map(page).locator(".arrow .line").last().evaluate(line => { const path = line as SVGPathElement, p = path.getPointAtLength(path.getTotalLength() * 0.95), { x, y } = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()!); return { x, y }; });
  await page.mouse.move(at.x, at.y);
  assert.match((await tip(page).innerText()).replace(/\s+/g, " "), /^North Carolina to Texas Trips 500$/);
  assert.equal(await map(page).locator(".arrow.near").count(), 1);
  // A click there goes to the place under the arrow.
  await page.mouse.click(at.x, at.y);
  assert.match((await said(page))!, /Filtered to Texas/);
  await page.close();
});

test("in a stack, a state opens into its counties and then its locations", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, DEEP), "");
  assert.match((await label(page, "Texas"))!, /Net \+310$/);
  await place(page, "Texas").click();
  assert.match((await label(page, "Dallas County"))!, /Net \+270$/);
  assert.equal(await arrows(page), 2, "only between counties in Texas");
  assert.match(await map(page).locator("[data-summary]").innerText(), /From outside Texas: 510\. To outside: 200\./);
  assert.equal(await total(page), "860");
  assert.match(await map(page).locator("[data-summary]").textContent() ?? "", /Largest flow: Dallas County, Texas to Travis County, Texas, 90\./, "one that's on the map");
  await place(page, "Dallas County").click();
  assert.equal(await map(page).locator(".place circle").count(), 1); assert.match((await label(page, "Dallas"))!, /^Dallas: 850, Net: \+270$/);
  await map(page).getByRole("button", { name: "All states" }).click();
  assert.equal(await total(page), "955"); assert.equal(await arrows(page), 4);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("dots, tiles and levels work alone, and another filter goes in only when both ends are there", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, { ...SPOTS, places: "states" }), "");
  assert.equal(await map(page).locator(".place circle").count(), 6); assert.equal(await arrows(page), 8);
  await place(page, "Boise").locator("circle").click();
  assert.equal(await map(page).locator(".place circle").count(), 6, "the others stay, because its arrows go to them"); assert.equal(await arrows(page), 2);
  assert.equal(await place(page, "Boise").locator("circle").getAttribute("style"), "", "its own number doesn't stretch the shades");
  await place(page, "Austin").locator("circle").click(); assert.match(await map(page).locator(".trail").innerText(), /All locations[\s\S]*2 locations/);
  assert.equal(await show(page, { ...NAMED, tiles: "hexagons" }), ""); assert.equal(await arrows(page), 4);
  assert.equal(await show(page, { ...SPOTS, levels: ["states"] }), ""); assert.equal(await arrows(page), 4);
  await view(page, "Reached").getByRole("button", { name: /Idaho/ }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".arrow").length === 1);
  assert.equal(await map(page).locator(".trail li").count(), 1, "it started in North Carolina and ended in Idaho");
  await page.close();
});

test("small counts and numbers below zero aren't drawn, and it says so", async () => {
  const { page } = await browser.open("/try");
  await show(page, NAMED, { more: { hide: { below: 5, count: "n" } }, trips: [...TRIPS, ["Boise", "Capital", 2]] });
  assert.match(await map(page).locator("[data-summary]").innerText(), /Hidden: any number from fewer than 5/);
  const [first, second] = await rows(page);
  assert.ok(second!.some(r => r[2] === "Hidden")); assert.deepEqual(first!.find(r => r[0] === "Idaho"), ["Idaho", "30", "Hidden", "+30 (some missing)", "0"], "only what the hidden ones are part of");
  await show(page, NAMED, { more: { hide: { below: 5, count: "n" } }, trips: [...TRIPS, ["Boise", "Capital", 2]] });
  await place(page, "Idaho").hover(); await tip(page).getByText("Hidden").waitFor();
  assert.match((await tip(page).innerText()).replace(/\s+/g, " "), /In 30 Out Hidden/, "a hidden number never reads as zero");
  await show(page, NAMED, { trips: [["Dallas", "Austin", 5], ["Capital", "Asheville", 3]] });
  assert.match(await map(page).locator("[data-summary]").textContent() ?? "", /Nothing went from one state to another\./); assert.deepEqual(await failed(page), []);
  await show(page, NAMED, { more: { hide: { below: 5, count: "n" } }, trips: [["Capital", "Dallas", 2], ["Boise", "Dallas", 3], ["Dallas", "Austin", 9]] });
  assert.doesNotMatch(await map(page).locator("[data-summary]").textContent() ?? "", /Nothing went/, "hidden isn't nothing"); assert.deepEqual(await failed(page), []);
  await show(page, NAMED, { trips: [["Capital", "Dallas", 5], ["Boise", "Dallas", 5]] });
  assert.match(await map(page).locator("[data-summary]").textContent() ?? "", /Largest flow: .*, 5 \(and 1 more the same\)\. .*Lost the most: .*, −5 \(and 1 more the same\)\./);
  await show(page, NAMED, { trips: [...TRIPS.slice(0, 2), ["Boise", "Dallas", -5]] });
  assert.equal(await arrows(page), 2); assert.match(await map(page).locator("[data-summary]").innerText(), /Below zero, so not drawn: 1 flow\./);
  await page.close();
});

test("dates can play, and arrows keep one scale", async () => {
  const { page } = await browser.open("/try"), trips: Trip[] = [["Capital", "Dallas", 100], ["Capital", "Dallas", 50]];
  assert.equal(await show(page, NAMED, { trips, months: ["2026-11", "2026-12"] }), "");
  const wide = () => map(page).locator(".arrow .line").getAttribute("stroke-width").then(Number), next = () => view(page, "Months").getByRole("button", { name: /Next date|Go through/ }).click();
  await next(); await page.waitForFunction(() => /up to 100/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".marks li")!.textContent!));
  const first = await wide(); await next(); await page.waitForFunction(() => /up to 50/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".marks li")!.textContent!));
  assert.ok(await wide() < first * 0.7);
  await page.close();
});

test("the table of places says each one's region, and a title follows every map of states", async () => {
  const { page } = await browser.open("/try");
  await show(page, { ...NAMED, regions: true });
  const [first, second] = await rows(page);
  assert.deepEqual([first![0], first![1]!.slice(0, 2), second![0]], [["State", "Region", "In", "Out", "Net", "Stayed"], ["Texas", "South"], ["From", "To", "Trips"]]);
  assert.equal(await show(page, NAMED, { title: "Travel: {state}", views: [{ kind: "map", title: "Volume", value: "n", by: "from", at: SPOTS.at, layers: [{ places: "states" }, { places: "counties" }] }] }), "");
  await place(page, "Texas").click();
  assert.equal(await page.locator("#charts h2").textContent(), "Travel: Texas");
  await page.close();
});

test("mistakes are refused, and say what to do", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, message] of [
    [{ ...NAMED, to: "nope" }, /goes to "nope", which isn't a category column/], [{ ...NAMED, to: "left" }, /goes from "left" to the same column/], [{ ...NAMED, value: "rate" }, /its value has to add up, and "rate" doesn't/],
    [{ ...SPOTS, places: "states", toAt: undefined }, /needs both at and toAt/], [{ ...NAMED, to: undefined, toAt: SPOTS.toAt }, /has toAt.*Add to:/], [{ ...NAMED, across: "kind" }, /shaded by its net\. Leave out across/], [{ ...NAMED, places: undefined, tiles: "squares" }, /needs places/],
    [{ ...DEEP, layers: [{ places: "states" }, { dots: true, shade: "rate" }] }, /Leave out shade/], [{ kind: "bars", title: "Trips", value: "n", by: "left", to: "arrived" }, /can't have a place where each one ends\. Use map/],
  ] as [object, RegExp][]) assert.match(await show(page, spec), message);
  const trips = Array.from({ length: 1000 }, (_, i): Trip => ["Dallas", `Site ${i}`, 1]);
  assert.match(await show(page, { ...SPOTS, places: "states" }, { trips }), /1,001 dots, and a map can have up to 1,000/);
  await page.close();
});

for (const [name, options] of SCREENS) test(`a flow map passes both checkers: ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const spec of [NAMED, DEEP, { ...SPOTS, places: "states" }, { ...NAMED, tiles: "circles" }]) {
    assert.equal(await show(page, spec, { look: { textures: true } }), "");
    assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
    await (spec === NAMED || spec === DEEP || "tiles" in spec ? place(page, "Texas") : place(page, "Dallas").locator("circle")).click(); // The middle of a dot and its name can be bare map.
    assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  }
  assert.deepEqual(complaints, []);
  await page.close();
});
