// Dates joined into weeks, quarters or years: the Dates filter, the play button and every chart use the same ones.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { axe, failed, opener, said, SCREENS, start, typeDate, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const VIEWS = [{ kind: "trend", title: "Made over time", value: "made" }, { kind: "number", title: "Made", value: "made", earlier: true }, { kind: "number", title: "Staff", value: "staff" }, { kind: "bars", title: "By team", value: "made", by: "team" }, { kind: "heat", title: "Every team", value: "made", by: "team" }];
/** One made and the day of the month as staff, for each of two teams, every day from January 2024 to November 15, 2026. */
const show = (page: Page, each: string | undefined, worker = false, views: object[] = VIEWS) => page.evaluate(async ({ each, worker, views }) => {
  const { table, dashboard } = window.scrutable, days: string[] = [];
  for (let t = Date.UTC(2024, 0, 1); t <= Date.UTC(2026, 10, 15); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const rows = days.flatMap(day => ["North", "South"].map(team => ({ day, team }))), number = { type: "number", format: ",.0f", across: "sum" } as const;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Made", ...(each && { each: each as "day" }), ...(worker && { worker: "/scrutable-worker.js" }), look: { motion: "reduced" }, views: views as [], table: table({ source: "Test", asOf: "2026-11-15", date: "day", columns: { day: { type: "date", label: "Day" }, team: { type: "category", label: "Team" }, made: { ...number, label: "Made", overTime: "sum" }, staff: { ...number, label: "Staff", overTime: "last" } } }, { day: rows.map(r => r.day), team: rows.map(r => r.team), made: rows.map(() => 1), staff: rows.map(r => Number(r.day.slice(8))) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { each, worker, views });
const text = (page: Page, title: string) => view(page, title).innerText();
const dates = (page: Page) => opener(page, "Dates").innerText();

for (const worker of [false, true]) test(`quarters in the filter, the charts and the play button, counted in ${worker ? "a worker" : "the page"}`, async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, "quarter", worker), "");
  assert.equal(await dates(page), "Q1 2024 to Q4 2026");
  assert.match(await text(page, "Made over time"), /Q4 2026 has only Oct 1, 2026 to Nov 15, 2026\./);
  assert.match(await text(page, "Made"), /Q1 2024 to Nov 15, 2026/); assert.match(await text(page, "Staff"), /As of Nov 15, 2026/);
  await typeDate(page, "From", "Feb 2026");
  assert.equal(await dates(page), "Q1 2026 to Q4 2026", "a month moves to its quarter");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.textContent!.includes("638"));
  assert.match(await text(page, "Made"), /638/); assert.match(await text(page, "Made"), /Prior Year: 638/, "part of a quarter isn't compared with a whole one");

  const play = view(page, "Made over time").locator(".player");
  for (const [step, made, staff] of [["Q1 2026", "180", "62"], ["Q2 2026", "182", "60"], ["Q3 2026", "184", "60"], ["Q4 2026", "92", "30"]] as const) {
    await play.getByRole("button", { name: /^(Go through the dates|Next quarter): / }).click();
    await page.waitForFunction(step => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent!.startsWith(step), step);
    assert.match(await said(page) ?? "", new RegExp(`^Filtered to ${step}\\. Made: ${made}\\D.*Staff: ${staff}\\D`));
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the slider moves one quarter at a time, and the buttons are in quarters", async () => {
  const { page } = await browser.open("/try");
  await show(page, "quarter"); await opener(page, "Dates").click();
  const slider = page.locator("#charts").getByRole("slider", { name: "From" });
  assert.equal(await slider.getAttribute("max"), "11"); await slider.focus(); await page.keyboard.press("ArrowRight");
  assert.equal(await slider.getAttribute("aria-valuetext"), "Q2 2024"); assert.equal(await dates(page), "Q2 2024 to Q4 2026");
  assert.deepEqual(await page.locator("#charts .quick button").allInnerTexts(), ["Latest 4 quarters", "Latest 8 quarters", "All dates"]);
  await page.locator("#charts").getByRole("button", { name: "Latest 4 quarters" }).click(); assert.equal(await dates(page), "Q1 2026 to Q4 2026");
  await page.locator("#charts").getByLabel("To", { exact: true }).and(page.locator("[type=text]")).fill("soon"); await page.keyboard.press("Enter");
  assert.equal(await page.locator("#charts [role=alert]:visible").innerText(), "Type a date such as Q4 2026.");
  await page.close();
});

test("while it plays, a heat table marks the column that quarter is in", async () => {
  const { page } = await browser.open("/try");
  await show(page, "quarter"); const heat = view(page, "Every team");
  await heat.getByRole("button", { name: /^(Go through the dates|Next quarter): / }).click();
  await page.waitForFunction(() => [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".player span")].some(s => s.textContent!.startsWith("Q1 2024")));
  assert.deepEqual(await heat.locator("thead .now").allInnerTexts(), ["Q1 2024"]);
  await page.close();
});

test("a sentence says which days part of a quarter is compared with", async () => {
  const { page } = await browser.open("/try");
  await show(page, "quarter", false, [{ kind: "trend", title: "Made over time", value: "made", earlier: true }]); await page.evaluate(() => window.board.dates("2026-Q1", "2026-Q4"));
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.textContent!.includes("The same as for Oct 1, 2025 to Nov 15, 2025."));
  await page.evaluate(() => window.board.dates("2026-Q1", "2026-Q3"));
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.textContent!.includes("The same as in Q3 2025."));
  await page.close();
});

test("weeks are named by their Monday, everywhere", async () => {
  const { page } = await browser.open("/try");
  await show(page, "week");
  await page.evaluate(() => window.board.dates("2026-11-04", "2026-11-15"));
  assert.equal(await dates(page), "Week of Nov 2, 2026 to Week of Nov 9, 2026");
  await view(page, "Made over time").getByRole("button", { name: /^Table: / }).click();
  assert.deepEqual(await view(page, "Made over time").locator("tbody th").allInnerTexts(), ["Week of Nov 2, 2026", "Week of Nov 9, 2026"]);
  assert.deepEqual(await view(page, "Every team").locator("thead th[scope=col]").allInnerTexts().then(all => all.filter(t => /Nov/.test(t))), ["Week of Nov 2, 2026", "Week of Nov 9, 2026"]);
  await page.close();
});

test("dates can be joined and not split, and the message says so", async () => {
  const { page } = await browser.open("/try");
  assert.match(await show(page, "fortnight"), /each is "fortnight"\. Use day, week, month, quarter or year\./);
  assert.match(await show(page, "quarter", false, [{ kind: "heat", title: "Teams", value: "made", by: "team", each: "month" }]), /"Teams" has each: "month", which is shorter than the dashboard's "quarter"/);
  assert.equal(await show(page, "day"), ""); assert.equal(await dates(page), "Jan 1, 2024 to Nov 15, 2026");
  await page.close();
});

test("the open dates and the play bar pass both checkers on every screen", async () => {
  await Promise.all(SCREENS.map(async ([name, options]) => {
    const { page } = await browser.open("/try", options);
    await show(page, "quarter"); await opener(page, "Dates").click();
    assert.deepEqual(await failed(page), [], name); assert.deepEqual(await axe(page), [], name);
    await page.close();
  }));
});
