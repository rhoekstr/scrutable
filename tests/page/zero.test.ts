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
/** Two towns over 24 months. `near` is always close to 1,000, `far` goes from 50 to 1,200, `loss` is on both sides of zero, `same` never changes, and `huge` goes from 316,200,000 to 316,384,000. */
const show = (page: Page, views: object[]) => page.evaluate(async views => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
  const rows = Array.from({ length: 48 }, (_, i) => ({ town: i % 2 ? "Ash" : "Elm", d: Math.floor(i / 2) }));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Zero", views: views as DashboardSpec["views"], filters: ["town"], look: { motion: "reduced" },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, near: number("Near"), far: number("Far"), loss: number("Loss"), age: number("Age"), same: number("Same"), huge: number("Huge") } }, {
        month: rows.map(({ d }) => `${2025 + Math.floor(d / 12)}-${String(d % 12 + 1).padStart(2, "0")}`), town: rows.map(r => r.town),
        near: rows.map(({ d, town }) => town === "Ash" ? 480 + d : 500 + 2 * d), far: rows.map(({ d }) => 25 + 25 * d), loss: rows.map(({ d }) => d * 10 - 50), age: rows.map((_, i) => 40 + i % 30), same: rows.map(() => 100), huge: rows.map(({ d }) => 158_100_000 + 4000 * d) }) });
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
  await show(page, [{ kind: "dual", title: "Two", values: ["near", "far"] }, { kind: "dual", title: "Close", values: ["near", "age"] }, { kind: "dual", title: "Losses", values: ["near", "loss"] }, { kind: "dual", title: "Steady", values: ["near", "same"] }]);
  for (const [title, words] of [["Two", "The scale for Near doesn't start at zero."], ["Close", BOTH], ["Steady", BOTH]] as const) {
    const [left, right] = [await scaleOf(page, title), await scaleOf(page, title, "start")] as [number[], number[]];
    assert.equal(left.length, right.length); assert.ok(!left.includes(0), title); assert.ok(left.every(n => n > 0) && right.every(n => n >= 0), "neither goes past zero"); assert.ok((await text(page, title)).includes(words), title);
  }
  assert.ok((await scaleOf(page, "Losses")).includes(0) && (await scaleOf(page, "Losses", "start")).includes(0), "one is on both sides of zero, so both have it");
  await page.close();
});

test("a number that never changes doesn't keep zero on two scales", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ kind: "dual", title: "Steady", values: ["same", "near"] }]);
  assert.ok((await scaleOf(page, "Steady", "start")).every(n => n > 900)); assert.ok((await text(page, "Steady")).includes(BOTH));
  await page.close();
});

test("large numbers keep enough decimals to show what changed", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TREND, title: "Huge", value: "huge" }, { ...TREND, title: "Zero", value: "huge", zero: true }, { kind: "change", title: "Changes", value: "huge", by: "town" }]);
  assert.deepEqual(await view(page, "Huge").locator(".trend > svg text[text-anchor=end]").allTextContents(), ["316.20M", "316.25M", "316.30M", "316.35M", "316.40M", "Dec 2026"]);
  assert.ok((await view(page, "Zero").locator(".trend > svg text[text-anchor=end]").allTextContents()).includes("300M"), "with zero, whole millions are enough");
  assert.match(await view(page, "Changes").locator(".axis span").first().innerText(), /^158\.\d\dM$/);
  await page.close();
});

test("a loss keeps its zero label when some labels are left out", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 700, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, rows = Array.from({ length: 48 }, (_, i) => ({ town: i % 2 ? "Ash" : "Elm", d: Math.floor(i / 2) }));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Zero", views: [1, 2, 3].map(i => ({ kind: "change", title: `Loss ${i}`, value: "loss", by: "town", zero: true, width: "third" })),
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, loss: { type: "number", label: "Loss", format: ",.0f", across: "sum", overTime: "last" } } }, {
        month: rows.map(({ d }) => `${2025 + Math.floor(d / 12)}-${String(d % 12 + 1).padStart(2, "0")}`), town: rows.map(r => r.town), loss: rows.map(({ d }) => -510_000 - 1000 * d) }) });
  });
  const labels = await view(page, "Loss 1").locator(".axis span").allTextContents(), lines = await view(page, "Loss 1").locator(".track").first().locator(".tick-line").count();
  assert.ok(labels.length < lines, `some are left out: ${labels.join(" ")}`); assert.equal(labels.at(-1), "0");
  await page.close();
});

