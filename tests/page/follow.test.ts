// Bars that go where a map stack goes, and a stack that ends with bars.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, startOnce } from "./open.ts";

const browser = startOnce();
/** A card, by the start of its title, which follows the map. */
const view = (page: Page, title: string) => page.locator("#charts .view").filter({ has: page.getByRole("heading", { name: new RegExp(`^${title}`) }) });

const HOMES: [county: string, homes: number][] = [["Franklin County, Ohio", 620], ["Holmes County, Ohio", 1220], ["Cuyahoga County, Ohio", 1820], ["Travis County, Texas", 2400], ["Harris County, Texas", 3000], ["Wake County, North Carolina", 90]];
type Row = { county: string; state: string; city: string; kind: string; homes: number; month?: string };
/** Each county has an old city with a third of its homes, and a new one with the rest. */
const ROWS: Row[] = HOMES.flatMap(([county, homes]) => ["Old", "New"].map(kind => ({ county, state: county.split(", ")[1]!, city: `${kind} ${county.split(" ")[0]}`, kind, homes: Math.round(homes * (kind === "Old" ? 1 : 2) / 3) })));
const MAP = { kind: "map", title: "Map", value: "homes", by: "county", layers: [{ places: "states" }, { places: "counties" }] }, STATES = { kind: "bars", title: "{level} with the most homes", value: "homes", by: "state" }, KINDS = { kind: "bars", title: "Kinds", value: "homes", by: "kind" };
/** Draws a dashboard, or gives back why it can't. */
const draw = (page: Page, views: object[], { rows = ROWS, ...more }: { rows?: object[]; [name: string]: unknown } = {}, hide?: object) => page.evaluate(async ({ views, rows, more, hide }) => {
  const { table, dashboard, usStates } = window.scrutable, { usCounties } = await import("/us-counties.js" as string), places = new Map<unknown, unknown>([["states", usStates], ["counties", usCounties]]);
  const category = (label: string) => ({ type: "category", label }), degrees = (label: string) => ({ type: "number", label, format: ".2f", across: "none", overTime: "all" });
  const all = { county: category("County"), state: category("State"), city: category("City"), level: category("Level"), kind: category("Kind"), month: { type: "date", label: "Month" }, lat: degrees("Latitude"), lon: degrees("Longitude"), homes: { type: "number", label: "Homes", format: ",.0f", across: "sum", overTime: "sum" } };
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Homes", look: { motion: "reduced" }, ...more, views: JSON.parse(JSON.stringify(views), (_, value) => places.get(value) ?? value),
      table: table({ source: "Test", asOf: "2026-12-31", ...("month" in rows[0]! && { date: "month" }), ...(hide && { hide }), columns: Object.fromEntries(Object.entries(all).filter(([name]) => name in rows[0]!)) } as never, rows as never) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, rows, more, hide });
const filter = (page: Page, column: string, names: string[]) => page.evaluate(([column, names]) => window.board.filter(column, names), [column, names] as const);
/** Every bar, with a star on the chosen ones. */
const bars = async (page: Page, title: string) => (await view(page, title).waitFor(), view(page, title)).locator(".bar:visible").evaluateAll(all => all.map(b => `${b.querySelector(".label")!.textContent!.replace("✓", "").trim()} ${b.querySelector(".amount")!.textContent}${b.getAttribute("aria-pressed") === "true" ? "*" : ""}`));

