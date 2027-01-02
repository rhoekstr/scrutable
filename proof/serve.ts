// Serves the proof pages under strict security rules, on this computer only.
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";

const FILES: Record<string, [file: string, type: string]> = {
  "/": ["proof/charts.html", "text/html"], "/speed": ["proof/speed.html", "text/html"], "/try": ["proof/try.html", "text/html"], "/page.css": ["proof/page.css", "text/css"],
  "/playground/": ["dist/playground/index.html", "text/html"], "/playground/page.css": ["dist/playground/page.css", "text/css"],
  "/playground/icon.svg": ["dist/playground/icon.svg", "image/svg+xml"], "/playground/share.png": ["dist/playground/share.png", "image/png"],
  "/playground/robots.txt": ["dist/playground/robots.txt", "text/plain"], "/playground/sitemap.xml": ["dist/playground/sitemap.xml", "application/xml"],
  "/playground/builder/": ["dist/playground/builder/index.html", "text/html"], "/playground/builder/builder.js": ["dist/playground/builder/builder.js", "text/javascript"],
  ...Object.fromEntries(["playground", "scrutable", "scrutable-worker", "us-counties"].map(n => [`/playground/${n}.js`, [`dist/playground/${n}.js`, "text/javascript"]])),
  ...Object.fromEntries(["scrutable-worker", "charts", "speed", "try", "us-counties", "us-metro-areas", "us-congress"].map(n => [`/${n}.js`, [`dist/${n}.js`, "text/javascript"]])),
};
const RULES = "default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types scrutable-worker; report-uri /reports";

export function serve(port = 0, rules = RULES): Promise<{ server: Server; address: string; reports: string[] }> {
  const reports: string[] = []; // Browsers send one each time something breaks the rules, even inside a worker.
  const server = createServer(async (request, response) => {
    try {
      const path = request.url!.split("?")[0]!;
      if (path === "/reports") { let text = ""; for await (const part of request) text += part; reports.push(text); return response.writeHead(204).end(); }
      const piece = /^\/modules\/(?:shared\/)?[\w-]+\.js$/.test(path);
      if (!piece && !Object.hasOwn(FILES, path)) return response.writeHead(404).end();
      const [file, type] = piece ? [`dist${path}`, "text/javascript"] : FILES[path]!, body = await readFile(new URL(`../${file}`, import.meta.url));
      // Only the playground's pages have pictures. The charts must work without being allowed any.
      const own = path.startsWith("/playground/") ? rules.replace("default-src 'none'", "default-src 'none'; img-src 'self'") : rules;
      // A browser tells a page how much memory it uses only when it's kept apart from every other page. The speed page asks.
      const alone = path.startsWith("/speed") || path === "/scrutable-worker.js" ? { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" } : {};
      response.writeHead(200, { ...alone, "content-type": `${type}; charset=utf-8`, "content-security-policy": own, "x-content-type-options": "nosniff", "cache-control": "no-store" }).end(body);
    } catch { response.writeHead(500).end(); }
  });
  return new Promise(done => server.listen(port, "127.0.0.1", () => done({ server, reports, address: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })));
}
if (import.meta.url === pathToFileURL(process.argv[1]!).href) console.log(`Open ${(await serve(8010)).address} for the charts, /playground/ for the playground, or /speed for the speed test.`);