test("before and after says what its scale shows, from date to date", async () => {
  const { page } = await browser.open("/try");
  // Fifteen towns, so some are in "Others". The numbers start near zero and end far from it.
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, rows = Array.from({ length: 30 * 15 }, (_, i) => ({ k: i % 15, d: Math.floor(i / 15) }));
    window.board = await dashboard(document.getElementById("charts")!, { title: "Zero", look: { motion: "reduced" }, views: [{ kind: "trend", title: "All", value: "n" }, { kind: "change", title: "Changes", value: "n", by: "town", zero: false }],
      table: table({ source: "Test", asOf: "2027-06-30", date: "month", columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } } }, {
        month: rows.map(({ d }) => `${2025 + Math.floor(d / 12)}-${String(d % 12 + 1).padStart(2, "0")}`), town: rows.map(r => `Town ${r.k}`), n: rows.map(({ d, k }) => (d < 14 ? 30 + d : 2000 + 20 * d) + k) }) });
  });
  const says = async () => [await view(page, "Changes").locator(".axis span").first().innerText(), (await text(page, "Changes")).includes(OFF)], step = page.locator("#charts .player button").last();
  assert.deepEqual([(await says())[0] !== "0", (await says())[1]], [true, true]);
  for (let i = 0; i < 30; i++) await step.click();
  await view(page, "All").getByText("Jun 2027:").waitFor();
  assert.deepEqual(await says(), ["0", false], "the scale has kept its first dates, so it still reaches zero");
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

/** Three towns on two dates. Each column has the three numbers of the first date, and then those of the second. */
const showNumbers = (page: Page, numbers: Record<string, number[]>, views: object[]) => page.evaluate(async ({ numbers, views }) => {
  const { table, dashboard } = window.scrutable, names = Object.keys(numbers), columns = Object.fromEntries(names.map(name => [name, { type: "number", label: name, format: ",.0f", across: "sum", overTime: "last" } as const]));
  window.board = await dashboard(document.getElementById("charts")!, { title: "Zero", views: views as DashboardSpec["views"], look: { motion: "reduced" },
    table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, ...columns } }, { month: ["2026-11", "2026-11", "2026-11", "2026-12", "2026-12", "2026-12"], town: ["Ash", "Elm", "Oak", "Ash", "Elm", "Oak"], ...numbers }) });
}, { numbers, views });

