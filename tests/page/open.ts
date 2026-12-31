// Opens a proof page in a real browser, and notes anything the page complains about.
import { readFile } from "node:fs/promises";
import { chromium, type Page } from "playwright";
import { serve } from "../../proof/serve.ts";
import type { Dashboard } from "../../src/index.ts";

declare global { interface Window { board: Dashboard } }

/** The kinds of screen that both checkers have to pass on. */
export const SCREENS = Object.entries({ light: {}, dark: { colorScheme: "dark" }, phone: { viewport: { width: 320, height: 700 } }, "forced colors": { forcedColors: "active" } } as const);

export async function start(rules?: string) {
  const { server, address, reports } = await serve(0, rules), browser = await chromium.launch();
  return {
    reports,
    /** Charts hold still, unless a test asks to see them move. */
    async open(path = "/", options: Parameters<typeof browser.newPage>[0] = {}) {
      const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce", ...options }), complaints: string[] = [];
      page.setDefaultTimeout(10_000);
      page.on("console", m => { if (["error", "warning"].includes(m.type())) complaints.push(m.text()); });
      page.on("pageerror", e => complaints.push(e.message));
      await page.goto(address + path);
      if (path.startsWith("/try")) await page.waitForFunction(() => "scrutable" in window);
      else if (!path.startsWith("/speed")) await page.waitForFunction(() => "board" in window);
      return { page, complaints };
    },
    async stop() {
      await browser.close(); server.close();
      if (reports.length) throw new Error(`The security rules were broken: ${reports[0]}`);
    },
  };
}
/** One chart, by its title. */
export const view = (page: Page, title: string) => page.locator("#charts .view", { has: page.getByRole("heading", { name: title, exact: true }) });
/** Rules that Scrutable's own checker says are broken. */
export const failed = (page: Page) => page.evaluate(() => window.board.check().filter(r => r.result === "failed"));
const axeCode = await readFile(new URL("../../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
/** What axe, an outside checker, says is wrong with the charts. */
export async function axe(page: Page, where = "#charts"): Promise<string[]> {
  await page.evaluate(axeCode);
  return page.evaluate(async where => {
    type Axe = { run(where: string): Promise<{ violations: { id: string; nodes: { target: unknown; failureSummary?: string }[] }[] }> };
    const { violations } = await (window as unknown as { axe: Axe }).axe.run(where);
    return violations.map(v => `${v.id}: ${JSON.stringify(v.nodes[0]!.target)} ${v.nodes[0]!.failureSummary}`);
  }, where);
}
/** What the announcement says once the filters have settled. */
export const said = (page: Page) => page.locator("#charts [role=status]").first().textContent();
/** Picks one of the playground's samples, on whichever tab it's on. */
export async function pick(page: Page, name: string) {
  const choice = page.getByRole("radio", { name, includeHidden: true });
  if (!await choice.isVisible()) { await page.evaluate(tab => { location.hash = tab; }, (await choice.getAttribute("name"))!); await choice.waitFor(); }
  await choice.check();
}
