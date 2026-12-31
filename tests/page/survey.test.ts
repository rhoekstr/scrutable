// Survey answers, both ways: a bar for each answer, and bars on both sides of a line.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const ORDER = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], answers = { column: "said", order: ORDER, none: ["No response"] };
const EACH = { kind: "survey", title: "Each", value: "n", by: "asked", answers }, SIDES = { ...EACH, title: "Sides", sides: true }, SMALL = { kind: "table", title: "Small", by: "office", columns: [{ kind: "survey", title: "Both", value: "n", answers, sides: true }, { kind: "survey", title: "Bars", value: "n", answers }] };
/** Out of 100 who answered. Pay is mostly disagree, and nobody agrees strongly. */
const SAID: Record<string, number[]> = { Tools: [5, 10, 20, 40, 25, 7], Pay: [30, 40, 20, 10, 0, 50] };
type Options = { said?: Record<string, (number | null)[]>; hide?: number; look?: object; filters?: string[] };
/** Two months. In the first one, everyone at every office was neutral. Gives back why, when the views are refused. */
const show = (page: Page, views: object[], { said = SAID, hide, look, filters = ["office"] }: Options = {}) => page.evaluate(async ({ views, said, hide, look, filters, names }) => {
  const { table, dashboard } = window.scrutable, category = (label: string) => ({ type: "category", label }) as const, rows = ["2026-11", "2026-12"].flatMap((month, m) => Object.entries(said).flatMap(([asked, list]) => ["East", "West"].flatMap((office, o) => list.flatMap((n, a) => (m ? n !== 0 : a === 2) ? [{ month, asked, office, said: names[a]!, n: m ? n === null ? null : o ? 0 : n : 50 }] : []))));
  const read = <K extends keyof typeof rows[number]>(name: K) => rows.map(r => r[name]);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Survey", views: views as DashboardSpec["views"], filters, look: { motion: "reduced", ...look }, table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: { below: hide, count: "n" } }),
      columns: { month: { type: "date", label: "Month" }, asked: category("Question"), said: category("Answer"), office: category("Office"), n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" }, m: { type: "number", label: "Other", format: ",.0f", across: "sum", overTime: "last" } }, rates: { rate: { label: "Rate", format: ".0%", divide: ["n", "m"] } } },
      { month: read("month"), asked: read("asked"), said: read("said"), office: read("office"), n: read("n"), m: rows.map(() => 1) }) });
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, said, hide, look, filters, names: [...ORDER, "No response"] });
const amounts = (page: Page, title: string, k: number) => view(page, title).locator(".asked > li").nth(k).locator("strong").allInnerTexts();
/** Where each bar in a row starts and ends, in hundredths of the space for bars. */
const bars = (page: Page, title: string, k: number) => view(page, title).locator(".asked > li").nth(k).evaluate(li => [...li.querySelectorAll<HTMLElement>(".fill")].map(e => { const b = e.getBoundingClientRect(), t = e.parentElement!.getBoundingClientRect(); return e.hidden ? null : [b.left - t.left, b.right - t.left].map(x => Math.round(x / t.width * 100)); }));

test("each answer has its share of the people who answered, and no response has its own number", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [EACH, SIDES]), "");
  assert.deepEqual(await view(page, "Each").locator(".ask").allInnerTexts(), ["Pay", "Tools"]);
  assert.deepEqual([await amounts(page, "Each", 0), await amounts(page, "Each", 1)], [["30%", "40%", "20%", "10%", "0%", "50"], ["5%", "10%", "20%", "40%", "25%", "7"]]);
  assert.deepEqual([await amounts(page, "Sides", 0), await amounts(page, "Sides", 1)], [["70%", "10%", "20%", "50"], ["15%", "65%", "20%", "7"]]);
  assert.deepEqual(await view(page, "Sides").locator(".heads > *").allTextContents().then(t => t.filter(Boolean)), ["Disagree", "Agree", "Neutral", "No response"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("neutral goes across the line, and every other answer stays on its side", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SIDES]);
  // The scale goes from 80 on the left to 75 on the right, so the line is at 80 of 155.
  const place = (share: number) => Math.round((80 + share) / 155 * 100), near = (found: (number[] | null)[], wanted: ([number, number] | null)[]) => wanted.forEach((w, a) => w ? w.forEach((x, i) => assert.ok(Math.abs(found[a]![i]! - place(x)) <= 1, `${JSON.stringify(found)} at ${a}`)) : assert.equal(found[a], null));
  near(await bars(page, "Sides", 0), [[-80, -50], [-50, -10], [-10, 10], [10, 20], null]);
  near(await bars(page, "Sides", 1), [[-25, -20], [-20, -10], [-10, 10], [10, 50], [50, 75]]);
  await page.close();
});

