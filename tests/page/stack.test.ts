// Map stacks: from states to counties to a dot for each location, and back up again.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, pickIn, said, SCREENS, startOnce, view } from "./open.ts";

const browser = startOnce();

type Site = [name: string, lat: number, lon: number, n: number, kind: string];
const SITES: Site[] = [["Capital", 35.78, -78.64, 50, "Clinic"], ["Garner", 35.7, -78.6, 20, "Hospital"], ["Asheville", 35.6, -82.55, 30, "Clinic"], ["Dallas", 32.78, -96.8, 40, "Clinic"], ["Austin", 30.27, -97.74, 10, "Hospital"], ["Anchorage", 61.22, -149.9, 5, "Clinic"], ["Boise", 43.6, -116.2, 7, "Office"]], PARIS: Site = ["Paris", 48.86, 2.35, 3, "Clinic"];
/** Every column a test can have. Only the ones with data are in its table. */
const DEGREES = { type: "number", format: ".2f", across: "none", overTime: "all" }, COLUMNS = { month: { type: "date", label: "Month" }, site: { type: "category", label: "Site" }, county: { type: "category", label: "County" }, home: { type: "category", label: "Home state" }, kind: { type: "category", label: "Kind" }, pet: { type: "category", label: "Pet" }, lat: { ...DEGREES, label: "Latitude" }, lon: { ...DEGREES, label: "Longitude" }, n: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" } };
/** Draws a dashboard, or gives back why it can't. Shapes can't be sent from here, so "states", "counties" and "districts" stand for them. */
const draw = (page: Page, views: object[], data: { n: number[] } & Record<string, unknown[]>, more: object = {}) => page.evaluate(async ({ views, data, more, columns }) => {
  const { table, dashboard, usStates } = window.scrutable, [{ usCounties }, { usCongress }] = await Promise.all(["/us-counties.js", "/us-congress.js"].map(file => import(file))), places = new Map<unknown, unknown>([["states", usStates], ["counties", usCounties], ["districts", usCongress]]);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", look: { motion: "reduced" }, ...more, views: JSON.parse(JSON.stringify(views), (_, value) => places.get(value) ?? value), table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: columns as never }, data as never) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, data: { month: data.n.map(() => "2026-12"), ...data }, more, columns: Object.fromEntries(Object.entries(COLUMNS).filter(([name]) => name === "month" || name in data)) });
const VISITS = { kind: "map", title: "Visits", value: "n", by: "site", at: { latitude: "lat", longitude: "lon" } }, ALL = { kind: "number", title: "All", value: "n" }, HOMES = { kind: "bars", title: "States", value: "n", by: "home" };
const dataOf = (sites: Site[]) => ({ site: sites.map(s => s[0]), lat: sites.map(s => s[1]), lon: sites.map(s => s[2]), n: sites.map(s => s[3]), kind: sites.map(s => s[4]) });
const show = (page: Page, { sites = SITES, spec = {}, look = {}, deep = true, months = sites.map(() => "2026-12") }: { sites?: Site[]; spec?: object; look?: object; deep?: boolean; months?: string[] } = {}) =>
  draw(page, [{ ...VISITS, levels: deep ? ["states", "counties"] : ["states"], ...spec }, ALL, { kind: "bars", title: "Kinds", value: "n", by: "kind" }, { kind: "bars", title: "Sites", value: "n", by: "site" }, ...new Set(months).size > 1 ? [{ kind: "trend", title: "Months", value: "n" }] : []], { month: months, ...dataOf(sites) }, { filters: ["kind"], look: { motion: "reduced", ...look } });
const map = (page: Page) => view(page, "Visits"), place = (page: Page, name: string) => map(page).locator(`.place[aria-label^="${name}"]`);
const trail = async (page: Page) => (await map(page).locator(".trail").innerText()).split(/\s*[\n›]\s*/).filter(Boolean);
const focus = (page: Page) => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return (e?.getAttribute("aria-label") ?? e?.textContent)?.split(/[,:]/)[0]; });
const total = async (page: Page) => Number(/(\d[\d,]*)\s*$/m.exec((await view(page, "All").locator(".value, .number").first().innerText()).trim())![1]);

test("choosing a state shows its counties, and choosing a county shows its locations", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page), "");
  assert.deepEqual(await trail(page), ["All states"]);
  assert.match((await place(page, "North Carolina").getAttribute("aria-label"))!, /: 100/, "the places are added up from their locations");
  const tip = await map(page).locator(":scope > .tip").elementHandle();
  await place(page, "North Carolina").click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]);
  assert.match((await place(page, "Wake County").getAttribute("aria-label"))!, /: 70/);
  assert.equal(await total(page), 100);
  await place(page, "Wake County").click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]);
  assert.deepEqual(await map(page).locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!.split(/[,:]/)[0]).sort()), ["Capital", "Garner"]);
  assert.equal(await total(page), 70); assert.match((await said(page))!, /North Carolina; Wake County/);
  // Back up one, and then all the way.
  await map(page).getByRole("button", { name: "North Carolina", exact: true }).click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]); assert.equal(await total(page), 100);
  await place(page, "Wake County").click(); await map(page).getByRole("button", { name: "All states" }).click();
  assert.deepEqual(await trail(page), ["All states"]); assert.equal(await total(page), 162);
  assert.ok(await tip!.evaluate(e => e.isConnected), "the states have the tooltip they started with, and not a second one");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a keyboard goes in and back out, and never loses its place", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await place(page, "Texas").focus(); await page.keyboard.press("Enter");
  assert.deepEqual(await trail(page), ["All states", "Texas"]);
  assert.match((await focus(page))!, /County$/, "it's on a county");
  await place(page, "Dallas County").focus(); await page.keyboard.press("Enter");
  assert.equal(await focus(page), "Dallas");
  await map(page).getByRole("button", { name: "Texas", exact: true }).focus(); await page.keyboard.press("Enter");
  assert.equal(await focus(page), "Dallas County", "the one it came out of");
  await map(page).getByRole("button", { name: "All states" }).focus(); await page.keyboard.press("Enter");
  assert.equal(await focus(page), "Texas");
  await page.close();
});

