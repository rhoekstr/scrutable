// Opens a proof page in a real browser, and notes anything the page complains about.
import { after, before } from "node:test";
import { readFile } from "node:fs/promises";
import playwright, { type Locator, type Page } from "playwright";
import { serve } from "../../proof/serve.ts";
import type { Dashboard } from "../../src/index.ts";

declare global { interface Window { board: Dashboard } }

/** `BROWSER=firefox` or `BROWSER=webkit` runs the same tests there. WebKit is the engine behind Safari. */
const BROWSERS = ["chromium", "firefox", "webkit"] as const, asked = process.env.BROWSER ?? "chromium", known = BROWSERS.find(b => b === asked);
if (!known) throw new Error(`BROWSER is "${asked}". Use ${BROWSERS.join(", ")}.`);
export const BROWSER = known;

/** Safari goes to buttons and links with Option and Tab, unless its settings say otherwise. */
export const TAB = BROWSER === "webkit" ? "Alt+Tab" : "Tab";
/** What a test has to ask for before it reads the clipboard. Firefox has a setting for tests instead. */
export const CLIPBOARD = { chromium: ["clipboard-read", "clipboard-write"], firefox: [], webkit: ["clipboard-read"] }[BROWSER];
/** Where the letters of each piece of SVG text are. Firefox's own box for text has room to spare around it. */
export const letters = (texts: Locator) => texts.evaluateAll(all => (all as Element[] as SVGTextElement[]).map(t => {
  const place = t.getScreenCTM(), spaces = Array.from({ length: t.getNumberOfChars() }, (_, i) => t.getExtentOfChar(i)).filter(s => s.width > 0);
  if (!place || !spaces.length) return { text: t.textContent!, left: 0, top: 0, right: 0, bottom: 0 };
  const at = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(place);
  const { x: left, y: top } = at(Math.min(...spaces.map(s => s.x)), Math.min(...spaces.map(s => s.y))), { x: right, y: bottom } = at(Math.max(...spaces.map(s => s.x + s.width)), Math.max(...spaces.map(s => s.y + s.height)));
  return { text: t.textContent!, left, top, right, bottom };
}));

/** The kinds of screen that both checkers have to pass on. */
export const SCREENS = Object.entries({ light: {}, dark: { colorScheme: "dark" }, phone: { viewport: { width: 320, height: 700 } }, "forced colors": { forcedColors: "active" } } as const);

export async function start(rules?: string) {
  const { server, address, reports } = await serve(0, rules), browser = await playwright[BROWSER].launch(BROWSER === "firefox" ? { firefoxUserPrefs: { "dom.events.testing.asyncClipboard": true } } : {});
  /** Firefox asks every page for a tab icon, and the proof pages don't have one or allow one. */
  const isIcon = (text: string) => BROWSER === "firefox" && text.includes(`${address}/favicon.ico`);
  return {
    reports,
    /** Charts hold still, unless a test asks to see them move. */
    async open(path = "/", options: Parameters<typeof browser.newPage>[0] = {}) {
      const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce", ...options }), complaints: string[] = [];
      page.setDefaultTimeout(10_000);
      page.on("console", m => { if (["error", "warning"].includes(m.type()) && !isIcon(m.text())) complaints.push(m.text()); });
      page.on("pageerror", e => complaints.push(e.message));
      await page.goto(address + path);
      if (path.startsWith("/try")) await page.waitForFunction(() => "scrutable" in window);
      else if (!path.startsWith("/speed") && !path.endsWith("/builder/")) await page.waitForFunction(() => "board" in window);
      return { page, complaints };
    },
    /** An empty page, without the first one's security rules. WebKit keeps those when a page goes on to an empty one. */
    blank: () => browser.newPage(),
    async stop() {
      await browser.close(); server.close();
      const broken = reports.find(r => !isIcon(r));
      if (broken) throw new Error(`The security rules were broken: ${broken}`);
    },
  };
}
/** One browser for all the tests in a file. */
export function startOnce() {
  const browser = {} as Awaited<ReturnType<typeof start>>;
  before(async () => { Object.assign(browser, await start()); });
  after(() => browser.stop());
  return browser;
}
/** A button over the charts that opens a list or the dates. Its name is its label and what's chosen. */
export const opener = (page: Page, label: string) => page.locator("#charts .field", { has: page.getByText(label, { exact: true }) }).locator(".opener");
/** Chooses names in the list that a button opens, or lets them go, and closes it. */
export async function pickIn(button: Locator, ...names: string[]) {
  await button.click();
  for (const name of names) await button.page().locator("#charts").getByRole("checkbox", { name, exact: true }).click();
  await button.page().keyboard.press("Escape");
}
/** Types a date over the charts. */
export async function typeDate(page: Page, end: "From" | "To", date: string) {
  const button = opener(page, "Dates");
  if (await button.getAttribute("aria-expanded") === "false") await button.click();
  const field = page.locator("#charts").getByLabel(end, { exact: true }).and(page.locator("[type=text]"));
  await field.fill(date); await field.press("Enter");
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
  const choice = page.getByRole("radio", { name, exact: true, includeHidden: true });
  const part = (await choice.getAttribute("name"))!, section = page.locator(`[id="${part}"]`);
  if (!await section.isVisible()) { await page.evaluate(part => { location.hash = part; }, part); await section.waitFor(); }
  if (await choice.isVisible()) await choice.check(); // With only one, there's nothing to choose.
}
/** Opens the playground's settings for how it looks, which start closed. */
export const openLook = (page: Page) => page.locator("#setup details").evaluate(all => { (all as HTMLDetailsElement).open = true; });
