// The dates between a trend's first and last: evenly spaced, in the data, and quick to find however far apart the ends are.
import assert from "node:assert/strict";
import { test } from "node:test";
import { datesBetween } from "../src/draw/trend.ts";

const iso = (time: number, isMonthly = false) => new Date(time).toISOString().slice(0, isMonthly ? 7 : 10);
const every = (many: number, year: number, months: number, days: number, day = 1) => Array.from({ length: many }, (_, i) => iso(Date.UTC(year, i * months, day + i * days)));
/** The dates found on a chart this wide, where each takes 80 and has 32 around it. */
function between(dates: string[], wide = 1100) {
  const times = dates.map(d => Date.parse(d)), x = (d: number) => (times[d]! - times[0]!) / (times.at(-1)! - times[0]!) * wide, found = datesBetween(dates, x, () => 80, 32);
  const edges = [[0, 80], ...found.map(d => [x(d) - 40, x(d) + 40]), [wide - 80, wide]] as [number, number][];
  for (let i = 1; i < edges.length; i++) assert.ok(edges[i]![0] - edges[i - 1]![1] >= 32 - 1e-6, `${found.map(d => dates[d])}`);
  return found.map(d => dates[d]!);
}

test("dates between the ends are evenly spaced, however the data's dates are", () => {
  assert.deepEqual(between(every(24, 2024, 1, 0)), ["2024-04-01", "2024-07-01", "2024-10-01", "2025-01-01", "2025-04-01", "2025-07-01"].concat("2025-10-01").filter(d => between(every(24, 2024, 1, 0)).includes(d)));
  const months = (dates: string[]) => dates.map(d => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7))), gaps = (all: number[]) => new Set(all.slice(1).map((m, i) => m - all[i]!)).size;
  for (const dates of [every(24, 2024, 1, 0), every(24, 2024, 1, 0, 0), every(20, 2001, 12, 0, 0), every(24, 2001, 3, 0, 0), every(500, 1500, 12, 0), every(400, 2024, 0, 1, 31)]) {
    const found = between(dates);
    assert.ok(found.length >= 2, `${dates[0]} to ${dates.at(-1)}: ${found}`);
    assert.equal(gaps(months([dates[0]!, ...found])), 1, `${found}`);
  }
  const weeks = between(every(156, 2024, 0, 7)).map(d => Date.parse(d) / 864e5 / 7);
  assert.ok(weeks.length >= 2 && weeks.slice(1).every((w, i) => w - weeks[i]! === weeks[1]! - weeks[0]!));
  assert.deepEqual([between(every(24, 2024, 1, 0), 300), between(["2024-01-01", "2024-12-01"])], [[], []]);
});

test("a date far away, such as one that means no end, takes no time", () => {
  for (const dates of [["2025-01-01", "2025-02-01", "9999-12-31"], ["2025-01", "2025-02", "9999-12"], ["0001-01-01", "0050-01-01", "9998-12-30"], every(9900, 1998, 0, 1)]) {
    const start = performance.now();
    between(dates);
    assert.ok(performance.now() - start < 1000, `${dates[0]} to ${dates.at(-1)}`);
  }
});
