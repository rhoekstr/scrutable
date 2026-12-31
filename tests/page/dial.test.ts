// The gauge and the level: where they put things, what they say, and how they move.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, said, SCREENS, start } from "./open.ts";

let browser: Awaited<ReturnType<typeof start>>;
before(async () => { browser = await start(); });
after(() => browser.stop());

type Data = Record<string, (number | null)[]>;
/** Two areas, a year apart. Everything in South is ten times what's in North, except the rate. */
const NORTH: Data = { n: [80, 88], of: [100, 100], money: [3.1e6, 4.2e6], net: [12, -35], none: [null, null], few: [30, 40] };
const show = (page: Page, views: object[], north: Data = NORTH, hide?: object) => page.evaluate(async ({ views, north, hide }) => {
  const { table, dashboard } = window.scrutable, number = (label: string, format = ",.0f") => ({ type: "number", label, format, across: "sum", overTime: "last" }) as const;
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Dials", views: views as DashboardSpec["views"], filters: ["area"],
      table: table({ source: "Test", asOf: "2026-04-30", date: "day", ...hide, columns: { day: { type: "date", label: "Day" }, area: { type: "category", label: "Area" }, n: number("Cases"), of: number("Out of"), money: number("Budget", "$,.1f millions"), net: number("Net change"), none: number("Empty"), few: number("Few") },
        rates: { rate: { label: "On time", format: ".1%", divide: ["n", "of"] }, low: { label: "Late", format: ".1%", divide: ["few", "of"] } } } as Parameters<typeof table>[0],
      { day: ["2025-04", "2026-04", "2025-04", "2026-04"], area: ["North", "North", "South", "South"], ...Object.fromEntries(Object.entries(north).map(([name, values]) => [name, [...values, ...values.map(v => v === null ? null : v * 10)]])) }) });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, north, hide });
const says = (page: Page) => page.locator("#charts .view p.caveats").last().textContent();
const gauge = { kind: "gauge", title: "Gauge" }, level = { kind: "level", title: "Level" }, both = [{ ...gauge, value: "rate", target: { min: 0.9 }, earlier: true }, { ...level, value: "rate", target: { min: 0.9 }, earlier: true }];

/** How far around the ring its end is, from 0 to 1, and what the two ends say. */
const ring = (page: Page) => page.locator("#charts .gauge > svg").evaluate(svg => {
  const n = getComputedStyle(svg.querySelector(".value")!).getPropertyValue("d").match(/-?[\d.]+(e-?\d+)?/g)!.map(Number), share = (x: number, y: number) => 1 - Math.abs(Math.atan2(y, x)) / Math.PI;
  return { from: share(n[0]!, n[1]!), to: share(n[19]!, n[20]!), ends: [...svg.querySelectorAll("text")].map(t => t.textContent) };
});
const bubble = (page: Page) => page.locator("#charts .level > svg").evaluate(svg => {
  // Without the line around each shape, which Firefox counts in its other box.
  const box = (e: Element) => { const { x, width } = (e as SVGGraphicsElement).getBBox(), place = (e as SVGGraphicsElement).getScreenCTM()!, [left, right] = [x, x + width].map(x => new DOMPoint(x, 0).matrixTransform(place).x) as [number, number]; return { left, right, width: right - left }; }, { left, right } = box(svg.querySelector(".value")!), lines = [...svg.querySelectorAll(".limit")].map(l => box(l).left + box(l).width / 2), tube = box(svg.querySelector(".tube")!);
  return { left, right, middle: (left + right) / 2, lines, tube: [tube.left, tube.right] as const, ends: [...svg.querySelectorAll("text")].map(t => t.textContent) };
});
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) < by, `${a} should be near ${b}`);