test("another filter that leaves one area goes in to it, and clearing it comes back", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await page.evaluate(() => window.board.filter("kind", ["Office"]));
  assert.deepEqual(await trail(page), ["All states", "Idaho", "Ada County"]);
  await page.evaluate(() => window.board.filter("kind", ["Hospital"]));
  assert.deepEqual(await trail(page), ["All states"], "two states have one");
  await view(page, "Sites").getByRole("button", { name: /^Austin/ }).first().click();
  assert.deepEqual(await trail(page), ["All states", "Texas", "Travis County"]);
  await page.evaluate(() => window.board.clear());
  assert.deepEqual(await trail(page), ["All states"]);
  // A step that another filter holds open is only a name, because choosing it couldn't go there.
  await place(page, "Idaho").click(); await place(page, "Ada County").click();
  await page.evaluate(() => window.board.filter("kind", ["Office"])); await map(page).getByRole("button", { name: "All states" }).click();
  assert.deepEqual(await trail(page), ["All states", "Idaho", "Ada County"]); assert.equal(await map(page).locator(".trail button").count(), 0);
  await page.evaluate(() => window.board.clear());
  // Letting go of the state lets go of the county too.
  await place(page, "Texas").click(); await place(page, "Dallas County").click();
  await page.locator("#charts").getByRole("button", { name: /^Remove filter: State: Texas/ }).click();
  assert.deepEqual(await trail(page), ["All states"]); assert.equal(await total(page), 162);
  await page.close();
});

test("choosing a county stays there when the filter that led to its state is gone", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  // Choosing a county takes the locations back, and they're why Texas was showing.
  await page.evaluate(() => window.board.filter("site", ["Austin", "Dallas"]));
  assert.deepEqual(await trail(page), ["All states", "Texas"]);
  await place(page, "Travis County").click();
  assert.deepEqual(await trail(page), ["All states", "Texas", "Travis County"]);
  await map(page).getByRole("button", { name: "Texas", exact: true }).click();
  assert.deepEqual(await trail(page), ["All states", "Texas"]); assert.equal(await total(page), 50);
  await page.close();
});

