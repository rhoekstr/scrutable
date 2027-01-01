// Measures what the playground's "Add it to a page" part shows, and writes playground/measured.json. Takes a few minutes, on a computer that isn't doing much else.
import os from "node:os";
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { sizes } from "../npm/size.ts";
import { serve } from "./serve.ts";

const ROWS = [1e5, 1e6, 5e6], CHARTS = ["linked", "shapes", "flows", "heats", "maps"];
const { server, address } = await serve(), browser = await chromium.launch({ channel: "chromium", args: ["--site-per-process", "--enable-blink-features=ForceEagerMeasureMemory"] }); // Without these, the browser won't say how much memory a page uses, or takes 20 seconds to.
const loads: [rows: number, charts: string, milliseconds: number, megabytes: number][] = [], filters: [rows: number, charts: string, what: string, milliseconds: number][] = [];
type Result = { load: number; used: number; times: { what: string; ms: number }[] };
for (const rows of ROWS) for (const charts of CHARTS) {
  const page = await browser.newPage(); // A new page each time, so that nothing's left in memory from the last one.
  await page.goto(`${address}/speed`);
  const [result] = await page.evaluate(test => (window as unknown as { run(tests: unknown[], withMemory: boolean): Promise<Result[]> }).run([test], true), [rows, "spread", charts]);
  loads.push([rows, charts, Math.round(result!.load), Math.round(result!.used)]);
  for (const { what, ms } of result!.times) filters.push([rows, charts, what, Math.round(ms * 10) / 10]);
  console.log(rows, charts, loads.at(-1)!.slice(2), "busy:", os.loadavg()[0]!.toFixed(0));
  await page.close();
}
const { version } = JSON.parse(await readFile("package.json", "utf8")) as { version: string };
const made = { on: new Date().toLocaleDateString("sv"), version, computer: os.cpus()[0]!.model, browser: `Chromium ${browser.version().split(".")[0]}`, sizes: Object.fromEntries(Object.entries(await sizes()).map(([name, kb]) => [name, Math.round(kb * 10) / 10])), loads, filters };
await writeFile("playground/measured.json", `${JSON.stringify(made).replaceAll("],[", "],\n[")}\n`);
await browser.close(); server.close();