test("a gauge starts at zero, and is always long enough for every number on it", async () => {
  const { page } = await browser.open("/try");
  for (const [view, from, to, ends] of [
    [{ value: "low" }, 0, 0.4, ["0.0%", "100.0%"]],
    [{ value: "rate" }, 0, 0.88, ["0.0%", "100.0%"]], [{ value: "rate", scale: { from: 0.5 } }, 0, 0.76, ["50.0%", "100.0%"]],
    [{ value: "net" }, 0.23, 1, ["−500", "0"]], // Starts from zero, and fills to the left.
    [{ value: "net", earlier: true }, 115 / 650, 500 / 650, ["−500", "150"]],
    [{ value: "money", scale: { to: 1e6 } }, 0, 46.2 / 60, ["$0.0M", "$60.0M"]], [{ value: "money", scale: { from: 5e7, to: 6e7 } }, 0, 46.2 / 60, ["$0.0M", "$60.0M"]],
  ] as const) {
    assert.equal(await show(page, [{ ...gauge, ...view }]), "");
    const found = await ring(page);
    near(found.from, from); near(found.to, to);
    assert.deepEqual(found.ends, ends);
  }
  await page.close();
});

test("the bubble is between the lines exactly when the target is met", async () => {
  const { page } = await browser.open("/try");
  for (const target of [{ min: 90 }, { max: 90 }, { min: 80, max: 95 }, { min: 88, max: 88 }]) for (const n of [20, 79, 79.99, 80, 88, 89, 89.99, 90, 90.01, 91, 95, 96, 400]) {
    assert.equal(await show(page, [{ ...level, value: "n", target: { ...target } }], { ...NORTH, n: [1, n / 11] }), "");
    const { left, right, lines, tube } = await bubble(page), { min = -Infinity, max = Infinity } = target as { min?: number; max?: number };
    const [low, high] = min === -Infinity ? [-Infinity, lines[0]!] : max === Infinity ? [lines[0]!, Infinity] : [lines[0]!, lines[1]!];
    assert.equal(left > low && right < high, n >= min && n <= max, `${n} with ${JSON.stringify(target)}`);
    assert.ok(left >= tube[0] && right <= tube[1], `${n} is inside the tube`);
    assert.match((await says(page))!, n >= min && n <= max ? /^(Meets|Within)/ : n < min ? /below the/ : /above the/);
    // What's shaded is what meets it, up to the lines or the round ends.
    const good = await page.locator("#charts .level .good").evaluate(g => { const { x, width } = (g as SVGPathElement).getBBox(), place = (g as SVGPathElement).getScreenCTM()!; return [x, x + width].map(x => new DOMPoint(x, 0).matrixTransform(place).x); }); // Firefox counts the line around it in its other box.
    near(good[0]!, min === -Infinity ? tube[0] : lines[0]!, 1.5); near(good[1]!, max === Infinity ? tube[1] : lines.at(-1)!, 1.5);
  }
  await page.close();
});

test("a level says how far off the number is, in the units of the number", async () => {
  const { page } = await browser.open("/try");
  for (const [view, note, words] of [
    [{ value: "rate", target: { min: 0.9 } }, "−2.0 points", "2.0 points below the minimum of 90.0 percent."],
    [{ value: "rate", target: { min: 0.8 } }, "+8.0 points", "Meets the minimum of 80.0 percent, with 8.0 points to spare."],
    [{ value: "rate", target: { max: 0.88 } }, "Level", "Within the maximum of 88.0 percent."],
    [{ value: "money", target: { min: 1e7, max: 5e7 } }, "", "Within the target range of 10.0 million dollars to 50.0 million dollars."],
    [{ value: "n", compare: "of" }, "−132", "132 below out of."],
    [{ value: "net", earlier: true }, "▼ 517", "Down 517 from 132 in Apr 2025."],
    [{ value: "rate", target: { min: 0.9 }, earlier: true }, "−2.0 points", "2.0 points below the minimum of 90.0 percent. Up 8.0 points from 80.0 percent in Apr 2025."],
  ] as const) {
    assert.equal(await show(page, [{ ...level, ...view }]), "");
    assert.equal(await page.locator("#charts .change").textContent(), note);
    assert.equal(await says(page), words);
  }
  // The ends stay put for small changes, and an app can choose them.
  assert.deepEqual((await bubble(page)).ends, ["−10.0 points", "+10.0 points"]);
  await show(page, [{ ...level, value: "rate", target: { min: 0.9 }, reach: 0.05 }]);
  assert.deepEqual((await bubble(page)).ends, ["−5.0 points", "+5.0 points"]);
  await page.close();
});