test("adding a county from another state adds its state too", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  await page.locator("#charts").getByRole("button", { name: "Add another: County" }).click();
  await page.locator("#charts").getByRole("checkbox", { name: /^Dallas County/ }).click();
  await page.waitForFunction(() => /110$/.test([...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".number")].at(-1)!.textContent!.trim()));
  await page.locator("#charts").getByRole("checkbox", { name: /^Wake County/ }).click();
  await page.waitForFunction(() => /40$/.test([...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".number")].at(-1)!.textContent!.trim()));
  await page.close();
});

test("locations outside every shape are counted, and listed under the map", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, { sites: [...SITES, PARIS] }), "");
  assert.equal(await total(page), 165);
  assert.match(await map(page).innerText(), /Not in any state: Paris/);
  assert.match((await map(page).locator("[data-summary]").textContent())!, /^Highest: North Carolina, at 100\. Lowest: Alaska, at 5\./);
  await place(page, "Texas").click();
  assert.doesNotMatch(await map(page).innerText(), /Paris/);
  await page.close();
});

test("one layer of places goes from states straight to dots", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, { deep: false }), "");
  await place(page, "Texas").click();
  assert.deepEqual(await trail(page), ["All states", "Texas"]);
  assert.deepEqual(await map(page).locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!.split(/[,:]/)[0]).sort()), ["Austin", "Dallas"]);
  await page.close();
});

test("every layer passes both checkers, on each kind of screen and with patterns", async () => {
  for (const [name, options] of [...SCREENS, ["patterns", {}]] as const) {
    const { page, complaints } = await browser.open("/try", options);
    assert.equal(await show(page, { look: name === "patterns" ? { textures: true } : {} }), "");
    for (const step of ["", "North Carolina", "Wake County"]) {
      if (step) await place(page, step).click();
      assert.deepEqual(await failed(page), [], `${name}, ${step}`); assert.deepEqual(await axe(page), [], `${name}, ${step}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits`);
    }
    assert.deepEqual(complaints, []);
    await page.close();
  }
});

test("its table and full screen follow the layer", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await place(page, "North Carolina").click();
  await map(page).getByRole("button", { name: /table/i }).first().click();
  const cells = await map(page).locator("table").first().innerText();
  assert.match(cells, /Wake County[^\n]*70/); assert.match(cells, /Buncombe County[^\n]*30/); assert.doesNotMatch(cells, /Texas/);
  await map(page).getByRole("button", { name: /table/i }).first().click();
  await page.getByRole("button", { name: "Full size: Visits", exact: true }).click();
  const large = page.locator("#charts dialog");
  await large.locator('.place[aria-label^="Wake County"]').click();
  assert.equal(await large.locator(".trail [aria-current]").innerText(), "Wake County");
  await large.getByRole("button", { name: "All states" }).click();
  assert.ok(await large.locator('.place[aria-label^="Texas"]').count(), "it goes back up there too");
  await page.close();
});

test("a wrong filter lists only the columns that the app named", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  assert.match(await page.evaluate(() => window.board.filter("nope", ["x"]).then(() => "", (error: Error) => error.message)), /These can: kind, site\.$/);
  await page.close();
});