test("bars that stand up all start from the same line, and the most common answer stands out", async () => {
  const { page } = await browser.open("/try");
  await show(page, [EACH]);
  const found = await view(page, "Each").locator(".asked > li").first().evaluate(li => [...li.querySelectorAll<HTMLElement>(".fill:not([hidden])")].map(e => ({ high: e.getBoundingClientRect().height, low: Math.round(e.getBoundingClientRect().bottom), pale: e.classList.contains("pale") })));
  assert.equal(new Set(found.map(f => f.low)).size, 1);
  assert.deepEqual(found.map(f => f.pale), [true, false, true, true]);
  assert.ok(Math.abs(found[0]!.high / found[1]!.high - 0.75) < 0.03 && Math.abs(found[3]!.high / found[1]!.high - 0.25) < 0.03, JSON.stringify(found));
  await page.close();
});

test("choosing a question or an answer leaves only those, and the shares stay of everyone who answered", async () => {
  const { page } = await browser.open("/try");
  await show(page, [EACH, SIDES, { kind: "number", title: "One", value: "n" }]);
  const one = view(page, "One").locator(".number");
  assert.equal(await one.innerText(), "257");
  await view(page, "Each").getByRole("button", { name: "Pay" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".number")!.textContent === "150");
  await view(page, "Sides").getByRole("button", { name: "No response" }).click();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".number")!.textContent === "50");
  assert.equal(await view(page, "Each").locator(".asked > li").count(), 1);
  assert.deepEqual(await amounts(page, "Each", 0), ["50"]);
  assert.equal(await view(page, "Each").getByRole("button", { name: "No response", pressed: true }).count(), 1);
  await view(page, "Each").getByRole("button", { name: "Info" }).click();
  assert.match(await view(page, "Each").locator(".panel").first().innerText(), /Only the answers someone chose are drawn/);
  await page.evaluate(names => window.board.filter("said", names), ["Agree"]);
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".number")!.textContent === "10");
  assert.deepEqual(await amounts(page, "Each", 0), ["10%"], "not 100%"); assert.deepEqual(await amounts(page, "Sides", 0), ["10%"]);
  await page.close();
});

test("the tooltip and the keyboard reach every answer, with how many people gave it", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SIDES]);
  const chart = view(page, "Sides"), tip = chart.locator(":scope > .tip");
  await chart.locator(".fill:not([hidden])").first().hover();
  assert.equal((await tip.innerText()).replace(/\s+/g, " "), "Pay Strongly disagree Share of people 30% People 30");
  await page.keyboard.press("Escape");
  const slider = chart.getByRole("slider", { name: "Answers: Sides" });
  await slider.focus(); await page.keyboard.press("End");
  assert.equal(await slider.getAttribute("aria-valuetext"), "Tools. No response. People: 7");
  await page.keyboard.press("ArrowLeft");
  assert.match((await slider.getAttribute("aria-valuetext"))!, /^Tools\. Strongly agree\. Share of people: 25%\. People: 25$/);
  assert.equal(await chart.locator(".pointed").count(), 1);
  await chart.getByRole("button", { name: "Pay" }).hover();
  assert.match((await tip.innerText()).replace(/\s+/g, " "), /^Pay Strongly disagree 30% .*Strongly agree 0% Disagree in all 70% Agree in all 10% No response 50$/);
  await page.close();
});

