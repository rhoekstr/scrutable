// Lines along a number.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, said, SCREENS, startOnce, view } from "./open.ts";

const browser = startOnce();

type Row = [name: string, at: number | null, score: number | null];
/** Popular leads at first, and then Graph does. Counts has no row at 4%, and a missing score at 50%. */
const ROWS: Row[] = [["Graph", 0.01, 0.16], ["Graph", 0.04, 0.17], ["Graph", 0.2, 0.37], ["Graph", 0.5, 0.45], ["Graph", 1, 0.48], ["Popular", 0.01, 0.23], ["Popular", 0.04, 0.18], ["Popular", 0.2, 0.11], ["Popular", 0.5, 0.05], ["Popular", 1, 0.04], ["Counts", 0.01, 0.07], ["Counts", 0.2, 0.12], ["Counts", 0.5, null], ["Counts", 1, 0.03]];
const CURVE = { kind: "curve", title: "Score", value: "score", along: "share", by: "method", width: "full" };
const show = (page: Page, views: object[], { rows = ROWS, spec = {}, more = {} }: { rows?: Row[]; spec?: object; more?: object } = {}) => page.evaluate(async ({ views, rows, spec, more }) => {
  const { table, dashboard } = window.scrutable;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Methods", filters: ["method"], look: { motion: "reduced" }, views, ...more, table: table({
      source: "Test", asOf: "2026-12-31", ...spec,
      columns: { method: { type: "category", label: "Method" }, share: { type: "number", label: "Share of the data", format: ".0%", across: "none" }, score: { type: "number", label: "Score", format: ".2f", across: "none" }, tries: { type: "number", label: "Tries", format: ",.0f" }, right: { type: "number", label: "Right", format: ",.0f" } },
      rates: { rate: { label: "Share right", format: ".0%", divide: ["right", "tries"] } },
    }, { method: rows.map(r => r[0]), share: rows.map(r => r[1]), score: rows.map(r => r[2]), tries: rows.map(() => 10), right: rows.map((_, i) => i % 10) }) } as never);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, rows, spec, more });
/** The middle of every dot, and where each line starts a new piece. */
const drawn = (page: Page) => page.locator("#charts").evaluate(e => { const all = e.shadowRoot!.querySelector(".view .trend svg")!; return { dots: [...all.querySelectorAll("circle.mark")].map(c => [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))] as const), starts: [...all.querySelectorAll("path.path")].map(p => p.getAttribute("d")!.split("M").length - 1), words: [...all.querySelectorAll("text")].map(t => t.textContent!) }; });

