// High contrast, less movement, and patterns on colors. The app, the page and the device can each ask for them.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, SCREENS, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const board = (page: Page) => page.locator("#charts .board");
const isOn = async (page: Page, name: "high" | "still" | "textures") => { await page.evaluate(() => new Promise(requestAnimationFrame)); return board(page).evaluate((b, name) => b.hasAttribute(`data-${name}`), name); };
/** The charts hear about a change on the device in their own time. */
const device = async (page: Page, asked: Parameters<Page["emulateMedia"]>[0], name: "high" | "still") => { await page.emulateMedia(asked); await board(page).and(page.locator(`[data-${name}]`)).waitFor(); };
const tag = (page: Page, name: string, value: string) => page.evaluate(([name, value]) => { document.documentElement.setAttribute(name!, value!); }, [name, value]);
const failed = (page: Page) => page.evaluate(() => window.board.check().filter(r => r.result === "failed"));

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
  const { page } = await browser.open();
  // Nothing in Scrutable moves yet, so this adds something that does.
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
  await page.locator("#charts .piece").first().waitFor();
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