test("arrow keys only go to the counties that show, with more of them next door", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, { sites: [...SITES, ["Kingsport", 36.54, -82.56, 9, "Clinic"], ["Greenville", 34.85, -82.4, 8, "Clinic"], ["Richmond", 37.54, -77.43, 9, "Clinic"]] });
  await place(page, "North Carolina").focus(); await page.keyboard.press("Enter");
  assert.equal(await focus(page), "Buncombe County");
  for (const key of ["ArrowLeft", "ArrowUp", "ArrowDown"]) { await page.keyboard.press(key); assert.match((await focus(page))!, /^(Buncombe|Wake) County$/, key); }
  await page.keyboard.press("End"); assert.equal(await focus(page), "Wake County");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("filters that leave nothing on a layer still draw it", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, { sites: [...SITES, PARIS] });
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  await page.evaluate(() => window.board.filter("site", []));
  // The only site that's left is in Texas.
  await page.evaluate(() => window.board.filter("kind", ["Office"]));
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]); assert.match(await view(page, "All").innerText(), /No data/);
  await page.evaluate(() => window.board.filter("site", ["Dallas"]));
  assert.equal(await place(page, "").count(), 0); assert.match((await said(page))!, /Dallas/);
  await page.evaluate(() => window.board.filter("site", [])); await page.evaluate(() => window.board.filter("kind", []));
  // The locations that are in no county, and then only those.
  await pickIn(page.locator("#charts").getByRole("button", { name: "Add another: County" }), "Not in any county");
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]);
  await place(page, "Wake County").click();
  assert.match((await place(page, "Wake County").getAttribute("aria-label"))!, /Filtered out/); assert.match(await view(page, "All").innerText(), /No data/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a place with parts on both sides of the globe stays filled, because its dots can't be shown together", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await page.evaluate(async () => {
    const { dashboard, placesFrom, table } = window.scrutable, box = (w: number, s: number) => [[[w, s], [w, s + 2], [w + 2, s + 2], [w + 2, s], [w, s]]], degrees = { type: "number", format: ".1f", across: "none", overTime: "all" } as const;
    const countries = placesFrom({ data: { features: [["France", [box(1, 46), box(-54, 3), box(165, -22)]], ["Spain", [box(-4, 40)]]].map(([NAME, coordinates]) => ({ properties: { NAME }, geometry: { type: "MultiPolygon", coordinates } })) }, name: "NAME", source: "Test", what: "country" });
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", look: { motion: "reduced" }, views: [{ kind: "map", title: "Visits", value: "n", by: "site", at: { latitude: "lat", longitude: "lon" }, levels: [countries] }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, site: { type: "category", label: "Site" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, n: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: Array(4).fill("2026-12"), site: ["Paris", "Cayenne", "Noumea", "Madrid"], lat: [47, 4, -21, 41], lon: [2, -53, 166, -3], n: [5, 3, 2, 9] }) });
    return "";
  }), "");
  await place(page, "France").focus(); await page.keyboard.press("Enter");
  assert.deepEqual(await trail(page), ["All countries"]); assert.match((await said(page))!, /Filtered to France/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("coming back to a layer doesn't give it a second tooltip", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page);
  await place(page, "Texas").click(); await map(page).getByRole("button", { name: "All states" }).click();
  await place(page, "North Carolina").hover();
  assert.match(await map(page).locator(":scope > .tip:visible").innerText(), /North Carolina/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("going back up lets go of the layers under it in every map, and says which steps are held", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  // Another filter holds the county open once the choice is gone, so its state has no button.
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  await page.evaluate(() => window.board.filter("kind", ["Hospital"]));
  await map(page).getByRole("button", { name: "North Carolina", exact: true }).click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]); assert.deepEqual(await map(page).locator(".trail button").allInnerTexts(), ["All states"]);
  assert.equal(await draw(page, [{ ...VISITS, levels: ["states", "counties"] }, { ...VISITS, title: "Districts", levels: ["states", "districts"] }], dataOf(SITES)), "");
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  await view(page, "Districts").getByRole("button", { name: "All states" }).click();
  assert.equal(await said(page), "Showing all. 2 charts updated."); assert.deepEqual(await trail(page), ["All states"]);
  await page.close();
});