for (const [name, options] of SCREENS) test(`curves pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  assert.equal(await show(page, [CURVE, { ...CURVE, title: "Tries", value: "tries" }, { ...CURVE, title: "Right", value: "rate", by: undefined, alongScale: { log: false } }]), "");
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []); assert.deepEqual(complaints, []);
  await page.close();
});

test("points go where their numbers say, and the scale across has a name and a format", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...CURVE, by: undefined, alongScale: { log: false } }], { rows: ROWS.filter(r => r[0] === "Graph") });
  const { dots, words } = await drawn(page), xs = dots.map(d => d[0]), share = (x: number) => (x - xs[0]!) / (xs.at(-1)! - xs[0]!);
  for (const [i, at] of [0.01, 0.04, 0.2, 0.5, 1].entries()) assert.ok(Math.abs(share(xs[i]!) - (at - 0.01) / 0.99) < 0.005, `${at} is at ${share(xs[i]!)}`);
  assert.ok(words.includes("Share of the data") && words.includes("100%"), words.join());
  await show(page, [{ ...CURVE, by: undefined }], { rows: ROWS.filter(r => r[0] === "Graph") });
  const log = (await drawn(page)).dots.map(d => d[0]), logged = (x: number) => (x - log[0]!) / (log.at(-1)! - log[0]!);
  assert.ok(Math.abs(logged(log[2]!) - Math.log(20) / Math.log(100)) < 0.01, "numbers this far apart get a scale where each step multiplies");
  await page.close();
});

test("a line goes straight past a place where only others have a point, and breaks where its own number is missing", async () => {
  const { page } = await browser.open("/try");
  await show(page, [CURVE]);
  const { dots, starts } = await drawn(page);
  assert.equal(dots.length, 13);
  assert.deepEqual(starts.sort(), [1, 1, 1], "Counts is one piece from 1% to 20%, and then a dot");
  await show(page, [CURVE], { rows: [...ROWS, ["Counts", 0.75, 0.05]] });
  assert.deepEqual((await drawn(page)).starts.sort(), [1, 1, 2]);
  // A rate of zero over zero has rows, so its line breaks there too.
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f" }), at = [1, 2, 3, 4, 5];
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", look: { motion: "reduced" }, views: [{ kind: "curve", title: "Each", value: "each", along: "at", by: "name" }], table: table({
      source: "Test", asOf: "2026-12-31", columns: { name: { type: "category", label: "Name" }, at: { ...number("At"), across: "none" }, n: number("N"), d: number("D") }, rates: { each: { label: "Each", format: ".1f", divide: ["n", "d"] } },
    } as never, { name: [...at.map(() => "A"), ...at.map(() => "B")], at: [...at, ...at], n: [1, 2, 0, 3, 4, 1, 1, 1, 1, 1], d: [1, 1, 0, 1, 1, 1, 1, 1, 1, 1] }) } as never);
  });
  assert.deepEqual((await drawn(page)).starts.sort(), [1, 2]);
  await page.close();
});

test("the words, the table and the tooltips name the place", async () => {
  const { page } = await browser.open("/try"), card = view(page, "Score");
  await show(page, [CURVE]);
  assert.match(await card.innerText(), /Popular is highest from 1 percent to 4 percent, then Graph from 20 percent to 100 percent\. It ends at 0\.48\./);
  assert.match(await card.locator(".lines").innerText(), /^At 100%/);
  await card.getByRole("button", { name: "Table: Score", exact: true }).click();
  assert.deepEqual((await card.locator("table:visible tr").allInnerTexts()).map(r => r.split("\t")), [["Share of the data", "Graph", "Popular", "Counts"], ["1%", "0.16", "0.23", "0.07"], ["4%", "0.17", "0.18", "No data"], ["20%", "0.37", "0.11", "0.12"], ["50%", "0.45", "0.05", "No data"], ["100%", "0.48", "0.04", "0.03"]]);
  await card.getByRole("button", { name: "Table: Score", exact: true }).click();
  const slider = card.getByRole("slider"), tip = card.locator(".tip:visible");
  await slider.focus(); await page.keyboard.press("Home"); assert.match((await tip.innerText()).replace(/\s+/g, " "), /Share of the data: 1%.*Graph.*0\.16.*Popular.*0\.23.*Counts.*0\.07/);
  await page.keyboard.press("ArrowRight"); assert.match((await tip.innerText()).replace(/\s+/g, " "), /Share of the data: 4%/);
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: /^Popular/ }).hover(); assert.match((await tip.innerText()).replace(/\s+/g, " "), /^Popular Share of the data At 1% 0\.23 At 100% 0\.04$/);
  const box = (await card.locator("circle.mark").first().boundingBox())!;
  await page.mouse.move(box.x + 3, box.y + 3); assert.match((await tip.innerText()).replace(/\s+/g, " "), /Share of the data: \d+%.*Score.*0\.\d\d/);
  await page.close();
});

test("a filter leaves one line, which says where it went, and the scales fit it", async () => {
  const { page } = await browser.open("/try"), card = view(page, "Score");
  await show(page, [CURVE], { rows: [...ROWS, ["Popular", 0.3, 0.3]] });
  await card.getByRole("button", { name: /^Popular/ }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".lines .line-name").length === 1);
  assert.match(await card.innerText(), /Popular: 0\.04 at 100 percent, down from 0\.23 at 1 percent\. Highest: 0\.30, at 30 percent\./);
  assert.ok((await said(page))!.length > 0);
  await page.close();
});

test("amounts add up at each place, a rate divides its totals, and small counts are hidden", async () => {
  const { page } = await browser.open("/try"), rows: Row[] = [["A", 1, 1], ["A", 1, 2], ["A", 2, 3], ["B", 1, 4], ["B", 2, 5], ["B", 2, null]];
  const cells = async (views: object[], spec = {}) => { assert.equal(await show(page, views, { rows, spec }), ""); await page.locator("#charts").getByRole("button", { name: /^Table: / }).first().click(); return (await page.locator("#charts table:visible tr").allInnerTexts()).map(r => r.split("\t")); };
  const plain = { ...CURVE, title: "N" };
  assert.deepEqual((await cells([{ ...plain, value: "tries" }])).slice(1), [["100%", "10", "20"], ["200%", "20", "10"]]);
  assert.deepEqual((await cells([{ ...plain, value: "rate" }])).slice(1), [["100%", "30%", "5%"], ["200%", "45%", "20%"]]);
  assert.deepEqual((await cells([{ ...plain, value: "tries" }], { hide: { below: 2 } })).slice(1).flat().filter(c => c === "Hidden").length, 4, "two come from one row, and the other two would give them away");
  await page.close();
});

test("rows without a place are left out and said, and so are points off the scale", async () => {
  const { page } = await browser.open("/try"), card = view(page, "Score");
  await show(page, [CURVE], { rows: [...ROWS, ["Graph", null, 0.9], ["Graph", null, 0.8]] });
  assert.match(await card.innerText(), /Rows without a number for share of the data are left out\./);
  await show(page, [{ ...CURVE, alongScale: { from: 0.1, to: 0.6 } }]);
  assert.match(await card.innerText(), /8 points are off the scale\./); assert.match(await card.locator(".lines").innerText(), /^At 50%/);
  await show(page, [CURVE], { rows: [["A", 0.5, 0.2], ["B", 0.5, 0.1]] });
  assert.match(await card.innerText(), /A is highest at 50 percent, with 0\.20\./); assert.equal(await card.getByRole("slider").count(), 0); assert.deepEqual(await failed(page), []);
  await page.close();
});

test("the words claim only what the numbers say", async () => {
  const { page } = await browser.open("/try"), words = async (rows: Row[], by: string | undefined = "method") => { assert.equal(await show(page, [{ ...CURVE, by, alongScale: { log: false } }], { rows }), ""); return view(page, "Score").innerText(); };
  assert.match(await words([["A", 1, 1], ["A", 2, 3], ["A", 3, 3]], undefined), /3\.00 at 300 percent, up from 1\.00 at 100 percent\.(?! (Lowest|Highest))/);
  assert.match(await words([["A", 1, 10], ["A", 2, 20], ["B", 1, 5], ["B", 2, 4], ["B", 3, 99]]), /A is highest wherever there's more than one, with 20\.00 at 200 percent\./);
  assert.match(await words([["A", 1, 1], ["B", 1, 1], ["A", 2, 2], ["B", 2, 1]]), /The highest one changes once before that\./);
  assert.match(await words([["A", 1, 1], ["B", 1, 1], ["C", 1, 1]]), /Three are highest at 100 percent, with 1\.00\./);
  await page.close();
});

test("hidden lines go by name, the words say what they leave out, and long whole numbers stay apart", async () => {
  const { page } = await browser.open("/try"), card = view(page, "Tries"), tries = { ...CURVE, title: "Tries", value: "tries" };
  await show(page, [tries], { rows: [["Z", 1, 1], ["Z", 2, 1], ["Z", 3, 1], ["A", 1, 1], ["A", 2, 1], ["M", 1, 1]], spec: { hide: { below: 5 } } });
  assert.deepEqual(await card.locator(".line-name .text").allTextContents(), ["A: ", "M: ", "Z: "]);
  await show(page, [{ ...tries, by: undefined }], { rows: [1, 1, 1, 2, 2, 2, 2, 3, 4, 5, 5, 5].map(at => ["A", at, 1]), spec: { hide: { below: 2 } } });
  assert.match(await card.innerText(), /Highest of those shown: 40, at 200 percent\./);
  await show(page, [tries], { rows: [["A", 1767225600001, 1], ["A", 1767225600002, 1]] });
  assert.equal(await card.locator("circle.mark").count(), 2);
  await page.close();
});

test("with dates, both scales hold still while they play, and a number for each date can use its latest", async () => {
  const { page } = await browser.open("/try"), card = view(page, "Score"), months = ["2026-01", "2026-02", "2026-03"];
  const error = await page.evaluate(async ({ months, curve }) => {
    const { table, dashboard } = window.scrutable, rows = months.flatMap((month, m) => [1, 2, 3].map(at => ({ month, at: at + m, tries: 10 ** (3 - m) * at, score: m * 10 + at })));
    const number = (label: string, more: object) => ({ type: "number", label, format: ",.0f", ...more });
    const make = (overTime: string) => table({ source: "Test", asOf: "2026-03-31", date: "month", columns: { month: { type: "date", label: "Month" }, at: number("Place", { across: "none", overTime: "all" }), tries: number("Tries", { overTime: "sum" }), score: number("Score", { across: "none", overTime }) } } as never, rows);
    const show = (overTime: string) => dashboard(document.getElementById("charts")!, { title: "T", look: { motion: "reduced" }, table: make(overTime), views: [{ ...curve, title: "Score", value: "score" }, { ...curve, title: "Tries", value: "tries" }, { kind: "trend", title: "Over time", value: "tries" }] } as never);
    const all = await show("all").catch((e: Error) => e.message);
    window.board = await show("last");
    return all;
  }, { months, curve: { kind: "curve", along: "at" } });
  assert.equal(error, '"Score" has 2 rows where "at" is 2, and "score" can\'t be added up. Send one row for each point, or use by for a line for each name. For an average, send its two halves, and divide them in rates. To use only the latest date, give "score" overTime: "last".');
  assert.match(await card.innerText(), /23 at 5, up from 21 at 3\./);
  await card.getByRole("button", { name: "Info: Score", exact: true }).click(); assert.match(await card.innerText(), /Score, as it was sent in each row\./); await page.keyboard.press("Escape");
  const ends = () => view(page, "Tries").locator(".trend svg").first().evaluate(svg => [...svg.querySelectorAll("text:not(.axis)")].map(t => Number(t.textContent!.replace(/,/g, "")))), step = page.getByRole("button", { name: "Next date: Over time" });
  await page.getByRole("button", { name: /^(Play|Go through the dates): Over time/ }).click();
  let most = 0;
  for (const month of months) { const high = Math.max(...await ends()); assert.ok(high >= most, `${high} after ${most}`); most = high; if (month !== months.at(-1)) await step.click(); }
  assert.equal(most, 3000);
  await page.close();
});

test("mistakes are refused with a reason", async () => {
  const { page } = await browser.open("/try"), many = (names: number, places: number): Row[] => Array.from({ length: names * places }, (_, i) => [`N${i % names}`, Math.floor(i / names) + 1, 1]);
  for (const [change, says, rows] of [
    [{ along: undefined }, /needs along: "\.\.\.", the number column to go across/], [{ along: "score" }, /has "score" both ways/], [{ along: "nope" }, /along "nope", and there's no column/], [{ along: "method" }, /along "method", which isn't a number column/],
    [{}, /has 2 rows for Graph where "share" is 0\.01, and "score" can't be added up\. Send one row for each point\./, [...ROWS, ["Graph", 0.01, 0.5]]],
    [{}, /would have 6 lines, and people can follow up to 5/, many(6, 2)], [{}, /more than 1,000 different numbers/, many(1, 1001)], [{}, /every row is missing it/, [["A", null, 1]]],
    [{ alongScale: { log: true } }, /logarithmic alongScale, which can't show 0/, [["A", 0, 1], ["A", 1, 1]]], [{ by: "nope" }, /nope/], [{ value: "nope" }, /"nope" isn't a number column or a rate/], [{ target: { min: 1 } }, /is a Curve, which can't have a target/],
  ] as [object, RegExp, Row[]?][]) assert.match(await show(page, [{ ...CURVE, ...change }], rows && { rows }), says);
  assert.match(await show(page, [CURVE], { more: { filters: ["\0all"] } }), /filters have a column that isn't in the table/);
  assert.match(await show(page, [CURVE, { kind: "sankey", title: "S", value: "tries", stages: ["\0all", "\0along share"] }]), /"S" uses a column that isn't in the table/);
  assert.equal(await show(page, [CURVE], { rows: many(5, 1000) }), "");
  assert.equal(await show(page, [{ ...CURVE, zero: true, alongScale: { log: true } }]), "", "zero is about the numbers that go up");
  await page.close();
});
