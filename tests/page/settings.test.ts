// High contrast, less movement, and patterns on colors. The app, the page and the device can each ask for them.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, failed, SCREENS, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const board = (page: Page) => page.locator("#charts .board");
const isOn = async (page: Page, name: "high" | "still" | "textures") => { await page.evaluate(() => new Promise(requestAnimationFrame)); return board(page).evaluate((b, name) => b.hasAttribute(`data-${name}`), name); };
/** The charts hear about a change on the device in their own time. */
const device = async (page: Page, asked: Parameters<Page["emulateMedia"]>[0], name: "high" | "still") => { await page.emulateMedia(asked); await board(page).and(page.locator(`[data-${name}]`)).waitFor(); };
const tag = (page: Page, name: string, value: string) => page.evaluate(([name, value]) => { document.documentElement.setAttribute(name!, value!); }, [name, value]);

test("high contrast comes from the app, the page or the device, and nobody can turn down what another asked for", async () => {
  const { page } = await browser.open();
  assert.equal(await isOn(page, "high"), false);
  await page.evaluate(() => window.board.look({ contrast: "high" }));
  assert.equal(await isOn(page, "high"), true);
  await page.evaluate(() => window.board.look({ contrast: "auto" }));
  assert.equal(await isOn(page, "high"), false);
  await tag(page, "data-contrast", "high");
  assert.equal(await isOn(page, "high"), true);
  await tag(page, "data-contrast", "");
  assert.equal(await isOn(page, "high"), false);
  await device(page, { contrast: "more" }, "high");
  assert.equal(await isOn(page, "high"), true);
  await page.evaluate(() => window.board.look({ contrast: "auto" }));
  assert.equal(await isOn(page, "high"), true);
  await page.close();
});

test("anything that moves stops when the app, the page or the device asks", async () => {
  const { page } = await browser.open("/", { reducedMotion: "no-preference" });
  // Scrutable's own motion stops by itself, so this adds something that never does.
  await page.evaluate(() => {
    const moving = new CSSStyleSheet();
    moving.replaceSync("@keyframes spin { to { rotate: 1turn; } } .view { animation: spin 1s infinite; }");
    document.querySelector("#charts")!.shadowRoot!.adoptedStyleSheets.push(moving);
  });
  const moving = async () => { await isOn(page, "still"); return page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().length > 0); };
  assert.equal(await moving(), true);
  await page.evaluate(() => window.board.look({ motion: "reduced" }));
  assert.equal(await moving(), false);
  await page.evaluate(() => window.board.look({ motion: "auto" }));
  assert.equal(await moving(), true);
  await tag(page, "data-motion", "reduced");
  assert.equal(await moving(), false);
  await tag(page, "data-motion", "");
  await device(page, { reducedMotion: "reduce" }, "still");
  assert.equal(await moving(), false);
  await page.close();
});

for (const [name, options] of SCREENS)
  test(`patterns and high contrast pass both checkers in ${name}`, async () => {
    const { page, complaints } = await browser.open("/playground/", options);
    await page.getByRole("radio", { name: "Trail repairs" }).check();
    await page.getByLabel("Patterns on colors").check();
    await page.locator("#charts .piece").first().waitFor();
    for (const high of [false, true]) {
      await page.getByLabel("High contrast").setChecked(high);
      await page.locator("#charts .line-name").first().click();
      assert.deepEqual(await failed(page), [], `high contrast: ${high}`);
      assert.deepEqual(await axe(page, "body"), [], `high contrast: ${high}`);
    }
    assert.match((await page.locator("#code").textContent())!, /contrast: "high", textures: true/);
    assert.deepEqual(complaints, []);
    await page.close();
  });

