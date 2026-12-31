// The Info button, the Menu and everything in it.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { axe, CLIPBOARD, failed, said, start, TAB, view } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const open = async (page: Page, title: string, what: "Info" | "Menu") => { await page.getByRole("button", { name: `${what}: ${title}`, exact: true }).click(); return view(page, title); };
const focusName = (page: Page) => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return e?.getAttribute("aria-label") ?? e?.textContent; });
async function save(page: Page, title: string, choice: string) {
  const chart = await open(page, title, "Menu"), waiting = page.waitForEvent("download");
  await chart.getByRole("button", { name: choice }).click();
  const file = await waiting;
  return { name: file.suggestedFilename(), body: await readFile(await file.path()) };
}

test("Info says where the number comes from, and keeps up with the filters", async () => {
  const { page, complaints } = await browser.open();
  const chart = await open(page, "Average pay by department", "Info"), facts = async () => Object.fromEntries(await chart.locator("dl > div").evaluateAll(all => all.map(d => [d.children[0]!.textContent, d.children[1]!.textContent])));
  const first = await facts();
  assert.match(first.Source!, /^.+\. As of \w+ \d+, 2026\.$/);
  assert.match(first["How it's made"]!, /divided by .+\. Each is added up first\. Things counted at a moment use only the latest date\.$/);
  assert.equal(first["Filters in use"], "None.");
  assert.equal(first.Dates, "As of Dec 2026.");
  const trend = await open(page, "Employees over time", "Info"), words = async () => (await trend.locator("dl").textContent())!;
  assert.match(await words(), /The \w+ largest are shown/);
  await page.evaluate(() => window.board.filter("department", ["Parks"]));
  await page.evaluate(() => window.board.filter("job", ["Field"]));
  assert.equal((await facts())["Filters in use"], "Department: Parks; Kind of job: Field. The other bars stay, to compare with.");
  assert.doesNotMatch(await words(), /Others/, "nothing else is left to add up");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("Info and Menu work by keyboard, and give focus back", async () => {
  const { page } = await browser.open();
  const menu = page.getByRole("button", { name: "Menu: Employees now", exact: true }), info = page.getByRole("button", { name: "Info: Employees now", exact: true });
  await info.focus();
  await page.keyboard.press("Enter");
  assert.equal(await info.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await info.getAttribute("aria-expanded"), "false");
  assert.equal(await focusName(page), "Info: Employees now");

  await page.keyboard.press(TAB);
  assert.equal(await focusName(page), "Menu: Employees now");
  await page.keyboard.press("Space");
  await page.keyboard.press(TAB);
  assert.equal(await focusName(page), "Copy picture");
  await page.keyboard.press("Escape");
  assert.equal(await focusName(page), "Menu: Employees now");

  await page.keyboard.press("Enter");
  for (let i = 0; i < 8; i++) await page.keyboard.press(TAB);
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".menu")!.hidden);
  assert.equal(await menu.getAttribute("aria-expanded"), "false", "moving on closes the menu, so it never covers what has focus");
  assert.equal(await focusName(page), "Table: Average pay now");

  // Closing a panel from inside it doesn't lose focus either.
  await info.click();
  await view(page, "Employees now").getByRole("button", { name: "Close" }).click();
  assert.equal(await focusName(page), "Info: Employees now");
  await page.close();
});

test("a button that's clicked has focus, without the outline that's for the keyboard", async () => {
  const { page } = await browser.open(), info = page.getByRole("button", { name: "Info: Employees now", exact: true });
  await info.click();
  assert.equal(await focusName(page), "Info: Employees now");
  assert.equal(await info.evaluate(b => b.matches(":focus-visible")), false);
  await page.keyboard.press("Escape");
  assert.equal(await info.getAttribute("aria-expanded"), "false");
  await page.close();
});

