// The 508 checker: what it fixes, what it catches, and whether an outside checker agrees.
import { SAMPLES } from "../../playground/samples.ts";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Result } from "../../src/index.ts";
import { axe, letters, pick, SCREENS, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

const check = (page: Page) => page.evaluate(() => window.board.check());
const only = (results: Result[], kind: Result["result"]) => results.filter(r => r.result === kind).map(r => r.rule);

for (const [name, options] of SCREENS) test(`nothing fails in ${name}, and axe agrees`, async () => {
  const { page, complaints } = await browser.open("/", options);
  await page.evaluate(() => window.board.filter("department", ["Parks"]));
  const results = await check(page);
  assert.deepEqual(results.filter(r => r.result === "failed"), []);
  assert.deepEqual(await axe(page), []);
  await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.querySelectorAll<HTMLElement>(".tools button[aria-label^=Table]").forEach(b => b.click()));
  assert.deepEqual((await check(page)).filter(r => r.result === "failed"), [], "with every table showing");
  assert.deepEqual(await axe(page), []);
  assert.deepEqual(complaints, [], "nothing is blocked or logged");
  await page.close();
});

test("a pale accent is fixed before it's drawn, and the report says so", async () => {
  const { page } = await browser.open("/?accent=ffe680");
  const results = await check(page);
  assert.deepEqual(only(results, "failed"), []);
  assert.ok(only(results, "fixed").includes("Accent color"));
  assert.deepEqual(await axe(page), []);
  await page.close();
});

test("planted problems are fixed or caught", async t => {
  const loose = await start("default-src * 'unsafe-inline'"); // The strict rules would block the planting.
  t.after(() => loose.stop());
  const { page } = await loose.open();
  const plant = (act: (root: ShadowRoot) => void) => page.evaluate(`(${act})(document.querySelector("#charts").shadowRoot)`);
  await plant(root => {
    root.querySelector<HTMLElement>(".title")!.style.color = "#cccccc";
    const [bar, edged] = root.querySelectorAll<HTMLElement>(".fill");
    bar!.style.backgroundColor = bar!.style.borderColor = "#eeeeee";
    edged!.style.backgroundColor = "#eeeeee"; edged!.style.borderColor = "#333333"; // Its border is enough.
    root.querySelector<HTMLElement>(".active")!.innerHTML = "<button style='min-height:0;height:12px;padding:0'>x</button>";
  });
  const first = await check(page);
  assert.deepEqual(only(first, "fixed"), ["Text contrast", "Shape contrast", "Target size"]);
  assert.deepEqual(only(first, "failed"), []);
  assert.deepEqual(await page.evaluate(() => [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll<HTMLElement>(".fill")].slice(0, 2).map(e => e.style.backgroundColor === "rgb(238, 238, 238)")), [false, true], "only the one that can't be seen is changed");
  assert.deepEqual(only(await check(page), "fixed"), only(first, "fixed"), "the record of fixes is kept");

  await plant(root => {
    root.querySelector<HTMLElement>(".views")!.style.opacity = "0.4";
    root.querySelector(".foot")!.innerHTML = "<span onclick='1'>click</span><button></button><button tabindex='3'>first</button><h6>Too deep</h6><p id='same'></p><p id='same'></p><p aria-labelledby='nothing'>x</p>";
    root.querySelector("[data-view=trend] [data-summary]")!.textContent = "";
    root.querySelector("[data-view=bars] table")!.remove();
    root.querySelector("[role=status]")!.removeAttribute("role");
  });
  const second = await check(page);
  assert.deepEqual(only(second, "failed").sort(), ["Announcements", "Control names", "In words and as a table", "Heading order", "Keyboard order", "Keyboard reach", "Labels that point somewhere", "Text contrast", "Shape contrast"].sort());
  await page.close();
});

