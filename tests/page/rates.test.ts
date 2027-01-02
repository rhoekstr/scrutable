// What charts say about the rows that a percent or an average leaves out.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DashboardSpec } from "../../src/index.ts";
import { axe, failed, startOnce, view } from "./open.ts";

const browser = startOnce();
const show = (page: Page, hide?: object) => page.evaluate(async hide => {
  const { table, dashboard } = window.scrutable, number = (label: string) => ({ type: "number", label, format: ",.0f", across: "sum", overTime: "sum" }) as const;
  const rooms = ["Hall", "Studio"], rows = Array.from({ length: 48 }, (_, i) => ({ month: `2026-${String(Math.floor(i / 4) + 1).padStart(2, "0")}`, room: rooms[i % 2]!, people: i === 40 ? null : 70, seats: i === 41 || i === 42 ? null : 100 }));
  const rate = { value: "filled" }, views = [
    { ...rate, kind: "gauge", title: "Gauge", target: { min: 0.7 } }, { ...rate, kind: "trend", title: "Trend" }, { ...rate, kind: "bars", title: "Bars", by: "room" }, { ...rate, kind: "number", title: "Number" },
    { kind: "dual", title: "Dual", values: ["people", "filled"] }, { kind: "number", title: "People", value: "people" }, { kind: "table", title: "Table", by: "room", columns: [{ kind: "number", value: "people" }, { kind: "number", value: "filled" }] },
  ];
  window.board = await dashboard(document.getElementById("charts")!, { title: "Rooms", look: { motion: "reduced" }, filters: ["room"], views: views as DashboardSpec["views"],
    table: table({ source: "Test", asOf: "2026-12-31", date: "month", ...(hide && { hide: hide as never }), columns: { month: { type: "date", label: "Month" }, room: { type: "category", label: "Room" }, people: number("People"), seats: number("Seats") }, rates: { filled: { label: "Seats filled", format: ".1%", divide: ["people", "seats"] } } }, rows) });
}, hide);

test("a chart of a rate says how many rows it leaves out, and its percent is of the rest", async () => {
  const { page, complaints } = await browser.open("/try"); await show(page);
  const left = "This leaves out 3 of the 48 rows in the data, because a number is missing.", said = (title: string) => view(page, title).innerText();
  for (const title of ["Gauge", "Trend", "Bars", "Number"]) { const text = await said(title); assert.ok(text.includes(left), `${title}: ${text}`); assert.doesNotMatch(text, /Some numbers are missing/, title); }
  for (const title of ["Gauge", "Number"]) assert.match(await said(title), /70\.0%/);
  assert.match(await said("Dual"), /Some numbers are missing\. Seats filled leaves out 3 of the 48 rows/); assert.match(await said("People"), /3,290[\s\S]*Some numbers are missing\./); assert.doesNotMatch(await said("People"), /leaves out/);
  assert.match(await said("Table"), /People: some numbers are missing\. Seats filled: this leaves out 3 of the 48 rows/);
  await view(page, "Gauge").getByRole("button", { name: /^Info/ }).click(); await page.getByText("A percent or an average leaves out a row when either of its two numbers is missing.").waitFor(); await page.keyboard.press("Escape");
  assert.deepEqual(await axe(page), []); assert.deepEqual(await failed(page), []); assert.deepEqual(complaints, []); await page.close();
});
test("with small counts hidden, it doesn't say how many rows", async () => {
  const { page } = await browser.open("/try"); await show(page, { below: 2 }); const text = await view(page, "Gauge").innerText();
  assert.match(text, /This leaves out rows in the data, because a number is missing\./); assert.doesNotMatch(text, /48/); await page.close();
});