test("while a filter is on, every chart has a button that lists the filters and clears them", async () => {
  const { page, complaints } = await browser.open(), marks = page.locator("#charts .filtered"), tip = page.locator("#charts .tools .tip:not([hidden])"), charts = await page.locator("#charts .view").count();
  const shown = () => marks.evaluateAll(all => all.filter(b => b.checkVisibility()).length);
  assert.equal(await shown(), 0);
  await page.evaluate(() => window.board.filter("department", ["Libraries", "Parks"]));
  assert.equal(await shown(), charts);
  const last = marks.last();
  assert.match((await last.getAttribute("aria-label"))!, /^Clear filters: .+\. Filtered to .+: Libraries, Parks$/);
  await last.hover();
  assert.match(await tip.innerText(), /^Filtered to\s+.+\s+Libraries, Parks\s+Click to clear it\.$/);
  assert.equal(await tip.evaluate(t => { const a = t.getBoundingClientRect(), b = t.previousElementSibling!.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }), false, "it doesn't cover the button");
  await page.keyboard.press("Escape"); assert.equal(await tip.count(), 0);
  await page.mouse.move(0, 0); await page.waitForTimeout(350); // Escape keeps it closed until the pointer has moved on.
  await page.evaluate(() => window.board.dates("2024-01", "2024-12"));
  await last.press("Shift"); await last.focus();
  assert.match(await tip.innerText(), /Libraries, Parks\s+Dates\s+Jan 2024 .+ Dec 2024\s+Click to clear them all\.$/);
  assert.deepEqual([await failed(page), await axe(page)], [[], []]);
  // Someone can choose many names, and the filter's own name keeps its room beside them.
  await page.evaluate(() => window.board.filter("department", ["Fire", "Health", "Housing", "Libraries", "Parks", "Police", "Schools", "Water"]));
  assert.match(await tip.innerText(), /Fire, Health, Housing, Libraries, Parks and 3 more/);
  assert.match((await last.getAttribute("aria-label"))!, /Parks and 3 more; Dates: /);
  assert.ok(await tip.locator(".tip-name").first().evaluate(e => e.getBoundingClientRect().height < 30));
  await last.focus(); await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!.startsWith("Showing all."));
  assert.deepEqual([await shown(), await tip.count()], [0, 0]);
  assert.match((await focusName(page))!, /^Table: /, "focus goes to the button beside it");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the first tap on the funnel lists the filters, and the second clears them", async () => {
  const { page, complaints } = await browser.open("/", { hasTouch: true, viewport: { width: 390, height: 800 } }), marks = page.locator("#charts .filtered"), tip = page.locator("#charts .tools .tip:not([hidden])");
  const said = () => page.locator("#charts [role=status]").textContent(), cleared = () => page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!.startsWith("Showing all."));
  const filter = () => page.evaluate(() => window.board.filter("department", ["Parks"]));
  await filter();
  await marks.last().tap();
  assert.match(await tip.innerText(), /Parks\s+Tap again to clear it\.$/); assert.match((await said())!, /: Filtered to .+: Parks\. Tap again to clear/);
  await marks.last().tap(); await cleared(); assert.equal(await tip.count(), 0);
  // A tap somewhere else puts the list away, so the next one is a first tap again.
  await filter(); await marks.last().tap(); await page.locator("#charts h1, #charts h2").first().tap();
  assert.equal(await tip.count(), 0); await marks.last().tap();
  assert.equal(await tip.count(), 1); assert.match((await said())!, /: Filtered to .+Tap again/);
  await marks.first().tap(); assert.match((await said())!, /: Filtered to .+Tap again/, "a first tap on another chart's funnel lists them too");
  await marks.first().tap(); await cleared();
  // Escape puts the list away, and the next two taps work as they did before.
  await filter(); await marks.last().tap(); await page.keyboard.press("Escape"); assert.equal(await tip.count(), 0);
  await marks.last().tap(); assert.equal(await tip.count(), 1); await marks.last().tap(); await cleared();
  // On a device with both, a mouse and the keyboard still clear them at once.
  await filter(); await marks.last().click(); await cleared();
  await filter(); await marks.last().tap(); await marks.first().focus(); await page.keyboard.press("Enter"); await cleared();
  assert.deepEqual(complaints, []);
  await page.close();
});

