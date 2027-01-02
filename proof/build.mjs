import { createHash } from "node:crypto";
import { copyFile, readdir, readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";
import { PARTS, PLACES } from "../npm/parts.ts";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
// The same source always gets the same stamp.
const stamp = createHash("sha256");
for (const file of (await readdir("src", { recursive: true })).filter(f => f.endsWith(".ts")).sort()) stamp.update(await readFile(`src/${file}`));
// The notes in the styles are only for whoever reads the source, and minifying leaves them in, because to it they're part of a string.
const notes = { name: "notes", setup: build => build.onLoad({ filter: /\/src\/(look|parts)\/[\w-]+\.ts$/ }, async ({ path }) => ({ loader: "ts", contents: (await readFile(path, "utf8")).replace(/^\/\* .* \*\/\n/gm, "") })) };
const shared = { plugins: [notes], bundle: true, format: "esm", target: "es2023", minify: true, logLevel: "warning", banner: { js: `/*! Scrutable ${version}. MIT license, copyright (c) 2026 Robert Hoekstra (Awry Labs). */` }, metafile: true, loader: { ".woff2": "base64" }, define: { SCRUTABLE_BUILD: JSON.stringify(stamp.digest("hex").slice(0, 12)) } };
const places = Object.fromEntries(PLACES.map(name => [name, `src/places/${name}.ts`]));
// One file with everything, for pages without a build step. The proof pages are made the same way.
const made = await build({ ...shared, outdir: "dist", entryPoints: {
  scrutable: "src/parts/all.ts", "scrutable-worker": "src/data/worker.ts", ...places, charts: "proof/charts.ts", speed: "proof/speed.ts", try: "proof/try.ts", notebook: "proof/notebook.ts",
} });
// The same in pieces, for apps that install the package. What two of them share is in a file of its own, so it's never there twice.
await rm("dist/modules", { recursive: true, force: true });
const pieces = await build({ ...shared, outdir: "dist/modules", splitting: true, chunkNames: "shared/[hash]", entryPoints: { index: "src/index.ts", ...Object.fromEntries(PARTS.map(name => [name, `src/parts/${name}.ts`])), ...places } });
await copyFile("node_modules/@fontsource-variable/inter/LICENSE", "dist/inter-license.txt");
// The playground imports the built file, just as an app would.
await build({ ...shared, outdir: "dist/playground", entryPoints: ["playground/playground.ts"], alias: { "scrutable/us-states": resolve("src/places/us-states.ts"), "scrutable/us-counties": "./us-counties.js", scrutable: "./scrutable.js" }, external: ["./scrutable.js", "./us-counties.js"] });
// The builder's page has everything in one file, and gets the counties from beside the playground.
await build({ ...shared, outdir: "dist/playground/builder", entryPoints: ["playground/builder/builder.ts"], external: ["../us-counties.js"] });
for (const [from, to] of [["playground/builder/index.html", "builder/index.html"], ["playground/index.html", "index.html"], ["playground/page.css", "page.css"], ["playground/icon.svg", "icon.svg"], ["playground/share.png", "share.png"], ["playground/robots.txt", "robots.txt"], ["playground/sitemap.xml", "sitemap.xml"], ["dist/scrutable.js", "scrutable.js"], ["dist/scrutable-worker.js", "scrutable-worker.js"], ["dist/us-counties.js", "us-counties.js"], ["dist/inter-license.txt", "inter-license.txt"]]) await copyFile(from, `dist/playground/${to}`);
for (const [file, { bytes }] of Object.entries({ ...made.metafile.outputs, ...pieces.metafile.outputs })) console.log(`${file}  ${(bytes / 1024).toFixed(1)} KB`);
