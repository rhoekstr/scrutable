// Yes or no answers in a pill, on their own and in a table.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, pickIn, said, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const ALL = { kind: "pill", title: "All rules", value: "passed" };
const EACH = { kind: "table", title: "Each rule", by: "rule", columns: [{ kind: "pill", title: "Result", value: "passed" }, { kind: "bars", title: "Share", value: "passed" }] };
type Row = [rule: string, team: string, passed: boolean | null];
const ROWS: Row[] = [["Zoom", "Red", true], ["Zoom", "Blue", true], ["Contrast", "Red", false], ["Contrast", "Blue", true], ["Alt text", "Red", null], ["Order", "Red", false], ["Names", "Red", true], ["Names", "Blue", null]];
const show = (page: Page, views: object[], options: { rows?: Row[]; words?: object; look?: object; hide?: boolean } = {}) => page.evaluate(async ({ views, rows, words, look, hide }) => {
  const { table, dashboard } = window.scrutable;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Rules", views: views as DashboardSpec["views"], filters: ["team"], look: { motion: "reduced", ...look },
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: 3 } }), columns: { month: { type: "date", label: "Month" }, rule: { type: "category", label: "Rule" }, team: { type: "category", label: "Team" }, passed: { type: "yesno", label: "Result", yes: "Pass", no: "Fail", ...words } } },
        { month: rows.map(() => "2026-12"), rule: rows.map(r => r[0]), team: rows.map(r => r[1]), passed: rows.map(r => r[2]) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, rows: options.rows ?? ROWS, words: options.words, look: options.look, hide: options.hide });
const pills = (page: Page, title: string) => view(page, title).locator(".pill").evaluateAll(all => all.map(p => `${p.className.replace("pill ", "")}: ${p.textContent}`));
const table = (page: Page, title: string) => view(page, title).locator(".scroll table").last().locator("tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent)));

test("a pill says pass only when every one passed, and not known is never a pass", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [ALL, EACH]), "");
  assert.deepEqual(await pills(page, "All rules"), ["some: Pass: 4 of 6, 2 not known"]);
  assert.deepEqual((await pills(page, "Each rule")).sort(), ["no: Fail", "some: Pass: 1 of 1, 1 not known", "some: Pass: 1 of 2", "unknown: Not known", "yes: Pass"]);
  assert.deepEqual((await view(page, "Each rule").locator(".cell.plain .said").allTextContents()).sort(), ["Alt text, result: Not known.", "Contrast, result: Pass: 1 of 2.", "Names, result: Pass: 1 of 1, 1 not known.", "Order, result: Fail.", "Zoom, result: Pass."], "a screen reader gets what's shown, once");
  for (const [rows, words] of [[[["A", "Red", true]], "yes: Pass"], [[["A", "Red", false]], "no: Fail"], [[["A", "Red", null]], "unknown: Not known"], [[["A", "Red", false], ["B", "Red", null]], "no: Pass: 0 of 1, 1 not known"]] as [Row[], string][]) {
    await show(page, [ALL], { rows }); assert.deepEqual(await pills(page, "All rules"), [words]);
  }
  await show(page, [ALL], { rows: [["A", "Red", true]], words: { yes: undefined, no: undefined } });
  assert.deepEqual(await pills(page, "All rules"), ["yes: Yes"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("its table, file, tooltip and announcement have the counts, and filters change them", async () => {
  const { page, complaints } = await browser.open("/try");
  await show(page, [ALL, EACH]);
  await view(page, "All rules").getByRole("button", { name: /^Table/ }).click();
  assert.deepEqual(await table(page, "All rules"), [["Dates", "Result", "Pass", "Fail", "Not known"], ["Dec 2026", "Pass: 4 of 6, 2 not known", "4", "2", "2"]]);
  await view(page, "Each rule").getByRole("button", { name: /^Table/ }).click();
  const each = await table(page, "Each rule");
  assert.deepEqual(each[0], ["Rule", "Result", "Result: pass", "Result: fail", "Result: not known", "Share"]);
  assert.ok(each.some(r => r.join() === "Alt text,Not known,0,0,1,No data"), JSON.stringify(each));
  await view(page, "All rules").getByRole("button", { name: /^Menu/ }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), view(page, "All rules").getByRole("button", { name: /Download.*CSV/ }).click()]);
  assert.match(await readFile((await csv.path())!, "utf8"), /Dates,Result,Pass,Fail,Not known[\s\S]*,4,2,2/);
  await pickIn(page.locator("#charts .opener").last(), "Blue");
  assert.deepEqual(await pills(page, "All rules"), ["some: Pass: 2 of 2, 1 not known"]);
  await page.waitForFunction(() => /Result: Pass: 2 of 2/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!));
  assert.match((await said(page))!, /Result: Pass: 2 of 2, 1 not known/);
  await view(page, "All rules").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "All rules").innerText(), /"Pass" on its own means that every answer is "Pass"/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a pill passes both checkers on every screen, and its picture can be downloaded", async () => {
  for (const [name, options] of SCREENS) {
    const { page, complaints } = await browser.open("/try", options);
    await show(page, [ALL, EACH], { look: { textures: true } });
    assert.deepEqual([await failed(page), await axe(page), complaints], [[], [], []], name);
    if (name === "light") {
      await view(page, "Each rule").getByRole("button", { name: /^Menu/ }).click();
      const [file] = await Promise.all([page.waitForEvent("download"), view(page, "Each rule").getByRole("button", { name: /SVG/ }).first().click()]), text = await readFile((await file.path())!, "utf8");
      const marks = [...text.matchAll(/<(path|text)\b([^>]*)>([^<]*)/g)].map(([, tag, look, word]) => ({ tag, word, fill: /\bfill="([^"]*)"/.exec(look!)?.[1] })), at = marks.findIndex(m => m.word === "Fail");
      assert.ok(at > 0 && marks.some(m => m.word!.replace(/\s/g, " ") === "Not known"), marks.map(m => m.word).join("; "));
      assert.ok(marks.slice(at - 4, at).some(m => m.tag === "path" && m.fill !== "none" && m.fill !== marks[at]!.fill), "the word has its pill behind it, so it can be read");
    }
    await page.close();
  }
});