test("each kind of problem is caught by its own rule", async () => {
  const { page } = await browser.open("/try");
  // Every problem is planted alone, checked, and taken back.
  const problems: Record<string, string> = {
    "More than color": `chart.querySelectorAll(".inlay").forEach(p => p.remove())`,
    "Nothing unreadable": `chart.append(document.createElement("canvas"))`,
    "Names match the words shown": `chart.querySelector(".line-name").setAttribute("aria-label", "Something else")`,
    "Keyboard reach": `(() => { const s = document.createElement("span"); s.textContent = "Click me"; s.style.cursor = "pointer"; chart.append(s); })()`,
    "Keyboard reach ": `(() => { const b = document.createElement("button"), s = document.createElement("span"); b.id = "twin"; b.textContent = "Off"; b.disabled = true; s.textContent = "Click me"; s.style.cursor = "pointer"; s.dataset.twin = "twin"; chart.append(b, s); })()`, // A twin that's turned off is no help.
    "More than color ": `chart.querySelectorAll("path").forEach(p => { if (p.matches(".inlay")) p.remove(); else p.style.fill = "transparent"; })`,
    "Reading order": `chart.style.order = "1"`,
    "Focus can be seen": `chart.querySelector("button:not([hidden])").style.outline = "none"`,
    "Language": `root.querySelector(".board").removeAttribute("lang")`,
    "Nothing keeps moving": `chart.animate([{ opacity: 1 }, { opacity: 0.99 }], { duration: 1e6, iterations: Infinity })`,
    "Larger text": `(() => { const b = document.createElement("button"); b.textContent = "Fits at one size"; b.style.cssText = "white-space: nowrap; overflow: hidden; align-self: start; font-size: 1rem"; chart.append(b); b.style.width = b.offsetWidth * 1.4 + "px"; })()`,
    "Zoom": `(() => { const d = document.createElement("div"); d.style.width = "500px"; d.style.height = "9px"; chart.append(d); })()`,
    "Room for wider text": `(() => { const b = document.createElement("button"); b.textContent = "Wide words in a small box"; b.style.fontSize = "16px"; b.style.padding = "4px"; b.style.whiteSpace = "nowrap"; b.style.overflow = "hidden"; b.style.alignSelf = "start"; chart.append(b); b.style.width = b.offsetWidth + 2 + "px"; })()`,
  };
  for (const [rule, act] of Object.entries(problems)) {
    await page.evaluate(() => { document.querySelector("#charts")!.remove(); const next = document.createElement("div"); next.id = "charts"; document.querySelector("main")!.append(next); });
    const failed = await page.evaluate(`(async () => {
      const { table, dashboard } = window.scrutable;
      const made = table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } },
        { m: ["2026-01", "2026-02", "2026-01", "2026-02"], c: ["A", "A", "B", "B"], n: [1, 2, 3, 4] });
      window.board = await dashboard(document.getElementById("charts"), { title: "T", table: made, views: [{ kind: "trend", title: "Count", value: "n", by: "c" }] });
      const failing = () => window.board.check().filter(r => r.result === "failed").map(r => r.rule);
      const before = failing(), root = document.getElementById("charts").shadowRoot, chart = root.querySelector("[data-view]");
      ${act};
      return [before, failing()];
    })()`);
    assert.deepEqual(failed, [[], [rule.trim()]], rule);
  }
  await page.close();
});

test("shapes that are still growing from nothing don't stop the check", async () => {
  const { page, complaints } = await browser.open("/playground/");
  await pick(page, "Bus service");
  // Each one is as flat as a line, right behind some of its picture's words.
  const flat = await page.evaluate(() => [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll("svg text")].flatMap(text => {
    const y = Number(text.getAttribute("y")) - 4, still = { transform: "scaleY(0)", transformOrigin: `0 ${y}px` };
    return [...text.closest("svg")!.querySelectorAll("path, rect, circle")].map(shape => shape.animate([still, still], 1e6));
  }).length);
  assert.ok(flat > 0);
  assert.ok((await check(page)).length > 10);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("checking leaves the page and the focus as they were", async () => {
  const { page } = await browser.open();
  await page.locator("#charts .bar").nth(3).focus();
  const state = () => page.evaluate(() => { const root = document.querySelector("#charts")!.shadowRoot!; return [root.activeElement!.textContent, root.adoptedStyleSheets.length, document.adoptedStyleSheets.length, getComputedStyle(document.documentElement).fontSize, root.host.clientWidth, scrollY]; });
  const before = await state();
  await check(page);
  assert.deepEqual(await state(), before);
  await page.close();
});

test("parts that a filter adds are fixed too, and dark mode starts fresh", async () => {
  const { page } = await browser.open();
  await page.evaluate(() => { const root = document.querySelector("#charts")!.shadowRoot!, extra = new CSSStyleSheet(); extra.replaceSync(".active button, .active .plain { color: #bbbbbb; min-height: 10px; padding: 0; line-height: 1; }"); root.adoptedStyleSheets = [...root.adoptedStyleSheets, extra]; });
  await page.evaluate(() => window.board.filter("department", ["Parks"]));
  const chip = page.locator("#charts .active button").first();
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".active button")!.style.color !== "");
  assert.ok((await chip.boundingBox())!.height >= 24);
  await page.emulateMedia({ colorScheme: "dark" });
  const results = await check(page);
  assert.deepEqual(only(results, "failed"), []);
  assert.ok(["Text contrast", "Target size"].every(rule => only(results, "fixed").includes(rule)));
  await page.close();
});