test("the map stays where it is while the dates play", async () => {
  const { page } = await browser.open("/try");
  await show(page, { sites: [...SITES, ...SITES.slice(0, 3)], months: [...SITES.map(() => "2026-12"), ...SITES.slice(0, 3).map(() => "2026-11")] });
  // November only has sites in North Carolina, and Office only has one in Idaho.
  await view(page, "Months").getByRole("button", { name: "Go through the dates" }).click();
  assert.match(await view(page, "Months").locator(".player span").first().innerText(), /Nov 2026/); assert.deepEqual(await trail(page), ["All states"]);
  await page.evaluate(() => window.board.clear()); await page.evaluate(() => window.board.filter("kind", ["Office"]));
  await view(page, "Months").getByRole("button", { name: "Go through the dates" }).click();
  assert.deepEqual(await trail(page), ["All states", "Idaho", "Ada County"]);
  await page.close();
});

test("messages leave out the columns that Scrutable adds", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  assert.match(await page.evaluate(() => window.board.filter("state", ["Texas"]).catch(e => e.message)) as unknown as string, /These can: kind, site\.$/);
  assert.equal(await show(page, { spec: { by: "zip" } }), '"Visits": "zip" isn\'t a category or groups column, so views can\'t split or filter by it. These are: site, kind.');
  await page.close();
});

test("stacks that can't work are refused in plain words", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, why] of [[{ levels: [] }, /needs levels: \[usStates, usCounties\]/], [{ levels: "states" }, /needs levels/], [{ tiles: "hexagons" }, /needs levels.*For more than that, use layers/], [{ at: undefined }, /has levels, which end with dots, so it needs at:/], [{ levels: Array(5).fill({}) }, /one to 4 sets of places/]] as const) assert.match(await show(page, { spec }), why);
  assert.match(await show(page, { spec: { steps: [] } }), /has "steps", which isn't a setting/);
  assert.match(await show(page, { sites: SITES.map(([a, lat, lon, ...rest]) => [a, lon / 2, lat, ...rest]) }), /has no locations in any state/);
  const say = (layers: unknown, more = {}) => draw(page, [{ ...VISITS, layers, ...more }], dataOf([["Head office", 35.78, -78.64, 1, "Clinic"]]));
  const two = [{ places: "states" }, { places: "counties" }];
  for (const [layers, why, more] of [
    [[], /one to 5 maps with the largest places first/], ["states", /needs layers/], [[null, null], /needs layers/], [two, /has layers and tiles\. Put tiles in the layer it's for/, { tiles: "circles" }],
    [[{ dots: true }, { places: "states" }], /Layer 1 of "Visits" has dots, and there's nothing to go into/], [[{ places: "states" }, { places: "counties", apart: ["Alaska"] }], /Layer 2 of "Visits" has apart, and only the first/],
    [[{ places: "states" }, { places: "states" }], /two layers of places called "state"/], [[{ places: "states" }, { places: "ohio" }], /Layer 2 of "Visits" needs places/], [[{ places: "states" }, { places: "counties", tile: "hexagons" }], /Layer 2 of "Visits".*tile/],
    [[{ places: "states" }, { places: "counties", tiles: "stars" }], /"Visits, layer 2".*Use hexagons, circles or squares/], [[{ places: "states" }, { dots: true, tiles: "circles" }], /Layer 2 of "Visits".*tiles/],
    [[{ places: "states" }, { places: "counties", scale: { from: 10, to: 5 } }], /The scale of "Layer 2 of "Visits"" has to end above where it starts/], [[{ places: "states", scale: { form: 0 } }, { dots: true }], /scale of "Layer 1.*form/],
    [[{ places: "states" }, { dots: true }], /has a layer of dots, so it needs at/, { at: undefined }], [two, /can't find any names from "site" on its map/, { at: undefined }],
  ] as [unknown, RegExp, object?][]) assert.match(await say(layers, more), why);
  await page.close();
});

/** Counties, with a column for their state, and any views. */
const PETS: [string, string, number, string][] = [["Wake County, North Carolina", "North Carolina", 7, "Cat"], ["Wake County, North Carolina", "North Carolina", 2, "Dog"], ["37021", "North Carolina", 3, "Dog"], ["Dallas County, Texas", "Texas", 5, "Cat"], ["Richmond County, New York", "New York", 4, "Dog"]];
const showCounties = (page: Page, spec: object, { more = [] as object[], rows = PETS } = {}) => draw(page, [{ kind: "map", title: "Visits", value: "n", by: "county", ...spec }, ALL, HOMES, ...more], { county: rows.map(r => r[0]), home: rows.map(r => r[1]), n: rows.map(r => r[2]), pet: rows.map(r => r[3]) });
const TWO = { layers: [{ places: "states" }, { places: "counties" }] };

test("the names of counties are enough to go from states to counties, and back", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await showCounties(page, TWO), "");
  assert.deepEqual(await trail(page), ["All states"]);
  assert.match((await place(page, "North Carolina").getAttribute("aria-label"))!, /: 12/); assert.match((await place(page, "New York").getAttribute("aria-label"))!, /: 4/, "Staten Island is an island that the states leave out");
  await place(page, "North Carolina").click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]); assert.equal(await total(page), 12);
  assert.match((await place(page, "37021").getAttribute("aria-label"))!, /: 3/, "a county can have its number for a name");
  // There's nothing under a county here, so it's chosen where it is, and its state is the way back.
  await place(page, "Wake County").click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]); assert.equal(await total(page), 9);
  await map(page).getByRole("button", { name: "North Carolina", exact: true }).click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]); assert.equal(await total(page), 12); assert.equal(await focus(page), "Wake County");
  await map(page).getByRole("button", { name: "All states" }).click(); assert.equal(await total(page), 21);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the last layer gets a closer look at what's chosen, however the data writes its name", async () => {
  const { page } = await browser.open("/try"), wideOf = (name: string) => place(page, name).evaluate(e => e.getBoundingClientRect().width);
  for (const [name, state] of [["37183", "North Carolina"], ["Wake County, North Carolina", "North Carolina"]] as const) {
    assert.equal(await showCounties(page, TWO, { rows: [[name, state, 7, "Cat"], ["37021", state, 3, "Dog"], ["Dallas County, Texas", "Texas", 5, "Cat"]] }), "");
    await place(page, state).click();
    const was = await wideOf(name); await place(page, name).click();
    assert.ok(await wideOf(name) > was * 2, name);
  }
  await page.close();
});

