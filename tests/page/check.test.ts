// The 508 checker: what it fixes, what it catches, and whether an outside checker agrees.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { Dashboard, Result } from "../../src/index.ts";
import { start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const check = (page: Page) => page.evaluate(() => (window as unknown as { board: Dashboard }).board.check());
const only = (results: Result[], kind: Result["result"]) => results.filter(r => r.result === kind).map(r => r.rule);
const axeCode = await readFile(new URL("../../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const axe = async (page: Page) => {
  await page.evaluate(axeCode);
  return page.evaluate(async () => {
    type Found = { id: string; nodes: { target: unknown; failureSummary?: string }[] };
    const { violations, incomplete } = await (window as unknown as { axe: { run(where: string): Promise<{ violations: Found[]; incomplete: Found[] }> } }).axe.run("#charts");
    const short = (list: Found[]) => list.map(v => `${v.id}: ${JSON.stringify(v.nodes[0]!.target)} ${v.nodes[0]!.failureSummary}`);
    return { violations: short(violations), incomplete: short(incomplete) };
  });
};

for (const [name, options] of Object.entries({
  light: {}, dark: { colorScheme: "dark" }, phone: { viewport: { width: 320, height: 700 } }, "high contrast": { forcedColors: "active" },
} as const)) test(`nothing fails in ${name}, and axe agrees`, async () => {
  const { page, complaints } = await browser.open("/", options);
  await page.evaluate(() => (window as unknown as { board: Dashboard }).board.filter("department", ["Parks"]));
  const results = await check(page);
  assert.deepEqual(results.filter(r => r.result === "failed"), []);
  await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll("details").forEach(d => { d.open = true; }));
  assert.deepEqual((await axe(page)).violations, []);
  assert.deepEqual(complaints, [], "nothing is blocked or logged");
  await page.close();
});

test("a pale accent is fixed before it's drawn, and the report says so", async () => {
  const { page } = await browser.open("/?accent=ffe680");
  const results = await check(page);
  assert.deepEqual(only(results, "failed"), []);
  assert.ok(only(results, "fixed").includes("Accent color"));
  assert.deepEqual((await axe(page)).violations, []);
  await page.close();
});

test("planted problems are fixed or caught", async t => {
  const loose = await start("default-src * 'unsafe-inline'"); // The strict rules would block the planting.
  t.after(() => loose.stop());
  const { page } = await loose.open();
  const plant = (act: (root: ShadowRoot) => void) => page.evaluate(`(${act})(document.querySelector("#charts").shadowRoot)`);
  await plant(root => {
    root.querySelector<HTMLElement>(".title")!.style.color = "#cccccc";
    root.querySelector<HTMLElement>(".fill")!.style.backgroundColor = "#eeeeee";
    root.querySelector<HTMLElement>(".active")!.innerHTML = "<button style='min-height:0;height:12px;padding:0'>x</button>";
  });
  const first = await check(page);
  assert.deepEqual(only(first, "fixed"), ["Text contrast", "Shape contrast", "Target size"]);
  assert.deepEqual(only(first, "failed"), []);
  assert.deepEqual(only(await check(page), "fixed"), [], "once fixed, it stays fixed");

  await plant(root => {
    root.querySelector<HTMLElement>(".views")!.style.opacity = "0.4";
    root.querySelector(".foot")!.innerHTML = "<span onclick='1'>click</span><button></button><button tabindex='3'>first</button><h6>Too deep</h6><p id='same'></p><p id='same'></p><p aria-labelledby='nothing'>x</p>";
    root.querySelector("[data-view=trend] [data-summary]")!.textContent = "";
    root.querySelector("[data-view=bars] table")!.remove();
    root.querySelector("[role=status]")!.removeAttribute("role");
  });
  const second = await check(page);
  assert.deepEqual(only(second, "failed").sort(), ["Announcements", "Control names", "Every chart in words and as a table", "Heading order", "Keyboard order", "Keyboard reach", "Labels that point somewhere", "Text contrast", "Shape contrast"].sort());
  await page.close();
});

test("the page's own CSS can't get in", async () => {
  const { page } = await browser.open();
  assert.notEqual(await page.locator("#charts button").first().evaluate(b => getComputedStyle(b).fontSize), "6px");
  await page.close();
});