test("text at twice the size still fits", async () => {
  const { page } = await browser.open("/", { viewport: { width: 1280, height: 900 } });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert.deepEqual((await check(page)).filter(r => r.result === "failed"), []);
  await page.close();
});

/** Words in a chart's picture that run out of their card, or into each other. */
async function crowded(page: Page) {
  const found: string[] = [];
  for (const card of await page.locator("#charts [data-view]").all()) {
    const [edge, all] = await Promise.all([card.evaluate(e => { const { left, right } = e.getBoundingClientRect(); return { left, right }; }), letters(card.locator("svg text"))]), words = all.filter(w => w.right > w.left);
    words.forEach((a, i) => {
      const space = (a.bottom - a.top) / 3;
      if (a.left < edge.left || a.right > edge.right) found.push(`${a.text} leaves its card`);
      for (const b of words.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - space && b.top < a.bottom - space) found.push(`${a.text} covers ${b.text}`);
    });
  }
  return found;
}
const ZOOMS = { "zoomed to 200%": { width: 640, scale: 2 }, "zoomed to 400%": { width: 320, scale: 4 }, "text at 200%": { width: 1280, scale: 1, text: "200%" }, "text at 200% on a phone": { width: 390, scale: 1, text: "200%" } };
for (const [name, { width, scale, ...more }] of Object.entries(ZOOMS)) test(`every sample works ${name}`, async () => {
  // What a 1,280-pixel window does when it's zoomed: fewer pixels for the page, and each one drawn larger.
  const { page, complaints } = await browser.open("/playground/", { viewport: { width, height: 900 / scale }, deviceScaleFactor: scale });
  if ("text" in more) await page.evaluate(size => { document.documentElement.style.fontSize = size; }, more.text);
  for (const { name, title } of SAMPLES) {
    await pick(page, name);
    await page.waitForFunction(title => document.querySelector("#charts")!.shadowRoot!.querySelector(".title")!.textContent === title, title);
    await page.waitForTimeout(150); // The charts are drawn again once they know their new width.
    assert.deepEqual(await crowded(page), []);
    assert.ok(await page.evaluate(() => { const charts = document.querySelector("#charts")!; return charts.scrollWidth <= charts.clientWidth && charts.getBoundingClientRect().right <= innerWidth; }), "nothing needs sideways scrolling");
    assert.ok(await page.evaluate(() => [...document.querySelectorAll("select, button")].every(e => e.getBoundingClientRect().right <= innerWidth)), "the page's own form fits too");
  }
  // The menu still opens on the screen, and its last choice can be reached.
  await page.locator("#charts [aria-expanded=false]", { hasText: "" }).last().click();
  const last = page.locator("#charts .menu:visible button").last();
  await last.scrollIntoViewIfNeeded();
  const box = (await last.boundingBox())!;
  assert.ok(box.x >= 0 && box.x + box.width <= width, "the menu fits across the screen");
  await page.keyboard.press("Escape");
  if (!("text" in more)) assert.deepEqual(await axe(page), []);
  assert.deepEqual(complaints, []);
  await page.close();
});

test("the page's own CSS can't get in", async () => {
  const { page } = await browser.open();
  assert.notEqual(await page.locator("#charts button").first().evaluate(b => getComputedStyle(b).fontSize), "6px");
  await page.close();
});