test("the summary, the table and the file say the same things", async () => {
  const { page } = await browser.open("/try");
  await show(page, [EACH, SIDES]);
  assert.equal(await view(page, "Sides").locator("[data-summary]").textContent(), 'Highest for "Agree": Tools, 65%. Lowest: Pay, 10%.');
  assert.equal(await view(page, "Each").locator("[data-summary]").textContent(), "Most common answer: Disagree and Agree, for 1 of 2.");
  await view(page, "Sides").getByRole("button", { name: "Table" }).click();
  const table = view(page, "Sides").getByRole("table");
  assert.deepEqual(await table.locator("thead th").allInnerTexts(), ["Question", ...ORDER.map(n => `${n} (%)`), "Disagree in all (%)", "Agree in all (%)", ...ORDER, "No response", "People in all"]);
  assert.deepEqual(await table.locator("tbody tr").first().locator("th, td").allInnerTexts(), ["Pay", "30%", "40%", "20%", "10%", "0%", "70%", "10%", "30", "40", "20", "10", "0", "50", "150"]);
  await view(page, "Sides").getByRole("button", { name: "Menu" }).click();
  const waiting = page.waitForEvent("download");
  await view(page, "Sides").getByRole("button", { name: "Download numbers (CSV)" }).click();
  assert.match(await readFile(await (await waiting).path(), "utf8"), /Pay,0\.3,0\.4,0\.2,0\.1,0,0\.7,0\.1,30,40,20,10,0,50,150/);
  await page.close();
});

test("when every question has the same share, it says so", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SIDES], { said: { A: SAID.Tools!, B: SAID.Tools! } });
  assert.equal(await view(page, "Sides").locator("[data-summary]").textContent(), '"Agree" has the same share in every row: 65%.');
  await page.close();
});

test("one date at a time, the numbers change and every question stays", async () => {
  const { page } = await browser.open("/try");
  await show(page, [SIDES, { kind: "trend", title: "Trend", value: "n" }]);
  const reaches = (date: string) => page.waitForFunction(date => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent!.startsWith(date), date);
  await page.getByRole("button", { name: "Go through the dates: Trend" }).click(); await reaches("Nov 2026");
  assert.deepEqual([await amounts(page, "Sides", 0), await view(page, "Sides").locator(".asked > li").count()], [["0%", "0%", "100%", "0"], 2]);
  await page.getByRole("button", { name: "Show all dates: Trend" }).click(); await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent === "");
  assert.deepEqual(await amounts(page, "Sides", 0), ["70%", "10%", "20%", "50"]);
  await page.close();
});

test("a hidden number isn't drawn, said or left to be worked out from its bar", async () => {
  const { page } = await browser.open("/try");
  await show(page, [EACH, SIDES], { said: { Pay: [3, 40, 20, 10, 30, 50], Tools: [20, 20, 20, 20, 20, 20] }, hide: 5 });
  // Hiding only the 3 would give it away, so the next smallest goes too.
  assert.deepEqual(await amounts(page, "Each", 0), ["Hidden", "39%", "19%", "Hidden", "29%", "50"]);
  assert.deepEqual(await amounts(page, "Sides", 0), ["Hidden", "Hidden", "19%", "50"]);
  assert.deepEqual((await bars(page, "Sides", 0)).map(Boolean), [false, false, true, false, false]);
  // Everyone's total for that answer would give it away too, so the other question's goes as well.
  assert.equal((await amounts(page, "Each", 1))[0], "Hidden");
  assert.match((await view(page, "Sides").locator("[data-summary]").textContent())!, /^Hidden: any number from fewer than 5 people/);
  await page.close();
});