test("focus never lands on the button that clears the filters by itself", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, category = (label: string) => ({ type: "category", label }) as const;
    const made = table({ source: "Test", asOf: "2026-02", date: "m", columns: { m: { type: "date", label: "Month" }, a: category("Area"), b: category("Kind"), c: category("Size"), n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } },
      { m: ["2026-01", "2026-02", "2026-01", "2026-02"], a: ["X", "X", "Y", "Y"], b: ["P", "P", "Q", "Q"], c: ["S", "S", "L", "L"], n: [1, 2, 3, 4] });
    window.board = await dashboard(document.getElementById("charts")!, { title: "Test", table: made, filters: ["b", "c"], views: [{ kind: "trend", title: "Over time", value: "n", by: "a" }] });
  });
  await page.locator("#charts .line-name").first().focus();
  await page.evaluate(() => { void window.board.filter("b", ["P"]); return window.board.filter("c", ["L"]); });
  assert.equal(await page.locator("#charts .line-name").count(), 0);
  assert.equal(await focusName(page), "Table: Over time");
  await page.close();
});

test("a CSV has full numbers, and its notes come after the table", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, number = { type: "number", label: "Money", format: "$,.1f millions", across: "sum", overTime: "last" } as const;
    const made = table({ source: "Test, Inc.", asOf: "2026-02-28", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: number } },
      { m: ["2026-01", "2026-02", "2026-02", "2026-02", "2026-02"], c: ["A", "A", '=HYPERLINK("x")', "B", "-C"], n: [1, 4234567.89, 0.1 + 0.2, null, -5] });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", table: made, views: [{ kind: "bars", title: "Money: by kind", value: "n", by: "c" }] });
  });
  const { name, body } = await save(page, "Money: by kind", "Download numbers (CSV)");
  assert.equal(name, "money-by-kind-2026-02-28.csv");
  assert.deepEqual(body.toString("utf8").split("\r\n"), [
    "\ufeffKind,Money", "A,4234567.89", `"'=HYPERLINK(""x"")",0.3`, "'-C,-5", "B,", "",
    "Title,Money: by kind", 'Shows,"Money, in millions of dollars. As of Feb 2026"', "Filters,None",
    `Summary,"Highest: A, with 4.2 million dollars. Lowest: -C, with between 0 and minus 0.1 million dollars. Some numbers are missing."`, `Source,"Test, Inc. As of Feb 28, 2026."`, "",
  ]);
  await page.close();
});

test("pictures are made under strict rules, and carry the title, filters and source", async () => {
  const { page, complaints } = await browser.open();
  await page.evaluate(() => window.board.filter("job", ["Field"]));
  for (const title of ["Employees over time", "Largest departments", "Average pay now"]) {
    const picture = await save(page, title, "Download picture (SVG)"), text = picture.body.toString("utf8");
    assert.match(picture.name, /\.svg$/);
    const words = [...text.matchAll(/<text[^>]*>([^<]*)/g)].map(m => m[1]).join(" ");
    for (const part of [title, "Filters: Kind of job: Field.", "Source: ", "As of"]) assert.ok(words.includes(part), `${title} has "${part}": ${words}`);
    assert.doesNotMatch(text, /var\(|NaN|undefined/);

    const png = await save(page, title, "Download picture (PNG)");
    assert.equal(png.body.subarray(1, 4).toString(), "PNG");
    assert.ok(png.body.readUInt32BE(16) >= 800 && png.body.length > 10_000, `${png.body.readUInt32BE(16)} wide, ${png.body.length} bytes`);
  }
  assert.deepEqual(complaints, []);
  assert.equal(await page.locator("#charts .view p.soft", { hasText: "Filters:" }).count(), 0, "nothing extra is left on the page");
  await page.close();
});

test("a copied table is a real table, with its notes", async () => {
  const { page } = await browser.open("/", { permissions: CLIPBOARD });
  const chart = await open(page, "Hires by area", "Menu");
  await chart.getByRole("button", { name: "Copy table" }).click();
  await chart.locator(".tools .soft", { hasText: "Table copied" }).waitFor();
  assert.equal(await said(page), "Hires by area: Table copied.");
  assert.equal(await focusName(page), "Menu: Hires by area");
  const { rich, plain } = await page.evaluate(async () => { const [item] = await navigator.clipboard.read(); return { rich: await (await item!.getType("text/html")).text(), plain: await (await item!.getType("text/plain")).text() }; });
  assert.match(rich, /<caption>Hires by area<\/caption>.*<th scope="col">Hires<\/th>.*<th scope="row">North<\/th>/s);
  assert.match(plain, /^Area\tHires\n\w+\t[\d,]+\n.*\n\nTitle: Hires by area\nShows: .*\nFilters: None\n/s);
  await page.close();
});

test("when the browser refuses to copy, it says so", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new Error("no")); });
  await (await open(page, "Hires by area", "Menu")).getByRole("button", { name: "Copy table" }).click();
  await page.waitForFunction(() => /didn't work/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!));
  await page.close();
});

