// The Info button, the Menu and everything in it.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { said, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const view = (page: Page, title: string) => page.locator("#charts .view", { has: page.getByRole("heading", { name: title, exact: true }) });
const open = async (page: Page, title: string, what: "Info" | "Menu") => { await page.getByRole("button", { name: `${what}: ${title}`, exact: true }).click(); return view(page, title); };
const focusName = (page: Page) => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return e?.getAttribute("aria-label") ?? e?.textContent; });
async function save(page: Page, title: string, choice: string) {
  const chart = await open(page, title, "Menu"), waiting = page.waitForEvent("download");
  await chart.getByRole("button", { name: choice }).click();
  const file = await waiting;
  return { name: file.suggestedFilename(), body: await readFile(await file.path()) };
}

test("Info says where the number comes from, and keeps up with the filters", async () => {
  const { page, complaints } = await browser.open();
  const chart = await open(page, "Average pay by department", "Info"), facts = async () => Object.fromEntries(await chart.locator("dl > div").evaluateAll(all => all.map(d => [d.children[0]!.textContent, d.children[1]!.textContent])));
  const first = await facts();
  assert.match(first.Source!, /^.+\. Data as of \w+ \d+, 2026\.$/);
  assert.match(first["How it's made"]!, /divided by .+\. Each is added up first\. Things counted at a moment use only the latest date\.$/);
  assert.equal(first["Filters in use"], "None.");
  assert.equal(first.Dates, "Dec 2026.");
  await page.evaluate(() => window.board.filter("department", ["Parks"]));
  await page.evaluate(() => window.board.filter("job", ["Field"]));
  assert.equal((await facts())["Filters in use"], "Department: Parks; Kind of job: Field. This chart still shows every choice in Department, so you can compare them.");
  const trend = await open(page, "Employees over time", "Info");
  assert.match((await trend.locator("dl").textContent())!, /Your choices and the next largest are shown, 5 in all\. The other 5 are added up as "All others"\./);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("Info and Menu work by keyboard, and give focus back", async () => {
  const { page } = await browser.open();
  const menu = page.getByRole("button", { name: "Menu: Employees now", exact: true }), info = page.getByRole("button", { name: "Info: Employees now", exact: true });
  await info.focus();
  await page.keyboard.press("Enter");
  assert.equal(await info.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await info.getAttribute("aria-expanded"), "false");
  assert.equal(await focusName(page), "Info: Employees now");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  assert.equal(await focusName(page), "Download picture (PNG)");
  await page.keyboard.press("Escape");
  assert.equal(await focusName(page), "Menu: Employees now");

  await page.keyboard.press("Enter");
  for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".menu")!.hidden);
  assert.equal(await menu.getAttribute("aria-expanded"), "false", "moving on closes the menu, so it never covers what has focus");
  assert.equal(await focusName(page), "Show as a table");

  // Closing a panel from inside it doesn't lose focus either.
  await info.click();
  await view(page, "Employees now").getByRole("button", { name: "Close" }).click();
  assert.equal(await focusName(page), "Info: Employees now");
  await page.close();
});

test("a CSV has full numbers, and its notes come after the table", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, number = { type: "number", label: "Money", format: "$,.1f millions", across: "sum", overTime: "last" } as const;
    const made = table({ source: "Test, Inc.", asOf: "2026-02-28", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: number } },
      { m: ["2026-01", "2026-02", "2026-02", "2026-02", "2026-02"], c: ["A", "A", '=HYPERLINK("x")', "B", "-C"], n: [1, 4234567.89, 0.1 + 0.2, null, -5] });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", table: made, views: [{ kind: "bars", title: "Money: by kind", value: "n", by: "c" }] });
  });
  const { name, body } = await save(page, "Money: by kind", "Download numbers (CSV)");
  assert.equal(name, "money-by-kind-2026-02-28.csv");
  assert.deepEqual(body.toString("utf8").split("\r\n"), [
    "\ufeffKind,Money", "A,4234567.89", `"'=HYPERLINK(""x"")",0.3`, "'-C,-5", "B,", "",
    "Title,Money: by kind", '"Shows","Money, in millions of dollars. Feb 2026"'.replace('"Shows"', "Shows"), "Filters,None",
    `Summary,"Highest: A, with 4.2 million dollars. Lowest: -C, with between 0 and minus 0.1 million dollars. Some of the numbers behind this are missing."`, `Source,"Test, Inc. Data as of Feb 28, 2026."`, "",
  ]);
  await page.close();
});

