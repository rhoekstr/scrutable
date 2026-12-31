// Maps of tiles: hexagons, circles and squares, for places and for other names.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { placesFrom } from "../../src/data/places.ts";
import { usStates } from "../../src/places/us-states.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const HEX = { kind: "map", title: "Tiles", value: "n", by: "state", tiles: "hexagons", places: true }, NAMES = { kind: "map", title: "Teams", value: "n", by: "team", tiles: "circles" }, BARS = { kind: "bars", title: "Bars", value: "n", by: "team" };
const STATES = usStates.places.slice(0, 51).map(p => p.name), TEAMS = ["Research and policy", "Field", "Data", "Legal", "People", "Grants", "Team 10", "Team 9"];
const show = (page: Page, views: object[], teams = TEAMS) => page.evaluate(async ({ views, states, teams }) => {
  const { table, dashboard, usStates } = window.scrutable;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", look: { motion: "reduced" }, views: views.map(v => "places" in v && v.places === true ? { ...v, places: usStates } : v) as DashboardSpec["views"],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, state: { type: "category", label: "State" }, team: { type: "category", label: "Team" }, n: { type: "number", label: "Grants", format: ",.0f", across: "sum", overTime: "sum" } } },
        { month: Array.from({ length: 204 }, () => "2026-12"), state: Array.from({ length: 204 }, (_, i) => states[i % states.length]!), team: Array.from({ length: 204 }, (_, i) => teams[i % teams.length]!), n: Array.from({ length: 204 }, (_, i) => i * 7 % 101 + 1) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, states: STATES, teams });
const labels = (page: Page, title: string) => view(page, title).locator(".place text").allTextContents();

test("tiles pass both checkers on every screen, and each says its place and number", async () => {
  for (const [name, options] of SCREENS) {
    const { page, complaints } = await browser.open("/try", options);
    assert.equal(await show(page, [HEX, { ...HEX, title: "By team", tiles: "squares", across: "team" }, NAMES]), "");
    assert.deepEqual([await failed(page), await axe(page), complaints], [[], [], []], name);
    const said = await view(page, "Tiles").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!));
    assert.equal(said.length, 51); assert.deepEqual(said.filter(s => !/^[A-Z][A-Za-z].*, [A-Z]{2}: \d+$/.test(s)), [], name);
    assert.equal((await labels(page, "Tiles")).filter(Boolean).length, 51, `${name}: every tile has its letters`);
    await page.close();
  }
});

test("names that aren't places go in order, and a long one is cut short only where it's drawn", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1280, height: 900 } });
  await show(page, [NAMES, BARS]);
  // On the page they're in the same order as the tiles, because a screen reader and Page Down follow that one.
  assert.deepEqual(await labels(page, "Teams"), ["Data", "Field", "Grants", "Legal", "People", "Research and policy", "Team 9", "Team 10"]);
  const boxes = await view(page, "Teams").locator(".place").evaluateAll(all => all.map(p => { const { left, top } = p.querySelector("path")!.getBoundingClientRect(); return { name: p.getAttribute("aria-label")!.split(":")[0]!, left: Math.round(left), top: Math.round(top) }; }));
  assert.deepEqual(boxes.sort((a, b) => a.top - b.top || a.left - b.left).map(b => b.name), ["Data", "Field", "Grants", "Legal", "People", "Research and policy", "Team 9", "Team 10"]);
  await view(page, "Teams").getByRole("button", { name: /^Info/ }).click();
  const info = await view(page, "Teams").innerText();
  assert.match(info, /in order by name/); assert.doesNotMatch(info, /Map shapes/);
  await show(page, [NAMES], ["A name so long that no tile on any screen could ever hold all of it", "B"]);
  assert.match((await labels(page, "Teams"))[0]!, /^A name so.*…$/);
  assert.match((await view(page, "Teams").locator(".place").first().getAttribute("aria-label"))!, /^A name so long that no tile on any screen could ever hold all of it: \d/, "it's said once, and in full");
  await page.close();
});

test("names that differ only in capitals each get a tile, as they each get a bar", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [NAMES, BARS], ["Data", "data", "Legal"]), "");
  assert.deepEqual((await labels(page, "Teams")).toSorted(), ["Data", "Legal", "data"]);
  await page.close();
});