test("what screen readers and Info say about it is plain, and never repeats itself", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL, EACH, { kind: "bars", title: "Share by rule", value: "passed", by: "rule" }]);
  const words = await view(page, "Each rule").locator("tbody tr").allTextContents();
  assert.ok(words.some(w => w.includes("Contrast, result: Pass: 1 of 2.") && !w.includes("Not known: 0")), words.join("; "));
  await view(page, "Share by rule").getByRole("button", { name: /^Info/ }).click();
  assert.match(await view(page, "Share by rule").innerText(), /The share of known answers that are "Pass"\. Things counted at a moment/);
  await page.close();
});

test("what a pill can't do is refused with a reason", async () => {
  const { page } = await browser.open("/try");
  assert.match(await show(page, [{ ...ALL, target: { min: 1 } }]), /is a Pill, which can't have a target/);
  assert.match(await show(page, [{ ...ALL, by: "rule" }]), /is a Pill, so it can't be split/);
  assert.match(await show(page, [{ kind: "bars", title: "B", value: "passed", by: "rule", description: "passed" }]), /"passed" can't be a description\. Use a text or category column/);
  assert.match(await show(page, [{ kind: "multiples", title: "M", by: "rule", chart: { kind: "pill", value: "passed" } }]), /can't use a Pill as a small chart/);
  await page.close();
});

test("a table of only pills has a summary, so its own check passes", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...EACH, columns: [EACH.columns[0]!] }]);
  assert.match((await view(page, "Each rule").locator("[data-summary]").textContent())!, /^"Pass" for 1 of 5\./);
  assert.deepEqual(await failed(page), []);
  await page.close();
});

test("small counts are hidden in a pill too", async () => {
  const { page } = await browser.open("/try");
  await show(page, [ALL, EACH], { hide: true });
  assert.ok((await pills(page, "Each rule")).every(p => p === "unknown: Hidden"), JSON.stringify(await pills(page, "Each rule")));
  await page.close();
});

test("a long number never squeezes its chart out of a table", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1280, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", views: [1, 2].map(n => ({ kind: "table", title: `Routes ${n}`, by: "route", columns: [{ kind: "pill", value: "passed" }, { kind: "bars", value: "riders" }, { kind: "trend", title: "Over time", value: "riders" }] })),
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, route: { type: "category", label: "Route" }, passed: { type: "yesno", label: "Passed" }, riders: { type: "number", label: "Riders", format: ",.0f", across: "sum", overTime: "sum" } } }, { month: ["2026-11", "2026-12", "2026-11", "2026-12"], route: ["A", "A", "B", "B"], passed: [true, true, false, null], riders: [23_284_039, 1, 2, 3] }) });
  });
  const widths = await view(page, "Routes 1").locator(".cell svg:not(.pill svg)").evaluateAll(all => all.map(e => e.getBoundingClientRect().width).filter(w => w));
  assert.ok(widths.length >= 4 && Math.min(...widths) >= 48, widths.join());
  await page.close();
});

test("going from date to date never moves a table back and forth between its two layouts", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 760, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"], routes = ["A", "B"], rows = months.flatMap((month, m) => routes.map(route => ({ month, route, riders: m % 2 ? 23_284_039 : 9 })));
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", views: [{ kind: "table", title: "Routes", by: "route", columns: [{ kind: "bars", value: "riders" }, { kind: "pill", value: "passed" }, { kind: "number", title: "Count", value: "riders" }] }, { kind: "trend", title: "Over time", value: "riders" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, route: { type: "category", label: "Route" }, passed: { type: "yesno", label: "Passed" }, riders: { type: "number", label: "Riders", format: ",.0f", across: "sum", overTime: "last" } } }, { month: rows.map(r => r.month), route: rows.map(r => r.route), passed: rows.map(() => true), riders: rows.map(r => r.riders) }) });
  });
  const isStacked = () => view(page, "Routes").evaluate(v => !!v.querySelector(".stacked")), seen = [await isStacked()];
  await page.getByRole("button", { name: "Go through the dates: Over time" }).click();
  for (let i = 1; i < 5; i++) {
    await page.waitForFunction(i => new RegExp(["Jan", "Feb", "Mar", "Apr", "May"][i - 1]!).test(document.querySelector("#charts")!.shadowRoot!.querySelector(".active, .player")!.textContent! + document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!), i);
    seen.push(await isStacked());
    await page.getByRole("button", { name: "Next date: Over time" }).click();
  }
  assert.ok(seen.slice(1).filter((now, i) => now !== seen[i]).length <= 1, seen.join());
  await page.close();
});

test("a table of only numbers has a summary too, and a number on its own doesn't repeat itself", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", views: [{ kind: "table", title: "Each", by: "c", columns: [{ kind: "number", title: "Count", value: "n" }] }, { kind: "number", title: "All", value: "n" }], table: table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01", "2026-01"], c: ["A", "B"], n: [1, 2] }) });
  });
  assert.match((await view(page, "Each").locator("[data-summary]").textContent())!, /Highest: B, at 2\. Lowest: A, at 1\./);
  assert.doesNotMatch(await view(page, "All").innerText(), /Only one number/);
  assert.deepEqual(await failed(page), []);
  await page.close();
});