test("text on a shape is measured against the shape, and borders are measured too", async () => {
  const { page } = await browser.open();
  const plant = (ink: string) => page.evaluate(ink => {
    const picture = document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=trend] .trend > svg")!;
    picture.querySelectorAll(".planted").forEach(e => e.remove());
    const add = (tag: string, props: Record<string, string>, text = "") => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [n, v] of Object.entries({ class: "planted", ...props })) e.setAttribute(n, v); e.textContent = text; picture.append(e); return e as SVGElement; };
    add("rect", { x: "100", y: "50", width: "200", height: "60", fill: "#101070" });
    const text = add("text", { x: "150", y: "85" }, "On a shape");
    text.style.fill = ink;
    return window.board.check().filter(r => r.rule === "Text contrast").map(r => [r.result, text.style.fill])[0]!; // The check draws the chart again at other sizes, so what was planted is gone by now.
  }, ink);
  assert.deepEqual(await plant("rgb(255, 255, 255)"), ["passed", "rgb(255, 255, 255)"]);
  const [result, fixed] = await plant("rgb(20, 20, 90)");
  assert.equal(result, "fixed");
  assert.notEqual(fixed, "rgb(20, 20, 90)");

  // Nothing here can tell whether labels set two colors apart, so the result isn't a pass.
  // The report names the chart in full, however long its title is.
  const long = "Where people came from, and the hours they work now", more = await page.evaluate(title => {
    for (const name of document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".view .name")) name.textContent = title;
    const picture = document.querySelector("#charts")!.shadowRoot!.querySelector("[data-view=trend] .trend > svg")!;
    for (const fill of ["#101070", "#701010"]) { const shape = document.createElementNS("http://www.w3.org/2000/svg", "rect"); for (const [n, v] of Object.entries({ x: "100", y: "50", width: "200", height: "60", fill })) shape.setAttribute(n, v); picture.append(shape); }
    const { result, detail } = window.board.check().find(r => r.rule === "More than color")!;
    return [result, detail.includes(`"${title}"`)];
  }, long);
  assert.deepEqual(more, ["unknown", true]);

  await page.evaluate(() => { document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".opener")!.style.borderColor = "#f4f4f4"; });
  assert.ok(only(await check(page), "fixed").includes("Shape contrast"));
  await page.evaluate(() => { document.querySelector("#charts")!.shadowRoot!.querySelector<HTMLElement>(".find")!.style.borderColor = "#f3f3f3"; });
  assert.match(JSON.stringify(await page.evaluate(() => window.board.check().find(r => r.rule === "Shape contrast"))), /<input>/, "a text field's border counts too");
  await page.close();
});

test("an empty chart isn't a failure, and a hidden one never passes", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    const made = table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, r: { type: "category", label: "Region" }, n: { type: "number", label: "N", format: ",.0f", across: "sum", overTime: "last" } } }, { m: ["2026-01", "2026-02"], c: ["A", "B"], r: ["x", "y"], n: [1, 2] });
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", table: made, filters: ["r"], views: [{ kind: "bars", title: "Kinds", value: "n", by: "c" }] });
    await window.board.filter("r", ["x"]); // Nothing in x on the last date.
  });
  assert.match((await page.locator("#charts [data-summary]").textContent())!, /Nothing matches these filters/);
  assert.deepEqual((await check(page)).filter(r => r.result === "failed"), []);
  await page.evaluate(() => { document.querySelector<HTMLElement>("#charts")!.style.display = "none"; });
  assert.deepEqual((await check(page)).map(r => [r.result, r.rule]), [["unknown", "Charts are showing"]]);
  await page.close();
});