test("a name on two lines stays in its tile when there's room for one, and a filter doesn't make its lines again", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 220, height: 900 } });
  await show(page, [NAMES, BARS], ["Field planning", "Research and policy", "Administration and compliance"]);
  const name = view(page, "Teams").locator('.place[aria-label^="Field planning"]'), lines = () => name.locator("tspan").count();
  const off = () => name.evaluate(p => { const [tile, words] = ["path", "text"].map(s => p.querySelector(s)!.getBoundingClientRect()) as [DOMRect, DOMRect]; return Math.hypot(tile.x + tile.width / 2 - words.x - words.width / 2, tile.y + tile.height / 2 - words.y - words.height / 2); });
  assert.ok(await lines() > 1); assert.ok(await off() < 3);
  const line = await name.locator("tspan").first().elementHandle();
  await page.evaluate(() => window.board.filter("team", ["Research and policy"]));
  assert.ok(await line!.evaluate(l => l.isConnected), "the same line is still there");
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.waitForFunction(() => ![...document.querySelector("#charts")!.shadowRoot!.querySelectorAll('.place[aria-label^="Field planning"] tspan')].length);
  assert.ok(await off() < 3, `${await off()} px away`);
  await page.close();
});

test("the arrow keys go to the tile beside, and choosing one filters every chart", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1280, height: 900 } });
  await show(page, [HEX, { kind: "number", title: "All", value: "n" }]);
  const now = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement!.getAttribute("aria-label")!.split(",")[0]), all = await view(page, "All").innerText();
  await view(page, "Tiles").locator(".place[tabindex='0']").focus();
  await page.keyboard.type("Flor"); assert.equal(await now(), "Florida");
  await page.keyboard.press("ArrowUp"); assert.ok(["Alabama", "Georgia"].includes((await now())!), await now());
  await page.keyboard.press("ArrowDown"); assert.equal(await now(), "Florida");
  await page.keyboard.press("Enter");
  await page.waitForFunction(before => document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>("[data-view=number]")!.innerText !== before, all);
  assert.equal(await view(page, "Tiles").locator(".place").count(), 51, "every tile stays");
  // The same keys go through real shapes, where the place straight up comes before one to the side.
  await show(page, [{ ...HEX, tiles: undefined }]);
  await view(page, "Tiles").locator(".place[tabindex='0']").focus();
  await page.keyboard.type("Misso"); assert.equal(await now(), "Missouri");
  await page.keyboard.press("ArrowUp"); assert.equal(await now(), "Iowa");
  await page.close();
});

test("its words are about tiles, and its picture has them", async () => {
  const { page } = await browser.open("/try");
  await show(page, [HEX]);
  const chart = view(page, "Tiles");
  assert.doesNotMatch(await chart.innerText(), /Not to scale/);
  await chart.getByRole("button", { name: /^Info/ }).click();
  assert.match(await chart.innerText(), /Every state is a tile of the same size, about where it is on a map/); assert.match(await chart.innerText(), /US Census Bureau/);
  assert.match(await chart.innerText(), /Alaska, .* are at the lower left instead\./);
  await chart.getByRole("button", { name: /^Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name: /SVG/ }).first().click()]), text = await readFile((await file.path())!, "utf8");
  assert.ok((text.match(/>(FL|CA|ME|AK)</g) ?? []).length >= 4);
  // A name on two lines stays on two lines there.
  await show(page, [NAMES]);
  await view(page, "Teams").getByRole("button", { name: /^Menu/ }).click();
  const [names] = await Promise.all([page.waitForEvent("download"), view(page, "Teams").getByRole("button", { name: /SVG/ }).first().click()]), said = await readFile((await names.path())!, "utf8");
  const lines = await view(page, "Teams").locator('.place[aria-label^="Research"] tspan').allTextContents();
  assert.equal(lines.join(""), "Research and policy"); assert.ok(lines.length > 1);
  for (const line of lines.filter(l => l.trim())) assert.ok(said.includes(`>${line}<`), line);
  assert.doesNotMatch(said, />Research and policy</);
  await page.close();
});

test("a name on several lines can be read on its color, and goes with its tile when the size changes", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 900 } });
  assert.equal(await show(page, [{ ...NAMES, tiles: "squares", by: "state", across: "team" }], ["One"]), ""); // One color, dark enough that its words are white.
  // The checker judges each line by the tile it's on, and not by the page behind it.
  const colors = await view(page, "Teams").locator(".place").evaluateAll(all => all.map(p => [...p.querySelectorAll("text, tspan")].map(t => getComputedStyle(t).fill)));
  assert.ok(colors.some(all => all.length > 2)); assert.deepEqual(colors.filter(all => new Set(all).size > 1), []);
  assert.deepEqual(await failed(page), []);
  await show(page, [NAMES], ["Team 9", "Team 10", "A much longer name for a team"]);
  const lines = () => view(page, "Teams").locator('.place[aria-label^="Team 9"] tspan').count(), text = (percent: number) => page.evaluate(percent => { const sheet = new CSSStyleSheet(); sheet.replaceSync(`html { font-size: ${percent}% }`); document.adoptedStyleSheets = [sheet]; }, percent);
  await text(200); await page.waitForTimeout(300); assert.ok(await lines() > 1, "it's on two lines");
  await text(100); await page.waitForTimeout(300); assert.equal(await lines(), 0, "and then on one");
  assert.ok(await view(page, "Teams").locator(".place").evaluateAll(all => all.every(p => { const tile = p.querySelector("path")!.getBoundingClientRect(), text = p.querySelector("text")!.getBoundingClientRect(); return text.left >= tile.left && text.right <= tile.right && text.top >= tile.top && text.bottom <= tile.bottom; })), "every name is in its own tile");
  await page.close();
});