test("pictures are made under strict rules, and carry the title, filters and source", async () => {
  const { page, complaints } = await browser.open();
  await page.evaluate(() => window.board.filter("job", ["Field"]));
  for (const title of ["Employees over time", "Largest departments", "Average pay now"]) {
    const picture = await save(page, title, "Download picture (SVG)"), text = picture.body.toString("utf8");
    assert.match(picture.name, /\.svg$/);
    const read = await page.evaluate(source => {
      const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement, width = Number(root.getAttribute("width"));
      return { tag: root.tagName, width, title: root.querySelector("title")?.textContent, words: [...root.querySelectorAll("text")].map(t => t.textContent).join(" "), shapes: root.querySelectorAll("path").length };
    }, text).catch(() => undefined);
    const words = read?.words ?? [...text.matchAll(/<text[^>]*>([^<]*)/g)].map(m => m[1]).join(" ");
    for (const part of [title, "Filters: Kind of job: Field.", "Source: ", "Data as of"]) assert.ok(words.includes(part), `${title} has "${part}": ${words}`);
    assert.doesNotMatch(text, /var\(|NaN|undefined/);

    const png = await save(page, title, "Download picture (PNG)");
    assert.equal(png.body.subarray(1, 4).toString(), "PNG");
    assert.ok(png.body.readUInt32BE(16) >= 800 && png.body.length > 10_000, `${png.body.readUInt32BE(16)} wide, ${png.body.length} bytes`);
  }
  assert.deepEqual(complaints.filter(c => !c.includes("TrustedHTML") && !c.includes("TrustedType")), []);
  assert.equal(await page.locator("#charts .view p.soft", { hasText: "Filters:" }).count(), 0, "nothing extra is left on the page");
  await page.close();
});

test("a copied table is a real table, with its notes", async () => {
  const { page } = await browser.open("/", { permissions: ["clipboard-read", "clipboard-write"] });
  const chart = await open(page, "Hires by area", "Menu");
  await chart.getByRole("button", { name: "Copy table" }).click();
  await chart.locator(".tools .soft", { hasText: "Table copied" }).waitFor();
  assert.equal(await said(page), "Hires by area: Table copied.");
  assert.equal(await focusName(page), "Menu: Hires by area");
  const { rich, plain } = await page.evaluate(async () => { const [item] = await navigator.clipboard.read(); return { rich: await (await item!.getType("text/html")).text(), plain: await (await item!.getType("text/plain")).text() }; });
  assert.match(rich, /<caption>Hires by area<\/caption>.*<th scope="col">Hires<\/th>.*<th scope="row">North<\/th>/s);
  assert.match(plain, /^Area\tHires\n\w+\t[\d,]+\n.*\n\nTitle: Hires by area\nShows: .*\nFilters: None\n/s);
  await page.close();
});

test("when the browser refuses to copy, it says so", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new Error("no")); });
  await (await open(page, "Hires by area", "Menu")).getByRole("button", { name: "Copy table" }).click();
  await page.waitForFunction(() => /didn't work/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!));
  await page.close();
});

test("Check 508 covers one chart, and shows its results there", async () => {
  const { page } = await browser.open("/?accent=ffe680");
  const chart = await open(page, "Employees over time", "Menu");
  await chart.getByRole("button", { name: "Check 508" }).click();
  assert.equal(await focusName(page), "508 check: Employees over time");
  const text = (await chart.locator(".panel:not([hidden])").innerText()).replace(/\s+/g, " ");
  assert.match(text, /508 check: 4 for a person to test, 1 fixed, \d+ passed\./);
  assert.match(text, /Accent color\. #ffe680 became/);
  assert.doesNotMatch(text, /Failed/);
  assert.match(text, /Passing doesn't prove/);
  await page.keyboard.press("Escape");
  assert.equal(await focusName(page), "Menu: Employees over time");
  await page.close();
});

const axeCode = await readFile(new URL("../../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
for (const width of [320, 1200]) for (const colorScheme of ["light", "dark"] as const) test(`open panels pass both checkers at ${width} pixels, ${colorScheme}`, async () => {
  const { page } = await browser.open("/", { viewport: { width, height: 900 }, colorScheme });
  await page.evaluate(axeCode);
  for (const what of ["Info", "Menu", "Check"] as const) {
    const chart = await open(page, "Largest departments", what === "Check" ? "Menu" : what);
    if (what === "Check") await chart.getByRole("button", { name: "Check 508" }).click();
    const bad = await page.evaluate(async () => (await (window as unknown as { axe: { run(w: string): Promise<{ violations: { id: string; nodes: { failureSummary: string }[] }[] }> } }).axe.run("#charts")).violations.map(v => `${v.id}: ${v.nodes[0]!.failureSummary}`));
    assert.deepEqual(bad, [], `axe, ${what}`);
    if (what !== "Check") assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], what);
    await page.keyboard.press("Escape");
  }
  await page.close();
});