test("what the marks mean is at the bottom left of every card, and goes away with the chart", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 1200, height: 900 } }), target = { min: 5 };
  await show(page, [{ ...gauge, value: "n", target }, { ...level, value: "n", target }, { kind: "number", title: "One", value: "n", target }, { kind: "bars", title: "Areas", value: "n", by: "area", target }]);
  const places = await page.locator("#charts .view").evaluateAll(all => all.map(view => { const [card, name, key] = [view, view.querySelector(".name")!, view.querySelector(".marks li")!].map(e => e.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect]; return [Math.round(key.left - name.left), Math.round(card.bottom - key.bottom)]; }));
  assert.equal(places.length, 4);
  for (const place of places) assert.deepEqual(place, [0, places[0]![1]]);
  const one = page.locator("#charts .view").first();
  await one.getByRole("button", { name: /table/i }).click();
  assert.equal(await one.locator(".marks").isVisible(), false);
  await page.close();
});

test("without the numbers it needs, each one says why and draws only what's true", async () => {
  const { page } = await browser.open("/try"), shapes = (kind: string) => page.locator(`#charts .${kind} > svg:not([hidden]) .value`).count();
  await show(page, [{ ...gauge, value: "none", target: { min: 5 } }]);
  assert.equal(await shapes("gauge"), 0);
  assert.equal(await page.locator("#charts .marks").textContent(), "Minimum: 5");
  assert.equal(await page.locator("#charts .marks .limit").count(), 1);
  assert.match((await says(page))!, /missing/);
  await show(page, [{ ...level, value: "none", target: { min: 5 } }]);
  assert.equal(await shapes("level"), 0);
  // A fixed target for everything is wrong for one area.
  await show(page, [{ ...gauge, value: "n", target: { min: 900 } }, { ...level, value: "n", target: { min: 900 } }]);
  await page.evaluate(() => window.board.filter("area", ["North"]));
  assert.equal(await shapes("gauge"), 1); assert.equal(await shapes("level"), 0);
  assert.match((await says(page))!, /target is for the unfiltered total/);
  assert.equal(await page.locator("#charts [data-view=level] .marks").textContent(), "", "the key names only what's drawn");
  // Columns can put a minimum above its maximum, and then nothing meets it.
  await show(page, [{ ...gauge, value: "n", target: { min: "of", max: "few" } }, { ...level, value: "n", target: { min: "of", max: "few" } }]);
  assert.equal(await shapes("level"), 0); assert.equal(await page.locator("#charts .good").count(), 0);
  assert.equal(await says(page), "Where a minimum is above its maximum, there's no target to meet.");
  await show(page, both, { ...NORTH, n: [0, 0] }, { hide: { below: 5, count: "n" } });
  assert.deepEqual(await page.locator("#charts .number").allTextContents(), ["Hidden", "Hidden"]);
  assert.equal(await shapes("gauge") + await shapes("level"), 0);
  assert.doesNotMatch((await page.locator("#charts .marks").first().textContent())!, /Prior Year/);
  await page.close();
});