test("the keyboard goes through names in the order they're drawn, and names can differ only in capitals", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [NAMES], ["Team 10", "Team 2", "Team 1", "team 1", "abcdef" + "😀".repeat(30)]), "");
  const now = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement!.getAttribute("aria-label")!.split(/[:,]/)[0]), seen: (string | undefined)[] = [];
  await view(page, "Teams").locator(".place[tabindex='0']").focus();
  for (const key of ["Home", "PageDown", "PageDown", "PageDown", "PageDown"]) { await page.keyboard.press(key); seen.push(await now()); }
  assert.deepEqual(seen.slice(1), ["team 1", "Team 1", "Team 2", "Team 10"]);
  assert.ok((await labels(page, "Teams")).every(label => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(label)), "no emoji is cut in half");
  await page.close();
});

test("tiles that can't be drawn are refused with a reason", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [{ ...HEX, regions: false }]), "", "a setting that's off does no harm");
  assert.match(await show(page, [{ ...HEX, by: "team" }]), /can't find any names from "team" on its map.*leave out places, and their tiles go in order by name\.$/);
  for (const [spec, why] of [[{ ...HEX, tiles: "stars" }, /Use hexagons, circles or squares/], [{ ...HEX, regions: true }, /Leave out regions, or leave out tiles/], [{ ...HEX, at: { latitude: "n", longitude: "n" } }, /Leave out tiles, or leave out at/], [{ ...NAMES, apart: ["Data"] }, /Leave out apart, or add places/], [{ ...HEX, tiles: undefined, places: undefined }, /needs places.*use tiles: "squares" and leave out places/], [{ ...BARS, tiles: "squares" }, /can't have tiles/]] as const) assert.match(await show(page, [spec]), why);
  assert.match(await show(page, [NAMES], Array.from({ length: 201 }, (_, i) => `T${i}`)), /would have 201 tiles, and there's room for 200/);
  // Empty tiles and the ones at the lower left count too.
  const wards = Array.from({ length: 206 }, (_, i) => `W${i}`), square = (name: string, i: number) => { const x = i % 20, y = Math.floor(i / 20); return { properties: { name }, geometry: { type: "Polygon", coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] } }; };
  const places = placesFrom({ data: { features: wards.map(square) }, name: "name", source: "S", what: "ward", apart: wards.slice(200) });
  assert.match(await show(page, [{ ...NAMES, places }], [...wards.slice(0, 189), ...wards.slice(200)]), /would have 206 tiles, and there's room for 200/);
  await page.close();
});

/** Tiles from this data and these shapes, and what goes wrong. */
const from = (page: Page, view: object, rows: [name: string, kind: string, n: number][], { hide, shapes }: { hide?: number; shapes?: string[] } = {}) => page.evaluate(async ({ view, rows, hide, shapes }) => {
  const { table, dashboard, placesFrom } = window.scrutable;
  try {
    const places = shapes && placesFrom({ name: "name", code: "code", source: "Test", what: "place", data: { features: shapes.map((name, i) => ({ properties: { name, code: name }, geometry: { type: "Polygon", coordinates: [[[i, 0], [i + 1, 0], [i + 1, 1], [i, 1], [i, 0]]] } })) } });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", look: { motion: "reduced" }, views: [{ kind: "map", title: "Tiles", value: "n", by: "name", tiles: "squares", ...view, ...(places && { places }) }] as DashboardSpec["views"],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "n" } }), columns: { month: { type: "date", label: "Month" }, name: { type: "category", label: "Name" }, kind: { type: "category", label: "Kind" }, n: { type: "number", label: "Grants", format: ",.0f", across: "sum", overTime: "sum" } } } as Parameters<typeof table>[0],
        { month: rows.map(() => "2026-12"), name: rows.map(r => r[0]), kind: rows.map(r => r[1]), n: rows.map(r => r[2]) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { view, rows, hide, shapes });

test("names and places from a file are only words, in the tiles, the picture and the numbers", async () => {
  // The security rules stop the page from reading a picture as markup, so an empty page does that.
  const { page, complaints } = await browser.open("/try"), asked: string[] = [], { page: reader } = await browser.open("/try");
  await reader.goto("about:blank");
  page.on("request", r => { if (!/^(blob|data):/.test(r.url())) asked.push(r.url()); });
  const names = [`"><img src=x onerror="window.hit=1">`, "</text><script>window.hit=1</script>", "red;background:url(//example.com/a)", `=HYPERLINK("https://example.com","b")`, "__proto__", "constructor", "two\nlines", "\u202Eback\u0001wards"];
  for (const shapes of [undefined, names]) {
    assert.equal(await from(page, {}, names.map((name, i) => [name, "x", i + 1]), { ...(shapes && { shapes }) }), "");
    const said = await view(page, "Tiles").locator(".place").evaluateAll(all => all.map(p => p.getAttribute("aria-label")!));
    for (const [i, name] of names.entries()) assert.ok(said.some(s => s.startsWith(name) && s.endsWith(`: ${i + 1}`)), JSON.stringify([name, said]));
    await view(page, "Tiles").locator(".place").first().hover(); await page.mouse.move(0, 0);
    await view(page, "Tiles").getByRole("button", { name: /^Table/ }).click();
    const save = async (name: string) => { await view(page, "Tiles").getByRole("button", { name: /^Menu/ }).click(); const [file] = await Promise.all([page.waitForEvent("download"), view(page, "Tiles").getByRole("button", { name }).click()]); return readFile(await file.path(), "utf8"); };
    const svg = await save("Download picture (SVG)"), csv = await save("Download numbers (CSV)");
    assert.match(csv, /'=HYPERLINK/); assert.doesNotMatch(csv, /(^|,)"?=/m);
    const read = await reader.evaluate(text => { const made = new DOMParser().parseFromString(text, "image/svg+xml"); return { isWrong: !!made.querySelector("parsererror"), tags: [...new Set([...made.querySelectorAll("*")].map(e => e.localName))], ways: [...made.querySelectorAll("*")].flatMap(e => [...e.attributes]).filter(a => /^on|href/i.test(a.name)).map(a => a.name) }; }, svg);
    assert.equal(read.isWrong, false); assert.deepEqual([read.tags.filter(tag => /^(img|image|script|a|foreignObject|use)$/.test(tag)), read.ways], [[], []]);
    assert.deepEqual([await page.evaluate(() => "hit" in window), await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll("img, script, [style*=url]").length), asked, complaints], [false, 0, [], []]);
  }
  await reader.close(); await page.close();
});

test("a tile never gives away a count that's hidden", async () => {
  const { page } = await browser.open("/try"), names = ["Ash", "Bay", "Cove", "Dell", "Elm"];
  // Two small counts trade places, so the totals stay the same. If anything on the page is different, it tells which is which.
  const look = async (view_: object, small: [number, number], shapes?: string[]) => {
    assert.equal(await from(page, view_, names.flatMap((name, i): [string, string, number][] => [[name, "x", [small[0], small[1], 40, 50, 60][i]!], [name, "y", 0]]), { hide: 5, ...(shapes && { shapes }) }), "");
    const tile = view(page, "Tiles").locator(".place").filter({ has: page.locator("path") }), tips: string[] = [];
    for (let i = 0; i < 5; i++) { await tile.nth(i).hover(); tips.push(await view(page, "Tiles").locator(".tip").innerText()); }
    await page.mouse.move(0, 0);
    const said = await tile.evaluateAll(all => all.map(p => p.getAttribute("aria-label")!));
    assert.equal(said.filter(s => /hidden/i.test(s)).length >= 2, true, said.join("; ")); assert.deepEqual(said.filter(s => /^(Ash|Bay).*: [\d.]/.test(s)), []);
    return { tips, page: (await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.innerHTML)).replace(/scrutable-\d+/g, "id") };
  };
  for (const view_ of [{}, { across: "kind" }]) for (const shapes of [undefined, names]) assert.deepEqual(await look(view_, [2, 4], shapes), await look(view_, [4, 2], shapes));
  await page.close();
});

test("very long names and hundreds of words don't freeze tiles", async () => {
  const { page } = await browser.open("/try"), long = [...Array.from({ length: 100 }, (_, i) => `${i} ${"word ".repeat(2000)}`), ...Array.from({ length: 100 }, (_, i) => `${i}${"w".repeat(10_000)}`)];
  const started = performance.now(); assert.equal(await from(page, {}, long.map(name => [name, "x", 1])), "");
  const took = performance.now() - started;
  assert.equal(await view(page, "Tiles").locator(".place").count(), 200); assert.ok(took < 20_000, `${Math.round(took)} ms`);
  await page.close();
});
