// Going through the dates: one bar on every chart over time, and one date in all the others.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, failed, said, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const MOVING = { reducedMotion: "no-preference" } as const, TREND = "Employees over time";
const button = (page: Page, word: string, title = TREND) => page.getByRole("button", { name: `${word}: ${title}`, exact: true });
const words = (page: Page, title: string) => view(page, title).locator("p.soft").first().textContent();
const bars = (page: Page, title: string) => view(page, title).locator(".bars li").evaluateAll(rows => rows.map(r => r.textContent!.replace(/[\d,]+$/, "")));
/** The group with the bar in it, while it shows. */
const barIn = (page: Page) => page.locator("#charts .trend g:not([hidden]) > .now");
const reaches = (page: Page, date: string) => page.waitForFunction(date => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent === date, date);

test("play goes through the dates, pause holds one, and showing all dates puts everything back", async () => {
  const { page, complaints } = await browser.open("/", MOVING), names = await bars(page, "Largest departments"), before = await words(page, "Hires by area");
  await button(page, "Play").click();
  assert.match((await said(page))!, /^Playing/);
  await reaches(page, "Mar 2022");
  await button(page, "Pause").click();
  const [date] = await page.locator("#charts .player span").allTextContents();
  assert.match((await said(page))!, new RegExp(`^Filtered to ${date}\\. Employees: `));
  assert.match((await words(page, "Hires by area"))!, new RegExp(`${date}$`));
  assert.match((await words(page, TREND))!, /Jan 2022 to Dec 2026/, "a chart over time keeps all of its dates");
  assert.deepEqual(await bars(page, "Largest departments"), names, "names stay where they are");
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("#charts .player span").first().textContent(), date, "it stays paused");

  await button(page, "Show all dates").click();
  await reaches(page, "");
  assert.equal(await words(page, "Hires by area"), before);
  assert.equal(await barIn(page).count(), 0);
  assert.ok(await button(page, "Play").evaluate(b => (b.getRootNode() as ShadowRoot).activeElement === b), "focus isn't lost with the button");
  assert.deepEqual(complaints, []);
});

test("with less movement, each press goes forward one date, from the keyboard too", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => window.board.dates("2026-10", "2026-12"));
  await button(page, "Go through the dates").focus();
  for (const date of ["Oct 2026", "Nov 2026", "Dec 2026"]) {
    await page.keyboard.press("Enter");
    await reaches(page, date);
    assert.match((await said(page))!, new RegExp(`^Filtered to ${date}\\.`));
    assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().length), 0);
  }
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#charts .player span").first().textContent(), "Dec 2026", "nothing goes by itself");
  await page.keyboard.press("Enter");
  await reaches(page, "");
  assert.match((await said(page))!, /^Filtered to Oct 2026 to Dec 2026/);
});

test("it ends by itself with every date showing, and stops when people ask for less movement", async () => {
  const { page } = await browser.open("/", MOVING);
  await page.evaluate(() => window.board.dates("2026-10", "2026-12"));
  await button(page, "Play").click();
  await reaches(page, "Dec 2026");
  await reaches(page, "");
  await button(page, "Play").waitFor();
  await button(page, "Play").click();
  await reaches(page, "Oct 2026");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(page, "Next date").waitFor();
  const [date] = await page.locator("#charts .player span").allTextContents();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("#charts .player span").first().textContent(), date);
});

test("the bar is on the date, the numbers beside the lines are for it, and a filter keeps it", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => window.board.dates("2026-01", "2026-12"));
  for (let i = 0; i < 6; i++) await page.locator("#charts .player button").last().click();
  await reaches(page, "Jun 2026");
  const beside = () => view(page, TREND).locator(".line-name strong").first().textContent(), first = await view(page, "Largest departments").locator(".amount").first().textContent();
  assert.equal(await beside(), first, "the trend and the bars agree");
  const { bar, from, to } = await page.evaluate(() => {
    const root = document.querySelector("#charts")!.shadowRoot!, grid = root.querySelector(".trend .grid")!.getBoundingClientRect(), bar = root.querySelector(".trend .now")!.getBoundingClientRect();
    return { bar: bar.x + bar.width / 2, from: grid.x, to: grid.right };
  });
  assert.ok(Math.abs((bar - from) / (to - from) - 151 / 334) < 0.01, "June 1 is 151 of the 334 days");
  await page.evaluate(() => window.board.filter("job", ["Field"]));
  assert.match((await words(page, "Hires by area"))!, /Jun 2026$/);
  assert.equal(await beside(), await view(page, "Largest departments").locator(".amount").first().textContent());
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(100);
  assert.equal(await barIn(page).count(), 1, "it's still there at another width");
  // Every chart follows the date, so every chart's funnel says so.
  const funnel = page.locator("#charts .filtered").first();
  assert.match((await funnel.getAttribute("aria-label"))!, /; Date: Jun 2026$/);
  await page.evaluate(() => window.board.dates("2026-08", "2026-12"));
  await reaches(page, "");
  await page.locator("#charts .player button").last().click();
  await page.evaluate(() => window.board.clear());
  await reaches(page, "");
  assert.equal(await funnel.isVisible(), false);
});

