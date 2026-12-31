// Whether a chart's scale includes zero, on a page.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const OFF = "The scale doesn't start at zero.", BOTH = "The scales don't start at zero.";
/** Two towns over 24 months. `near` is always close to 1,000, `far` goes from 50 to 1,200, and `loss` is on both sides of zero. */
const show = (page: Page, views: object[]) => page.evaluate(async views => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
  const rows = Array.from({ length: 48 }, (_, i) => ({ town: i % 2 ? "Ash" : "Elm", d: Math.floor(i / 2) }));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Zero", views: views as DashboardSpec["views"], filters: ["town"], look: { motion: "reduced" },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, near: number("Near"), far: number("Far"), loss: number("Loss"), age: number("Age") } }, {
        month: rows.map(({ d }) => `${2025 + Math.floor(d / 12)}-${String(d % 12 + 1).padStart(2, "0")}`), town: rows.map(r => r.town),
        near: rows.map(({ d, town }) => town === "Ash" ? 480 + d : 500 + 2 * d), far: rows.map(({ d }) => 25 + 25 * d), loss: rows.map(({ d }) => d * 10 - 50), age: rows.map((_, i) => 40 + i % 30) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, views);
/** The numbers beside a trend's lines, on the left or the right. */
const scaleOf = (page: Page, title: string, side = "end") => view(page, title).locator(`.trend > svg text:not([text-anchor=middle])`).evaluateAll((all, side) => all.filter(t => !/20\d\d/.test(t.textContent!) && (t.getAttribute("text-anchor") ?? "start") === side).map(t => Number(t.textContent!.replace(/,/g, "").replace("−", "-"))), side);
const area = (page: Page, title: string) => view(page, title).locator(".trend > svg .area").count(), text = (page: Page, title: string) => view(page, title).innerText();

const TREND = { kind: "trend", title: "Near", value: "near" };

test("a trend leaves zero out only when it would flatten the line, and says so", async () => {
  const { page } = await browser.open("/try");
  await show(page, [TREND, { ...TREND, title: "Far", value: "far" }, { ...TREND, title: "Always", zero: true }, { ...TREND, title: "Never", value: "far", zero: false }, { ...TREND, title: "Target", target: { min: 200 } }]);
  assert.ok((await scaleOf(page, "Near")).every(n => n > 900)); assert.ok((await text(page, "Near")).includes(OFF));
  assert.equal(await area(page, "Near"), 0, "shading is read as an amount, so it needs zero");
  for (const title of ["Far", "Always", "Target"]) { assert.ok((await scaleOf(page, title)).includes(0), title); assert.ok(!(await text(page, title)).includes(OFF), title); }
  assert.deepEqual([await area(page, "Far"), await area(page, "Always")], [1, 1]);
  // 50 to 1,200 lands on zero anyway, so there's nothing to say.
  assert.ok((await scaleOf(page, "Never")).includes(0)); assert.ok(!(await text(page, "Never")).includes(OFF));
  await view(page, "Near").getByRole("button", { name: /^Info/ }).click();
  assert.match(await text(page, "Near"), /changes look larger than they would if it did/);
  await page.close();
});

test("zero doesn't come and go as people filter", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TREND, value: "far", title: "Far" }, TREND]);
  await page.evaluate(() => { window.board.dates("2026-10", "2026-12"); });
  await view(page, "Far").getByText("Oct 2026", { exact: true }).first().waitFor();
  assert.ok((await scaleOf(page, "Far")).includes(0), "three months are close together, and zero stays"); assert.ok(!(await scaleOf(page, "Near")).includes(0));
  await page.close();
});

test("two scales decide about zero together, and still share their lines", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ kind: "dual", title: "Two", values: ["near", "far"] }, { kind: "dual", title: "Close", values: ["near", "age"] }, { kind: "dual", title: "Losses", values: ["near", "loss"] }]);
  for (const title of ["Two", "Close"]) {
    const [left, right] = [await scaleOf(page, title), await scaleOf(page, title, "start")] as [number[], number[]];
    assert.equal(left.length, right.length); assert.ok(!left.includes(0), title); assert.ok(left.every(n => n > 0) && right.every(n => n >= 0), "neither goes past zero"); assert.ok((await text(page, title)).includes(BOTH));
  }
  assert.ok((await scaleOf(page, "Losses")).includes(0) && (await scaleOf(page, "Losses", "start")).includes(0), "one is on both sides of zero, so both have it");
  await page.close();
});