test("a state chosen on the map and in the data's own column of states is one filter", async () => {
  const { page } = await browser.open("/try");
  await showCounties(page, TWO);
  await place(page, "Texas").click();
  assert.equal(await view(page, "States").locator("[aria-pressed=true]").count(), 1); assert.match((await said(page))!, /^Filtered to Texas\./);
  await view(page, "States").getByRole("button", { name: /^Texas/ }).click();
  assert.deepEqual(await trail(page), ["All states"]);
  // A column that's a little different isn't the same one, so the map makes its own.
  await showCounties(page, TWO, { rows: [["Wake County, North Carolina", "Texas", 7, "Cat"], ["Dallas County, Texas", "Texas", 5, "Cat"]] });
  await place(page, "North Carolina").click();
  assert.equal(await total(page), 7); assert.match(await page.locator("#charts .active").innerText(), /State: North Carolina/);
  await page.close();
});

test("a layer can be tiles, and each layer keeps its own settings", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await showCounties(page, { layers: [{ places: "states", tiles: "squares" }, { places: "counties", tiles: "hexagons", across: "pet" }] }, { more: [{ kind: "trend", title: "Pets", value: "n", by: "pet" }] }), "");
  const tall = await map(page).locator("svg[role=group]").evaluate(e => e.getBoundingClientRect().height);
  await place(page, "North Carolina").click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]);
  assert.equal(await map(page).locator(".place, .land:not(.around)").count(), 100, "every county has a tile, with data or not");
  assert.match((await place(page, "Wake County").getAttribute("aria-label"))!, /Cat/); assert.match((await place(page, "37021").getAttribute("aria-label"))!, /Dog/);
  assert.equal(await map(page).locator("svg[role=group]").evaluate(e => e.getBoundingClientRect().height), tall, "the card stays the same size");
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  // A color is a filter too, and one county stays chosen where it is.
  await place(page, "Wake County").click(); assert.equal(await map(page).locator(".place.chosen").count(), 1); assert.equal(await map(page).locator(".place, .land:not(.around)").count(), 100);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a stack of one is the same as that map on its own", async () => {
  const { page } = await browser.open("/try"), html = () => map(page).locator("svg[role=group]").innerHTML();
  for (const layer of [{ places: "counties" }, { places: "counties", tiles: "circles" }]) {
    assert.equal(await showCounties(page, { layers: [layer] }), "");
    const stacked = await html();
    assert.equal(await map(page).locator(".trail").count(), 0);
    assert.equal(await showCounties(page, layer), "");
    assert.equal(stacked.replace(/tip-?\w*|id="[^"]*"/g, ""), (await html()).replace(/tip-?\w*|id="[^"]*"/g, ""));
  }
  await page.close();
});

