// Sankey charts on a page: what they draw, how people read them and choose names, and what they refuse.
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const TWO = { kind: "sankey", title: "First steps", value: "people", stages: ["source", "step"] }, THREE = { kind: "sankey", title: "All the way", value: "people", stages: ["source", "step", "end"] };
type More = { rows?: number; each?: number; hide?: object; motion?: "auto" | "reduced"; negative?: boolean };
/** People who came from seven places, and what they did. Returns why, when the views are refused. */
const show = (page: Page, views: object[] = [TWO, THREE], more: More = {}) => page.evaluate(async ({ views, rows = 2000, each = 1, hide, motion = "reduced", negative }) => {
  const { table, dashboard } = window.scrutable;
  let seed = 5;
  const next = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296, pick = (names: string[], tilt: number) => Array.from({ length: rows }, () => names[Math.floor(next() ** tilt * names.length)]!);
  const source = pick(["Search", "Email", "Friends", "Ads", "Events", "Radio", "Posters"], 1.8), category = (label: string) => ({ type: "category", label }) as const;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Flows", views: views as DashboardSpec["views"], look: { motion },
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", ...(hide && { hide: hide as never }), columns: { day: { type: "date", label: "Day" }, source: category("Heard from"), step: category("First step"), end: category("Outcome"), people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "sum" } }, rates: { each: { label: "Each", format: ".1%", divide: ["people", "people"] } } },
        { day: source.map(() => "2026-12"), source, step: pick(["Asked a question", "Applied online", "Left"], 1.4), end: pick(["Hired", "Turned down", "Still waiting"], 1), people: source.map((_, i) => negative && !i ? -5 : each) }) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, ...more });
const settled = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));