for (const worker of [undefined, "/scrutable-worker.js"]) test(`bars go from states to one state's counties when the map does, counting ${worker ? "in a worker" : "in the page"}`, async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await draw(page, [MAP, STATES, KINDS], worker ? { worker } : {}), "");
  assert.deepEqual(await bars(page, "States with the most homes"), ["Texas 5,400", "Ohio 3,660", "North Carolina 90"]);
  await view(page, "Map").locator('.place[aria-label^="Ohio"]').click();
  assert.deepEqual(await bars(page, "Counties with the most homes"), ["Ohio 3,660*", "Cuyahoga County 1,820", "Holmes County 1,220", "Franklin County 620"]);
  // A bar does what the map does.
  await view(page, "Counties with").getByRole("button", { name: /^Holmes/ }).click();
  await view(page, "Map").locator('.place[aria-label^="Holmes County"][aria-pressed=true]').waitFor();
  const chosen = ["Ohio 3,660*", "Cuyahoga County 1,820", "Holmes County 1,220*", "Franklin County 620"];
  assert.deepEqual(await bars(page, "Counties with"), chosen, "the state keeps its own number, and the other counties stay");
  assert.deepEqual(await bars(page, "Kinds"), ["New 813", "Old 407"], "every other chart is about the county");
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  // Other filters reach every bar.
  await filter(page, "kind", ["Old"]);
  assert.deepEqual(await bars(page, "Counties with"), ["Ohio 1,221*", "Cuyahoga County 607", "Holmes County 407*", "Franklin County 207"]);
  await filter(page, "kind", []);
  await view(page, "Counties with").getByRole("button", { name: /^Ohio/ }).click();
  assert.equal((await bars(page, "States with")).length, 3, "the state's own bar goes back to all of them");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("with two states chosen, the bars are all their counties", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, STATES]);
  await filter(page, "state", ["Ohio", "North Carolina"]);
  assert.deepEqual(await bars(page, "Counties with"), ["Cuyahoga County, Ohio 1,820", "Holmes County, Ohio 1,220", "Franklin County, Ohio 620", "Wake County, North Carolina 90"]);
  await page.close();
});

test("a large place's bar is cut short, and a line says so", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, STATES]);
  const cut = () => view(page, "Counties with").locator(".fill[data-cut]").count(), notes = () => view(page, "Counties with").locator("[data-summary]").innerText();
  await filter(page, "state", ["Ohio"]);
  assert.equal(await cut(), 1); assert.match(await notes(), /The bar for Ohio is cut short, to leave room for the rest\./);
  assert.deepEqual(await failed(page), []);
  // One that isn't much longer is on the same scale as the rest.
  await filter(page, "state", ["Texas"]);
  assert.equal(await cut(), 0); assert.doesNotMatch(await notes(), /cut short/);
  const [texas, harris] = await view(page, "Counties with").locator(".fill").evaluateAll(all => all.map(e => e.getBoundingClientRect().width));
  assert.ok(Math.abs(harris! / texas! - 3000 / 5400) < 0.02, `${harris} of ${texas}`);
  await page.close();
});

test("follow: false keeps the bars, and bars of counties never go up to the states", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, { ...STATES, title: "States", follow: false }, { ...STATES, title: "Counties", by: "county" }]);
  assert.equal((await bars(page, "Counties")).length, 6, "every county, before a state is chosen");
  await filter(page, "state", ["Ohio"]);
  assert.deepEqual(await bars(page, "States"), ["Texas 5,400", "Ohio 3,660*", "North Carolina 90"]);
  assert.deepEqual((await bars(page, "Counties")).slice(0, 2), ["Ohio 3,660*", "Cuyahoga County 1,820"]);
  await page.close();
});

const SITES = [["Capital", 35.78, -78.64, 50], ["Garner", 35.7, -78.6, 20], ["Asheville", 35.6, -82.55, 30], ["Dallas", 32.78, -96.8, 40]].map(([city, lat, lon, homes]) => ({ city, lat, lon, homes, kind: "Old" })), POINTS = { ...MAP, by: "city", at: { latitude: "lat", longitude: "lon" } };
test("follow: true starts at the map's first layer, when the data has only locations", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await draw(page, [{ ...POINTS, layers: [...MAP.layers, { dots: true }] }, { ...STATES, by: "city", follow: true }], { rows: SITES }), "");
  assert.deepEqual(await bars(page, "States with"), ["North Carolina 100", "Texas 40"]);
  await view(page, "States with").getByRole("button", { name: /^North/ }).click();
  await view(page, "Counties with").getByRole("button", { name: /^Wake/ }).click();
  assert.deepEqual(await bars(page, "Cities with"), ["North Carolina 100*", "Wake County 70*", "Capital 50", "Garner 20"]);
  await view(page, "Cities with").getByRole("button", { name: /^Garner/ }).click();
  assert.deepEqual(await bars(page, "Cities with"), ["North Carolina 100*", "Wake County 70*", "Capital 50", "Garner 20*"]);
  await page.close();
});

