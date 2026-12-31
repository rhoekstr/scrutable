// The overlap donut on a page: what it draws, how it filters, and what it says.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, SCREENS, start, TAB } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const THREE = [["Safety"], ["Training"], ["Wages"], ["Safety", "Training"], ["Training", "Wages"], ["Safety", "Wages"], ["Safety", "Training", "Wages"]];
const TWO = [["Safety"], ["Training"], ["Safety", "Training"]];
type Small = { groups: string[][]; n: (number | null)[]; value?: string; by?: string; font?: string; list?: boolean };

/** Shows a donut and a number made from one row for each piece. Returns why, when it's refused. */
const show = (page: Page, small: Small) => page.evaluate(async ({ groups, n, value = "n", by = "g", font, list }) => {
  const { table, dashboard } = window.scrutable, count = { type: "number", label: "Cases", format: ",.0f", across: "sum", overTime: "sum" } as const;
  try {
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Small", look: { font }, views: [{ kind: "overlap", title: "Overlap", value, by, ...(list && { list }) }, { kind: "number", title: "Total", value: "n" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Day" }, g: { type: "groups", label: "Topics" }, c: { type: "category", label: "Kind" }, n: count, d: count },
        rates: { rate: { label: "Rate", format: ".0%", divide: ["n", "d"] } } }, { day: n.map(() => "2026-01-01"), g: groups, c: n.map(() => "A"), n, d: n.map(() => 1) }),
    });
    // The charts are drawn once more when they first learn their width.
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, small);
const summary = (page: Page) => page.locator("#charts [data-summary]").first().textContent();