test("locations can stop at areas, without a dot for each one", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await draw(page, [{ ...VISITS, layers: [{ places: "states" }, { places: "counties", tiles: "circles" }] }, { ...VISITS, title: "Only states", layers: [{ places: "states" }] }, ALL], dataOf(SITES)), "");
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]); assert.equal(await total(page), 70);
  assert.equal(await map(page).locator("circle.sized").count(), 0);
  // The other map has only states, so it stays there, and says which one is chosen.
  assert.equal(await view(page, "Only states").locator(".trail [aria-current]").innerText(), "North Carolina");
  await view(page, "Only states").getByRole("button", { name: "All states" }).click();
  assert.deepEqual(await trail(page), ["All states"]); assert.equal(await total(page), 162);
  assert.deepEqual(complaints, []);
  await page.close();
});

const HEXES = { levels: undefined, layers: [{ places: "states" }, { places: "counties", tiles: "hexagons" }, { dots: true }] };
const add = (page: Page, what: string, ...names: string[]) => pickIn(page.locator("#charts").getByRole("button", { name: `Add another: ${what}` }), ...names);

test("states that are far apart open together as tiles, and too many counties leave the map where it is", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, { spec: HEXES });
  await place(page, "North Carolina").click(); await add(page, "State", "Idaho");
  await page.waitForFunction(() => /2 states/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".trail")!.textContent!));
  assert.equal(await map(page).locator(".place, .land:not(.around)").count(), 144);
  await map(page).getByRole("button", { name: "All states" }).click();
  await place(page, "North Carolina").click(); await add(page, "State", "Texas");
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".trail li").length === 1);
  assert.deepEqual(await trail(page), ["All states"], "a step it didn't take isn't on the way back"); assert.equal(await total(page), 150);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("letting go of a county lets go of its state, when nothing else there is chosen", async () => {
  const { page } = await browser.open("/try");
  await show(page, { spec: HEXES });
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  await add(page, "County", "Dallas County, Texas"); await add(page, "County", "Wake County, North Carolina");
  await page.waitForFunction(() => /Dallas County/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".trail")!.textContent!));
  assert.deepEqual(await trail(page), ["All states", "Texas", "Dallas County"]); assert.equal(await total(page), 40);
  await page.close();
});

test("choosing something while a date is held doesn't move the map", async () => {
  const { page } = await browser.open("/try");
  await show(page, { spec: HEXES, sites: [...SITES, ...SITES], months: [...SITES.map(() => "2026-12"), ...SITES.map(() => "2026-11")] });
  await page.evaluate(() => window.board.filter("kind", ["Office"]));
  await view(page, "Months").getByRole("button", { name: "Go through the dates" }).click();
  assert.deepEqual(await trail(page), ["All states", "Idaho", "Ada County"]);
  await place(page, "Boise").click();
  assert.deepEqual(await trail(page), ["All states", "Idaho", "Ada County"]);
  await page.close();
});