test("Check 508 covers one chart, and shows its results there", async () => {
  const { page } = await browser.open("/?accent=ffe680");
  const chart = await open(page, "Employees over time", "Menu");
  await chart.getByRole("button", { name: "Check 508" }).click();
  assert.equal(await focusName(page), "508 check: Employees over time");
  const text = (await chart.locator(".panel:not([hidden])").innerText()).replace(/\s+/g, " ");
  assert.match(text, /508 check: 1 fixed, 2 included, \d+ passed\./);
  assert.match(text, /Accent color Fixed Learn/);
  assert.doesNotMatch(text, /Fail\b/);
  await page.keyboard.press("Escape");
  assert.equal(await focusName(page), "Menu: Employees over time");
  await page.close();
});

for (const width of [320, 1200]) for (const colorScheme of ["light", "dark"] as const) test(`open panels pass both checkers at ${width} pixels, ${colorScheme}`, async () => {
  const { page } = await browser.open("/", { viewport: { width, height: 900 }, colorScheme });
  for (const what of ["Info", "Menu", "Check"] as const) {
    const chart = await open(page, "Largest departments", what === "Check" ? "Menu" : what);
    if (what === "Check") await chart.getByRole("button", { name: "Check 508" }).click();
    assert.deepEqual(await axe(page), [], `axe, ${what}`);
    if (what !== "Check") assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), [], what);
    await page.keyboard.press("Escape");
  }
  await page.close();
});

test("files and copies can't start a formula, even after a tab or a semicolon", async () => {
  const { page } = await browser.open("/try", { permissions: CLIPBOARD });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, names = ["Parks\t=1+1", "Roads;=2+2", " =3+3", "＝4+4", "Water\u0001; plain"];
    const made = table({ source: "T\n=5+5", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } } }, { m: names.map(() => "2026-01"), c: names, n: names.map((_, i) => 10 - i) });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", table: made, views: [{ kind: "bars", title: "Kinds", value: "n", by: "c" }] });
  });
  const csv = (await save(page, "Kinds", "Download numbers (CSV)")).body.toString("utf8");
  await (await open(page, "Kinds", "Menu")).getByRole("button", { name: "Copy table" }).click();
  await page.locator("#charts .tools .soft", { hasText: "Table copied" }).waitFor();
  const plain = await page.evaluate(() => navigator.clipboard.readText());
  for (const text of [csv, plain]) {
    assert.doesNotMatch(text, /(^|[\t\r\n;,"]) *[=＝]/, text);
    assert.match(text, /Water\S?; plain/, "ordinary names stay as they are");
  }
  assert.doesNotMatch((await save(page, "Kinds", "Download picture (SVG)")).body.toString("utf8"), /\u0001/);
  await page.close();
});

test("a picture is the same however large the page is drawn", async () => {
  const { page } = await browser.open();
  const picture = async () => {
    const text = (await save(page, "Largest departments", "Download picture (SVG)")).body.toString("utf8");
    assert.doesNotMatch(text, /<pattern/, "patterns are off");
    return [Number(/width="(\d+)"/.exec(text)![1]), ...[...text.matchAll(/matrix\(([^)]+)\)/g)].slice(0, 12).flatMap(m => m[1]!.split(" ").map(Number))];
  };
  const usual = await picture();
  // Any smaller than this, and buttons are made bigger so they're still easy to press.
  for (const scale of [0.8, 1.5]) {
    await page.evaluate(scale => { document.querySelector<HTMLElement>("#charts")!.style.transform = `scale(${scale})`; }, scale);
    const other = await picture();
    assert.equal(other.length, usual.length);
    other.forEach((v, i) => assert.ok(Math.abs(v - usual[i]!) < 2, `at ${scale}, ${i}: ${v} and ${usual[i]}`));
  }
  await page.close();
});