for (const [name, options] of SCREENS) test(`donuts pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const small of [{ groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] }, { groups: THREE, n: [0, 0, 1500000, 0, 0, 0, 8500000] }, { groups: TWO, n: [45, 30, 25] }, { groups: [...TWO, []], n: [45, 30, 25, 12538] }]) {
  for (const list of [false, true]) {
    assert.equal(await show(page, { ...small, list }), "");
    if (list) await page.locator("#charts .line-name").first().click(); else await page.locator("#charts .slice").first().press("Enter");
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], String(small.n));
    // A name cut short with "…" is still in the full name, and axe can't tell. Scrutable's own checker can.
    const isCut = await page.locator("#charts .slice text", { hasText: "…" }).count() > 0;
    assert.deepEqual((await axe(page)).filter(v => !(isCut && v.startsWith("label-content-name-mismatch"))), [], String(small.n));
  }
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
      return { inside, number: Number(/[:,] ([\d,]+)( alone)?$/.exec(path.closest(".slice")!.getAttribute("aria-label")!)![1]) };
    }));
    const each = drawn.reduce((sum, d) => sum + d.inside, 0) / drawn.reduce((sum, d) => sum + d.number, 0);
    assert.equal(drawn.length, small.n.filter(Boolean).length);
    for (const d of drawn) assert.ok(Math.abs(d.inside / each - d.number) < 0.6, `${d.number} is drawn as ${(d.inside / each).toFixed(2)}`);
  }
  await page.close();
});

test("the keyboard reaches every piece, and focus stays where it was", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, { groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] });
  assert.equal(await page.locator("#charts .line-name").count(), 0, "the list is off unless it's asked for");
  const focused = () => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return [e?.getAttribute("role"), e?.getAttribute("aria-label"), e?.getAttribute("aria-pressed")]; });
  const total = page.locator("#charts .view").nth(1), names = [];
  await page.locator("#charts .slice").first().focus();
  for (let i = 0; i < 7; i++) { names.push((await focused())[1]); await page.keyboard.press(TAB); }
  assert.deepEqual(names, ["Safety, 42 alone", "Training, 30 alone", "Safety + Training: 16", "Wages, 18 alone", "Safety + Wages: 12", "Training + Wages: 9", "Safety + Training + Wages: 7"]);
  await page.locator("#charts .slice").nth(4).focus();
  for (const [key, sum, pressed] of [["Enter", "12", "true"], ["Space", "134", "false"]] as const) {
    await page.keyboard.press(key);
    await total.getByText(sum, { exact: true }).first().waitFor();
    assert.deepEqual(await focused(), ["button", "Safety + Wages: 12", pressed]);
  }
  assert.equal(await page.locator("#charts .focus").isVisible(), true);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("every number is outside its piece except the middle's, and a key says what the pieces without names are", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  const key = () => page.locator("#charts .view").first().locator(".marks li").allTextContents();
  for (const [n, says] of [[[42, 30, 18, 16, 9, 12, 7], ["All three", "Two groups"]], [[900, 8, 6, 5, 2, 4, 5], ["All three", "Two groups"]], [[4200, 3000, 1800, 0, 0, 0, 0], []]] as const) {
    await show(page, { groups: THREE, n: [...n] });
    const covered = await page.locator("#charts .overlap > svg").evaluate(e => { const root = e.getRootNode() as ShadowRoot; return [...e.querySelectorAll("text")].filter(t => { const b = t.getBoundingClientRect(); return root.elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2).some(x => x.matches(".piece")); }).map(t => t.textContent); });
    assert.deepEqual(covered, n[6] ? [String(n[6])] : []);
    assert.deepEqual(await key(), says);
  }
  await show(page, { groups: TWO, n: [45, 30, 25] });
  assert.deepEqual(await key(), ["Both"]);
  await show(page, { groups: [...TWO, []], n: [45, 30, 25, 12538] });
  assert.deepEqual(await key(), ["Both", "✓ None: 12,538"], "its check mark only shows once it's chosen");
  await page.close();
});

test("the count in none of the groups filters to those rows, by mouse and keyboard", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, { groups: [...TWO, []], n: [45, 30, 25, 12538] });
  const none = page.locator("#charts .view").first().getByRole("button", { name: "None: 12,538" }), total = page.locator("#charts .view").nth(1);
  await none.click();
  await total.getByText("12,538", { exact: true }).first().waitFor();
  assert.equal(await none.getAttribute("aria-pressed"), "true");
  assert.match(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!), /None of these/, "the filters in use say so");
  assert.equal(await page.locator("#charts .piece").count(), 3, "the donut still shows every piece");
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
  await none.focus();
  await page.keyboard.press("Enter");
  await total.getByText("12,638", { exact: true }).first().waitFor();
  assert.equal(await none.getAttribute("aria-pressed"), "false");
  assert.ok(await none.evaluate(b => (b.getRootNode() as ShadowRoot).activeElement === b), "focus stays on it");
  await none.click();
  await page.evaluate(() => window.board.filter("g", ["None of these", "Safety only"]));
  await total.getByText("12,583", { exact: true }).first().waitFor();
  assert.equal(await none.getAttribute("aria-pressed"), "true");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("with a list, a piece and its button do the same thing, and keep exactly those rows", async () => {
  const { page } = await browser.open("/try");
  await show(page, { groups: THREE, n: [42, 30, 18, 16, 9, 12, 7], list: true });
  const total = page.locator("#charts .view").nth(1), button = page.locator("#charts .line-name", { hasText: "Safety + Wages: 12" });
  await page.locator(`#charts .slice[data-twin="${await button.getAttribute("id")}"] .piece`).click();
  await total.getByText("12", { exact: true }).first().waitFor();
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#charts .piece.chosen").count(), 1);
  await button.focus();
  await page.keyboard.press("Enter");
  await total.getByText("134", { exact: true }).first().waitFor();
  assert.equal(await page.locator("#charts .piece.chosen").count(), 0);
  await page.close();
});