test("checking one dashboard leaves the others, and every scroll position, alone", async () => {
  const { page } = await browser.open();
  const before = await page.evaluate(async () => {
    const charts = document.querySelector<HTMLElement>("#charts")!, box = document.createElement("div"), other = document.createElement("div");
    const root = other.attachShadow({ mode: "open" }), button = document.createElement("button");
    button.textContent = "Other"; root.append(button);
    box.style.cssText = "width: 600px; overflow: auto;"; charts.style.width = "1500px";
    charts.before(box); box.append(charts); document.body.append(other);
    button.focus({ preventScroll: true });
    box.scrollLeft = 700; scrollTo(0, 1e6);
    return [box.scrollLeft, scrollY];
  });
  await check(page);
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#charts")!.parentElement!.scrollLeft, scrollY]), before);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("div")].map(d => d.shadowRoot?.activeElement?.textContent).find(Boolean)), "Other");
  await page.close();
  // Going through a map's places, too.
  const { page: playground } = await browser.open("/playground/", { viewport: { width: 1280, height: 900 } });
  assert.deepEqual(await playground.evaluate(() => { scrollTo(0, 3000); window.board.check(); return [scrollY, document.querySelector("#charts")!.shadowRoot!.querySelectorAll("[data-walk]").length > 0]; }), [3000, true]);
  await playground.close();
});

test("on a page drawn smaller, buttons grow until they're 24 pixels on the screen", async () => {
  const { page } = await browser.open();
  const heights = () => page.evaluate(() => [...document.querySelector("#charts")!.shadowRoot!.querySelectorAll(".bar")].map(b => b.getBoundingClientRect().height));
  await page.evaluate(() => { document.querySelector<HTMLElement>("#charts")!.style.transform = "scale(.6)"; });
  assert.ok((await heights()).every(h => h < 24));
  const results = await page.evaluate(() => window.board.check().filter(r => r.rule === "Target size").map(r => r.result));
  assert.ok(!results.includes("failed"), results.join());
  assert.ok((await heights()).every(h => h >= 24 && h < 26), (await heights()).join());
  await page.close();
});

test("motion of Scrutable's own that takes too long is a failure too", async () => {
  const { page } = await browser.open("/", { reducedMotion: "no-preference" });
  const rule = () => page.evaluate(() => window.board.check().find(r => r.rule === "Nothing keeps moving")!.result);
  assert.equal(await rule(), "passed");
  for (const iterations of [1, Infinity]) {
    await page.evaluate(iterations => { document.querySelector("#charts")!.shadowRoot!.querySelector(".bar")!.animate([{ opacity: 1 }, { opacity: 0.9 }], { id: "scrutable", duration: 5000, iterations }); }, iterations);
    assert.equal(await rule(), "failed");
    await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.getAnimations().forEach(a => a.cancel()));
  }
  await page.close();
});

test("the check says how close each number is, in a table that passes both checkers", async () => {
  for (const [name, options] of SCREENS) {
    const { page, complaints } = await browser.open("/", options);
    await page.evaluate(() => window.board.showCheck());
    const report = page.locator('#charts [aria-label="508 check of every chart"]'), rows = report.locator("tbody tr");
    assert.equal(await page.evaluate(() => document.querySelector("#charts")!.shadowRoot!.activeElement?.getAttribute("aria-label")), "508 check of every chart", name);
    const zoom = rows.filter({ has: page.getByRole("rowheader", { name: /^Zoom/ }) });
    assert.match(await zoom.innerText(), /Pass\s+500% or more, needs 400%/, name);
    // What's needed is in the same place in every row.
    const places = await report.locator(".goal").evaluateAll(all => all.map(g => { const { left, width } = g.parentElement!.getBoundingClientRect(), box = g.getBoundingClientRect(); return Math.round(((box.left + box.right) / 2 - left) / width * 100); }));
    assert.ok(places.length >= 7 && new Set(places).size === 1 && Math.abs(places[0]! - 50) <= 1, `${name}: ${places}`);
    assert.doesNotMatch(await report.innerText(), /person/i, name);
    assert.deepEqual([await axe(page), complaints], [[], []], name);
    const links = await report.getByRole("link").evaluateAll(all => all.map(a => (a as HTMLAnchorElement).href));
    assert.equal(links.length, await rows.count(), "every row goes to its standard");
    assert.ok(links.includes("https://www.w3.org/TR/WCAG22/#contrast-minimum") && links.includes("https://www.w3.org/TR/WCAG22/#name-role-value"), String(links));
    assert.equal(await report.locator("p").count(), 1, "nothing but the count is in sentences");
    assert.ok(await report.evaluate(e => e.scrollWidth <= e.clientWidth), name);
    assert.deepEqual(await axe(page), [], name);
    await page.evaluate(() => window.board.filter("department", ["Parks"]));
    assert.equal(await report.isVisible(), false, "old results go away when the charts change");
    await page.close();
  }
});