test("settings that can't work are refused in plain words", async () => {
  const { page } = await browser.open("/try");
  for (const [view, why] of [
    [{ ...gauge, value: "n", by: "area" }, /is a Gauge, so it can't be split by "area"/], [{ ...level, value: "n" }, /needs something to be level with/], [{ ...level, value: "n", reach: 0, earlier: true }, /above zero/],
    [{ ...gauge, value: "n", scale: { from: 5, to: 5 } }, /has to end above where it starts, which is 5/], [{ ...gauge, value: "n", scale: { to: "9" } }, /Use numbers/], [{ ...gauge, value: "n", scale: { min: 5 } }, /has "min", which isn't a setting/],
    [{ ...gauge, value: "n", reach: 5 }, /is a Gauge, which can't have a reach\. Use level\./], [{ ...level, value: "n", scale: {} }, /can't have a scale\. Use distribution, density, heat, map or gauge\./],
    [{ ...gauge, value: "n", projection: { value: "of" } }, /can't have projections\. Use trend\./], [{ kind: "overlap", title: "Donut", value: "n", by: "area", target: { min: 1 } }, /is an Overlap, which can't have a target\. Use trend, bars, number, gauge or level\./],
  ] as [object, RegExp][]) assert.match(await show(page, [view]), why);
  await page.close();
});

for (const [name, screen] of SCREENS) test(`both checkers pass a gauge and a level: ${name}`, async () => {
  const { page, complaints } = await browser.open("/try", screen);
  for (const setting of ["", "contrast", "textures"]) {
    await page.evaluate(setting => { delete document.documentElement.dataset.textures; if (setting) document.documentElement.dataset[setting] = setting === "contrast" ? "high" : "on"; }, setting);
    assert.equal(await show(page, [...both, { ...gauge, value: "money", title: "Gauge 2", target: { min: 3e7, max: 4e7 } }, { ...level, value: "money", title: "Level 2", target: { min: 3e7, max: 4e7 } }, { ...gauge, value: "net", title: "Gauge 3", earlier: true }, { ...level, value: "n", title: "Level 3", compare: "of" }]), "");
    assert.deepEqual(await page.evaluate(() => window.board.check().filter(r => r.result === "failed" || r.rule === "More than color").map(r => [r.result, r.detail])), [["passed", "Lines and shapes with their own colors have their own patterns too."]]);
    assert.deepEqual(await axe(page), []);
  }
  assert.deepEqual(complaints, []);
  await page.close();
});

test("a change too small to write doesn't say above when it's down", async () => {
  const { page } = await browser.open("/try");
  await page.evaluate(async () => {
    const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "last" }) as const;
    window.board = await dashboard(document.getElementById("charts")!, {
      title: "Small", views: [{ kind: "number", title: "Rate", value: "rate", earlier: true }],
      table: table({ source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, part: number("Part"), whole: number("Whole") }, rates: { rate: { label: "Rate", format: ".1%", divide: ["part", "whole"] } } }, { month: ["2025-12", "2026-12"], part: [50001, 50000], whole: [100000, 100000] }),
    });
    window.board.dates("2026-12", "2026-12");
  });
  await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector(".change")?.textContent);
  assert.equal(await page.locator("#charts .change").textContent(), "▼ less than 0.1 points");
  await page.close();
});

test("the number is inside the ring only when it fits there", async () => {
  for (const [viewport, zoom] of [[{ width: 1200, height: 800 }, "100%"], [{ width: 320, height: 640 }, "100%"], [{ width: 700, height: 640 }, "200%"]] as const) {
    const { page } = await browser.open("/try", { viewport });
    await page.evaluate(zoom => { document.documentElement.style.fontSize = zoom; }, zoom);
    for (const value of ["rate", "money", "net"]) for (const scale of [1, 1e5]) {
      await show(page, [{ ...gauge, value, earlier: true }], value === "rate" ? NORTH : { ...NORTH, [value]: NORTH[value]!.map(v => v! * scale) });
      const { far, hole, below } = await page.locator("#charts .gauge").evaluate(dial => {
        const svg = dial.querySelector("svg")!, whole = svg.querySelector(".rail")!.getBoundingClientRect(), middle = [whole.left + whole.width / 2, whole.bottom] as const, range = document.createRange();
        const corners = [...dial.querySelectorAll(".figure p:not([hidden])")].flatMap(p => { range.selectNodeContents(p); const b = range.getBoundingClientRect(); return [[b.left, b.top], [b.right, b.top]] as const; });
        return { far: Math.max(...corners.map(([x, y]) => Math.hypot(x - middle[0], y - middle[1]))), hole: whole.width / 2 - 1.5 * parseFloat(getComputedStyle(document.documentElement).fontSize), below: !dial.querySelector(".inside.figure") };
      });
      assert.ok(below || far < hole, `${value} at ${viewport.width}: ${far} in ${hole}`);
    }
    await page.close();
  }
});

