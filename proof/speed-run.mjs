// Runs the speed page in a real browser and prints the results. Half of 300 ms stands in for an office laptop.
import os from "node:os";
import { chromium } from "playwright";
import { serve } from "./serve.ts";

/** A page with 100 charts has a goal of its own. */
const TARGET = { 100000: 50, 1000000: 150, 5000000: 150 }, targetOf = r => r.charts === "many" ? 100 : TARGET[r.rows], load = () => os.loadavg()[0].toFixed(0);
const { server, address } = await serve(), browser = await chromium.launch(), page = await browser.newPage();
await page.goto(`${address}/speed`);
console.log(`${os.cpus()[0].model}, ${os.cpus().length} cores. Load ${load()} before.`);
const results = await page.evaluate(() => window.run());
for (const r of results) console.log(
  `${r.rows.toLocaleString().padStart(9)} ${r.kind.padEnd(7)} ${r.charts.padEnd(6)} kept ${r.kept.toLocaleString().padStart(9)}  load ${(r.load / 1000).toFixed(1)} s  middle ${r.middle.toFixed(0)}  95% ${r.most.toFixed(0)}  slowest ${r.slowest.ms.toFixed(0)} (${r.slowest.what})  quietest-run worst ${r.best.toFixed(0)} ms  ${r.most <= targetOf(r) ? "meets" : "MISSES"} ${targetOf(r)} ms`);
console.log(`Load ${load()} after.${load() > os.cpus().length ? " The computer was busy, so these are slower than they should be." : ""}`);
await browser.close(); server.close();