test("a location chosen somewhere else lights up the area it's in", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [POINTS, { ...STATES, by: "city", follow: true }], { rows: SITES, filters: ["city"] });
  await filter(page, "city", ["Garner", "Dallas"]);
  assert.deepEqual(await bars(page, "States with"), ["North Carolina 100*", "Texas 40*"]);
  await page.close();
});

test("a map stack can end with bars, for places without shapes", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await draw(page, [{ ...MAP, layers: [...MAP.layers, { bars: "city" }] }, STATES, KINDS]), "");
  const map = view(page, "Map");
  await map.locator('.place[aria-label^="Ohio"]').click();
  await map.locator('.place[aria-label^="Holmes County"]').focus(); await page.keyboard.press("Enter");
  await map.locator(".bar").first().waitFor();
  assert.deepEqual(await bars(page, "Map"), ["New Holmes 813", "Old Holmes 407"]);
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.className), "bar", "focus goes on to the bars");
  assert.deepEqual(await bars(page, "Cities with"), ["Ohio 3,660*", "Holmes County 1,220*", "New Holmes 813", "Old Holmes 407"]);
  await page.keyboard.press("Enter");
  assert.deepEqual(await bars(page, "Map"), ["New Holmes 813*", "Old Holmes 407"]); assert.deepEqual(await bars(page, "Kinds"), ["New 813", "Old 0"].slice(0, (await bars(page, "Kinds")).length));
  assert.match(await map.locator(".trail").innerText(), /Ohio[\s\S]*Holmes County[\s\S]*New Holmes/);
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  await map.getByRole("button", { name: "Table: Map" }).click();
  assert.match(await map.locator("table").innerText(), /City\s+Homes\s+New Holmes\s+813/);
  await map.getByRole("button", { name: "Table: Map" }).click();
  await map.locator(".trail button", { hasText: "All states" }).click();
  await map.locator('.place[aria-label^="Ohio"]').waitFor();
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the table has the larger place first, and says what each kind of place is", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, { ...STATES, title: "Homes by place" }]);
  await filter(page, "state", ["Ohio"]);
  await view(page, "Homes by place").getByRole("button", { name: /^Table/ }).click();
  const table = await view(page, "Homes by place").locator("table").innerText();
  assert.match(table, /State, county\s+Homes\s+Ohio\s+3,660\s+Cuyahoga County, Ohio\s+1,820/);
  await page.close();
});

test("a county far down the list shows with the ones around it, and the state stays on top", async () => {
  const { page } = await browser.open("/try");
  const names = await page.evaluate(async () => { const { usCounties } = await import("/us-counties.js" as string), { dashboard, table } = window.scrutable; void dashboard; void table; return JSON.stringify(usCounties).match(/[A-Z][A-Za-z ]+ County, Ohio/g)!.slice(0, 60); });
  await draw(page, [MAP, STATES], { rows: [...new Set(names)].map((county, i) => ({ county, state: "Ohio", homes: 1000 - i })) });
  await filter(page, "county", [names[40]!]);
  const list = await bars(page, "Counties with"), at = list.findIndex(b => b.endsWith("960*"));
  assert.match(list[0]!, /^Ohio /); assert.equal(list.length, 12); assert.ok(at > 3 && at < 9, String(at));
  const above = view(page, "Counties with").locator(".above");
  assert.match((await above.textContent())!, /^Show more names above .+ County, Ohio \(\d+\)$/);
  await above.click(); await page.locator("#charts [role=status]", { hasText: "names" }).waitFor();
  assert.ok((await bars(page, "Counties with")).length > 12);
  assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement !== null), true);
  await page.close();
});