test("each measurement matches what's on the page", async () => {
  const { page } = await browser.open("/try");
  type Found = Record<string, [result: string, value: number, said: string]>;
  const [plain, broken] = await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", views: [{ kind: "trend", title: "Count", value: "n", by: "c" }],
      table: table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01", "2026-02", "2026-01", "2026-02"], c: ["A", "A", "B", "B"], n: [1, 2, 3, 4] }) });
    const root = document.getElementById("charts")!.shadowRoot!, chart = root.querySelector<HTMLElement>("[data-view]")!, measured = () => Object.fromEntries(window.board.check().flatMap(r => r.measure ? [[r.rule, [r.result, r.measure.value, r.measure.said]]] : []));
    const plain = measured(), wide = document.createElement("div"); wide.style.cssText = "height: 9px; width: 560px"; chart.append(wide);
    const unnamed = document.createElement("button"); chart.append(unnamed);
    return [plain, measured()];
  }) as [Found, Found];
  assert.deepEqual([plain.Zoom, plain["In words and as a table"]], [["passed", 5, "500% or more"], ["included", 1, "1 of 1"]]);
  assert.ok(plain["Text contrast"]![1] >= 4.5 && plain["Target size"]![1] >= 24);
  assert.deepEqual(broken.Zoom, ["failed", 2, "200%"], "560 pixels fit at 200%, and not at 300%");
  const [result, value] = broken["Control names"]!, [, before] = plain["Control names"]!;
  assert.deepEqual([result, value], ["failed", before]); assert.match(broken["Control names"]![2], new RegExp(`^${before} of ${before + 1}$`));
  await page.close();
});