test("before and after keeps zero while the changes can be seen", async () => {
  const { page } = await browser.open("/try");
  await show(page, ["near", "far"].flatMap(value => [undefined, true].map(zero => ({ kind: "change", title: `${value} ${zero}`, value, by: "town", ...(zero && { zero }) }))));
  const first = (title: string) => view(page, title).locator(".axis span").first().innerText();
  assert.notEqual(await first("near undefined"), "0"); assert.ok((await text(page, "near undefined")).includes(OFF));
  for (const title of ["near true", "far undefined", "far true"]) { assert.equal(await first(title), "0", title); assert.ok(!(await text(page, title)).includes(OFF), title); }
  await page.close();
});

test("small charts decide together, and the whole chart keeps their choice", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ kind: "multiples", title: "Small", by: "town", chart: { kind: "trend", value: "near" } }, { kind: "multiples", title: "Always", by: "town", chart: { kind: "trend", value: "near", zero: true } }, { kind: "table", title: "Table", by: "town", columns: [{ kind: "trend", value: "far" }, { kind: "change", title: "Changes", value: "near" }] }]);
  assert.ok((await text(page, "Small")).includes(BOTH)); assert.ok(!(await text(page, "Always")).includes(BOTH)); assert.match(await text(page, "Table"), /Changes: the scales don't start at zero\./);
  assert.deepEqual([await view(page, "Small").locator(".area").count(), await view(page, "Always").locator(".area").count()], [0, 2]);
  for (const [title, hasZero] of [["Small", false], ["Always", true]] as const) {
    await view(page, title).locator("button.cell").first().click();
    const whole = page.locator("#charts dialog"), ticks = await whole.locator(".trend > svg text[text-anchor=end]").allTextContents();
    assert.ok(ticks.length > 3); assert.equal(ticks.includes("0"), hasZero, title); assert.equal((await whole.innerText()).includes(OFF), !hasZero);
    await page.keyboard.press("Escape"); await whole.locator(".view").waitFor({ state: "hidden" });
  }
  await page.close();
});

test("a distribution and a density field reach zero when they're asked to", async () => {
  const { page } = await browser.open("/try");
  await show(page, [false, true].flatMap(zero => [{ kind: "distribution", title: `Ages ${zero}`, value: "age", zero }, { kind: "density", title: `Field ${zero}`, value: "age", along: "near", zero }]));
  for (const kind of ["Ages", "Field"]) for (const zero of [false, true]) assert.equal((await view(page, `${kind} ${zero}`).locator("svg text").allTextContents()).includes("0"), zero, `${kind} ${zero}`);
  await page.close();
});

test("charts that people read by size keep zero, and every refusal says why", async () => {
  const { page } = await browser.open("/try"), bars = { kind: "bars", title: "B", value: "near", by: "town" }, ages = { kind: "distribution", title: "D", value: "age", zero: true };
  for (const [spec, why] of [
    [{ ...bars, zero: false }, /"B" is a bar chart, which always starts at zero, because people read its size\. Leave out zero\./],
    [{ kind: "gauge", title: "G", value: "near", zero: false }, /is a gauge, which can't have a choice about zero\. Use trend, lines, dual, change, distribution or density\./],
    [{ ...TREND, zero: "no" }, /has zero: "no"\. Use true or false\./],
    [{ ...ages, scale: { from: 10 } }, /has zero: true, and its scale leaves zero out\. Leave out one of them\./],
    [{ ...ages, scale: { log: true } }, /its scale is logarithmic, which can't show zero/],
    [{ kind: "table", title: "T", by: "town", columns: [{ kind: "bars", value: "near", zero: false }] }, /always starts at zero/],
  ] as [object, RegExp][]) assert.match(await show(page, [spec]), why);
  await page.close();
});

for (const [name, options] of SCREENS) test(`charts without zero pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  assert.equal(await show(page, [TREND, { kind: "dual", title: "Two", values: ["near", "age"] }, { kind: "change", title: "Changes", value: "near", by: "town" }, { kind: "multiples", title: "Small", by: "town", chart: { kind: "trend", value: "near" } }]), "");
  assert.deepEqual([await failed(page), await axe(page), complaints], [[], [], []]);
  await page.close();
});