test("no answer is the most common one while a hidden number could be", async () => {
  const { page } = await browser.open("/try");
  // The largest, 40, is hidden to cover for the 3 above it.
  await show(page, [EACH, { ...SMALL, by: "asked" }], { said: { A: [20, 9, 3, 12, 11, 9], B: [8, 12, 40, 11, 13, 9], C: [30, 14, 41, 15, 16, 9] }, hide: 5 });
  assert.equal((await amounts(page, "Each", 1))[2], "Hidden");
  assert.deepEqual(await view(page, "Each").locator(".asked > li").evaluateAll(rows => rows.map(li => li.querySelectorAll(".fill:not([hidden], .pale)").length)), [0, 0, 1]);
  assert.match((await view(page, "Each").locator("[data-summary]").textContent())!, /^C: most common answer Neutral, 35%\. Hidden: /);
  assert.deepEqual(await view(page, "Small").locator("button.cell[data-column='1'] .amount").allInnerTexts(), ["Hidden", "Hidden", "35%"]);
  await page.close();
});

test("a small survey's number is for the answers its heading names, with sides or not", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...SMALL, by: "asked" }], { said: { A: [20, 10, 10, 20, 40, 9] } });
  const cells = () => view(page, "Small").locator("button.cell .amount").allInnerTexts(), names = answers.order.slice(0, 2);
  await page.evaluate(names => window.board.filter("said", names), names);
  assert.deepEqual(await cells(), ["30%", "30%"]);
  for (const head of (await view(page, "Small").locator("thead th").allInnerTexts()).slice(1)) assert.match(head, new RegExp(`${names[0]} or ${names[1]}`, "i"));
  await page.close();
});

test("odd data says so", async () => {
  const { page } = await browser.open("/try");
  await show(page, [EACH, SIDES], { said: { Loss: [-5, 10, 10, 10, 10, 1], Nobody: [0, 0, 0, 0, 0, 9], Gap: [null, 10, 10, 10, 10, 1] } });
  const text = (await view(page, "Sides").locator("[data-summary]").textContent())!;
  assert.match(text, /Some numbers are below zero, so these can't be drawn: Loss\. Nobody answered: Nobody\. Some numbers are missing\./);
  assert.deepEqual(await amounts(page, "Sides", (await view(page, "Sides").locator(".ask").allInnerTexts()).indexOf("Loss")), ["–", "–", "–", "1"], "there's no share of less than nothing");
  const at = async (name: string) => (await view(page, "Sides").locator(".ask").allInnerTexts()).indexOf(name);
  assert.deepEqual(await amounts(page, "Sides", await at("Nobody")), ["–", "–", "–", "9"]);
  assert.ok((await bars(page, "Sides", await at("Loss"))).every(b => b === null));
  assert.equal(await failed(page).then(all => all.length), 0);
  await page.close();
});

test("a missing number leaves out only its own side, and the other questions stay right", async () => {
  const { page } = await browser.open("/try"), line = () => view(page, "Sides").locator(".line").evaluateAll(all => all.map(e => (e as HTMLElement).style.insetInlineStart));
  await show(page, [SIDES], { said: { Tools: SAID.Tools!, Gap: [10, 10, null, 10, 10, 1] } });
  assert.deepEqual((await line()).map(at => Math.round(parseFloat(at))), [40, 40], "50 to the left, and 75 to the right");
  assert.deepEqual((await bars(page, "Sides", 0)).map(Boolean), [true, true, false, true, true]);
  assert.deepEqual(await amounts(page, "Sides", 0), ["50%", "50%", "–", "1"]);
  await show(page, [SIDES], { said: { Tools: SAID.Tools!, Gap: [null, 10, 10, 10, 10, 1] } });
  assert.deepEqual((await bars(page, "Sides", 0)).map(Boolean), [false, false, true, true, true]);
  assert.match((await view(page, "Sides").locator("[data-summary]").textContent())!, /^Tools: Agree 65%/);
  await show(page, [SIDES], { said: { Tools: SAID.Tools!, Gap: [null, null, null, null, null, 1] } });
  assert.doesNotMatch((await view(page, "Sides").locator("[data-summary]").textContent())!, /Nobody/, "missing isn't zero");
  await page.close();
});

test("a small survey's tooltip is about its own row", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...SMALL, by: "asked" }]);
  for (const [name, all] of [["Pay", /^Pay Strongly disagree 30%.* Agree in all 10% No response 50$/], ["Tools", /^Tools Strongly disagree 5%.* Agree in all 65% No response 7$/]] as const) {
    await view(page, "Small").locator(`button.cell[data-name="${name}"]`).first().hover();
    await page.waitForFunction(name => document.querySelector("#charts")!.shadowRoot!.querySelector(".tip:not([hidden]) .tip-title")?.textContent === name, name);
    assert.match((await view(page, "Small").locator(":scope > .tip").innerText()).replace(/\s+/g, " "), all);
  }
  await page.close();
});