test("each color in a donut gets its own pattern, and pictures keep them", async () => {
  const { page, complaints } = await browser.open("/playground/");
  await page.getByRole("radio", { name: "Trail repairs" }).check();
  await page.locator("#charts h3", { hasText: "Why repairs are open" }).waitFor();
  const save = async (kind: string) => {
    await page.getByRole("button", { name: "Menu: Why repairs are open" }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#charts").getByRole("button", { name: `Download picture (${kind})` }).click()]);
    return readFile(await file.path());
  };
  const showing = () => page.locator("#charts .texture:visible").evaluateAll(all => [...new Set(all.map(t => t.getAttribute("data-texture")))].sort());
  assert.deepEqual(await showing(), []);
  const plain = await save("PNG");
  assert.doesNotMatch((await save("SVG")).toString(), /<pattern/);
  await tag(page, "data-textures", "on");
  assert.equal(await isOn(page, "textures"), true);
  assert.deepEqual(await showing(), ["others", "series-1", "series-2", "series-3"]);
  assert.notDeepEqual(await save("PNG"), plain);
  const file = (await save("SVG")).toString();
  for (const name of await showing()) assert.ok(file.includes(`<pattern id="${name}"`) && file.includes(`fill="url(#${name})"`), `the picture has ${name}`);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("look changes only what it's sent", async () => {
  const { page } = await browser.open();
  const now = () => page.evaluate(() => { const b = document.querySelector("#charts")!.shadowRoot!.querySelector(".board") as HTMLElement; return [b.style.getPropertyValue("--series-1"), b.style.colorScheme, b.hasAttribute("data-textures")]; });
  await page.evaluate(() => window.board.look({ accent: "#185FA5", mode: "dark" }));
  const before = await now();
  await page.evaluate(() => window.board.look({ textures: true }));
  assert.deepEqual(await now(), [before[0], "dark", true]);
  await page.evaluate(() => window.board.look({ accent: undefined, textures: false }));
  assert.notEqual((await now())[0], before[0], "sending undefined goes back to normal");
  await page.close();
});

test("the app or the page can leave downloads or the check out of every Menu", async () => {
  const { page, complaints } = await browser.open(), menu = page.locator("#charts .view").first().getByRole("button", { name: /^Menu/ });
  const choices = () => page.locator("#charts .menu:not([hidden]) button:visible").allTextContents(), counts = () => page.evaluate(() => {
    const items = [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll<HTMLElement>(".menu li:not([hidden])")].map(i => i.textContent!);
    return [items.filter(t => t.startsWith("Copy")).length, items.filter(t => t.startsWith("Download")).length, items.filter(t => t === "Check 508").length];
  });
  const views = await page.locator("#charts .view").count();
  assert.deepEqual(await counts(), [3 * views, 3 * views, views]);
  await menu.click();
  await page.locator("#charts .menu:not([hidden]) button", { hasText: "Check 508" }).focus();
  await tag(page, "data-check", "off");
  await page.locator("#charts .menu:not([hidden])").waitFor({ state: "detached" });
  assert.equal(await menu.evaluate(b => (b.getRootNode() as ShadowRoot).activeElement === b), true, "focus goes back to the button");
  await tag(page, "data-downloads", "off");
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.deepEqual(await counts(), [3 * views, 0, 0]);
  await menu.click();
  assert.deepEqual(await choices(), ["Copy picture", "Copy table", "Copy as Markdown"]);
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(await failed(page), [], "the app can still run the check");
  await tag(page, "data-check", ""); await tag(page, "data-downloads", "");
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.deepEqual(await counts(), [3 * views, 3 * views, views]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a dashboard's own menu setting holds, whatever the page says, and mistakes are refused", async () => {
  const { page } = await browser.open("/try");
  const found = await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, element = document.getElementById("charts")!;
    const made = table({ source: "T", asOf: "2026-01-01", date: "d", columns: { d: { type: "date", label: "Day" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } } }, { d: ["2026-01-01"], n: [1] });
    const draw = (menu: object) => dashboard(element, { title: "T", table: made, views: [{ kind: "number", title: "N", value: "n" }], menu });
    document.documentElement.dataset.downloads = "on";
    await draw({ downloads: false });
    const shown = [...element.shadowRoot!.querySelectorAll(".menu li:not([hidden])")].map(i => i.textContent);
    const why = async (menu: object) => { try { await draw(menu); return ""; } catch (error) { return (error as Error).message; } };
    return { shown, wrong: await why({ downloads: "no" }), unknown: await why({ copies: false }) };
  });
  assert.deepEqual(found.shown, ["Copy picture", "Copy table", "Copy as Markdown", "Check 508"]);
  assert.equal(found.wrong, 'The menu\'s downloads is "no". Use true or false.');
  assert.match(found.unknown, /copies/);
  await page.close();
});

test("a name has the same color and pattern in every chart, before and after a filter", async () => {
  const { page } = await browser.open("/playground/");
  const looks = () => page.evaluate(() => {
    const root = document.querySelector("#charts")!.shadowRoot!, paint = (e: Element, name: "stroke" | "backgroundColor") => getComputedStyle(e)[name], view = (title: string) => [...root.querySelectorAll(".view")].find(v => v.querySelector("h3")!.textContent === title)!;
    return {
      lines: Object.fromEntries([...view("Employees over time").querySelectorAll(".line-name")].map(l => [l.textContent!.replace(/^✓ /, "").split(":")[0]!, paint(l.querySelector(".path")!, "stroke")])),
      // The Sankey chart has room for one more name than the trend. Its second column is the departments.
      flows: Object.fromEntries([...view("Where people came from, and the hours they work").querySelectorAll<HTMLElement>(".stages > :nth-child(2) .stage-name")].map(n => [n.querySelector(".text")!.textContent!.replace(/^✓ /, ""), getComputedStyle(root.querySelector(`.stop[data-name="${n.dataset.name}"]`)!).fill])),
      bars: Object.fromEntries([...view("Largest departments").querySelectorAll(".bar")].map(b => [b.querySelector(".label span:last-child")!.textContent!, paint(b.querySelector(".fill")!, "backgroundColor")])),
      places: Object.fromEntries([...view("Largest department from each state").querySelectorAll(".place")].map(p => [/: ([^,]+)/.exec(p.getAttribute("aria-label")!)![1]!, getComputedStyle(p.querySelector("path")!).fill])),
      textures: [...view("Largest departments").querySelectorAll<HTMLElement>(".fill")].map(f => f.dataset.texture),
    };
  });
  const agree = async (many: number, isAll = true) => {
    const { lines, bars, flows, places } = await looks(), named = Object.keys(lines).filter(n => !n.startsWith("Others")), rest = lines[Object.keys(lines).find(n => n.startsWith("Others"))!];
    assert.equal(named.length, many);
    for (const name of named) assert.equal(flows[name], lines[name], name);
    for (const [name, color] of Object.entries(bars)) if (isAll || name in lines) assert.equal(color, lines[name] ?? flows[name] ?? places[name] ?? rest, name);
  };
  await agree(4);
  assert.deepEqual((await looks()).textures.slice(0, 5), ["series-1", "series-2", "series-3", "series-4", "series-5"]);
  const fire = (await looks()).lines.Fire;
  await page.evaluate(() => window.board.filter("department", ["Transit", "Fire"]));
  // Bars keep the other names too, and no other chart has those.
  await agree(2, false);
  assert.equal((await looks()).lines.Fire, fire, "a filter doesn't change a color that stays");
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
  await page.close();
});

test("an app can give names their own colors, and the console says what changed", async () => {
  const { page } = await browser.open("/playground/"), said: string[] = [];
  page.on("console", m => said.push(m.text()));
  const colors = { department: { Fire: "#b3261e", Water: "#ffe680", Helth: "#000000" }, courses: { Safety: "#0f6e56" } };
  await page.evaluate(colors => { window.board.look({ colors }); window.board.look({ colors, textures: true }); }, colors);
  const bar = (name: string) => page.locator("#charts .bar", { hasText: name }).locator(".fill").evaluate(f => getComputedStyle(f).backgroundColor);
  assert.equal(await bar("Fire"), "rgb(179, 38, 30)");
  assert.equal(await page.locator("#charts .line-name", { hasText: "Fire" }).first().locator(".path").first().evaluate(l => getComputedStyle(l).stroke), "rgb(179, 38, 30)");
  assert.equal(await page.locator("#charts .piece").evaluateAll(all => all.some(p => getComputedStyle(p).fill === "rgb(15, 110, 86)")), true);
  assert.equal(said.length, 2, "each thing is said once");
  assert.match(said[0]!, /^Scrutable: #ffe680 for "Water" became #\w{6}, to reach a contrast of 3 to 1/);
  assert.match(said[1]!, /"department" has no "Helth"/);
  const report = await page.evaluate(() => window.board.check());
  assert.deepEqual(report.filter(r => r.result === "failed"), []);
  assert.ok(report.some(r => r.rule === "Category colors" && r.result === "fixed"));
  assert.match(await page.evaluate(() => { try { window.board.look({ colors: { employees: { Fire: "#000000" } } }); return ""; } catch (e) { return String(e); } }), /isn't a category or groups column/);
  await page.close();
});

test("the page's own font is used, even when it has a number in its name or arrives late", async t => {
  const own = await start("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'");
  t.after(() => own.stop());
  const { page, complaints } = await own.open("/try");
  await page.route("**/late.woff2", async route => { await new Promise(done => setTimeout(done, 400)); await route.fulfill({ contentType: "font/woff2", body: await readFile(new URL("../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-italic.woff2", import.meta.url)) }); });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    document.fonts.add(new FontFace("Late Sans 3", "url(/late.woff2)"));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Fonts", look: { font: "Late Sans 3", motion: "reduced" }, views: [{ kind: "overlap", title: "Overlap", value: "n", by: "groups" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Day" }, groups: { type: "groups", label: "Groups" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } }, { day: ["2026-12-31", "2026-12-31", "2026-12-31"], groups: [["Bus department"], ["Rail department"], ["Bus department", "Rail department"]], n: [42, 30, 18] }) });
  });
  const drawn = () => page.locator("#charts .overlap > svg").innerHTML(), before = await drawn();
  assert.match(await board(page).evaluate(e => getComputedStyle(e).fontFamily), /^"Late Sans 3", system-ui/);
  assert.equal(await page.evaluate(() => document.fonts.check('16px "Late Sans 3"')), false, "it hasn't arrived yet");
  await page.waitForFunction(old => document.querySelector("#charts")!.shadowRoot!.querySelector(".overlap > svg")!.innerHTML !== old, before);
  assert.equal(await page.evaluate(() => document.fonts.check('16px "Late Sans 3"')), true);
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});