test("zoom is tried at no more widths than it takes", async () => {
  const { page } = await browser.open("/", { viewport: { width: 1280, height: 900 } });
  const tried = (least: number) => page.evaluate(least => {
    const root = document.querySelector("#charts")!.shadowRoot!, sheet = new CSSStyleSheet(), before = [...root.adoptedStyleSheets], widths: number[] = [], replace = CSSStyleSheet.prototype.replaceSync;
    sheet.replaceSync(`.board { min-width: ${least}px; }`); root.adoptedStyleSheets = [...before, sheet];
    CSSStyleSheet.prototype.replaceSync = function (css) { const width = /:host { width: ([\d.]+)px/.exec(css); if (width) widths.push(Math.round(Number(width[1]))); replace.call(this, css); };
    try { return [window.board.check().find(r => r.rule === "Zoom")!.measure!.said, widths.filter(w => w !== Math.floor(root.host.clientWidth / 2))]; }
    finally { CSSStyleSheet.prototype.replaceSync = replace; root.adoptedStyleSheets = before; }
  }, least);
  assert.deepEqual(await tried(0), ["500% or more", [320, 256]]);
  assert.deepEqual(await tried(400), ["300%", [320, 427]], "it stops at the first width that fits");
  assert.deepEqual(await tried(1000), ["100%", [320, 427, 640, 853]]);
  await page.setViewportSize({ width: 320, height: 700 });
  assert.deepEqual(await tried(0), ["500% or more", [320, 256]], "on a phone, 200% is the same width as 400%");
  await page.close();
});

test("order is really checked: what's read first is shown first", async () => {
  const { page } = await browser.open("/", { viewport: { width: 1280, height: 900 } });
  const failing = (act: string) => page.evaluate(`(() => { const root = document.querySelector("#charts").shadowRoot, sheet = new CSSStyleSheet(), before = [...root.adoptedStyleSheets]; sheet.replaceSync(${JSON.stringify(act)}); root.adoptedStyleSheets = [...before, sheet]; const found = window.board.check().filter(r => r.result === "failed").map(r => r.rule); root.adoptedStyleSheets = before; return found; })()`);
  assert.deepEqual(await failing(""), []);
  assert.ok((await failing(".view:last-child { grid-row: 1; }") as string[]).includes("Reading order"), "the last chart is shown first");
  await page.evaluate(() => { const sheet = new CSSStyleSheet(), root = document.querySelector("#charts")!.shadowRoot!; sheet.replaceSync(".view:last-child { grid-row: 1; }"); root.adoptedStyleSheets.push(sheet); });
  assert.match((await check(page)).find(r => r.rule === "Reading order")!.detail, /^".+" is shown before ".+", and read after it/, "it names both");
  await page.evaluate(() => { document.querySelector("#charts")!.shadowRoot!.adoptedStyleSheets.pop(); });
  assert.ok((await failing(".tools > button:last-of-type { position: relative; } .tools { direction: rtl; }") as string[]).includes("Keyboard order"), "the buttons are shown backward");
  await page.close();
});

test("the results stay when there's less room, and closing them puts focus back", async () => {
  const { page, complaints } = await browser.open("/", { viewport: { width: 1200, height: 900 } });
  const report = page.locator('#charts [aria-label="508 check of every chart"]'), menu = page.locator("#charts .tools [title=Menu]").first(), detail = report.getByRole("link", { name: /^Learn/ }).first();
  const focused = () => page.evaluate(() => { const { activeElement } = document.querySelector("#charts")!.shadowRoot!; return activeElement?.getAttribute("title") ?? activeElement?.className ?? ""; });
  const open = async () => { await menu.click(); await page.locator("#charts").getByRole("button", { name: "Check 508", exact: true }).click(); await page.locator("#charts").getByRole("button", { name: "Check every chart, and zoom" }).click(); };
  await open();
  await detail.focus();
  // A scrollbar takes about this much.
  await page.setViewportSize({ width: 1185, height: 900 });
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(await report.isVisible(), true, "zooming in to read them doesn't take them away");
  await page.keyboard.press("Escape");
  assert.deepEqual([await report.isVisible(), await focused()], [false, "Menu"]);
  await open();
  await report.getByRole("button", { name: "Close" }).click();
  assert.deepEqual([await report.isVisible(), await focused()], [false, "Menu"]);
  await page.evaluate(() => { (document.querySelector("#charts")!.shadowRoot!.activeElement as HTMLElement).blur(); window.board.showCheck(); });
  await detail.focus();
  await page.evaluate(() => window.board.look({ mode: "dark" }));
  assert.deepEqual([await report.isVisible(), await focused(), complaints], [false, "board", []], "focus is never lost with them");
  await page.close();
});

test("in forced colors, a bar is still filled, and its line still shows", async () => {
  const { page } = await browser.open("/", { forcedColors: "active" });
  await page.evaluate(() => window.board.showCheck());
  const [back, fill, goal] = await page.evaluate(() => [".meter", ".meter .fill", ".meter .goal"].map(which => getComputedStyle(document.querySelector("#charts")!.shadowRoot!.querySelector(which)!).backgroundColor));
  assert.equal(new Set([back, fill, goal]).size, 3, `${back}, ${fill}, ${goal}`);
  await page.close();
});

test("the results stay open when a scroll bar takes some room or people zoom in, and focus is never lost with them", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1000, height: 700 } });
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable;
    window.board = await dashboard(document.getElementById("charts")!, { title: "T", filters: ["c"], views: [{ kind: "number", title: "Count", value: "n" }], table: table({ source: "T", asOf: "2026-01", date: "m", columns: { m: { type: "date", label: "Month" }, c: { type: "category", label: "Kind" }, n: { type: "number", label: "Count", format: ",.0f", across: "sum", overTime: "sum" } } }, { m: ["2026-01", "2026-01"], c: ["A", "B"], n: [1, 2] }) });
  });
  const report = page.locator('#charts [aria-label="508 check of every chart"]'), settled = () => page.waitForTimeout(100);
  const focused = () => page.evaluate(() => { const { activeElement } = document.querySelector("#charts")!.shadowRoot!; return activeElement && (activeElement.matches(".board") ? "board" : activeElement.textContent); });
  await page.evaluate(() => window.board.showCheck());
  assert.ok(Math.abs((await report.boundingBox())!.y) <= 2, "it starts with its first words, even when it's taller than the window");
  await report.getByRole("link", { name: /^Learn/ }).first().focus();
  // The results make the page longer, so on Windows a scroll bar takes 15 pixels as they show. At twice the zoom, half of the window is left.
  for (const [width, height] of [[985, 700], [500, 350]] as const) {
    await page.setViewportSize({ width, height }); await settled();
    assert.deepEqual([await report.isVisible(), await focused()], [true, "Learn"], `${width} pixels wide`);
  }
  await page.evaluate(() => window.board.filter("c", ["A"]));
  assert.deepEqual([await report.isVisible(), await focused()], [false, "board"], "a filter closes it");
  await page.evaluate(() => window.board.showCheck()); await page.evaluate(() => window.board.look({ textures: true }));
  assert.deepEqual([await report.isVisible(), await focused()], [false, "board"], "a new look closes it");
  await page.evaluate(() => window.board.showCheck()); await page.keyboard.press("Escape");
  assert.deepEqual([await report.isVisible(), await focused()], [false, "board"], "Escape closes it");
  await page.close();
});

