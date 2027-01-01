// Where pop-ups open: right beside what's pointed at, on the screen, and never over it. On every kind of chart.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { startOnce } from "./open.ts";
import { cornersOf, placeBeside } from "../../src/draw/place.ts";

const browser = startOnce();

/** Everything that can be pointed at, apart from places along a chart's dates or ranges. */
const PARTS = ".bar, .rod .fill, .phase .box, .goal, .line-name, .piece, [data-link], [data-name], [data-mark]";
/** Points at each part in turn, near its middle and near its edges, and says what's wrong with where the pop-up went. */
async function sweep(page: Page, scope: string, blocks: ScrollLogicalPosition[]) {
  const parts = page.locator(`${scope} :is(${PARTS})`), wrong: string[] = [];
  let tried = 0;
  for (let i = 0; i < await parts.count(); i++) for (const block of blocks) {
    const spots = await parts.nth(i).evaluate((part, block) => {
      part.scrollIntoView({ block, behavior: "instant" });
      const root = part.getRootNode() as ShadowRoot, { left, top, width, height } = part.getBoundingClientRect(), found: [number, number][] = [];
      // Only where this part is on top. A thin line or a bent band has few of these places. A mouse is always on a whole pixel, and a part of one can be on the band beside it.
      for (const down of [0.5, 0.12, 0.88]) for (const across of [0.5, 0.1, 0.9, 0.3, 0.7]) {
        const x = Math.round(left + width * across), y = Math.round(top + height * down);
        if (found.length < 3 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && part.contains(root.elementFromPoint(x, y))) found.push([x, y]);
      }
      return found;
    }, block);
    for (const [x, y] of spots) {
      await page.evaluate(() => document.dispatchEvent(new PointerEvent("pointerdown"))); // Closes the last one at once.
      await page.mouse.move(1, 1); await page.mouse.move(x, y);
      const said = await parts.nth(i).evaluate((part, [x, y]) => {
        const root = part.getRootNode() as ShadowRoot, tip = root.querySelector(".tip:not([hidden])"), name = `${part.closest<HTMLElement>("[data-view]")?.dataset.view ?? "a row that opens:"} ${part.classList} "${part.textContent!.trim().slice(0, 24)}" at ${Math.round(x)}, ${Math.round(y)}`;
        if (!tip) return `${name}: nothing opened`;
        const t = tip.getBoundingClientRect(), whole = part.closest(".bar") ?? part, p = whole.getBoundingClientRect(), all = (part.closest(".slice") ?? whole).getBoundingClientRect(), problems: string[] = [];
        const holds = (px: number, py: number) => px > t.left && px < t.right && py > t.top && py < t.bottom;
        if (holds(x, y)) problems.push("it covers the pointer");
        if (whole instanceof SVGGeometryElement) {
          const back = whole.getScreenCTM()!.inverse();
          for (let px = t.left + 1; px < t.right; px += 4) for (let py = t.top + 1; py < t.bottom; py += 4) if (whole.isPointInFill(new DOMPoint(px, py).matrixTransform(back))) { problems.push("it covers the shape"); px = Infinity; break; }
        } else if (t.left < p.right - 1 && t.right > p.left + 1 && t.top < p.bottom - 1 && t.bottom > p.top + 1) problems.push("it covers the part");
        if (t.left < -1 || t.right > document.documentElement.clientWidth + 1) problems.push("it's off the side of the screen");
        if (t.top < -1 || t.bottom > innerHeight + 1) problems.push("it's off the top or bottom");
        const away = Math.hypot(Math.max(t.left - all.right, 0, all.left - t.right), Math.max(t.top - all.bottom, 0, all.top - t.bottom));
        if (away > 12) problems.push(`it's ${Math.round(away)} pixels away`);
        return problems.length ? `${name}: ${problems.join(", ")}` : "";
      }, [x, y] as const);
      tried++;
      if (said) wrong.push(said);
    }
  }
  return { tried, wrong };
}