for (const [name, options] of SCREENS) test(`Sankey charts pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const more of [{}, { hide: { below: 10 }, rows: 300 }]) {
    assert.equal(await show(page, [TWO, THREE], more), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
    await page.evaluate(() => window.board.filter("step", ["Left"]));
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  }
  await page.evaluate(() => window.board.look({ textures: true, contrast: "high" }));
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("the keyboard hears every flow, in the order and words of the table", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  await page.evaluate(() => window.board.filter("end", ["Hired"]));
  for (const title of ["First steps", "All the way"]) {
    const one = view(page, title), slider = one.locator(".slide"), heard: string[] = [];
    await slider.focus();
    assert.equal(await slider.inputValue(), "0", "it starts at the first flow");
    const last = Number(await slider.getAttribute("max"));
    for (let i = 0; i <= last; i++) { heard.push((await slider.getAttribute("aria-valuetext"))!); if (i < last) await page.keyboard.press("ArrowRight"); }
    assert.equal(await one.locator(":scope > .tip").isVisible(), true);
    await one.locator(".tools button[aria-label^=Table]").click();
    const more = one.locator(".more");
    while (await more.isVisible() && /more/.test((await more.textContent())!)) await more.click();
    const rows = await one.locator("tbody tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent!)));
    const flows = rows.filter(r => r[0] !== "Total" && r[1] !== "Total"), plain = (name: string) => name.replace(/^(Heard from|First step|Outcome): /, "");
    assert.equal(flows.length, last + 1);
    flows.forEach(([from, to, people], i) => { for (const words of [`${plain(from!)} to ${plain(to!)}`, `People: ${people}`]) assert.ok(heard[i]!.includes(words), `${words} in ${heard[i]}`); });
    if (title === "All the way") assert.deepEqual([...new Set(flows.map(r => r[1]!).filter(to => to.startsWith("Outcome")))], ["Outcome: Hired"], "only the chosen outcome is left");
  }
  await page.close();
});

test("choosing a name keeps focus, and leaves only what goes to and from it", async () => {
  const { page } = await browser.open("/try");
  await show(page);
  const chart = view(page, "All the way"), email = chart.getByRole("button", { name: /^Email/ });
  await email.focus(); await page.keyboard.press("Enter");
  await page.locator("#charts [role=status]", { hasText: "Filtered to Email" }).waitFor();
  assert.deepEqual([await email.getAttribute("aria-pressed"), await email.evaluate(e => (e.getRootNode() as ShadowRoot).activeElement === e)], ["true", true]);
  const bands = () => chart.locator(".flow").evaluateAll(all => { const sums: Record<string, number> = {}; for (const p of all) { const n = p.getAttribute("d")!.match(/-?[\d.]+/g)!.map(Number), step = String(Math.round(n[0]!)); sums[step] = (sums[step] ?? 0) + n.at(-1)! - n[1]!; } return Object.values(sums); }), total = await bands();
  assert.equal(await chart.locator(".stages > :first-child .stage-name").count(), 1);
  assert.equal(total.length, 2);
  assert.ok(Math.abs(total[0]! - total[1]!) < 0.5, `as tall in both steps: ${total}`);
  await page.keyboard.press("Enter");
  await page.locator("#charts [role=status]", { hasText: "Showing all" }).waitFor();
  assert.ok(await chart.locator(".stages > :first-child .stage-name").count() > 1);
  await page.close();
});

test("pointing at a band or a name says what it holds, and Escape closes it", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TWO, tooltip: "all" }]);
  const chart = view(page, "First steps"), tip = chart.locator(":scope > .tip"), { x, y } = await chart.locator(".flow").first().evaluate(band => { const path = band as SVGPathElement, m = path.getScreenCTM()!, box = path.getBBox(); return { x: m.e + (box.x + 6) * m.a, y: m.f + (Number(path.getAttribute("d")!.match(/-?[\d.]+/g)![1]) + 6) * m.d }; });
  await page.mouse.move(x, y);
  assert.match((await tip.textContent())!, /^Search to Asked a questionPeople\d+Share of Search[\d.]+%Share of Asked a question[\d.]+%$/);
  assert.equal(await chart.locator("svg .ring").count(), 1);
  await page.keyboard.press("Escape");
  assert.deepEqual([await tip.isVisible(), await chart.locator("svg .ring").count()], [false, 0]);
  await chart.getByRole("button", { name: /^Left/ }).hover();
  assert.match((await tip.textContent())!, /^LeftFirst stepPeople\d+Share of the total[\d.]+%From Search\d+/);
  assert.equal(await chart.locator("svg .ring").count(), 6);
  await page.close();
});

test("a column has colors only when its names need them, and they match the other charts", async () => {
  const { page } = await browser.open("/try"), colors = (title: string) => view(page, title).locator(".stop").evaluateAll(all => all.map(p => (p as SVGPathElement).style.fill));
  const own = async () => { const all = await colors("First steps"); return [new Set(all.slice(0, 5)).size, new Set(all.slice(6)).size, all[6]]; };
  await show(page, [TWO]);
  assert.deepEqual(await own(), [5, 1, "var(--others)"], "the first column, when no other chart has colors");
  await show(page, [TWO, { kind: "distribution", title: "Curves", value: "people", by: "step" }]);
  const all = await colors("First steps"), lines = await view(page, "Curves").locator(".line-name .path").evaluateAll(all => all.map(l => [l.closest(".line-name")!.textContent!.trim().split(":")[0]!, (l as SVGElement).style.stroke]));
  assert.deepEqual([...new Set(all.slice(0, 6))], ["var(--others)"], "one column has colors at a time");
  const names = await view(page, "First steps").locator(".stages > div").nth(1).locator(".text").allTextContents();
  names.forEach((name, k) => assert.equal(all[6 + k], lines.find(([line]) => name.endsWith(line!))![1], name));
  await page.close();
});

test("two Sankey charts that share a column color that one, and an app can choose another", async () => {
  const { page } = await browser.open("/try");
  await show(page, [{ ...TWO, title: "One" }, { ...TWO, title: "Two", stages: ["step", "end"] }]);
  const grays = (title: string) => view(page, title).locator(".stages > div").evaluateAll(groups => groups.map(g => { const bars = [...g.closest(".view")!.querySelectorAll<SVGElement>(".stop")]; return [...g.querySelectorAll<HTMLElement>("[data-name]")].every(b => bars.filter(p => p.dataset.name === b.dataset.name).every(p => p.style.fill === "var(--others)")); }));
  assert.deepEqual([await grays("One"), await grays("Two")], [[true, false], [false, true]]);
  await page.evaluate(() => window.board.look({ colors: { source: { Email: "#8a3ffc" } } }));
  assert.deepEqual(await grays("One"), [false, true]);
  await page.close();
});

test("a name that's in two places keeps focus when the chart has room for one", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 800 } });
  await show(page, [THREE]);
  const groups = view(page, "All the way").locator(".stages > div"), wait = (many: number) => page.waitForFunction(many => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".axis").length === many, many);
  const focused = () => page.evaluate(() => { const at = document.querySelector("#charts")!.shadowRoot!.activeElement!; return [at.closest("div")!.querySelector(".axis")?.textContent, at.querySelector(".text")?.lastChild!.textContent]; });
  for (const group of [1, 2, 3]) {
    await groups.nth(group).locator("button").nth(1).focus();
    const was = await focused();
    await page.setViewportSize({ width: 1100, height: 800 }); await wait(3);
    assert.deepEqual(await focused(), was);
    await page.setViewportSize({ width: 320, height: 800 }); await wait(4);
    assert.deepEqual(await focused(), was);
  }
  await page.close();
});

test("on a narrow screen, three columns become two pictures, and no name is cut", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 800 } });
  await show(page, [THREE]);
  const chart = view(page, "All the way"), heads = () => chart.locator(".axis").allTextContents();
  assert.deepEqual(await heads(), ["Heard from", "First step", "First step", "Outcome"]);
  const boxes = await chart.locator(".stage-name").evaluateAll(all => all.map(b => { const { left, right, top, bottom } = b.getBoundingClientRect(); return { left, right, top, bottom, isCut: b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1 }; }));
  boxes.forEach((a, i) => { assert.equal(a.isCut, false); assert.ok(a.bottom - a.top >= 24); for (const b of boxes.slice(i + 1)) assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5, "names don't overlap"); });
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".axis").length === 3);
  await page.close();
});

test("on a narrow screen, numbers too long for their column are all shortened, and the table has them in full", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 800 } }), numbers = () => view(page, "First steps").locator(".stage-name strong").allTextContents();
  await show(page, [TWO], { each: 49_000 });
  assert.ok((await numbers()).every(text => /^[\d.]+M$/.test(text)), (await numbers()).join());
  assert.deepEqual(await failed(page), []);
  await page.getByRole("button", { name: "Table: First steps" }).click();
  assert.match((await view(page, "First steps").locator("table").first().textContent())!, /\d,\d{3},\d{3}/);
  await page.setViewportSize({ width: 1100, height: 800 }); await page.getByRole("button", { name: "Table: First steps" }).click();
  await page.waitForFunction(() => /\d,\d{3},\d{3}/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".stage-name strong")!.textContent!));
  await page.close();
});

test("numbers fit beside names that are wider than they are, and digits count as wide as they're drawn", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 800 } });
  for (const [each, format] of [[111_111.11, "$,.2f"], [5e6, ",.0f"], [111.11, ",.2f"]] as const) {
    await page.evaluate(async ({ each, format }) => {
      const { dashboard, table } = (window as any).scrutable, from = ["Telecommunications", "Extraordinarily", "Parks"].flatMap(n => Array<string>(12).fill(n)), to = from.map((_, i) => ["Administration", "Part"][i % 2]!);
      const column = (label: string) => ({ type: "category", label });
      (window as any).board = await dashboard(document.querySelector("#charts"), { title: "Flows", look: { motion: "reduced" }, views: [{ kind: "sankey", title: "Wide names", value: "n", stages: ["from", "to"], width: "full" }],
        table: table({ source: "Made up", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Day" }, from: column("From"), to: column("To"), n: { type: "number", label: "Money", format, across: "sum", overTime: "last" } } }, { day: from.map(() => "2026-12"), from, to, n: from.map(() => each) }) });
    }, { each, format });
    const cut = await view(page, "Wide names").locator(".stage-name").evaluateAll(all => all.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
    assert.deepEqual(cut, [], format);
    assert.deepEqual(await failed(page), [], format);
  }
  await page.close();
});

test("a name between two columns is in a box of its own color, with both of its bars, and the first and last aren't", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1300, height: 900 } });
  await show(page);
  assert.equal(await view(page, "First steps").locator("path.between").count(), 0);
  const chart = view(page, "All the way"), boxes = await chart.locator("path.between").evaluateAll(all => all.map(box => {
    const root = box.closest(".view")!, { name } = (box as SVGElement).dataset, holds = (e: Element) => { const [a, b] = [box, e].map(x => x.getBoundingClientRect()) as [DOMRect, DOMRect]; return b.left >= a.left - 2 && b.right <= a.right + 2 && b.top >= a.top - 2 && b.bottom <= a.bottom + 2; };
    const bars = [...root.querySelectorAll<SVGElement>(`.stop[data-name="${name}"]`)];
    return [bars.length, bars.every(b => holds(b) && b.style.fill === (box as SVGElement).style.fill), holds(root.querySelector(`.stage-name[data-name="${name}"]`)!)];
  }));
  assert.ok(boxes.length > 1);
  for (const box of boxes) assert.deepEqual(box, [2, true, true]);
  // It's only as big as its longest word, which leaves the bands more room.
  const [spare, narrow] = await chart.locator(".stage-name.between").evaluateAll(all => {
    const sizes = all.map(b => { const range = document.createRange(); range.selectNodeContents(b); return { box: b.getBoundingClientRect(), words: range.getBoundingClientRect() }; });
    return [Math.max(...sizes.map(s => s.box.height - s.words.height)), Math.min(...sizes.map(s => s.box.width - s.words.width))];
  });
  assert.ok(spare! <= 6 && narrow! <= 40, `${spare} taller and ${narrow} wider than its words`);
  // The buttons have their own borders in high contrast mode, and a second box inside the first looks like a mistake.
  await page.emulateMedia({ forcedColors: "active" });
  assert.deepEqual(new Set(await chart.locator(".stage-name.between").evaluateAll(all => all.map(b => getComputedStyle(b).borderTopStyle))), new Set(["none"]));
  await page.close();
});

test("bands move from where they were, and are done within a second", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" }), running = () => page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().filter(a => a.id === "scrutable").map(a => { const { target, getKeyframes } = a.effect as KeyframeEffect; return [target!.getAttribute("class") ?? target!.tagName, Object.keys(getKeyframes.call(a.effect)[0]!).find(k => ["d", "clipPath", "transform", "opacity"].includes(k)), Number(a.effect!.getComputedTiming().endTime)] as const; }));
  await show(page, [THREE], { motion: "auto" });
  const first = await running();
  assert.deepEqual(first.map(a => a[1]), ["clipPath"], "it's drawn from left to right at first");
  await page.waitForFunction(() => !document.querySelector("#charts")!.shadowRoot!.getAnimations().length);
  await page.evaluate(() => window.board.filter("source", ["Email"]));
  await page.evaluate(() => window.board.filter("source", ["Posters"])); // One that was in "Others", so the rest make room.
  await settled(page);
  const then = await running();
  assert.ok(then.some(([name, what]) => name.startsWith("flow") && what === "d"), JSON.stringify(then));
  for (const [, , end] of [...first, ...then]) assert.ok(end <= 1000);
  await page.close();
});

test("a Sankey chart downloads as a picture and as numbers", async () => {
  const { page } = await browser.open("/try");
  await show(page, [THREE]);
  const chart = view(page, "All the way"), save = async (name: string) => { await chart.getByRole("button", { name: /Menu/ }).click(); const [file] = await Promise.all([page.waitForEvent("download"), chart.getByRole("button", { name }).click()]); return readFile(await file.path(), "utf8"); };
  const picture = await save("Download picture (SVG)"), bands = await chart.locator(".flow").count();
  for (const words of ["Heard from", "Outcome", "Asked a", "Others", "Still waiting"]) assert.ok(picture.includes(words), words);
  assert.equal(picture.match(/fill-opacity="0.3"/g)!.length, bands);
  const lines = (await save("Download numbers (CSV)")).replace(/^\ufeff/, "").split("\r\n"), head = lines.findIndex(l => l.startsWith("From,To,People"));
  assert.ok(head >= 0);
  assert.match(lines[head + 1]!, /^Heard from: Search,Total,\d+$/);
  await page.close();
});

test("what can't be drawn is refused, or said in words", async () => {
  const { page } = await browser.open("/try");
  for (const [change, why] of [[{ stages: undefined }, /needs stages/], [{ stages: ["source"] }, /two to four/], [{ stages: ["source", "source"] }, /same column twice/], [{ value: "each" }, /a rate can't be split into flows/], [{ by: "source" }, /can't be split by "source"/], [{ target: { min: 5 } }, /can't have a target/], [{ stages: ["source", "people"] }, /isn't a category or groups column/]] as const)
    assert.match(await show(page, [{ ...TWO, ...change }]), why);
  assert.match(await show(page, [{ kind: "bars", title: "Bars", value: "people", by: "step", stages: ["source", "step"] }]), /can't have stages\. Use sankey/);
  assert.equal(await show(page, [TWO], { negative: true, rows: 3 }), "");
  assert.equal(await page.locator("#charts .flow").count(), 0);
  assert.match((await page.locator("#charts [data-summary]").textContent())!, /below zero, so they can't be drawn/);
  await page.locator("#charts .sankey .slide").focus();
  assert.ok(await page.locator("#charts .view > .tip").isVisible(), "the slider still shows what it says");
  await page.evaluate(() => window.board.filter("source", []));
  assert.deepEqual(await failed(page), []);
  await page.close();
});