test("a picture wraps long words, and refuses a shape it can't copy", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 340, height: 800 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, long = "Donaudampfschifffahrt".repeat(4);
    const made = table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } } }, { m: ["2026-01", "2026-01"], c: [long, "פארקים וגנים"], n: [2, 1] });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", table: made, views: [{ kind: "bars", title: "Kinds", value: "n", by: "c" }, { kind: "trend", title: "Line", value: "n", by: "c" }] });
  });
  const text = (await save(page, "Kinds", "Download picture (SVG)")).body.toString("utf8"), marks = [...text.matchAll(/<text[^>]*matrix\(([^)]+)\)[^>]*>([^<]*)/g)].map(m => ({ x: Number(m[1]!.split(" ")[4]), text: m[2]! }));
  assert.ok(marks.filter(m => /^[A-Za-z]{10,}$/.test(m.text) && "Donaudampfschifffahrt".repeat(5).includes(m.text)).length >= 2, "the long word is on more than one line");
  const hebrew = marks.find(m => m.text === "פארקים וגנים")!, range = await page.locator("#charts [data-view=bars] .bar .label", { hasText: "פארקים" }).evaluate(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left - e.closest(".bars")!.getBoundingClientRect().left + 16; });
  assert.ok(Math.abs(hebrew.x - range) < 2, `${hebrew.x} and ${range}`);

  await page.evaluate(() => { const picture = document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=trend] .trend > svg")!, box = document.createElementNS("http://www.w3.org/2000/svg", "ellipse"); for (const [n, v] of Object.entries({ rx: 20, ry: 10 })) box.setAttribute(n, String(v)); picture.append(box); });
  await (await open(page, "Line", "Menu")).getByRole("button", { name: "Download picture (PNG)" }).click();
  await page.locator("#charts .tools .soft", { hasText: "That didn't work" }).waitFor();
  await page.close();
});

test("Escape closes Info after a click on its text", async () => {
  const { page } = await browser.open();
  const chart = await open(page, "Employees now", "Info");
  await chart.locator("dd").first().click();
  await page.keyboard.press("Escape");
  assert.equal(await chart.locator("dl").count() && await chart.locator("dl").isVisible(), false);
  assert.equal(await focusName(page), "Info: Employees now");
  await page.close();
});

test("numbers beside bars line up on the right, on the page and in a picture", async () => {
  const { page } = await browser.open();
  const rights = await page.locator("#charts [data-view=bars]").first().locator(".amount").evaluateAll(all => all.map(a => Math.round(a.getBoundingClientRect().right)));
  assert.equal(new Set(rights).size, 1);
  const text = (await save(page, (await page.locator("#charts [data-view=bars] .name").first().textContent())!, "Download picture (SVG)")).body.toString("utf8");
  const ends = [...text.matchAll(/<text[^>]*matrix\(([^)]+)\)[^>]*text-anchor="end"[^>]*>/g)].map(m => Math.round(Number(m[1]!.split(" ")[4])));
  assert.ok(ends.length >= rights.length && new Set(ends).size === 1, String(ends));
  await page.close();
});