const stopAt = (page: Page, share: number) => page.evaluate(share => { for (const a of document.querySelector("#charts")!.shadowRoot!.getAnimations()) { a.pause(); a.currentTime = share * Number(a.effect!.getTiming().duration); } }, share);
const act = (page: Page, code: string) => page.evaluate(`(async () => { await ${code}; await new Promise(done => requestAnimationFrame(() => setTimeout(done))); })()`);

test("both start at the earlier number, and carry on from wherever they are", async () => {
  const { page } = await browser.open("/try", { reducedMotion: "no-preference" }), data = { ...NORTH, n: [40, 88] };
  await page.evaluate(() => { const real = Element.prototype.animate; Element.prototype.animate = function (...all) { const made = real.apply(this, all); made.pause(); return made; }; });
  await show(page, both, data);
  const early = { ring: (await ring(page)).to, bubble: (await bubble(page)).middle };
  near(early.ring, 0.4);
  const triangle = await page.locator("#charts .level > svg .before").evaluate(p => { const b = p.getBoundingClientRect(); return b.left + b.width / 2; });
  near(early.bubble, triangle, 1);
  await stopAt(page, 1);
  near((await ring(page)).to, 0.88);
  assert.ok((await bubble(page)).middle > early.bubble);

  // North is the same rate, so nothing moves. A change halfway starts from halfway.
  await show(page, [{ ...gauge, value: "n", scale: { to: 1000 } }, { ...level, value: "n", target: { max: 1000 }, reach: 1000 }], data);
  await stopAt(page, 1);
  await act(page, `window.board.filter("area", ["South"])`);
  await stopAt(page, 0.3);
  const half = [(await ring(page)).to, (await bubble(page)).middle] as const;
  assert.ok(half[0] < 0.96 && half[0] > 0.88);
  await act(page, `window.board.filter("area", ["North"])`);
  await stopAt(page, 0);
  near((await ring(page)).to, half[0]); near((await bubble(page)).middle, half[1], 1);
  await page.close();
});

test("the two ends never run into each other, and marks point where they should", async () => {
  const { page } = await browser.open("/try", { viewport: { width: 320, height: 700 } });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await show(page, both);
  for (const kind of ["gauge", "level"]) {
    const [first, last] = await page.locator(`#charts .${kind} > svg text`).evaluateAll(all => all.map(t => { const { left, right, top, bottom } = t.getBoundingClientRect(); return { left, right, top, bottom }; }));
    assert.ok(first!.right <= last!.left || first!.bottom <= last!.top + 4, `${kind}: ${JSON.stringify([first, last])}`);
  }
  // The triangle's tip is the closest part of it to the middle of the ring.
  const [tip, base] = await page.locator("#charts .gauge > svg .before").evaluate(path => { const m = (path as SVGPathElement).getCTM()!, svg = (path as SVGPathElement).ownerSVGElement!.getCTM?.() ?? new DOMMatrix(), at = (x: number, y: number) => { const p = new DOMPoint(x, y).matrixTransform(m).matrixTransform(svg.inverse()); return Math.hypot(p.x, p.y); }; return [at(0, -6), at(5, -15)]; });
  assert.ok(tip! < base!, `${tip} ${base}`);
  await page.close();
});

test("a filter's announcement says the new number, once", async () => {
  const { page } = await browser.open("/try");
  await show(page, both);
  await page.evaluate(() => window.board.filter("area", ["North"]));
  await page.waitForFunction(() => /On time: 88\.0 percent/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!));
  assert.equal((await said(page))!.match(/On time/g)!.length, 1);
  await page.close();
});