test("focus stays on the chart after a color in the key, and after the way back up beside the table", async () => {
  const { page } = await browser.open("/try");
  await show(page, { spec: { ...HEXES, layers: [{ places: "states", across: "kind" }, { places: "counties" }] } });
  await map(page).getByRole("button", { name: /^Office/ }).first().focus(); await page.keyboard.press("Enter");
  assert.deepEqual(await trail(page), ["All states", "Idaho"]);
  assert.equal(await page.evaluate(() => { const { activeElement } = document.querySelector("#charts")!.shadowRoot!; return !!activeElement?.closest("[data-view=map]"); }), true);
  await show(page, { spec: HEXES });
  await place(page, "Texas").click(); await map(page).getByRole("button", { name: "Table: Visits" }).click();
  await map(page).getByRole("button", { name: "All states" }).focus(); await page.keyboard.press("Enter");
  assert.equal(await focus(page), "Table"); assert.equal(await page.evaluate(() => (document.querySelector("#charts")!.shadowRoot!.activeElement as HTMLElement).checkVisibility()), true);
  await page.close();
});

test("a place chosen somewhere else isn't on the way back from here", async () => {
  const { page } = await browser.open("/try");
  await showCounties(page, TWO);
  await place(page, "North Carolina").click();
  await page.evaluate(() => window.board.filter("county", ["Dallas County, Texas"]));
  assert.deepEqual(await trail(page), ["All states", "North Carolina"]);
  await page.evaluate(() => window.board.filter("county", ["Wake County, North Carolina"]));
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]);
  await page.close();
});

test("borders get thinner when places are tiny, so they don't cover the shades, and come back with a closer look", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 390, height: 800 } }), widths = () => map(page).locator(".place path:not(.texture)").evaluateAll(all => { const ws = all.map(p => parseFloat(getComputedStyle(p).strokeWidth)).sort((a, b) => a - b); return [ws[ws.length >> 1]!, ws.at(-1)!] as const; });
  const counties = await page.evaluate(async () => (await import("/us-counties.js" as string)).usCounties.places.map((p: { name: string }) => p.name)) as string[];
  const look = (places: string, names: string[], kind: string) => draw(page, [{ kind: "map", title: "Visits", value: "n", by: kind, places }], { [kind]: names, n: names.map((_, i) => i % 9 + 1) });
  assert.equal(await look("counties", counties, "county"), "");
  const [usual, most] = await widths();
  assert.ok(usual > 0 && usual < 0.3, `a county's border is ${usual}`); assert.equal(most, 0.75, "a small map with a few islands");
  const contrast = () => page.evaluate(() => window.board.check().find(r => r.rule === "Shape contrast")!);
  /** Puts the pointer in the middle of the largest place on the large map, and gives back how wide its border is then. */
  const pointed = async () => {
    await map(page).evaluate(e => e.scrollIntoView({ behavior: "instant" }));
    const at = await map(page).locator(".map svg").first().evaluate(svg => { const boxes = [...svg.querySelectorAll<SVGPathElement>(".place path:not(.texture)")].filter(p => !p.style.getPropertyValue("--border")).map(p => p.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height), root = svg.getRootNode() as ShadowRoot; return boxes.map(b => [b.x + b.width / 2, b.y + b.height / 2] as const).find(([x, y]) => root.elementFromPoint(x, y)?.closest(".place"))!; });
    await page.mouse.move(...at);
    return map(page).locator(".place:hover path").first().evaluate(p => parseFloat(getComputedStyle(p).strokeWidth));
  };
  assert.equal(await pointed(), 0.75, "the one under the pointer doesn't turn into a blob");
  const hairs = await contrast();
  assert.equal(hairs.result, "unknown"); assert.match(hairs.detail, /^[\d,]+ shapes have borders under half a pixel wide/);
  assert.equal(await look("counties", counties.filter(c => c.endsWith(", Nebraska")), "county"), "");
  assert.equal((await widths())[0], 0.75);
  assert.equal((await contrast()).result, "passed");
  assert.ok(Math.abs(await pointed() - 2) < 0.01);
  await page.close();
});