test("a small survey's number is about the answers its heading names, with a filter or without", async () => {
  const { page } = await browser.open("/try"), column = async (c: number) => { const table = view(page, "Small").locator("table").first(); return [(await table.locator("thead th").nth(c).innerText()).split(/\n+/)[1]!.split(".")[0], (await table.locator("tbody tr").first().locator("td").nth(c - 1).locator(".amount").innerText()).trim()]; };
  assert.equal(await show(page, [SMALL], { filters: ["office", "said"] }), "");
  assert.deepEqual([await column(1), await column(2)], [["Agree", "38%"], ["Most common answer", "25%"]]);
  await page.evaluate(() => window.board.filter("said", ["Agree", "Strongly agree"]));
  assert.deepEqual([await column(1), await column(2)], [["Agree or strongly agree", "38%"], ["Agree or strongly agree", "38%"]]);
  await page.close();
});

test("a small survey opens as a whole one, and keeps what it says", async () => {
  const { page, complaints } = await browser.open("/try");
  assert.equal(await show(page, [SMALL]), "");
  const row = view(page, "Small").locator("tbody tr").first();
  assert.deepEqual(await row.locator(".amount").allInnerTexts(), ["38%", "25%"]);
  assert.match((await row.locator(".said").first().textContent())!, /^East, both: Strongly disagree: 18%\. .*Agree in all: 38%\. No response: 57\.$/);
  await row.locator("button.cell").first().click();
  const open = page.locator("#charts dialog[open]");
  assert.equal(await open.locator("h3").innerText(), "Both by office");
  assert.deepEqual(await open.locator(".asked > li").first().locator("strong").allInnerTexts(), ["43%", "38%", "20%", "57"]);
  await page.keyboard.press("Escape");
  await view(page, "Small").getByRole("button", { name: "Table" }).click();
  assert.deepEqual((await view(page, "Small").getByRole("table").locator("thead th").allInnerTexts()).slice(0, 3), ["Office", "Both: strongly disagree (%)", "Both: disagree (%)"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("both checkers pass when a survey has the whole row, whatever its answers are called", async () => {
  const { page } = await browser.open("/try");
  for (const width of [1000, 1400]) for (const order of [ORDER, ["Agree", "Disagree", "Neutral", "Strongly disagree"]]) for (const title of ["Each", "Sides"]) {
    await page.setViewportSize({ width, height: 900 });
    const none = [...ORDER.filter(n => !order.includes(n)), "No response"];
    assert.equal(await show(page, [{ ...EACH, title, sides: title === "Sides", width: "full", answers: { column: "said", order, none } }]), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []], `${title}, ${width} wide, ${order.length} answers`);
  }
  await page.close();
});

for (const [name, options] of SCREENS) for (const look of [{}, { textures: true, contrast: "high" }]) test(`both checkers pass on ${name}${"textures" in look ? " with patterns and high contrast" : ""}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  await show(page, [EACH, SIDES, SMALL], { look });
  assert.deepEqual(await failed(page), []);
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "fixed")), [], "nothing needed fixing");
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("nothing is cut off or on top of something else, on a phone or with text at twice the size", async () => {
  for (const [width, size] of [[1200, 16], [700, 16], [320, 16], [320, 32], [1200, 32]] as const) {
    const { page } = await browser.open("/try", { viewport: { width, height: 900 } });
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
    await show(page, [EACH, SIDES], { said: { "I would recommend working here to a friend": SAID.Tools!, "My pay is unquestionably competitive": SAID.Pay! } });
    const bad = await page.evaluate(() => [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".survey")].flatMap(s => {
      const edge = s.closest(".view")!.getBoundingClientRect(), shown = [...s.querySelectorAll<HTMLElement>(".ask, .part strong, .heads > *, .stacked .what")].filter(e => e.offsetWidth > 1 && e.textContent), box = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
      const out = shown.filter(e => box(e).left < edge.left - 1 || box(e).right > edge.right + 1).map(e => `out: ${e.textContent}`);
      const over = shown.flatMap((a, i) => shown.slice(i + 1).filter(b => { const p = box(a), q = box(b); return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3; }).map(b => `over: ${a.textContent} and ${b.textContent}`));
      return [...out, ...over];
    }));
    assert.deepEqual(bad, [], `${width} wide, ${size} pixels`);
    await page.close();
  }
});

test("a long survey shows ten questions, and a button shows the rest", async () => {
  const { page } = await browser.open("/try");
  await show(page, [EACH], { said: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`Q${i + 1}`, SAID.Tools!])) });
  assert.deepEqual([await view(page, "Each").locator(".ask").count(), (await view(page, "Each").locator(".ask").allInnerTexts())[1]], [10, "Q2"]);
  await view(page, "Each").getByRole("button", { name: "Show more rows (10 of 14)" }).click();
  assert.equal(await view(page, "Each").locator(".ask").count(), 14);
  await page.close();
});

test("an answer keeps the color it has in another chart, or in the look", async () => {
  const { page } = await browser.open("/try"), fill = (title: string) => view(page, title).locator(".asked > li").first().locator(".fill").nth(3).evaluate(e => getComputedStyle(e).backgroundColor);
  await show(page, [SIDES, EACH]);
  const alone = await fill("Sides");
  await show(page, [SIDES, EACH, { kind: "trend", title: "Trend", value: "n", by: "said" }]);
  const line = await view(page, "Trend").locator(".line-name").filter({ hasText: /^(✓ )?Agree/ }).locator(".path").first().evaluate(p => getComputedStyle(p).stroke);
  assert.deepEqual([await fill("Sides"), await fill("Each")], [line, line]);
  assert.notEqual(line, alone);
  await show(page, [SIDES], { look: { colors: { said: { Agree: "#00695c" } } } });
  assert.equal(await fill("Sides"), "rgb(0, 105, 92)");
  const looks = await view(page, "Sides").locator(".asked > li").nth(1).locator(".fill").evaluateAll(all => all.map(e => [(e as HTMLElement).style.getPropertyValue("--color"), (e as HTMLElement).dataset.texture]));
  assert.deepEqual(looks.map(l => l[0]), ["var(--others)", "var(--mid-0)", "var(--pale-0)", looks[3]![0], "var(--others)"], "the rest are gray, and still get paler toward the middle");
  assert.equal(new Set(looks.map(l => l[1])).size, 5, "each has its own pattern");
  await page.close();
});

test("each side has the name its answers share, theirs in full, or the app's own", async () => {
  const { page } = await browser.open("/try"), heads = () => view(page, "Sides").locator(".heads > *").allTextContents().then(all => all.filter(Boolean).slice(0, 2));
  await show(page, [{ ...SIDES, sides: ["Unhappy", "Happy"] }]);
  assert.deepEqual(await heads(), ["Unhappy", "Happy"]);
  await show(page, [{ ...SIDES, answers: { column: "said", order: ["Agree", "Neutral", "Strongly disagree", "Disagree"], none: ["Strongly agree", "No response"] } }]);
  assert.deepEqual(await heads(), ["Agree or neutral", "Strongly disagree or disagree"]);
  // Two answers can share words that aren't side by side, and numbers aren't words.
  for (const [order, names] of [[ORDER.map((n, i) => `${i + 1} - ${n}`), ["Disagree", "Agree"]], [["A lot worse", "A little worse", "Quite good", "Very good"], ["A lot worse or A little worse", "Quite good or very good"]]] as const) {
    assert.deepEqual(await page.evaluate(async order => {
      const { table, dashboard } = window.scrutable, columns = { m: { type: "date", label: "M" }, q: { type: "category", label: "Q" }, a: { type: "category", label: "A" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } } as const;
      await dashboard(document.getElementById("charts")!, { title: "T", table: table({ source: "T", asOf: "2026-12-31", date: "m", columns }, { m: order.map(() => "2026-12"), q: order.map(() => "Q"), a: [...order], n: order.map(() => 1) }), views: [{ kind: "survey", title: "Sides", value: "n", by: "q", sides: true, answers: { column: "a", order: [...order] } }] });
      return [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".heads > *")].map(e => e.textContent).filter(Boolean).slice(0, 2);
    }, order), names);
  }
  await page.close();
});

test("small multiples can be surveys, and a tooltip can be about a whole question or left out", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [{ kind: "multiples", title: "Many", by: "asked", chart: { kind: "survey", value: "n", answers, sides: true } }, { ...SIDES, tooltip: "all" }, { ...EACH, tooltip: "none" }]), "");
  assert.deepEqual(await view(page, "Many").locator(".amount").allInnerTexts(), ["10%", "65%"]);
  await view(page, "Sides").locator(".fill:not([hidden])").first().hover();
  assert.match((await view(page, "Sides").locator(":scope > .tip").innerText()).replace(/\s+/g, " "), /^Pay Strongly disagree 30% .*No response 50$/);
  assert.equal(await view(page, "Each").getByRole("slider").count(), 0);
  await page.close();
});

test("settings that wouldn't work are refused, with what to do instead", async () => {
  const { page } = await browser.open("/try");
  for (const [spec, why] of [
    [{ ...EACH, answers: undefined }, /"Each" needs answers: \{ column/],
    [{ ...EACH, by: undefined }, /needs by/],
    [{ ...EACH, answers: { column: "said", order: ORDER } }, /doesn't say where these answers go: No response\. Add them to order, or to none/],
    [{ ...EACH, answers: { ...answers, order: ["Agree"] } }, /two to 7 different answers/],
    [{ ...EACH, answers: { ...answers, order: ["Agree", "Agree"] } }, /two to 7 different answers/],
    [{ ...EACH, answers: { ...answers, none: ["Agree"] } }, /can have none/],
    [{ ...EACH, answers: { ...answers, middle: "Neutral" } }, /middle/],
    [{ ...EACH, answers: { ...answers, column: "asked" } }, /for the questions and the answers/],
    [{ ...EACH, answers: { ...answers, column: "n" } }, /isn't a category column/],
    [{ ...EACH, answers: { ...answers, column: "nope" } }, /"nope" isn't a category or groups column/],
    [{ ...EACH, sides: "left" }, /has sides: "left"\. Use true or false/],
    [{ ...EACH, sides: ["Same", "Same"] }, /two different names/],
    [{ ...EACH, questions: ["Pey"] }, /lists questions that aren't in "asked": Pey/],
    [{ ...EACH, value: "rate" }, /a rate can't be split into answers/],
    [{ ...EACH, target: { min: 1 } }, /is a chart of survey answers, which can't have a target/],
    [{ kind: "bars", title: "Bars", value: "n", by: "asked", answers }, /which can't have answers\. Use survey/],
    [{ ...SMALL, columns: [{ kind: "survey", value: "n", answers, questions: ["Pay"] }] }, /Small charts can't have that/],
  ] as const) assert.match(await show(page, [spec]), why);
  await page.close();
});