// Each has its own page, so they can go at the same time.
describe("pointing at every part of every chart", { concurrency: 4 }, () => {
for (const [name, viewport, blocks] of [["on a wide screen", { width: 1280, height: 900 }, ["center"]], ["at the edges of a wide screen", { width: 1280, height: 900 }, ["start", "end"]], ["on a phone", { width: 390, height: 780 }, ["center"]]] as const)
  test(`a pop-up is beside what it's about and never over it, ${name}`, async () => {
    const { page, complaints } = await browser.open("/playground/#chart-types", { viewport });
    await page.locator("#charts .view").nth(8).waitFor();
    await page.getByRole("button", { name: "Charts: Pay", exact: true }).click(); // The charts in a card count too.
    const { tried, wrong } = await sweep(page, "#charts", [...blocks]);
    assert.ok(tried > 80, String(tried));
    assert.deepEqual(wrong, []);
    assert.deepEqual(complaints, []);
    await page.close();
  });

test("it's the same at full size", async () => {
  const { page } = await browser.open("/playground/#chart-types", { viewport: { width: 1280, height: 900 } });
  await page.locator("#charts .view").nth(8).waitFor();
  for (const kind of ["bars", "stacked", "overlap", "sankey", "trend"]) {
    await page.locator(`#charts [data-view=${kind}]`).first().getByRole("button", { name: /^Full size/ }).click();
    const { tried, wrong } = await sweep(page, "dialog[open]", ["center"]);
    assert.ok(tried > 3, kind);
    assert.deepEqual(wrong, []);
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
  }
  await page.close();
});

});