test("the bars stay with the map while the dates play", async () => {
  const { page, complaints } = await browser.open("/try");
  await draw(page, [MAP, STATES, { kind: "trend", title: "Over time", value: "homes" }], { rows: ["2026-10", "2026-11"].flatMap((month, m) => ROWS.map(row => ({ ...row, month, homes: row.homes * (m + 1) }))) });
  await filter(page, "state", ["Ohio"]);
  await view(page, "Over time").getByRole("button", { name: "Go through the dates: Over time" }).click();
  await page.locator("#charts [role=status]", { hasText: "Oct 2026" }).waitFor();
  assert.deepEqual((await bars(page, "Counties with")).slice(0, 2), ["Ohio 3,660*", "Cuyahoga County 1,820"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("with small counts hidden, a small county says so under its state", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, STATES], { rows: [...ROWS.filter(r => r.state === "Ohio"), { ...ROWS[0]!, county: "Adams County, Ohio", homes: 2 }, { ...ROWS[0]!, county: "Allen County, Ohio", homes: 3 }] }, { below: 5, count: "homes" });
  await filter(page, "county", ["Holmes County, Ohio"]);
  const list = await bars(page, "Counties with");
  assert.equal(list.filter(b => /Hidden/.test(b)).length, 2, list.join()); assert.match(list[0]!, /^Ohio 3,665/);
  await page.close();
});

test("mistakes say what to do", async () => {
  const { page } = await browser.open("/try"), stack = (...layers: object[]) => draw(page, [{ ...MAP, layers }]);
  assert.match(await draw(page, [{ ...STATES, follow: true }]), /has follow: true, and there's no Map Stack on this dashboard with its places/);
  assert.match(await stack({ places: "states" }, { bars: "town" }), /bars: "town", which isn't a category column/);
  assert.match(await stack({ places: "counties" }, { bars: "county" }), /the map before it shows those already/);
  assert.match(await stack({ bars: "city" }), /only a layer of bars/);
  assert.match(await stack({ places: "states" }, { bars: "city" }, { places: "counties" }), /there's nothing to go into after those/);
  assert.match(await stack({ places: "counties" }, { bars: "city", tiles: "hexagons" }), /tiles/);
  assert.match(await draw(page, [{ kind: "number", title: "{level} here", value: "homes" }]), /\{level\}, which isn't something/);
  await page.close();
});

test("a smaller place chosen without its state never lists another state's places under it", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, STATES, { ...STATES, title: "Counties", by: "county" }]);
  await filter(page, "county", ["Holmes County, Ohio"]);
  assert.deepEqual(await bars(page, "States with"), ["Texas 5,400", "Ohio 3,660*", "North Carolina 90"], "every state, with its own one lit");
  assert.deepEqual((await bars(page, "Counties")).slice(0, 3), ["Harris County, Texas 3,000", "Travis County, Texas 2,400", "Cuyahoga County, Ohio 1,820"]);
  await draw(page, [{ ...MAP, layers: [...MAP.layers, { bars: "city" }] }, KINDS]);
  await filter(page, "city", ["New Holmes"]);
  assert.equal(await view(page, "Map").locator(".bar:visible").count(), 0, "the map doesn't go into a list of every city");
  // A filter that leaves one county goes into it, and choosing a city there stays.
  await draw(page, [{ ...MAP, layers: [...MAP.layers, { bars: "city" }] }, KINDS], { rows: ROWS.map(row => row.county.startsWith("Holmes") ? { ...row, kind: "Ours" } : row) });
  await filter(page, "kind", ["Ours"]);
  await view(page, "Map").getByRole("button", { name: /^New Holmes/ }).click();
  assert.deepEqual(await bars(page, "Map"), ["New Holmes 813*", "Old Holmes 407"]);
  // The same for bars beside the map.
  await draw(page, [MAP, STATES, KINDS], { rows: ROWS.map(row => row.state === "Ohio" ? { ...row, kind: "Ours" } : row) });
  await filter(page, "kind", ["Ours"]);
  await view(page, "Counties with").getByRole("button", { name: /^Holmes/ }).click();
  assert.deepEqual(await bars(page, "Counties with"), ["Ohio 3,660", "Cuyahoga County 1,820", "Holmes County 1,220*", "Franklin County 620"], "nobody chose the state, so its bar isn't pressed");
  await page.close();
});

test("a small county's hidden number can't be worked out from its state's bar", async () => {
  const { page } = await browser.open("/try");
  const rows = [["Franklin County, Ohio", 24], ["Cuyahoga County, Ohio", 16], ["Holmes County, Ohio", 2], ["Harris County, Texas", 50]].map(([county, homes]) => ({ county, homes, state: String(county).split(", ")[1] }));
  await draw(page, [MAP, STATES], { rows }, { below: 5, count: "homes" });
  await filter(page, "state", ["Ohio"]);
  const before = await bars(page, "Counties with");
  assert.deepEqual(before, ["Ohio 42*", "Franklin County 24", "Cuyahoga County Hidden", "Holmes County Hidden"]);
  await view(page, "Counties with").getByRole("button", { name: /^Holmes/ }).click();
  assert.deepEqual(await bars(page, "Counties with"), ["Ohio 42*", "Franklin County 24", "Cuyahoga County Hidden", "Holmes County Hidden*"], "42 - 24 - 16 would give it away");
  await page.close();
});

test("more names come in above a city that's far down a map's own list", async () => {
  const { page, complaints } = await browser.open("/try");
  const rows = Array.from({ length: 60 }, (_, i) => ({ state: "Ohio", city: `City ${String(i + 1).padStart(2, "0")}`, homes: 1000 - i }));
  await draw(page, [{ ...MAP, by: "state", layers: [{ places: "states" }, { bars: "city" }] }], { rows });
  await filter(page, "state", ["Ohio"]); await filter(page, "city", ["City 41"]);
  const many = () => view(page, "Map").locator(".bar:visible").count();
  assert.equal(await many(), 11);
  await view(page, "Map").getByRole("button", { name: /^Show more names above/ }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".bar").length > 40);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a column called level keeps its own tag, and names that look like tags are only names", async () => {
  const { page, complaints } = await browser.open("/try");
  const rows = ROWS.map((row, i) => ({ ...row, level: i % 2 ? "High" : "Low" }));
  await draw(page, [{ ...STATES, title: "{level} homes" }], { rows, filters: ["level"] });
  await filter(page, "level", ["High"]);
  await view(page, "High homes").waitFor();
  assert.match(await draw(page, [{ ...STATES, title: "{level:places} here" }]), /words after \{level\}/);
  assert.match(await draw(page, [MAP, { ...STATES, follow: "no" }]), /follow: "no"/);
  assert.match(await draw(page, [{ ...MAP, layers: [...MAP.layers, { bars: "state" }] }]), /shows those already/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a state whose total is below zero has a bar that stays on the scale", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [MAP, STATES], { rows: ROWS.map(row => ({ ...row, homes: -row.homes })) });
  await filter(page, "state", ["Ohio"]);
  await view(page, "Counties with").waitFor();
  const wide = await view(page, "Counties with").locator(".bar").evaluateAll(all => all.map(bar => { const a = bar.querySelector(".fill")!.getBoundingClientRect(), b = bar.querySelector(".track")!.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; }));
  assert.deepEqual(wide, [true, true, true, true]);
  await page.close();
});

test("a table of bars has every row that its chart has, and its own words leave out the larger place", async () => {
  const { page } = await browser.open("/try");
  const twelve = await page.evaluate(async () => (await import("/us-counties.js" as string)).usCounties.places.map((p: { name: string }) => p.name).filter((name: string) => name.endsWith(", Ohio")).slice(0, 12)) as string[];
  await draw(page, [MAP, { ...STATES, sentence: "The most is {value.highest}, in {name.highest}." }], { rows: twelve.map((county, i) => ({ county, state: "Ohio", homes: 100 - i })) });
  await filter(page, "state", ["Ohio"]);
  const card = view(page, "Counties with"); await card.waitFor();
  assert.match(await card.locator(".notes").textContent() ?? "", new RegExp(`The most is 100, in ${twelve[0]}`));
  await card.getByRole("button", { name: /^Table/ }).click();
  assert.equal(await card.locator("tbody tr").count(), 13); assert.doesNotMatch((await card.locator("caption").textContent())!, /First/);
  await page.close();
});

test("showing more below a chosen county keeps the ones above it out", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [{ ...STATES, title: "Cities", by: "city" }], { rows: Array.from({ length: 60 }, (_, i) => ({ city: `City ${i + 1}`, homes: 1000 - i })), filters: ["city"] });
  await filter(page, "city", ["City 31"]);
  await view(page, "Cities").getByRole("button", { name: /^Show more names below/ }).click();
  await view(page, "Cities").getByRole("button", { name: "Show fewer names" }).waitFor();
  assert.equal((await bars(page, "Cities"))[0], "City 26 975"); assert.match((await view(page, "Cities").locator(".above").textContent())!, /\(25\)/);
  await page.close();
});