test("each kind changes its mind where the docs say it does", async () => {
  const { page } = await browser.open("/try"), trends = { under: [81, 81, 81, 100, 100, 100], over: [79, 79, 79, 100, 100, 100] }, each = { most: [90, 90, 10, 100, 100, 100], few: [90, 10, 10, 100, 100, 100], low: [2, 3, 4, 90, 80, 85] };
  // `low` asks for no zero, and its round numbers land on it anyway. In the pairs, the first list is now, and the second is what it's compared with. The usual change is 4%, 6% and 1% of the largest number. The last ones use over three quarters of the scale already.
  const pairs = { small: [[100, 98, 96], [96, 94, 92]], large: [[100, 98, 96], [94, 92, 90]], wide: [[100, 98, 24], [99, 97, 23]] }, columns = Object.fromEntries(Object.entries(pairs).flatMap(([name, [now, was]]) => [[name, [...now!, ...now!]], [`${name} was`, [...was!, ...was!]]]));
  await showNumbers(page, { ...trends, ...each, ...columns }, [
    ...Object.keys(trends).map(value => ({ kind: "trend", title: value, value })), { kind: "lines", title: "lines", values: ["under", "few"] },
    ...Object.keys(pairs).map(value => ({ kind: "change", title: value, value, compare: `${value} was`, by: "town" })),
    ...Object.keys(each).map(value => ({ kind: "multiples", title: value, by: "town", chart: { kind: "trend", value, ...(value === "low" && { zero: false }) } }))]);
  for (const [title, words] of Object.entries({ under: OFF, over: "", lines: "", small: OFF, large: "", wide: "", most: "Some of the scales don't start at zero.", few: "", low: "" })) assert.equal((await text(page, title)).match(/(Some of the|The) scales? do.*?n't start at zero\./i)?.[0] ?? "", words, title);
  await page.close();
});

test("two scales below zero get longer toward it, and stop there", async () => {
  const { page } = await browser.open("/try");
  await showNumbers(page, { cold: [-40, -40, -38, -34, -34, -33], few: [-1, -1, -1, -1, -1, 0] }, [{ kind: "dual", title: "Below", values: ["cold", "few"] }]);
  assert.deepEqual([await scaleOf(page, "Below"), await scaleOf(page, "Below", "start")].map(all => all.toSorted((a, b) => a - b)), [[-120, -115, -110, -105, -100], [-4, -3, -2, -1, 0]]);
  await view(page, "Below").getByRole("button", { name: /^Info/ }).click();
  assert.match(await text(page, "Below"), /The scale for cold doesn't start at zero, so changes look larger than they would if it did\./);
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

test("small charts of many names decide quickly", async () => {
  const { page } = await browser.open("/try");
  // Reading every number again for each name took several seconds here.
  const took = await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, names = 10_000, rows = Array.from({ length: names * 12 }, (_, i) => i), start = performance.now();
    await dashboard(document.getElementById("charts")!, { title: "Many", views: [{ kind: "multiples", title: "Small", by: "town", chart: { kind: "trend", value: "n" } }], look: { motion: "reduced" },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, town: { type: "category", label: "Town" }, n: { type: "number", label: "Number", format: ",.0f", across: "sum", overTime: "last" } } }, {
        month: rows.map(i => `2026-${String(Math.floor(i / names) + 1).padStart(2, "0")}`), town: rows.map(i => `Town ${i % names}`), n: rows.map(i => 1000 + i % 7) }) });
    return performance.now() - start;
  });
  assert.ok((await text(page, "Small")).includes(BOTH)); assert.ok(took < 3000, `${Math.round(took)} ms`);
  await page.close();
});

test("small charts only say that zero is missing when it is", async () => {
  const { page } = await browser.open("/try");
  await show(page, [...["trend", "change"].map(kind => ({ kind: "multiples", title: kind, by: "town", chart: { kind, value: kind === "trend" ? "far" : "near", zero: false } })), { kind: "multiples", title: "Loss", by: "town", chart: { kind: "trend", value: "loss", zero: false } }]);
  for (const [title, isOff] of [["trend", false], ["change", true], ["Loss", false]] as const) {
    assert.equal((await text(page, title)).includes("start at zero"), isOff, title);
    await view(page, title).getByRole("button", { name: /^Info/ }).click();
    assert.equal((await text(page, title)).includes("changes look larger"), isOff, title);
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
    [{ kind: "table", title: "T", by: "town", zero: false, columns: [TREND] }, /has zero: false\. Put it in the column instead/],
    [{ kind: "multiples", title: "M", by: "town", zero: true, chart: { kind: "trend", value: "near" } }, /Put it in chart instead/],
  ] as [object, RegExp][]) assert.match(await show(page, [spec]), why);
  await page.close();
});

for (const [name, options] of SCREENS) test(`charts without zero pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  assert.equal(await show(page, [TREND, { kind: "dual", title: "Two", values: ["near", "age"] }, { kind: "change", title: "Changes", value: "near", by: "town" }, { kind: "multiples", title: "Small", by: "town", chart: { kind: "trend", value: "near" } }]), "");
  assert.deepEqual([await failed(page), await axe(page), complaints], [[], [], []]);
  await page.close();
});
