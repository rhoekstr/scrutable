// The overlap donut on a page: what it draws, how it filters, and what it says.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const THREE = [["Safety"], ["Training"], ["Wages"], ["Safety", "Training"], ["Training", "Wages"], ["Safety", "Wages"], ["Safety", "Training", "Wages"]];
const TWO = [["Safety"], ["Training"], ["Safety", "Training"]];
type Small = { groups: string[][]; n: number[]; value?: string; by?: string };

/** Shows a donut and a number made from one row for each piece. Returns why, when it's refused. */
const show = (page: Page, small: Small) => page.evaluate(async ({ groups, n, value = "n", by = "g" }) => {
  const { table, dashboard } = window.scrutable, count = { type: "number", label: "Cases", format: ",.0f", across: "sum", overTime: "sum" } as const;
  try {
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Small", views: [{ kind: "overlap", title: "Overlap", value, by }, { kind: "number", title: "Total", value: "n" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Day" }, g: { type: "groups", label: "Topics" }, c: { type: "category", label: "Kind" }, n: count, d: count },
        rates: { rate: { label: "Rate", format: ".0%", divide: ["n", "d"] } } }, { day: n.map(() => "2026-01-01"), g: groups, c: n.map(() => "A"), n, d: n.map(() => 1) }),
    });
    return "";
  } catch (error) { return (error as Error).message; }
}, small);
const summary = (page: Page) => page.locator("#charts [data-summary]").first().textContent();

for (const [name, options] of Object.entries({
  light: {}, dark: { colorScheme: "dark" }, phone: { viewport: { width: 320, height: 700 } }, "high contrast": { forcedColors: "active" },
} as const)) test(`donuts pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const small of [{ groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] }, { groups: THREE, n: [0, 0, 1500000, 0, 0, 0, 8500000] }, { groups: TWO, n: [45, 30, 25] }]) {
    assert.equal(await show(page, small), "");
    await page.locator("#charts .line-name").first().click();
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], String(small.n));
    assert.deepEqual(await axe(page), [], String(small.n));
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the areas really drawn match the numbers", async () => {
  const { page } = await browser.open("/try");
  for (const small of [{ groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] }, { groups: THREE, n: [70, 8, 6, 5, 2, 4, 5] }, { groups: TWO, n: [60, 0, 40] }]) {
    await show(page, small);
    const drawn = await page.locator("#charts .piece").evaluateAll(all => all.map(e => {
      const path = e as SVGPathElement, box = path.getBBox(), point = path.ownerSVGElement!.createSVGPoint();
      let inside = 0;
      for (point.x = box.x; point.x < box.x + box.width; point.x += 0.75) for (point.y = box.y; point.y < box.y + box.height; point.y += 0.75) if (path.isPointInFill(point)) inside++;
      return { inside, number: Number(/: ([\d,]+)$/.exec(path.textContent!)![1]) };
    }));
    const each = drawn.reduce((sum, d) => sum + d.inside, 0) / drawn.reduce((sum, d) => sum + d.number, 0);
    assert.equal(drawn.length, small.n.filter(Boolean).length);
    for (const d of drawn) assert.ok(Math.abs(d.inside / each - d.number) < 0.6, `${d.number} is drawn as ${(d.inside / each).toFixed(2)}`);
  }
  await page.close();
});

test("a piece and its button do the same thing, and keep exactly those rows", async () => {
  const { page } = await browser.open("/try");
  await show(page, { groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] });
  const total = page.locator("#charts .view").nth(1), button = page.locator("#charts .line-name", { hasText: "Safety + Wages: 12" });
  await page.locator("#charts .piece", { hasText: "Safety + Wages: 12" }).click();
  await total.getByText("12", { exact: true }).first().waitFor();
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#charts .piece.chosen").count(), 1);
  await button.focus();
  await page.keyboard.press("Enter");
  await total.getByText("134", { exact: true }).first().waitFor();
  assert.equal(await page.locator("#charts .piece.chosen").count(), 0);
  await page.close();
});

test("the summary covers what isn't drawn, and says when nothing can be", async () => {
  const { page } = await browser.open("/try"), svg = page.locator("#charts .overlap > svg");
  await show(page, { groups: [...TWO, []], n: [45, 30, 25, 9] });
  assert.equal(await summary(page), "Largest: Safety only, with 45 of 100. 25 is in both. Another 9 is in none of them, so it isn't drawn.");
  assert.equal(await page.locator("#charts .line-name").count(), 4, "the rest still has a button");
  await show(page, { groups: TWO, n: [45, -30, 25] });
  assert.match((await summary(page))!, /below zero/);
  assert.equal(await svg.isVisible(), false);
  await show(page, { groups: TWO, n: [0, 0, 0] });
  assert.equal(await summary(page), "Everything here is zero.");
  assert.equal(await svg.isVisible(), false);
  await page.close();
});

test("a donut that can't be right is refused, with the reason", async () => {
  const { page } = await browser.open("/try");
  assert.match(await show(page, { groups: TWO, n: [1, 2, 3], by: "c" }), /needs by: "\.\.\.", a groups column/);
  assert.match(await show(page, { groups: TWO, n: [1, 2, 3], value: "rate" }), /a rate can't be split/);
  assert.match(await show(page, { groups: [["A"], ["B"], ["C"], ["D"]], n: [1, 2, 3, 4] }), /has 4\. Use bars/);
  assert.match(await show(page, { groups: [["A"], ["A"]], n: [1, 2] }), /has 1\. Use bars/);
  await page.close();
});

test("names fit where there's room, and a picture carries every piece", async () => {
  const { page } = await browser.open("/try", { acceptDownloads: true });
  await show(page, { groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] });
  const labels = await page.locator("#charts .overlap > svg text").allTextContents();
  for (const name of ["Safety", "Training", "Wages", "42", "16", "7"]) assert.ok(labels.includes(name), `${name} in ${labels}`);
  await page.locator("#charts .view").first().getByRole("button", { name: /Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByText("Download picture (SVG)").first().click()]);
  const chunks: Buffer[] = []; for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  for (const part of ["Training", "Safety + Wages: 12", "Source: "]) assert.ok(text.includes(part), part);
  assert.doesNotMatch(text, /var\(|NaN|undefined/);
  await page.close();
});