test("bars keep one scale from date to date", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => window.board.dates("2026-01", "2026-04"));
  const seen: number[] = [];
  for (let i = 0; i < 4; i++) {
    await page.locator("#charts .player button").last().click();
    await reaches(page, `${["Jan", "Feb", "Mar", "Apr"][i]} 2026`);
    seen.push(...await view(page, "Hires by area").locator(".bars li").evaluateAll(rows => rows.map(r => r.querySelector(".fill")!.getBoundingClientRect().width / Number(r.querySelector(".amount")!.textContent!.replace(/\D/g, "")))));
  }
  assert.ok(Math.max(...seen) / Math.min(...seen) < 1.02, `a pixel means the same on each one: ${seen}`);
});

test("a gauge and a level keep their scales too, with a target that moves", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { dashboard, table } = (window as any).scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }), month = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);
    (window as any).board = await dashboard(document.querySelector("#charts"), { title: "Teams", views: [{ kind: "trend", title: "Over time", value: "people" }, { kind: "gauge", title: "Gauge", value: "people", compare: "goal" }, { kind: "level", title: "Against the goal", value: "people", compare: "goal" }, { kind: "level", title: "Against last year", value: "people", earlier: true }],
      table: table({ source: "Made up", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, people: number("People"), goal: number("Goal") } }, { month, people: month.map((_, i) => 100 + i * i * 7), goal: month.map((_, i) => [100, 5000, 700][i % 3]) }) });
    await (window as any).board.dates("2026-01", "2026-12");
  });
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    await page.locator("#charts .player button").last().click();
    await page.waitForFunction(n => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent!.startsWith(n), `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i]} 2026`);
    seen.add((await page.locator("#charts .dial > svg").evaluateAll(all => all.map(svg => [...svg.querySelectorAll("text")].map(t => t.textContent).join(" to ")))).join("; "));
  }
  assert.equal(seen.size, 1, [...seen].join("\n"));
});

test("two changes of dates at once don't leave one date behind", async () => {
  const { page } = await browser.open();
  const before = await words(page, "Hires by area");
  await page.locator("#charts .player button").last().click();
  await reaches(page, "Jan 2022");
  await page.evaluate(() => Promise.all([window.board.dates("2024-01", "2024-12"), window.board.dates("2022-01", "2026-12")]));
  assert.equal(await words(page, "Hires by area"), before);
});

