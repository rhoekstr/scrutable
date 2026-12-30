// The 508 checker: what it fixes, what it catches, and whether an outside checker agrees.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { Result } from "../../src/index.ts";
import { start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const check = (page: Page) => page.evaluate(() => window.board.check());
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
  await page.evaluate(() => window.board.filter("department", ["Parks"]));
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
  assert.deepEqual(only(await check(page), "fixed"), only(first, "fixed"), "the record of fixes is kept");

  await plant(root => {
    root.querySelector<HTMLElement>(".views")!.style.opacity = "0.4";
    root.querySelector(".foot")!.innerHTML = "<span onclick='1'>click</span><button></button><button tabindex='3'>first</button><h6>Too deep</h6><p id='same'></p><p id='same'></p><p aria-labelledby='nothing'>x</p>";
    root.querySelector("[data-view=trend] [data-summary]")!.textContent = "";
    root.querySelector("[data-view=bars] table")!.remove();
    root.querySelector("[role=status]")!.removeAttribute("role");
  });
  const second = await check(page);
  assert.deepEqual(only(second, "failed").sort(), ["Announcements", "Control names", "In words and as a table", "Heading order", "Keyboard order", "Keyboard reach", "Labels that point somewhere", "Text contrast", "Shape contrast"].sort());
  await page.close();
});

test("each kind of problem is caught by its own rule", async () => {
  const { page } = await browser.open("/try");
  // Every problem is planted alone, checked, and taken back.
  const problems: Record<string, string> = {
    "More than color": `chart.querySelectorAll("path").forEach(p => { p.style.strokeDasharray = "none"; })`,
    "Nothing unreadable": `chart.append(document.createElement("canvas"))`,
    "Names match the words shown": `chart.querySelector("button").setAttribute("aria-label", "Something else")`,
    "Keyboard reach": `(() => { const s = document.createElement("span"); s.textContent = "Click me"; s.style.cursor = "pointer"; chart.append(s); })()`,
    "Reading order": `chart.style.order = "1"`,
    "Focus can be seen": `chart.querySelector("button").style.outline = "none"`,
    "Language": `root.querySelector(".board").removeAttribute("lang")`,
    "Nothing moves": `chart.animate([{ opacity: 1 }, { opacity: 0.99 }], { duration: 1e6, iterations: Infinity })`,
    "Fits a narrow screen": `(() => { const d = document.createElement("div"); d.style.width = "500px"; d.style.height = "9px"; chart.append(d); })()`,
    "Room for wider text": `(() => { const b = document.createElement("button"); b.textContent = "Wide words in a small box"; b.style.width = "14rem"; b.style.whiteSpace = "nowrap"; b.style.overflow = "hidden"; chart.append(b); })()`,
  };
  for (const [rule, act] of Object.entries(problems)) {
    await page.evaluate(() => { document.querySelector("#charts")!.remove(); const next = document.createElement("div"); next.id = "charts"; document.querySelector("main")!.append(next); });
    const failed = await page.evaluate(`(async () => {
      const { table, dashboard } = window.scrutable;
      const made = table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } },
        { m: ["2026-01", "2026-02", "2026-01", "2026-02"], c: ["A", "A", "B", "B"], n: [1, 2, 3, 4] });
      window.board = await dashboard(document.getElementById("charts"), { title: "T", table: made, views: [{ kind: "trend", title: "Count", value: "n", by: "c" }] });
      const failing = () => window.board.check().filter(r => r.result === "failed").map(r => r.rule);
      const before = failing(), root = document.getElementById("charts").shadowRoot, chart = root.querySelector("[data-view]");
      ${act};
      return [before, failing()];
    })()`);
    assert.deepEqual(failed, [[], [rule]], rule);
  }
  await page.close();
});

test("checking leaves the page and the focus as they were", async () => {
  const { page } = await browser.open();
  await page.locator("#charts button").nth(3).focus();
  const state = () => page.evaluate(() => { const root = document.querySelector("#charts")!.shadowRoot!; return [root.activeElement!.textContent, root.adoptedStyleSheets.length, root.host.clientWidth, scrollY]; });
  const before = await state();
  await check(page);
  assert.deepEqual(await state(), before);
  await page.close();
});

test("parts that a filter adds are fixed too, and dark mode starts fresh", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => { const root = document.querySelector("#charts")!.shadowRoot!, extra = new CSSStyleSheet(); extra.replaceSync(".active button { color: #bbbbbb; min-height: 10px; padding: 0; line-height: 1; }"); root.adoptedStyleSheets = [...root.adoptedStyleSheets, extra]; });
  await page.evaluate(() => window.board.filter("department", ["Parks"]));
  const chip = page.locator("#charts .active button").first();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".active button")!.style.color !== "");
  assert.ok((await chip.boundingBox())!.height >= 24);
  await page.emulateMedia({ colorScheme: "dark" });
  const results = await check(page);
  assert.deepEqual(only(results, "failed"), []);
  assert.ok(["Text contrast", "Target size"].every(rule => only(results, "fixed").includes(rule)));
  await page.close();
});

test("text at twice the size still fits", async () => {
  const { page } = await browser.open("/", { viewport: { width: 1280, height: 900 } });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert.deepEqual((await check(page)).filter(r => r.result === "failed"), []);
  await page.close();
});

test("the page's own CSS can't get in", async () => {
  const { page } = await browser.open();
  assert.notEqual(await page.locator("#charts button").first().evaluate(b => getComputedStyle(b).fontSize), "6px");
  await page.close();
});
