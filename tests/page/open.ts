// Opens a proof page in a real browser, and notes anything the page complains about.
import { chromium, type Page } from "playwright";
import { serve } from "../../proof/serve.ts";
import type { Dashboard } from "../../src/index.ts";

declare global { interface Window { board: Dashboard } }

export async function start(rules?: string) {
  const { server, address } = await serve(0, rules), browser = await chromium.launch();
  return {
    async open(path = "/", options: Parameters<typeof browser.newPage>[0] = {}) {
      const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, ...options }), complaints: string[] = [];
      page.on("console", m => { if (["error", "warning"].includes(m.type())) complaints.push(m.text()); });
      page.on("pageerror", e => complaints.push(e.message));
      await page.goto(address + path);
      if (path.startsWith("/try")) await page.waitForFunction(() => "scrutable" in window);
      else if (!path.startsWith("/speed")) await page.waitForFunction(() => "board" in window);
      return { page, complaints };
    },
    async stop() { await browser.close(); server.close(); },
  };
}
/** What the announcement says once the filters have settled. */
export const said = (page: Page) => page.locator("#charts [role=status]").first().textContent();
