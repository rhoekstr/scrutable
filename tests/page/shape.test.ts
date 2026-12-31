// Distributions and density fields on a page: what they draw, how people read them, and what they refuse.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, SCREENS, start, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const VIEWS = [{ kind: "distribution", title: "Years", value: "years" }, { kind: "distribution", title: "Years by branch", value: "years", by: "branch" }, { kind: "density", title: "Pay", value: "pay", along: "years" }, { kind: "density", title: "Pay by branch", value: "pay", along: "years", by: "branch" }];
/** 1,500 people in three branches, where pay goes up with years, apart from 15 who are paid far more. Returns why, when the views are refused. */
const show = (page: Page, views: object[] = VIEWS, more: { hide?: object; motion?: "auto" | "reduced"; tiny?: boolean } = {}) => page.evaluate(async ({ views, hide, motion = "reduced", tiny }) => {
  const { table, dashboard } = window.scrutable;
  let seed = 9;
  const next = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296, rows = tiny ? 3 : 1500, branch = Array.from({ length: rows }, (_, i) => ["Main", "Hill", "River"][i % 3]!);
  const years = branch.map(() => Math.round((next() + next() + next()) * 100) / 10), pay = years.map((y, i) => Math.round(40_000 + y * 1500 + (next() + next()) * 8000 + (i % 100 === 7 ? 60_000 : 0)));
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Shapes", views: views as DashboardSpec["views"], filters: ["branch"], look: { motion },
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", ...(hide && { hide: hide as never }), columns: { day: { type: "date", label: "Day" }, branch: { type: "category", label: "Branch" }, years: { type: "number", label: "Years worked", format: ",.1f", across: "none", overTime: "all" }, pay: { type: "number", label: "Pay", format: "$,.0f", across: "none", overTime: "all" }, staff: { type: "number", label: "Staff", format: ",.0f", across: "sum", overTime: "sum" } } },
        { day: branch.map(() => "2026-12"), branch, years, pay, staff: branch.map(() => 1) }) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, ...more });