test("the table takes the chart's place, keeps up with filters, and gives it back", async () => {
  const { page, complaints } = await browser.open();
  const chart = view(page, "Average pay by department"), table = chart.getByRole("table"), bars = chart.locator(".bars"), button = chart.getByRole("button", { name: "Table: Average pay by department", exact: true });
  await button.focus();
  await page.keyboard.press("Enter");
  assert.deepEqual([await table.isVisible(), await bars.isVisible(), await button.getAttribute("aria-pressed")], [true, false, "true"]);
  assert.equal(await focusName(page), "Table: Average pay by department", "focus stays on the button");
  const before = await table.textContent();
  await page.evaluate(() => window.board.filter("job", ["Field"]));
  assert.notEqual(await table.textContent(), before);
  const { body } = await save(page, "Average pay by department", "Download picture (SVG)");
  assert.match(body.toString(), />Department<\/text>/, "a picture is of whatever is showing");
  await button.click();
  assert.deepEqual([await table.isVisible(), await bars.isVisible(), await button.getAttribute("aria-pressed")], [false, true, "false"]);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a long table starts short, and a button shows more", async () => {
  const { page, complaints } = await browser.open();
  const chart = view(page, "Employees over time"), rows = () => chart.locator("tbody tr").count(), more = chart.getByRole("button", { name: /rows/ });
  assert.equal(await more.count(), 0);
  await chart.getByRole("button", { name: "Table: Employees over time" }).click();
  assert.equal(await rows(), 10);
  assert.equal(await more.textContent(), "Show more rows (10 of 60)");
  assert.match((await chart.locator("caption").textContent())!, /First 10 of 60 rows\.$/);
  const short = (await save(page, "Employees over time", "Download picture (SVG)")).body.toString();
  assert.match(short, /First 10 of 60 rows\./);
  assert.equal((await save(page, "Employees over time", "Download numbers (CSV)")).body.toString().split("\r\n\r\n")[0]!.split("\r\n").length, 61, "a file always has every row");
  await more.focus();
  await page.keyboard.press("Enter");
  assert.equal(await rows(), 60);
  assert.equal(await more.textContent(), "Show fewer rows");
  assert.equal(await focusName(page), "Show fewer rows", "focus stays on the button");
  assert.equal(await said(page), "Employees over time: Showing 60 of 60 rows.");
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed")), []);
  await page.keyboard.press("Enter");
  assert.equal(await rows(), 10);
  await chart.getByRole("button", { name: "Table: Employees over time" }).click();
  assert.equal(await more.count(), 0);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a picture and Markdown can be copied, from a chart or its table", async () => {
  const { page, complaints } = await browser.open();
  await page.context().grantPermissions(CLIPBOARD);
  const chart = view(page, "Average pay by department");
  const size = () => page.evaluate(async () => { const [item] = await navigator.clipboard.read(); const { width, height } = await createImageBitmap(await item!.getType("image/png")); return [width, height]; });
  const copy = async (choice: string, done: string) => { await (await open(page, "Average pay by department", "Menu")).getByRole("button", { name: choice }).click(); await page.locator("#charts [role=status]", { hasText: done }).waitFor(); };
  await copy("Copy picture", "Picture copied");
  const asChart = await size();
  await copy("Copy as Markdown", "Markdown copied");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^\*\*Average pay by department\*\*\n\n\| Department \| Average pay \|\n\| --- \| ---: \|\n\| .+ \| \$[\d,]+( \(some missing\))? \|\n/);
  assert.match(text, /\n- Source: /);
  await chart.getByRole("button", { name: "Table: Average pay by department" }).click();
  await copy("Copy picture", "Picture copied");
  assert.notDeepEqual(await size(), asChart);
  assert.deepEqual(complaints, []);
  await page.close();
});
