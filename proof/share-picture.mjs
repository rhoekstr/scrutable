// Makes playground/share.png, the picture shown when someone shares a link to the playground. Run it again when the look changes.
import { chromium } from "playwright";
import { serve } from "./serve.ts";

const { server, address } = await serve(), browser = await chromium.launch();
// The page's own security rules would block the styles added here.
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light", bypassCSP: true });
await page.goto(`${address}/playground/`);
await page.waitForFunction(() => "board" in window);
await page.addStyleTag({ content: `
  body { max-width: none; height: 630px; padding: 2rem 2rem 0; overflow: hidden; }
  header p, nav, .home, .skip, .top, #said, #data > section, #add, footer { display: none; }
  h1 { font-size: 2.5rem; margin: 0 0 .5rem; }` });
await page.locator("h1").evaluate(h => { h.textContent = "Scrutable: accessible charts that filter each other"; });
// Starts with the gauge and the trend, which say more in a small picture than one number does.
await page.locator("#charts .view").evaluateAll(views => { for (const v of views) if (["number", "level"].includes(v.dataset.view)) v.style.display = "none"; });
await page.waitForTimeout(500); // Lets the charts settle into the new width.
await page.screenshot({ path: "playground/share.png" });
await browser.close(); server.close();