for (const [name, options] of SCREENS) test(`distributions and density fields pass both checkers in ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", options);
  for (const hide of [undefined, { below: 5 }]) {
    assert.equal(await show(page, VIEWS, { hide }), "");
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
    await page.evaluate(() => window.board.filter("branch", ["Hill"]));
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  }
  await page.evaluate(() => window.board.look({ textures: true, contrast: "high" }));
  assert.deepEqual(await failed(page), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the keyboard reaches every range and every dot, and hears what the table says", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await show(page);
  for (const title of ["Years", "Pay", "Pay by branch"]) {
    const one = view(page, title), slider = one.locator("input[type=range]"), heard: string[] = [];
    await slider.focus(); await page.keyboard.press("Home");
    const last = Number(await slider.getAttribute("max"));
    for (let i = 0; i <= last; i++) { heard.push((await slider.getAttribute("aria-valuetext"))!); if (i < last) await page.keyboard.press("ArrowRight"); }
    assert.equal(new Set(heard).size > last * 0.9, true, `${title}: each place says something else`);
    await one.locator(".tools button[aria-label^=Table]").click();
    const more = one.locator(".more");
    while (await more.isVisible() && /more/.test((await more.textContent())!)) await more.click();
    const rows = await one.locator("table:not(.first) tbody tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent!)));
    assert.equal(rows.length, last + 1, `${title}: a row for each place`);
    if (title === "Pay") rows.forEach((row, i) => { for (const cell of [row[0]!, row[2]!]) assert.ok(heard[i]!.includes(cell), `${cell} in ${heard[i]}`); });
  }
  await page.close();
});

test("pointing at a dot says whose it is, and it's really far from the rest", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await show(page);
  const dots = view(page, "Pay by branch").locator(".trend path.far");
  assert.ok(await dots.count() >= 10, `${await dots.count()}`);
  const box = (await dots.first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const words = (await page.locator("#charts .tip:not([hidden])").textContent())!;
  assert.match(words, /^(Main|Hill|River)Far from the restPay\$[\d,]+Years worked[\d.]+$/);
  assert.equal(await page.locator("#charts .ring").count(), 1);
  // Each name's dots have a shape of their own.
  assert.equal(await dots.evaluateAll(all => new Set(all.map(d => d.getAttribute("d"))).size === new Set(all.map(d => getComputedStyle(d).fill)).size), true);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("an outline says how many are really inside, how far it goes and its slope, the same everywhere", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await show(page);
  const one = view(page, "Pay by branch"), said = (await one.locator("[data-summary]").textContent())!;
  await one.locator(".tools button[aria-label^=Table]").click();
  const rows = await one.locator("table.first tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent!)));
  assert.equal(rows.length, 4); assert.deepEqual(rows[0]!.slice(-2), ["Slope, for each 1 more in years worked", "Outliers"]);
  for (const [name, many, share, , , low, high, slope, far] of rows.slice(1)) {
    assert.match(far!, /^\d+(, most with .+)?$/); assert.ok(said.split(`${name}: `)[1]!.includes(`${parseInt(far!)} outliers`), said);
    assert.ok(Math.abs(Number(many) / 5 - parseInt(share!)) <= 1, `${many} of 500 is ${share}`);
    assert.ok(parseInt(share!) >= 45 && parseInt(share!) <= 60, share);
    // Pay really goes up by 1,500 a year.
    const steep = Number(/^About \+\$([\d,]+), (fairly )?closely$/.exec(slope!)![1]!.replace(",", ""));
    assert.ok(Math.abs(steep - 1500) < 250, slope);
    for (const words of [share!, `$${steep.toLocaleString("en-US")}`.slice(1), low!.slice(1), high!.slice(1)]) assert.ok(said.split(`${name}: `)[1]!.includes(words), `${words} in ${said}`);
  }
  await one.locator(".tools button[aria-label^=Table]").press("Enter");
  await one.locator(".line-name", { hasText: "Main" }).focus();
  assert.ok((await page.locator("#charts .tip:not([hidden])").textContent())!.includes(`In the outline${rows.find(r => r[0] === "Main")![2]}`));
  await page.getByRole("button", { name: "Menu: Pay by branch", exact: true }).click();
  const waiting = page.waitForEvent("download");
  await one.getByRole("button", { name: "Download numbers (CSV)" }).click();
  const file = await readFile(await (await waiting).path(), "utf8");
  assert.match(file, /\r\n\r\nOutlines\r\nBranch,[^\r]*"Slope, for each 1 more in years worked",Outliers\r\n(Main|Hill|River),/);
  // With small counts hidden, a slope would say more than the ranges do.
  await show(page, VIEWS, { hide: { below: 5 } });
  assert.doesNotMatch((await one.locator("[data-summary]").textContent())!, /goes up by/);
  assert.match((await one.locator("[data-summary]").textContent())!, /the outline .*holds about \d+%/);
  await page.close();
});

test("an outline and a middle line show for one name, and an app can always or never show each", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  const [one, many] = [VIEWS[2]!, VIEWS[3]!], card = view(page, many.title);
  /** How many outlines and middle lines people can see, and whether the key has each. */
  const seen = (of = card) => of.evaluate(card => {
    const shows = (e: Element) => getComputedStyle(e).display !== "none", key = [...card.querySelectorAll(".marks li")].filter(shows).map(li => li.textContent!);
    return [[...card.querySelectorAll("g.around:has(> .outline)")].filter(shows).length, card.querySelectorAll(".trend .path").length, key.some(k => /^Outline/.test(k)), key.some(k => /^Line/.test(k))];
  });
  const about = async () => { await card.getByRole("button", { name: /^Info/ }).click(); const words = await card.innerText(); await page.keyboard.press("Escape"); return words; };
  await show(page);
  assert.deepEqual([await seen(), await seen(view(page, one.title))], [[0, 0, false, false], [1, 1, true, true]]);
  assert.match(await about(), /Choose a name to see an outline around about half of them and a line through the middle\./);
  await page.evaluate(() => window.board.filter("branch", ["Hill"])); assert.deepEqual(await seen(), [1, 1, true, true]);
  assert.match(await about(), /It has an outline around about half of them and a line through the middle\./);
  await page.evaluate(() => window.board.filter("branch", ["Hill", "Main"])); assert.deepEqual(await seen(), [0, 0, false, false]);
  await page.evaluate(() => window.board.filter("branch", []));
  // Shading has no edge, so high contrast always has the outlines, and never adds the lines.
  await page.evaluate(() => window.board.look({ contrast: "high" })); assert.deepEqual(await seen(), [3, 0, true, false]);
  assert.match(await about(), /Each name has an outline around about half of them\. Choose a name to see a line through the middle\./);
  for (const [setting, all, chosen, high] of [
    [{ outline: true }, [3, 0, true, false], [1, 1, true, true], [3, 0, true, false]], [{ middle: true }, [0, 3, false, true], [1, 1, true, true], [3, 3, true, true]],
    [{ outline: false }, [0, 0, false, false], [0, 1, false, true], [3, 0, true, false]], [{ middle: false }, [0, 0, false, false], [1, 0, true, false], [3, 0, true, false]],
  ] as const) {
    assert.equal(await show(page, [{ ...many, ...setting }]), ""); const words = JSON.stringify(setting);
    assert.deepEqual(await seen(), all, words);
    await page.evaluate(() => window.board.filter("branch", ["Hill"])); assert.deepEqual(await seen(), chosen, words);
    await page.evaluate(() => { window.board.filter("branch", []); window.board.look({ contrast: "high" }); }); await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".line-name").length === 3); assert.deepEqual(await seen(), high, words);
    assert.deepEqual(await failed(page), [], words);
  }
  // With small counts hidden, a line would say exactly where the middle is, so there's never one.
  await show(page, [{ ...many, outline: true, middle: true }], { hide: { below: 5 } }); assert.deepEqual(await seen(), [3, 0, true, false]);
  await show(page, [many], { hide: { below: 5 }, tiny: true }); assert.doesNotMatch(await about(), /has an outline|to see an outline/, "nothing is drawn");
  // By keyboard, and with every name's numbers, the box keeps off the outline too.
  for (const tooltip of ["one", "all"]) {
    await show(page, [{ ...many, tooltip }]); await page.evaluate(() => window.board.filter("branch", ["Hill"]));
    await card.locator(".slide").focus(); await page.keyboard.press("Home"); for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    const [tip, outline] = [(await card.locator(".tip").boundingBox())!, (await card.locator(".around > .outline").first().boundingBox())!];
    assert.ok(tip.x + tip.width <= outline.x + outline.width / 2, `${tooltip}: ${tip.x + tip.width} and ${outline.x}`);
  }
  assert.match(await show(page, [{ ...many, middle: "always" }]), /has middle: "always"\. Use true or false\./);
  assert.match(await show(page, [{ ...VIEWS[0], outline: true }]), /can't have an outline\. Use density\./);
  await page.close();
});

test("a distribution and a density field zoom in to what's left, and back out", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  /** Three groups with numbers of their own: Low near 10, High near 90, and Wide everywhere. */
  const draw = (views: object[]) => page.evaluate(async views => {
    const { table, dashboard } = window.scrutable, team: string[] = [], size: number[] = [], age: number[] = [], month: string[] = [];
    for (const when of ["2026-11", "2026-12"]) for (let i = 0; i < 300; i++) { const k = i % 3; team.push(["Low", "High", "Wide"][k]!); size.push(k === 0 ? 5 + i % 11 : k === 1 ? 85 + i % 11 : i / 3); age.push(k === 0 ? 20 + i % 7 : k === 1 ? 60 + i % 7 : 20 + i % 47); month.push(when); }
    const number = { type: "number", format: ",.0f", across: "none", overTime: "last" } as const;
    window.board = await dashboard(document.getElementById("charts")!, { title: "Teams", filters: ["team"], look: { motion: "reduced" }, views: views as DashboardSpec["views"], table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, size: { ...number, label: "Size" }, age: { ...number, label: "Age" }, n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" } } }, { month, team, size, age, n: team.map(() => 1) }) });
  }, views);
  /** The first and last number on each scale, across and then up. */
  const ends = (title: string) => view(page, title).locator(".trend > svg").evaluate(svg => {
    const all = [...svg.querySelectorAll("text:not(.axis)")].map(t => ({ n: Number(t.textContent), end: t.getAttribute("text-anchor") === "end" })), of = (end: boolean) => { const some = all.filter(t => t.end === end).map(t => t.n); return some.length ? [Math.min(...some), Math.max(...some)] : []; };
    return [of(false), of(true)];
  });
  const only = async (...teams: string[]) => { await page.evaluate(teams => window.board.filter("team", teams), teams); };
  await draw([{ kind: "distribution", title: "Curve", value: "size" }, { kind: "density", title: "Field", value: "size", along: "age", by: "team" }, { kind: "distribution", title: "Zero", value: "size", zero: true }, { kind: "distribution", title: "Own", value: "size", scale: { from: 0, to: 120 } }, { kind: "trend", title: "People", value: "n" }]);
  const before = [await ends("Curve"), await ends("Field")];
  assert.ok(before[0]![0]![0]! <= 5 && before[0]![0]![1]! >= 95, JSON.stringify(before));
  await only("High");
  const [curve] = await ends("Curve"), [across, up] = await ends("Field");
  assert.ok(curve![0]! >= 60 && curve![1]! >= 95, JSON.stringify(curve)); assert.ok(across![0]! >= 45 && up![0]! >= 60, JSON.stringify([across, up]));
  assert.deepEqual([(await ends("Zero"))[0]![0], (await ends("Own"))[0]], [0, [0, 120]], "zero stays when an app asked for it, and so does its own scale");
  // Pointing and the slider only go through what's on the chart, and say the right numbers.
  for (const title of ["Curve", "Field"]) {
    const card = view(page, title), slide = card.locator(".slide"), low = title === "Curve" ? curve![0]! : across![0]!;
    await slide.focus(); await page.keyboard.press("Home");
    assert.equal(Number(/(\d+) to/.exec((await slide.getAttribute("aria-valuetext"))!)![1]), low, title);
    const picture = (await card.locator(".trend > svg").boundingBox())!, ring = (await card.locator(title === "Curve" ? ".slot" : ".ring").first().boundingBox())!;
    assert.ok(ring.x >= picture.x - 1 && ring.x + ring.width <= picture.x + picture.width + 1, title);
    await page.mouse.move(ring.x + ring.width / 2, ring.y + ring.height / 2);
    assert.match(await card.locator(".tip").innerText(), new RegExp(`\\b${low} to`), title);
    await page.mouse.move(1, 1);
  }
  assert.deepEqual(await failed(page), []);
  // While the dates play, it holds still.
  await view(page, "People").getByRole("button", { name: "Go through the dates" }).click();
  await page.waitForFunction(() => /2026/.test(document.querySelector("#charts")!.shadowRoot!.querySelector(".player span")!.textContent!));
  assert.deepEqual([(await ends("Curve"))[0], await ends("Field")], [curve, [across, up]]);
  // Another filter zooms it again, on the same date.
  await only("Low");
  const [low] = await ends("Curve");
  assert.ok(low![1]! <= 40, JSON.stringify(low));
  await page.evaluate(() => window.board.clear()); await only();
  assert.deepEqual([await ends("Curve"), await ends("Field")], before);
  await page.close();
});

test("a filter that leaves nothing keeps the whole scale, and pointing there does nothing", async () => {
  const { page, complaints } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, rows = Array.from({ length: 200 }, (_, i) => i), number = { type: "number", format: ",.0f", across: "none", overTime: "last" } as const;
    window.board = await dashboard(document.getElementById("charts")!, { title: "None", filters: ["side"], look: { motion: "reduced" },
      views: [{ kind: "distribution", title: "Curve", value: "size", by: "team", zero: true }, { kind: "density", title: "Field", value: "size", along: "age", by: "team" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, side: { type: "category", label: "Side" }, size: { ...number, label: "Size" }, age: { ...number, label: "Age" } } },
        { month: rows.map(() => "2026-12"), team: rows.map(i => i % 2 ? "Red" : "Blue"), side: rows.map(i => i % 2 ? "Left" : "Right"), size: rows.map(i => i % 101), age: rows.map(i => 20 + i % 50) }) });
  });
  const marks = () => view(page, "Curve").locator(".trend > svg text:not(.axis)").allTextContents().then(all => [all[0], all.at(-1)]), before = await marks();
  for (const title of ["Curve", "Field"]) await view(page, title).locator(".trend > svg").hover();
  await page.evaluate(() => window.board.filter("team", ["Red"])); await page.evaluate(() => window.board.filter("side", ["Right"]));
  assert.deepEqual(await marks(), before);
  for (const title of ["Curve", "Field"]) { await view(page, title).locator(".trend > svg").hover(); assert.equal(await view(page, title).locator(".tip:visible").count(), 0, title); }
  assert.deepEqual([await failed(page), complaints], [[], []]);
  await page.close();
});

test("with small counts hidden, a density field still shows every range that its table lists", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, rows = Array.from({ length: 6000 }, (_, i) => i), number = { type: "number", format: ",.0f", across: "none", overTime: "last" } as const;
    // Most are from 40 to 60, and 8 are near 100.
    const size = rows.map(i => i < 8 ? 97 + i % 4 : 40 + i * 7 % 21);
    window.board = await dashboard(document.getElementById("charts")!, { title: "Hidden", look: { motion: "reduced" }, views: [{ kind: "density", title: "Free", value: "age", along: "size" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", hide: { below: 5 }, columns: { month: { type: "date", label: "Month" }, size: { ...number, label: "Size" }, age: { ...number, label: "Age" } } }, { month: rows.map(() => "2026-12"), size, age: rows.map(i => 20 + i * 11 % 50) }) });
  });
  const free = view(page, "Free"), slide = free.locator(".slide");
  await slide.focus(); await page.keyboard.press("End");
  assert.match((await slide.getAttribute("aria-valuetext"))!, /How many: 8$/);
  await page.close();
});

test("with small counts hidden, no dots are drawn, listed or downloaded", async () => {
  const { page } = await browser.open("/try");
  await show(page, VIEWS, { hide: { below: 5 } });
  assert.equal(await page.locator("#charts path.far").count(), 0);
  assert.doesNotMatch((await page.locator("#charts .view").nth(2).textContent())!, /Outliers/);
  await page.close();
});

test("a filter counts again, clicking a name keeps its rows, and motion ends where it should", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" });
  await show(page, [...VIEWS, { kind: "number", title: "Everyone", value: "staff" }], { motion: "auto" });
  await view(page, "Pay by branch").locator("button.line-name", { hasText: "Hill" }).click();
  await view(page, "Everyone").getByText("500", { exact: true }).waitFor();
  await page.waitForTimeout(900);
  const drawn = () => page.locator("#charts .trend > svg").evaluateAll(all => all.map(s => s.innerHTML)), moved = await drawn();
  await page.evaluate(() => window.board.look({ motion: "reduced" }));
  assert.deepEqual(await drawn(), moved);
  assert.equal(await page.locator("#charts .trend > svg").evaluateAll(all => all.flatMap(s => s.getAnimations({ subtree: true })).length), 0);
  await page.close();
});

test("what's past an end is one bar, with how many and how far, and the table says the same", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  const size = Array.from({ length: 1000 }, (_, i) => i < 12 ? 400 + i * 10 : i < 15 ? -300 + i : 40 + i % 20 + i % 7);
  await draw(page, [curve, { ...curve, title: "Split", by: "team" }], { size, team: size.map((_, i) => i % 2 ? "One" : "Two") }, { format: ",.0f" });
  const one = view(page, "Curve"), slider = one.locator(".slide"), words = () => one.locator(".trend > svg text").allTextContents();
  for (const text of ["12", "to 510", "3", "from −288"]) assert.ok((await words()).includes(text), `${text} in ${await words()}`);
  await slider.focus(); await page.keyboard.press("End");
  assert.match((await slider.getAttribute("aria-valuetext"))!, /^Over [\d,]+, up to 510\. .*: 12 \(1\.2%\)$/);
  await page.keyboard.press("Home");
  assert.match((await slider.getAttribute("aria-valuetext"))!, /^−288 to under −?[\d,]+\. .*: 3 \(0\.3%\)$/);
  await one.locator(".tools button[aria-label^=Table]").click();
  const more = one.locator(".more");
  while (await more.isVisible() && /more/.test((await more.textContent())!)) await more.click();
  const rows = await one.locator("tbody tr").allTextContents();
  assert.match(rows[0]!, /^−288 to under/); assert.match(rows.at(-1)!, /^Over [\d,]+, up to 510/);
  assert.match((await view(page, "Split").locator(".trend > svg").textContent())!, /12.*510/);
  assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  // A filter that leaves none past the end takes the bar away. The curve gets its room, and zooms in to the numbers that are left.
  await draw(page, [curve, { ...curve, title: "Split", by: "team" }], { size, team: size.map((_, i) => i < 15 ? "Far" : "Near") }, { format: ",.0f" });
  const ticks = () => one.locator(".trend > svg .grid").evaluateAll(all => all.map(g => Number(g.getAttribute("x1")))), was = await ticks();
  await page.evaluate(() => window.board.filter("team", ["Near"]));
  const then = await ticks();
  assert.ok(then.length < was.length && then.at(-1)! - then[0]! > was.at(-1)! - was[0]!, `${was} became ${then}`);
  assert.doesNotMatch((await words()).join(), /to 510|from/);
  await page.close();
});

test("a box plot has the middle, the middle half and the middle 90%, and words for each", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } }), size = Array.from({ length: 1001 }, (_, i) => i / 10);
  await draw(page, [{ ...curve, boxplot: true, scale: { from: 0, to: 100 } }], { size, team: size.map(() => "One") }, { format: ",.1f" });
  const one = view(page, "Curve"), key = (await one.locator(".marks li").allTextContents()).map(t => t.trim());
  const numbers = key.map(t => (t.match(/[\d.]+(?!%)\b/g) ?? []).map(Number).filter(v => v !== 90));
  [[50], [25, 75], [5, 95]].forEach((wanted, i) => wanted.forEach((w, j) => assert.ok(Math.abs(numbers[i]![j]! - w) < 1, `${key}`)));
  const base = (await one.locator(".trend > svg .base").first().boundingBox())!, lines = await one.locator(".trend > svg .outline:not(.inlay)").evaluateAll(all => all.map(l => { const { left, right } = l.getBoundingClientRect(); return [left, right]; }));
  const wide = lines.map(([left, right]) => [left!, right!].map(x => Math.round((x - base.x) / base.width * 100)));
  assert.ok(wide.some(([a, b]) => Math.abs(a! - 25) < 2 && Math.abs(b! - 75) < 2), `the box: ${JSON.stringify(wide)}`);
  await one.locator(".slide").focus(); await page.keyboard.press("Home");
  assert.match((await one.locator(".slide").getAttribute("aria-valuetext"))!, /Middle: .*Middle half: .*Middle 90%: /);
  // With small counts hidden, percentiles would say where single people are.
  await show(page, [{ ...VIEWS[0]!, boxplot: true }], { hide: { below: 5 } });
  assert.doesNotMatch((await page.locator("#charts .view").textContent())!, /Middle 90%|Middle half/);
  assert.match(await show(page, [{ ...VIEWS[0]!, boxplot: "yes" }]), /boxplot/);
  assert.match(await show(page, [{ kind: "bars", title: "Bars", value: "staff", by: "branch", boxplot: true }]), /can't have/);
  await page.close();
});

test("a bar past an end is as large for each number as the curve is, and a box plot stays open where the scale ends", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } }), size = Array.from({ length: 1000 }, (_, i) => i < 20 ? 400 : 30 + i % 40);
  await draw(page, [{ ...curve, scale: { from: 0, to: 100 } }], { size }, { format: ",.0f" });
  const areas = await view(page, "Curve").locator(".trend > svg .area").evaluateAll(all => all.map(p => { const at = [...p.getAttribute("d")!.matchAll(/([MLHVZ])([\d.-]*)(?: ([\d.-]+))?/g)], points: number[][] = []; for (const [, how, a, b] of at) { const [x, y] = points.at(-1) ?? [0, 0]; if (how !== "Z") points.push(how === "H" ? [Number(a), y!] : how === "V" ? [x!, Number(a)] : [Number(a), Number(b)]); } return Math.abs(points.reduce((sum, [x, y], i) => { const [u, v] = points[(i + 1) % points.length]!; return sum + x! * v! - u! * y!; }, 0) / 2); }));
  assert.ok(Math.abs(areas[1]! / 20 / (areas[0]! / 980) - 1) < 0.03, `${areas}`);
  const lines = () => view(page, "Curve").locator(".trend > svg .path.only").count();
  await draw(page, [{ ...curve, boxplot: true, scale: { from: 0, to: 100 } }], { size }, { format: ",.0f" });
  assert.equal(await lines(), 3, "the curve, the bar past the end and the box's middle");
  await draw(page, [{ ...curve, boxplot: true, scale: { from: 0, to: 40 } }], { size }, { format: ",.0f" });
  assert.equal(await lines(), 2, "the middle is off the scale");
  assert.match((await view(page, "Curve").textContent())!, /Middle: above 40/);
  await draw(page, [{ ...curve, by: "team", boxplot: true }], { size, team: size.map((_, i) => i % 2 ? "One" : "Two") }, { format: ",.0f" });
  assert.match((await view(page, "Curve").locator("[data-summary]").textContent())!, /One: the middle half run from \d+ to \d+, and the middle 90% from \d+ to \d+/);
  await page.close();
});

test("many past the ends never squeeze the curves out, however narrow it is", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } }), many = 1000, team = Array.from({ length: many }, (_, i) => ["One", "Two", "Three", "Four", "Five"][i % 5]!);
  const highest = () => view(page, "Curve").locator("[data-grow=rise]").first().evaluate(g => (g as SVGGElement).getBBox().height);
  await draw(page, [{ ...curve, scale: { from: 0, to: 100 } }], { size: team.map((_, i) => i % 10 < 3 ? i % 97 : 500) }, { format: ",.0f" });
  assert.ok(await highest() > 180, `${await highest()}`);
  assert.equal(await view(page, "Curve").locator(".cut").count(), 1, "the bar is cut short");
  const size = team.map((_, i) => i < 10 ? -900 - i : i < 20 ? 9000 + i : 400 + i % 200);
  for (const [width, text] of [[320, "200%"], [390, "200%"], [320, "100%"]] as const) {
    await page.setViewportSize({ width, height: 900 }); await page.evaluate(t => { document.documentElement.style.fontSize = t; }, text);
    await draw(page, [{ ...curve, by: "team", boxplot: true }], { size, team }, { format: ",.0f" });
    const { wide, bases } = await view(page, "Curve").locator(".trend > svg").evaluate(s => ({ wide: (s as SVGSVGElement).viewBox.baseVal.width, bases: [...s.querySelectorAll(".base")].map(b => [Number(b.getAttribute("x1")), Number(b.getAttribute("x2"))] as const).sort((a, b) => a[0] - b[0]) }));
    assert.equal(bases.length, 3);
    for (const [i, [from, to]] of bases.entries()) assert.ok(to > from && (!i || from >= bases[i - 1]![1]), `${width} px at ${text}: ${bases}`);
    assert.ok(bases[1]![1] - bases[1]![0] >= wide * 0.45, `${width} px at ${text}: ${bases}`);
  }
  await page.close();
});

test("an end has a bar only while something is past it, and the slider stays on the same range", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 390, height: 900 } }), team = Array.from({ length: 900 }, (_, i) => i < 10 ? "Low" : i < 20 ? "High" : "Most");
  await draw(page, [curve], { team, size: team.map((t, i) => t === "Low" ? -22_900 - i : t === "High" ? 32_800 + i : 400 + i % 200) }, { format: ",.0f", filters: ["team"] });
  const chart = view(page, "Curve"), slider = chart.locator(".slide"), said = () => slider.getAttribute("aria-valuetext"), base = () => chart.locator(".trend > svg .base").evaluateAll(all => all.map(b => [b.getAttribute("x1"), b.getAttribute("x2")].join()).sort().join(" "));
  const keep = (names: string[]) => page.evaluate(names => window.board.filter("team", names), names), all = await base();
  const bars = async () => { const lines = (await base()).split(" ").map(b => b.split(",").map(Number)).sort((a, b) => a[0]! - b[0]!), scale = lines.findIndex(([a, b]) => b! - a! === Math.max(...lines.map(([a, b]) => b! - a!))); return [scale, lines.length - 1 - scale]; };
  for (const [names, low, high] of [[["Most", "Low"], 1, 0], [["Most", "High"], 0, 1], [["Most"], 0, 0], [[], 1, 1]] as const) {
    await keep([...names]);
    assert.deepEqual(await bars(), [low, high], `${names}`);
  }
  assert.equal(await base(), all, "the bars come back where they were");
  await slider.focus(); await page.keyboard.press("End");
  assert.match((await said())!, /^Over .+, up to 32,819/);
  await keep(["High"]);
  assert.match((await said())!, /^Over .+, up to 32,819/);
  await keep([]);
  assert.match((await said())!, /^Over .+, up to 32,819/);
  await page.keyboard.press("ArrowLeft");
  const range = (await said())!.split(".")[0];
  await keep(["Low"]);
  assert.equal((await said())!.split(".")[0], range);
  await page.close();
});

test("numbers past the ends are rounded away from the scale, and one exactly on its end isn't past it", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } }), chart = view(page, "Curve"), spec = { ...curve, scale: { from: 0, to: 100 }, boxplot: true }, slider = chart.locator(".slide");
  await draw(page, [spec], { size: Array.from({ length: 500 }, (_, i) => i < 5 ? -0.3 : i < 10 ? 100.3 : i % 100) }, { format: ",.0f" });
  await slider.focus(); await page.keyboard.press("End");
  assert.match((await slider.getAttribute("aria-valuetext"))!, /^Over 100, up to 101/);
  assert.match((await chart.textContent())!, /from −1/);
  await draw(page, [spec], { size: Array.from({ length: 100 }, (_, i) => i < 95 ? 100 : 500) }, { format: ",.0f" });
  assert.match((await chart.textContent())!, /Middle 90%: 100 to 100/);
  await page.close();
});

test("very few rows are still drawn, and settings that can't work are refused in plain words", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, VIEWS, { tiny: true }), "");
  assert.doesNotMatch(await page.locator("#charts .view").evaluateAll(all => all.map(v => v.outerHTML).join()), /NaN|undefined|Infinity/);
  const field = { kind: "density", title: "Pay", value: "pay" };
  for (const [views, words] of [
    [[field], /needs along: "\.\.\."/], [[{ ...field, along: "pay" }], /both ways/], [[{ ...field, along: "branch" }], /branch/], [[{ ...field, along: "years", target: { min: 1 } }], /can't have a target/],
    [[{ kind: "bars", title: "Bars", value: "staff", by: "branch", along: "years" }], /can't have a number to go along\. Use density/], [[{ ...field, along: "years", alongScale: { from: 5, to: 1 } }], /alongScale of "Pay" has to end above/],
    [[{ kind: "bars", title: "Bars", value: "years", by: "branch" }], /only a distribution or a density field/], [[{ kind: "distribution", title: "Years", value: "years", count: "pay" }], /can't say how many/],
  ] as const) assert.match(await show(page, [...views]), words);
  await page.close();
});

test("many rows in one place are inside the outline, and few of them don't break it", async () => {
  const { page } = await browser.open("/try");
  const share = async (age: number[], size: number[], more = {}) => { await draw(page, [crowd], { age, size, team: age.map(() => "One") }, { format: ",.0f", ...more }); const said = (await view(page, "Crowd").locator("[data-summary]").textContent())!; return { said, share: Number(/holds (?:about )?(\d+)%/.exec(said)![1]) }; };
  const list = (many: number, make: (i: number) => number) => Array.from({ length: many }, (_, i) => make(i)), at = 7919;
  const heap = await share(list(500, i => i % 10 < 7 ? 0 : i * at % 40), list(500, i => i % 10 < 7 ? 0 : i * at % 90));
  assert.ok(heap.share >= 70 && /ys? .*from 0|from 0 to/.test(heap.said), heap.said);
  assert.equal((await share(list(200, () => 5), list(200, () => 50))).share, 100);
  assert.equal((await share([5], [50])).share, 100);
  for (const [age, size] of [[list(400, () => 5), list(400, i => i * at % 90)], [list(400, i => i % 2), list(400, i => i * at % 90)], [list(500, i => 1 + i % 5), list(500, i => 1 + Math.floor(i / 5) % 5)]] as const) {
    const found = await share(age, size);
    assert.ok(found.share >= 44, found.said);
  }
  await page.close();
});

test("with small counts hidden, a field's words and table never give a count", async () => {
  const { page } = await browser.open("/try");
  await draw(page, [{ ...crowd, by: "team" }], { size: Array.from({ length: 306 }, (_, i) => i * 7919 % 90), team: Array.from({ length: 306 }, (_, i) => i < 6 ? "Small" : "Large") }, { hide: { below: 5 }, format: ",.0f" });
  const one = view(page, "Crowd");
  await one.locator(".tools button[aria-label^=Table]").click();
  const rows = await one.locator("table.first tr").evaluateAll(all => all.map(r => [...(r as HTMLTableRowElement).cells].map(c => c.textContent!)));
  assert.equal(rows[0]![1], "Share in the outline");
  for (const row of rows.slice(1)) assert.match(row[1]!, /^About \d*0%$/);
  await page.close();
});

test("a slope's unit is one the scale can say, and a slope that rounds to something has its number", async () => {
  const { page } = await browser.open("/try"), age = Array.from({ length: 800 }, (_, i) => i * 7919 % 400 / 100 + 1);
  const said = async (size: number[], format: string, age: number[]) => { await draw(page, [{ ...crowd, by: "team" }], { size, age, team: age.map(() => "One") }, { format }); return (await view(page, "Crowd").locator("[data-summary]").textContent())!; };
  assert.match(await said(age.map(a => a * 0.97), ",.0f", age), /goes up by about 1 for each/);
  await draw(page, [{ ...crowd, value: "age", along: "size", by: "team" }], { size: age.map(a => 1.5e6 + a * 2e5), age: age.map(a => a * 1e4), team: age.map(() => "One") }, { format: "$,.1f millions" });
  const words = (await view(page, "Crowd").locator("[data-summary]").textContent())!;
  assert.match(words, /for each/); assert.doesNotMatch(words, /less than/);
  await page.close();
});

test("a picture of each one can be downloaded, and nothing in it is missing", async () => {
  const { page } = await browser.open("/try", { acceptDownloads: true, reducedMotion: "no-preference", viewport: { width: 1100, height: 900 } });
  await show(page, VIEWS, { motion: "auto" });
  for (const [title, words] of [["Years", ["Middle: "]], ["Pay by branch", ["Years worked", "Outliers", "River"]]] as const) for (const kind of ["Download picture (SVG)", "Download moving picture (SVG)"]) {
    await view(page, title).getByRole("button", { name: /Menu/ }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), view(page, title).getByRole("button", { name: kind }).click()]);
    const chunks: Buffer[] = []; for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString("utf8");
    for (const word of words) assert.ok(text.includes(word), word);
    // The shading is see-through on the page, so it is in the file too.
    if (title === "Pay by branch") {
      assert.ok((text.match(/fill="rgb[^"]*" fill-opacity="0\.2"/g) ?? []).length >= 9);
      // Each name's pattern is in its own color, and its center isn't in the picture.
      const drawn = new Set(text.match(/fill="url\(#[^)]+\)"/g)), made = text.match(/<pattern id="[^"]+"/g) ?? [];
      assert.deepEqual([drawn.size, made.length], [3, 3]);
      assert.doesNotMatch(text, /stroke-width="7\.5"/);
    }
    assert.doesNotMatch(text, /="var\(|NaN|undefined/);
  }
  await page.close();
});

/** A dashboard of any rows, for numbers the others don't have. */
const draw = (page: Page, views: object[], columns: Record<string, unknown[]>, more: { hide?: object; format?: string; label?: string; filters?: string[] } = {}) => page.evaluate(async ({ views, columns, hide, filters, format = "$,.0f", label = "Size" }) => {
  const { table, dashboard } = window.scrutable, number = { type: "number", across: "none", overTime: "all" } as const;
  window.board = await dashboard(document.getElementById("charts")!, { title: "Any", views: views as DashboardSpec["views"], ...(filters && { filters }), look: { motion: "reduced" },
    table: table({ source: "Test", asOf: "2026-12-31", date: "day", ...(hide && { hide: hide as never }), columns: { day: { type: "date", label: "Day" }, team: { type: "category", label: "Team" }, size: { ...number, label, format }, age: { ...number, label: `${label} beside it`, format: ",.0f" }, staff: { type: "number", label: "Staff", format: ",.0f", across: "sum", overTime: "sum" }, plan: { type: "number", label: "Plan", format: "$,.0f", across: "sum", overTime: "sum" }, spent: { type: "number", label: "Spent", format: "$,.0f", across: "sum", overTime: "sum" } } },
      { day: columns.size!.map(() => "2026-12"), team: columns.size!.map(() => "One"), age: columns.size!.map((_, i) => i % 40), staff: columns.size!.map(() => 1), plan: columns.size!.map(() => 0), spent: columns.size!.map(() => 0), ...columns } as never) });
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
}, { views, columns, ...more });
const curve = { kind: "distribution", title: "Curve", value: "size" }, crowd = { kind: "density", title: "Crowd", value: "size", along: "age" };
const texts = (page: Page, title: string) => view(page, title).locator(".trend > svg text").allTextContents();

test("without any numbers, every shape says so and none breaks", async () => {
  const { page, complaints } = await browser.open("/try");
  for (const hide of [undefined, { below: 5 }]) {
    await draw(page, [curve, { ...curve, title: "Split", by: "team" }, crowd, { ...crowd, title: "Split crowd", by: "team" }], { size: [null, null, null] }, { hide });
    for (const title of ["Curve", "Split", "Crowd", "Split crowd"]) assert.match((await view(page, title).textContent())!, hide ? /numbers are missing|too small/ : /The numbers are missing from the data\./, title);
  }
  await draw(page, [{ ...curve, count: "staff" }, { ...crowd, count: "staff" }], { size: [1, 2, 3], staff: [0, 0, 0] });
  for (const title of ["Curve", "Crowd"]) assert.match((await view(page, title).textContent())!, /they all count as zero/);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a scale's long numbers stay different from each other, and the middle isn't rounded away", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await draw(page, [curve, crowd], { size: Array.from({ length: 400 }, (_, i) => 12_000_000 + i * 250) });
  for (const title of ["Curve", "Crowd"]) { const all = await texts(page, title); assert.equal(new Set(all).size, all.length, all.join()); assert.ok(all.some(t => /^\$12[.,]\d+/.test(t)), all.join()); }
  assert.match((await view(page, "Curve").locator(".marks").textContent())!, /Middle: \$12,0(49|50),\d00$/);
  // One number stays readable beside a far larger target.
  await draw(page, [{ kind: "number", title: "Spent", value: "spent", compare: "plan" }], { size: [1], spent: [1200], plan: [25_000_000] });
  assert.match((await view(page, "Spent").textContent())!, /\$1,200/);
  await page.close();
});

test("a curve starts and ends with its numbers", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await draw(page, [{ ...curve, scale: { from: 0, to: 100 } }], { size: Array.from({ length: 900 }, (_, i) => 20 + i % 40 + 0.5) }, { format: ",.1f" });
  const [box, line] = await Promise.all([".base", "path.path"].map(s => view(page, "Curve").locator(`.trend > svg ${s}`).boundingBox()));
  const at = (x: number) => (x - box!.x) / box!.width * 100;
  assert.ok(Math.abs(at(line!.x) - 20.5) < 1 && Math.abs(at(line!.x + line!.width) - 59.6) < 1, `${at(line!.x)} to ${at(line!.x + line!.width)}`);
  await page.close();
});

test("with small counts hidden, a middle is only as exact as its range", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await draw(page, [curve, { ...curve, title: "Split", by: "team" }, crowd], { size: Array.from({ length: 60 }, (_, i) => i % 3 ? 91 : 10), team: Array.from({ length: 60 }, (_, i) => i % 2 ? "One" : "Two") }, { hide: { below: 25 }, format: ",.0f" });
  assert.equal(await page.locator("#charts .trend .middle, #charts [data-view=density] path.path").count(), 0);
  assert.match((await view(page, "Split").locator(".lines").textContent())!, /between|under|or more|somewhere/);
  const said = await page.locator("#charts .view").evaluateAll(all => all.map(v => v.textContent).join());
  assert.doesNotMatch(said, /Highest middle|Middle half|The middle is \d/);
  assert.deepEqual(await failed(page), []);
  await page.close();
});

test("long names for the directions wrap, and stay inside the picture", async () => {
  for (const width of [390, 1100]) {
    const { page } = await browser.open("/try", { viewport: { width, height: 900 } }), label = "Average total pay with overtime, bonuses and every other payment made in the year, before taxes and deductions";
    await draw(page, [crowd], { size: Array.from({ length: 200 }, (_, i) => 100 + i * 7 % 90) }, { label });
    const picture = (await view(page, "Crowd").locator(".trend > svg").boundingBox())!, words = view(page, "Crowd").locator(".trend > svg text.axis");
    for (const one of await words.all()) { const b = (await one.boundingBox())!; assert.ok(b.x >= picture.x - 1 && b.x + b.width <= picture.x + picture.width + 1 && b.y + b.height <= picture.y + picture.height + 1); }
    assert.ok((await words.allTextContents()).join(" ").includes(label));
    assert.deepEqual([await failed(page), await axe(page)], [[], []]);
    await page.close();
  }
});

test("two dots in one place say how many they are", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1100, height: 900 } });
  await draw(page, [crowd], { size: [...Array.from({ length: 600 }, (_, i) => 100 + i * 37 % 60), 900, 900], age: [...Array.from({ length: 600 }, (_, i) => i * 13 % 20), 35, 35] });
  const box = (await view(page, "Crowd").locator(".trend path.far").last().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  assert.match((await page.locator("#charts .tip:not([hidden])").textContent())!, /How many2$/);
  await page.close();
});

test("a column can have any name, even one that JavaScript uses", async () => {
  const { page, complaints } = await browser.open("/try");
  const drawn = await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    await dashboard(document.getElementById("charts")!, { title: "Names", look: { motion: "reduced" }, views: [{ kind: "bars", title: "Bars", value: "n", by: "constructor" }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Day" }, constructor: { type: "category", label: "Kind" } as never, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "sum" } } }, { day: ["2026-12", "2026-12"], constructor: ["toString", "One"] as never, n: [1, 2] }) });
    return document.getElementById("charts")!.shadowRoot?.textContent ?? "";
  });
  assert.match(drawn, /toString/);
  assert.deepEqual(complaints, []);
  await page.close();
});