test("sliding along a chart either way, the pop-up stays off the place it's about and out of the way", async () => {
  const { page } = await browser.open("/playground/#chart-types", { viewport: { width: 1280, height: 900 } });
  await page.locator("#charts .view").nth(8).waitFor();
  for (const kind of ["trend", "dual", "distribution", "density"]) {
    const picture = page.locator(`#charts [data-view=${kind}] .trend > svg`).first();
    await picture.evaluate(p => p.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = (await picture.boundingBox())!;
    for (const way of [1, -1]) {
      const seen = new Set<string>();
      for (let i = 6; i < (kind === "dual" ? 38 : 40); i++) { // The scale's numbers are before that, and the second scale's are after.
        const x = box.x + box.width * (way > 0 ? i : (kind === "dual" ? 43 : 45) - i) / 40;
        await page.mouse.move(x, box.y + box.height * 0.55);
        const at = await page.evaluate(([x, y, kind]) => {
          const tip = document.querySelector("#charts")!.shadowRoot!.querySelector(`[data-view=${kind}] .tip:not([hidden])`), t = tip?.getBoundingClientRect();
          return t && { words: tip!.textContent!, away: Math.hypot(Math.max(t.left - x, 0, x - t.right), Math.max(t.top - y, 0, y - t.bottom)) };
        }, [x, box.y + box.height * 0.55, kind] as const);
        assert.ok(at, `${kind} at ${i}`); // A density's pop-up is beside a whole column, and the pointer can be on its far side.
        assert.ok(at.away > 5 && at.away < (kind === "density" ? 75 : 60), `${kind} at ${i}, going ${way}: ${at.away}`);
        seen.add(at.words);
      }
      assert.ok(seen.size > 9, `${kind} says something new as the pointer goes: ${seen.size}`);
    }
    await page.mouse.move(1, 1);
  }
  await page.close();
});

test("going up and down a list of bars, the pop-up never gets in the way", async () => {
  const { page } = await browser.open("/playground/#chart-types", { viewport: { width: 1280, height: 900 } });
  await page.locator("#charts .view").nth(8).waitFor();
  const card = page.locator("#charts .view:has(.bars:not(.upright))").first(), chart = card.locator(".bars"), rows = chart.locator(".bar"), many = await rows.count();
  await chart.evaluate(c => c.scrollIntoView({ block: "center", behavior: "instant" }));
  const boxes = await Promise.all(Array.from({ length: many }, (_, i) => rows.nth(i).boundingBox())), names = await rows.locator(".label").allTextContents();
  for (const across of [0.2, 0.9]) for (const order of [names.keys(), [...names.keys()].reverse()]) for (const i of order) {
    const { x, y, width, height } = boxes[i]!;
    await page.mouse.move(x + width * across, y + height / 2, { steps: 4 });
    assert.ok(names[i]!.includes((await card.locator(".tip:not([hidden]) .tip-title").textContent())!), names[i]);
  }
  await page.close();
});

test("over or under a row, to a side of a column, the closest side of anything else, and always clear of the pointer", () => {
  const room = { left: 0, right: 1000, top: 0, bottom: 800 }, size = { width: 200, height: 100 }, row = cornersOf({ left: 100, right: 900, top: 300, bottom: 330 });
  assert.deepEqual(placeBeside(row, size, { x: 500, y: 303 }, room), { ...placeBeside(row, size, { x: 500, y: 303 }, room), left: 400, top: 194 }, "the closest side");
  assert.deepEqual(["left", "top"].map(way => placeBeside(row, size, { x: 500, y: 327 }, room, { kind: "row" })[way as "left"]), [512, 336], "past the pointer");
  assert.equal(placeBeside(row, size, { x: 850, y: 327 }, room, { kind: "row" }).left, 638, "or before it, near the edge");
  const column = cornersOf({ left: 490, right: 510, top: 100, bottom: 500 });
  assert.deepEqual(["left", "top"].map(way => placeBeside(column, size, { x: 495, y: 300 }, room, { kind: "column" })[way as "left"]), [516, 312]);
  assert.equal(placeBeside(row, size, { x: 500, y: 327 }, room).top, 336);
  assert.equal(placeBeside(cornersOf({ left: 100, right: 900, top: 20, bottom: 50 }), size, { x: 500, y: 22 }, room).top, 56, "there's no room over it");
  assert.equal(placeBeside(cornersOf({ left: 700, right: 900, top: 300, bottom: 330 }), size, { x: 800, y: 315 }, room, { kind: "name" }).left, 494, "to the left, because the right is full");
  const piece = cornersOf({ left: 450, right: 550, top: 200, bottom: 300 });
  assert.ok(placeBeside(piece, size, { x: 500, y: 290 }, room).top > 300);
  const sideOf = (x: number) => placeBeside(column, size, { x: 500, y: 300 }, room, { kind: "column", clear: { x, y: 300 } }).left > 500;
  assert.deepEqual([sideOf(700), sideOf(300)], [false, true], "a column's box goes to the side away from what should stay in sight");
  const isUnder = (y: number) => placeBeside(row, size, { x: 500, y: 315 }, room, { kind: "row", clear: { x: 500, y } }).top > 330;
  assert.deepEqual([isUnder(500), isUnder(100)], [false, true], "and so does a row's, over or under it");
  assert.notEqual(placeBeside(piece, size, { x: 500, y: 290 }, room, { clear: { x: 500, y: 350 } }).top, 306, "it keeps clear of the donut's middle");
  // A band that goes down to the right. Straight over the pointer would cover the higher end of it.
  const band = [{ x: 0, y: 100 }, { x: 1000, y: 500 }, { x: 1000, y: 540 }, { x: 0, y: 140 }], { left, top } = placeBeside(band, size, { x: 500, y: 320 }, room);
  assert.ok(top + 100 < 100 + left * 0.4 || top > 140 + (left + 200) * 0.4, `${left}, ${top}`);
  const tall = placeBeside(cornersOf({ left: 40, right: 350, top: 0, bottom: 800 }), size, { x: 190, y: 400 }, { ...room, right: 390 });
  assert.ok(tall.top + 100 < 400 || tall.top > 400, "clear of the finger");
});
