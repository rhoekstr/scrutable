// Maps with levels: from states to counties to a dot for each location, and back up again.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, pickIn, said, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type Site = [name: string, lat: number, lon: number, n: number, kind: string];
const SITES: Site[] = [["Capital", 35.78, -78.64, 50, "Clinic"], ["Garner", 35.7, -78.6, 20, "Hospital"], ["Asheville", 35.6, -82.55, 30, "Clinic"], ["Dallas", 32.78, -96.8, 40, "Clinic"], ["Austin", 30.27, -97.74, 10, "Hospital"], ["Anchorage", 61.22, -149.9, 5, "Clinic"], ["Boise", 43.6, -116.2, 7, "Office"]], PARIS: Site = ["Paris", 48.86, 2.35, 3, "Clinic"];
const show = (page: Page, { sites = SITES, spec = {}, look = {}, deep = true, months = sites.map(() => "2026-12") }: { sites?: Site[]; spec?: object; look?: object; deep?: boolean; months?: string[] } = {}) => page.evaluate(async ({ sites, spec, look, deep, months }) => {
  const { table, dashboard, usStates } = window.scrutable, file = "/us-counties.js", { usCounties } = await import(file), col = (i: number) => sites.map(s => s[i]) as never, degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", filters: ["kind"], look: { motion: "reduced", ...look },
      views: [{ kind: "map", title: "Visits", value: "n", by: "site", at: { latitude: "lat", longitude: "lon" }, levels: deep ? [usStates, usCounties] : [usStates], ...spec }, { kind: "number", title: "All", value: "n" }, { kind: "bars", title: "Kinds", value: "n", by: "kind" }, { kind: "bars", title: "Sites", value: "n", by: "site" }, ...new Set(months).size > 1 ? [{ kind: "trend", title: "Months", value: "n" }] : []] as never,
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, site: { type: "category", label: "Site" }, kind: { type: "category", label: "Kind" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, n: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: months, site: col(0), lat: col(1), lon: col(2), n: col(3), kind: col(4) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { sites, spec, look, deep, months });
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

test("one level goes from states straight to dots", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, { deep: false }), "");
  await place(page, "Texas").click();
  assert.deepEqual(await trail(page), ["All states", "Texas"]);
  assert.deepEqual(await map(page).locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!.split(/[,:]/)[0]).sort()), ["Austin", "Dallas"]);
  await page.close();
});

test("every level passes both checkers, on each kind of screen and with patterns", async () => {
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

test("its table and full screen follow the level", async () => {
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

test("filters that leave nothing at a level still draw it", async () => {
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

test("coming back to a level doesn't give it a second tooltip", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page);
  await place(page, "Texas").click(); await map(page).getByRole("button", { name: "All states" }).click();
  await place(page, "North Carolina").hover();
  assert.match(await map(page).locator(":scope > .tip:visible").innerText(), /North Carolina/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("going back up lets go of the levels under it in every map, and says which steps are held", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  // Another filter holds the county open once the choice is gone, so its state has no button.
  await place(page, "North Carolina").click(); await place(page, "Wake County").click();
  await page.evaluate(() => window.board.filter("kind", ["Hospital"]));
  await map(page).getByRole("button", { name: "North Carolina", exact: true }).click();
  assert.deepEqual(await trail(page), ["All states", "North Carolina", "Wake County"]); assert.deepEqual(await map(page).locator(".trail button").allInnerTexts(), ["All states"]);
  await page.evaluate(async sites => {
    const { table, dashboard, usStates } = window.scrutable, [{ usCounties }, { usCongress }] = await Promise.all(["/us-counties.js", "/us-congress.js"].map(file => import(file))), col = (i: number) => sites.map(s => s[i]) as never, degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const, own = { kind: "map", value: "n", by: "site", at: { latitude: "lat", longitude: "lon" } } as const;
    window.board = await dashboard(document.getElementById("charts")!, { title: "Map", look: { motion: "reduced" }, views: [{ ...own, title: "Visits", levels: [usStates, usCounties] }, { ...own, title: "Districts", levels: [usStates, usCongress] }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, site: { type: "category", label: "Site" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, n: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: sites.map(() => "2026-12"), site: col(0), lat: col(1), lon: col(2), n: col(3) }) });
  }, SITES);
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
  assert.equal(await show(page, { spec: { by: "zip" } }), '"zip" isn\'t a category or groups column, so views can\'t split or filter by it. These are: site, kind.');
  await page.close();
});

test("levels that can't work are refused in plain words", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, why] of [[{ levels: [] }, /one to 4 sets of places with the largest first/], [{ levels: "states" }, /needs levels/], [{ at: undefined }, /has levels, so it needs at:/], [{ tiles: "hexagons" }, /has levels and tiles/], [{ shade: "n" }, /has levels and shade/], [{ across: "kind" }, /has levels and across/]] as const) assert.match(await show(page, { spec }), why);
  assert.match(await show(page, { sites: SITES.map(([a, lat, lon, ...rest]) => [a, lon / 2, lat, ...rest]) }), /has no locations in any state/);
  await page.close();
});