// Verdana is about as wide as the fonts on Linux. At this width the list is below the ring, so every label has room.
for (const font of [undefined, "Verdana"]) test(`the summary, the labels and the picture agree, whatever is missing, zero or below zero, ${font ?? "in the usual font"}`, async () => {
  const { page } = await browser.open("/try", { viewport: { width: 540, height: 900 } }), svg = page.locator("#charts .overlap > svg");
  const some = "Some numbers are missing.";
  for (const { n, groups = [...TWO, []].slice(0, n.length), says, drawn = true, labels = [] } of [
    { n: [45, 30, 25, 9], says: "Largest: Safety only, with 45 of 100. 25 is in both. 9 is in none, so it isn't drawn." },
    { n: [45, 30, 25, -9], says: "Largest: Safety only, with 45 of 100. 25 is in both. Minus 9 is in none, so it isn't drawn." },
    { n: [45, -30, 25], says: "Some are below zero, so they can't be drawn. The table has them all.", drawn: false },
    { n: [0, 0, 0], says: "Everything here is zero.", drawn: false },
    { n: [0, 0, 0, 9], says: "9 is in none of them, so there's nothing to draw.", drawn: false },
    { n: [0, 0, null], says: `There's nothing to draw. ${some}`, drawn: false },
    { n: [null, 30, 25], says: `Largest: Training only, with 30 of 55. 25 is in both. ${some}`, labels: ["No data"] },
    { n: [40, 30, null], says: `Largest: Safety only, with 40 of 70. ${some}` },
    { n: [40, 0, 30], says: "Largest: Safety only, with 40 of 70. 30 is in both.", labels: ["none alone"] },
    { n: [null, 30, 25], groups: THREE.slice(0, 3), says: `Largest: Training only, with 30 of 55. Nothing is in more than one. ${some}`, labels: ["No data"] },
  ] as { n: (number | null)[]; groups?: string[][]; says: string; drawn?: boolean; labels?: string[] }[]) {
    assert.equal(await show(page, { groups, n, font, list: true }), "");
    assert.equal(await summary(page), says, String(n));
    assert.equal(await svg.isVisible(), drawn, String(n));
    assert.equal(await page.locator("#charts .line-name").count(), n.length, "every number has a button");
    const written = await page.locator("#charts .overlap > svg text").allTextContents();
    if (drawn) assert.deepEqual(written.filter(t => /^(No data|none.*)$/.test(t)), labels, String(n));
  }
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

for (const font of [undefined, "Verdana"]) test(`names fit where there's room, and a picture carries every piece, ${font ?? "in the usual font"}`, async () => {
  const { page } = await browser.open("/try", { acceptDownloads: true });
  await show(page, { groups: THREE, n: [42, 30, 18, 16, 9, 12, 7], font });
  const labels = await page.locator("#charts .overlap > svg text").allTextContents();
  for (const name of ["Safety", "Training", "Wages", "42 alone", "16", "7"]) assert.ok(labels.includes(name), `${name} in ${labels}`);
  await page.locator("#charts .view").first().getByRole("button", { name: /Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByText("Download picture (SVG)").first().click()]);
  const chunks: Buffer[] = []; for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8"), words = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " "); // Long names can wrap.
  for (const part of ["Training", "42 alone", "Two groups", "Source: "]) assert.ok(words.includes(part), part);
  assert.doesNotMatch(text, /var\(|NaN|undefined/);
  await page.close();
});

test("on a phone, the list beside a donut goes under it and is as wide", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 700 } });
  assert.equal(await show(page, { groups: TWO, n: [45, 30, 25], list: true }), "");
  const [list, donut] = await page.locator("#charts .overlap").evaluate(chart => [".lines", ":scope > svg"].map(part => chart.querySelector(part)!.getBoundingClientRect().width));
  assert.equal(list, donut);
  await page.close();
});

test("labels fit on a phone with large text, and follow a new font", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 375, height: 800 } });
  const outside = () => page.locator("#charts .overlap > svg").evaluate(e => { const { left, right } = e.getBoundingClientRect(); return [...e.querySelectorAll("text, .piece")].filter(t => { const box = t.getBoundingClientRect(); return box.left < left - 1 || box.right > right + 1; }).map(t => t.textContent); });
  const failed = () => page.evaluate(() => window.board.check().filter(r => r.result === "failed"));
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await show(page, { groups: THREE, n: [42, 30, 18, 16, 9, 12, 7] });
  assert.deepEqual([await outside(), await failed()], [[], []]);

  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  const long = THREE.map(all => all.map(g => `${g} department`));
  await show(page, { groups: long, n: [42, 30, 18, 16, 9, 12, 7] });
  const drawn = () => page.locator("#charts .overlap > svg").innerHTML(), before = await drawn();
  await page.evaluate(() => window.board.look({ font: "Courier New" }));
  assert.notEqual(await drawn(), before);
  assert.deepEqual([await outside(), await failed()], [[], []]);
  await page.close();
});

test("in high contrast, only the matching part of a small picture is marked", async () => {
  const { page } = await browser.open("/try", { forcedColors: "active" });
  await show(page, { groups: [...TWO, []], n: [45, 30, 25, 9], list: true });
  const marked = await page.locator("#charts .line-name").evaluateAll(all => all.map(b => new Set([...b.querySelectorAll("path")].map(p => getComputedStyle(p).fill)).size));
  assert.deepEqual(marked, [2, 2, 2, 1], "none of these has nothing to mark");
  await page.close();
});
