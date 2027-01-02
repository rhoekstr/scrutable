// Builds a page around some code, the way an app would, from Scrutable's source, and opens it.
import { createServer } from "node:http";
import { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import playwright, { type Browser } from "playwright";
import { BROWSER } from "./open.ts";

export const FOLDER = fileURLToPath(new URL("../../examples", import.meta.url));
let browser: Browser;
before(async () => { browser = await playwright[BROWSER].launch(); });
after(() => browser.close());

export const bundle = async (code: string, platform: "browser" | "node" = "browser") => (await build({ stdin: { contents: code, resolveDir: FOLDER }, tsconfig: `${FOLDER}/tsconfig.json`, bundle: true, write: false, format: "esm", platform, target: "es2023", external: ["playwright"], loader: { ".woff2": "base64" }, define: { SCRUTABLE_BUILD: '"test"' } })).outputFiles[0]!.text;
/** Gives back the address. */
export async function serve(all: Record<string, [type: string, text: string]>, asked?: (url: string) => void) {
  const server = createServer(({ url }, response) => { asked?.(url!); const [type, text] = all[url!] ?? ["text/plain", ""]; response.writeHead(all[url!] ? 200 : 204, { "content-type": `${type}; charset=utf-8` }).end(text); });
  await new Promise<void>(done => { server.listen(0, "127.0.0.1", done); });
  after(() => server.close()); // Or a failure would keep it open.
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}
export const served = async (code: string) => serve({ "/": ["text/html", `<!doctype html><html lang="en"><title>Page</title><main><h1>Page</h1><div id="charts"></div></main><script type="module" src="/app.js"></script></html>`], "/app.js": ["text/javascript", await bundle(code)] });
export async function look(at: string) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce" }), complaints: string[] = [];
  after(() => page.close());
  page.on("console", m => { if (["error", "warning"].includes(m.type())) complaints.push(m.text()); });
  page.on("pageerror", e => complaints.push(e.message));
  await page.goto(at);
  return { page, complaints };
}