test("charts that are there and can't be seen never pass", async () => {
  const { page } = await browser.open();
  for (const [name, value] of [["visibility", "hidden"], ["contentVisibility", "hidden"], ["display", "none"]] as const) {
    await page.evaluate(([name, value]) => { document.querySelector<HTMLElement>("#charts")!.style[name] = value; }, [name, value] as const);
    assert.deepEqual((await check(page)).map(r => [r.result, r.rule]), [["unknown", "Charts are showing"]], name);
    await page.evaluate(name => { document.querySelector<HTMLElement>("#charts")!.style[name] = ""; }, name);
  }
  await page.close();
});

test("a number never says more than the check knows", async () => {
  const { page } = await browser.open();
  const found = (act: string, rule: string) => page.evaluate(`(() => { const root = document.querySelector("#charts").shadowRoot; ${act}; const r = window.board.check().find(r => r.rule === ${JSON.stringify(rule)}); return [r.result, r.measure?.said]; })()`);
  assert.deepEqual(await found(`root.querySelector(".view").animate([{ opacity: 1 }, { opacity: 0.99 }], { duration: 500, iterations: Infinity })`, "Nothing keeps moving"), ["failed", "It never stops"]);
  assert.deepEqual(await found(`root.querySelector(".title").style.color = "color(display-p3 0 0 0)"`, "Text contrast"), ["failed", undefined], "a color that can't be read has no number, and the others don't stand for it");
  await page.close();
});

test("shapes are told apart by their patterns, whatever order they're drawn in", async () => {
  const { page } = await browser.open("/playground/");
  const unknown = (name: string, title: string, textures: boolean) => page.evaluate(async ([name, title, textures]) => {
    [...document.querySelectorAll<HTMLElement>("section .choices label")].find(l => l.textContent!.includes(name))!.click();
    const root = document.querySelector("#charts")!.shadowRoot!;
    for (let i = 0; i < 100 && ![...root.querySelectorAll(".view .name")].some(n => n.textContent === title); i++) await new Promise(done => setTimeout(done, 50));
    if (textures) document.documentElement.dataset.textures = "on"; else delete document.documentElement.dataset.textures;
    await new Promise(requestAnimationFrame);
    const card = [...root.querySelectorAll(".view")].find(v => v.querySelector(".name")!.textContent === title)!;
    [...card.querySelectorAll<HTMLElement>(".menu button")].find(b => b.textContent === "Check 508")!.click();
    const row = [...card.querySelectorAll(".checked tbody tr")].find(r => r.textContent!.startsWith("More than color"))!;
    return [row.querySelector(".pill")!.textContent];
  }, [name, title, textures] as const);
  assert.deepEqual(await unknown("Bus service", "Every route at a glance", false), ["Pass"], "a line has no inside, so it isn't a second color");
  assert.deepEqual(await unknown("City jobs", "Courses people took", false), ["Not known"]);
  assert.deepEqual(await unknown("City jobs", "Courses people took", true), ["Pass"], "a dot with no pattern doesn't undo its shape's");
  assert.deepEqual(await unknown("City jobs", "Where employees grew up", true), ["Pass"], "a shaded map has dots");
  assert.deepEqual(await unknown("City jobs", "City nearest to where they grew up", true), ["Not known"]);
  await page.close();
});
