// Charts of a table without dates.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, startOnce, view } from "./open.ts";

const browser = startOnce();

const show = (page: Page, views: object[], more: object = {}) => page.evaluate(async ({ views, more }) => {
  const { table, dashboard } = window.scrutable;
  try {
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Programs", filters: ["area"], look: { motion: "reduced" }, views, ...more,
      table: table({ source: "Records", asOf: "2026-12-31", columns: {
        program: { type: "category", label: "Program" }, area: { type: "category", label: "Area" }, answer: { type: "category", label: "Answer" },
        working: { type: "number", label: "People working", format: ",.0f" }, goal: { type: "number", label: "Goal", format: ",.0f" }, age: { type: "number", label: "Age", format: ",.0f", across: "none" } } },
      Array.from({ length: 60 }, (_, i) => ({ program: ["Coaching", "Courses", "Trials"][i % 3]!, area: ["City", "County"][i % 2]!, answer: ["Agree", "Disagree"][i % 5 % 2]!, working: 10 + i, goal: 30 + i % 7, age: 20 + i % 40 }))),
    } as never);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, more });

const VIEWS = [
  { kind: "number", title: "Working", value: "working" }, { kind: "gauge", title: "Dial", value: "working", target: { min: 2000 } }, { kind: "level", title: "Level", value: "working", target: { min: 2000 } },
  { kind: "bars", title: "By program", value: "working", by: "program", compare: "goal" }, { kind: "change", title: "Against the goal", value: "working", by: "program", compare: "goal" },
  { kind: "distribution", title: "Ages", value: "age" }, { kind: "density", title: "Age and working", value: "working", along: "age" }, { kind: "heat", title: "Both", value: "working", by: "program", across: "area" },
  { kind: "survey", title: "Answers", value: "working", by: "program", answers: { column: "answer", order: ["Disagree", "Agree"] } },
  { kind: "table", title: "Small", by: "program", columns: [{ kind: "bars", title: "Working", value: "working" }, { kind: "gauge", title: "Dial", value: "working" }] },
];

test("nothing on the page says a date, except where the data comes from", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, VIEWS), "");
  for (const filters of [[], ["City"]]) {
    await page.evaluate(names => window.board.filter("area", names), filters);
    for (const { title } of VIEWS) {
      const card = view(page, title), info = card.getByRole("button", { name: `Info: ${title}`, exact: true }), rows = card.getByRole("button", { name: `Table: ${title}`, exact: true });
      await info.click(); const words = await card.innerText(); await info.click();
      assert.match(words, /Records\. As of Dec 31, 2026\./, title);
      if (await rows.count()) await rows.click();
      const all = words.replace(/Records\. As of Dec 31, 2026\./, "") + await card.innerText() + (await card.locator("[aria-label]").evaluateAll(all => all.map(e => e.getAttribute("aria-label")).join("\n")));
      assert.doesNotMatch(all.replaceAll("Records. As of Dec 31, 2026.", ""), /\b20\d\d\b|\bdates?\b|latest|moment/i, title);
      if (await rows.count()) await rows.click();
    }
  }
  const board = page.locator("#charts");
  assert.equal(await board.getByRole("button", { name: /^(Play|Go through|Next)/ }).count(), 0);
  assert.equal(await board.getByText("Dates", { exact: true }).count(), 0);
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []); assert.deepEqual(complaints, []);
  await page.close();
});

test("one number's table says which rows it counts", async () => {
  const { page } = await browser.open("/try"), card = view(page, "Working");
  await show(page, [VIEWS[0]!]);
  await card.getByRole("button", { name: "Table: Working", exact: true }).click();
  const rows = () => card.locator("table:visible tr").allInnerTexts();
  assert.deepEqual((await rows()).map(r => r.split("\t")), [["Rows", "People working"], ["All", "2,370"]]);
  await page.evaluate(() => window.board.filter("area", ["City"]));
  assert.deepEqual((await rows()).at(-1)!.split("\t"), ["The ones that match", "1,170"]);
  await page.close();
});

test("what needs dates says so", async () => {
  const { page } = await browser.open("/try"), value = "working", by = "program", title = "A";
  for (const [view, says] of [
    [{ kind: "trend", title, value }, /"A" is a Trend, which goes from date to date, and the table has no dates\. If the data has dates, name their column: date: "\.\.\."\. Otherwise, use bars\./],
    [{ kind: "lines", title, values: ["working", "goal"] }, /is a Multi-Line, which goes from date to date/],
    [{ kind: "number", title, value, earlier: true }, /has earlier, which is about dates/],
    [{ kind: "heat", title, value, by }, /would have a column for each date, and the table has no dates\. Add across/],
    [{ kind: "change", title, value, by }, /compares with an earlier period, and the table has no dates\. Add compare/],
    [{ kind: "bars", title, value, by, sentence: "In {dates}" }, /The sentence of "A" has \{dates\}/],
    [{ kind: "bars", title: "In {dates}", value, by }, /The title "In \{dates\}" has \{dates\}, and the table has no dates/],
    [{ kind: "table", title, by, columns: [{ kind: "trend", title: "B", value }] }, /is a Trend, which goes from date to date/],
  ] as const) assert.match(await show(page, [view]), says);
  assert.match(await show(page, [VIEWS[0]!], { each: "month" }), /has each: "month", which joins dates, and the table has none/);
  assert.equal(await show(page, [VIEWS[0]!]), "");
  assert.match(await page.evaluate(() => window.board.dates("2026-01", "2026-12").then(() => "", (e: Error) => e.message)), /The table has no dates/);
  await page.close();
});