test("a picture of a chart held on a date says which date", async () => {
  const { page } = await browser.open();
  await page.locator("#charts .player button").last().click();
  await reaches(page, "Jan 2022");
  await view(page, TREND).getByRole("button", { name: /^Menu/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), view(page, TREND).getByRole("button", { name: "Download picture (SVG)" }).click()]);
  const { cx, cy } = await page.locator("#charts .trend .now ~ .spot").first().evaluate(dot => { const { cx, cy } = getComputedStyle(dot); return { cx: Number.parseFloat(cx), cy: Number.parseFloat(cy) }; });
  const text = await readFile(await file.path(), "utf8");
  assert.match(text.replace(/<[^>]+>/g, " "), /Date\s+marked:\s+Jan\s+2022/);
  const starts = [...text.matchAll(/ d="M(-?[\d.]+)[ ,](-?[\d.]+)a5/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.ok(starts.some(([x, y]) => Math.abs(x! + 5 - cx) < 0.2 && Math.abs(y! - cy) < 0.2), `a dot is on its line: ${cx} ${cy} in ${JSON.stringify(starts)}`);
});

test("a name's tooltip is for the date that shows, and follows it", async () => {
  const { page } = await browser.open();
  const step = page.locator("#charts .player button").last(), tip = view(page, TREND).locator(":scope > .tip");
  await step.click();
  await reaches(page, "Jan 2022");
  const name = view(page, TREND).locator("button.line-name").first();
  await name.hover();
  for (const date of ["Jan 2022", "Feb 2022"]) {
    await reaches(page, date);
    const text = await tip.innerText();
    assert.ok(text.includes(date) && text.includes((await name.locator("strong").textContent())!), text);
    await step.evaluate(b => (b as HTMLElement).click());
  }
});

test("focus goes to Play when the end takes the other button away", async () => {
  const { page } = await browser.open("/", MOVING);
  await page.evaluate(() => window.board.dates("2026-11", "2026-12"));
  await button(page, "Play").click();
  await reaches(page, "Nov 2026");
  await button(page, "Show all dates").focus();
  await reaches(page, "");
  assert.ok(await button(page, "Play").evaluate(b => (b.getRootNode() as ShadowRoot).activeElement === b));
});

test("bars stay as they are on a date when one has no data", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { dashboard, table } = (window as any).scrutable, teams = ["A", "B", "C", "D", "E", "F", "G", "H"], rows = ["2026-01", "2026-02", "2026-03"].flatMap(month => teams.filter(t => t !== "B" || month !== "2026-02").map((team, i) => ({ month, team, people: 10 + i })));
    const columns = { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } };
    await dashboard(document.querySelector("#charts"), { title: "Teams", views: [{ kind: "trend", title: "Over time", value: "people" }, { kind: "bars", title: "Upright", value: "people", by: "team", upright: true }, { kind: "bars", title: "Across", value: "people", by: "team" }],
      table: table({ source: "Made up", asOf: "2026-12-31", date: "month", columns }, Object.fromEntries(Object.keys(columns).map(c => [c, rows.map((r: any) => r[c])]))) });
  });
  const seen = new Set<string>();
  for (const date of ["Jan 2026", "Feb 2026", "Mar 2026"]) {
    await page.locator("#charts .player button").last().click();
    await page.waitForFunction(date => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent!.startsWith(date), date);
    seen.add((await page.locator("#charts .bars").evaluateAll(all => all.map(b => `${b.className} ${b.clientWidth} ${b.querySelector(".track")!.getBoundingClientRect().width}`))).join("; "));
  }
  assert.equal(seen.size, 1, [...seen].join("\n"));
});

test("there's no button without a chart over time, or with only one date", async () => {
  const { page } = await browser.open("/try");
  const shown = (kind: string, dates: string[]) => page.evaluate(async ([kind, dates]) => {
    const { dashboard, table } = (window as any).scrutable, columns = { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } };
    await dashboard(document.querySelector("#charts"), { title: "Teams", views: [{ kind, title: "People", value: "people", by: "team" }], table: table({ source: "Made up", asOf: "2026-12-31", date: "month", columns }, { month: dates, team: dates.map(() => "A"), people: dates.map((_: string, i: number) => i + 1) }) });
    return [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".player")].filter(p => p.checkVisibility()).length;
  }, [kind, dates] as const);
  assert.deepEqual([await shown("bars", ["2026-01", "2026-02"]), await shown("trend", ["2026-01"]), await shown("trend", ["2026-01", "2026-02"])], [0, 0, 1]);
});

for (const [name, options] of SCREENS) test(`both checkers pass on one date, ${name}`, async () => {
  const { page } = await browser.open("/", options);
  const top = () => page.locator("#charts .player button").last().evaluate(b => (b as HTMLElement).offsetTop + (b as HTMLElement).offsetLeft), first = await top();
  await page.locator("#charts .player button").last().click();
  await reaches(page, "Jan 2022");
  await page.locator("#charts .player button").last().click();
  await reaches(page, "Feb 2022");
  assert.equal(await top(), first, "the button stays under the finger");
  assert.deepEqual(await failed(page), []);
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(await page.locator("#charts .player button:not([hidden])").evaluateAll(all => all.filter(b => { const { width, height } = b.getBoundingClientRect(); return width < 24 || height < 24; }).length), 0);
});