test("a county's bar keeps its length on every date while they play", async () => {
  const { page } = await browser.open("/try");
  const rows = ["2026-09", "2026-10", "2026-11"].flatMap((month, m) => [["Franklin County, Ohio", 100], ["Holmes County, Ohio", 40 + 60 * m], ["Cuyahoga County, Ohio", 20 + 70 * m]].map(([county, homes]) => ({ month, county, state: "Ohio", homes })));
  await draw(page, [MAP, STATES, { kind: "trend", title: "Over time", value: "homes" }], { rows });
  await filter(page, "state", ["Ohio"]);
  const wide = () => view(page, "Counties with").locator("li", { hasText: "Franklin" }).locator(".fill").evaluate(e => Math.round(e.getBoundingClientRect().width)), seen: number[] = [];
  await view(page, "Over time").getByRole("button", { name: "Go through the dates: Over time" }).click();
  for (const month of ["Sep", "Oct", "Nov"]) {
    await page.locator("#charts [role=status]", { hasText: `${month} 2026` }).waitFor(); seen.push(await wide());
    if (month !== "Nov") await view(page, "Over time").getByRole("button", { name: /^Next/ }).click();
  }
  assert.equal(new Set(seen).size, 1, seen.join());
  await page.close();
});

test("a county chosen without its state lights up a state that's far down the list", async () => {
  const { page } = await browser.open("/try");
  const rows = await page.evaluate(async () => {
    const all = (await import("/us-counties.js" as string)).usCounties.places.map((p: { name: string }) => p.name) as string[], states = [...new Set(all.map(name => name.split(", ")[1]!))].slice(0, 30);
    return states.flatMap((state, i) => all.filter(name => name.endsWith(`, ${state}`)).slice(0, 3).map(county => ({ county, state, homes: 1000 - 10 * i })));
  });
  await draw(page, [MAP, STATES], { rows, filters: ["county"] });
  const last = rows.at(-1)!;
  await filter(page, "county", [last.county]);
  const seen = await bars(page, "States with");
  assert.ok(seen.some(bar => bar.startsWith(last.state) && bar.endsWith("*")), seen.join()); assert.ok(seen.every(bar => !bar.includes("County")), seen.join());
  await page.close();
});
