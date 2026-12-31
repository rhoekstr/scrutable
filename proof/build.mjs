import { createHash } from "node:crypto";
import { copyFile, readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
// The same source always gets the same stamp.
const stamp = createHash("sha256");
for (const file of (await readdir("src", { recursive: true })).filter(f => f.endsWith(".ts")).sort()) stamp.update(await readFile(`src/${file}`));
const shared = { bundle: true, format: "esm", target: "es2023", minify: true, logLevel: "warning", banner: { js: `/*! Scrutable ${version}. MIT license, copyright (c) 2026 Robert Hoekstra (Awry Labs). The Inter font has its own license. */` }, metafile: true, loader: { ".woff2": "base64" }, define: { SCRUTABLE_BUILD: JSON.stringify(stamp.digest("hex").slice(0, 12)) } };
const made = await build({ ...shared, outdir: "dist", entryPoints: {
  scrutable: "src/index.ts", "scrutable-worker": "src/data/worker.ts", ...Object.fromEntries(["us-states", "us-counties", "us-metro-areas", "us-congress"].map(name => [name, `src/places/${name}.ts`])), charts: "proof/charts.ts", speed: "proof/speed.ts", try: "proof/try.ts", notebook: "proof/notebook.ts",
} });
await copyFile("node_modules/@fontsource-variable/inter/LICENSE", "dist/inter-license.txt");
// The playground imports the built file, just as an app would.
await build({ ...shared, outdir: "dist/playground", entryPoints: ["playground/playground.ts"], alias: { "scrutable/us-states": resolve("src/places/us-states.ts"), "scrutable/us-counties": "./us-counties.js", scrutable: "./scrutable.js" }, external: ["./scrutable.js", "./us-counties.js"] });
for (const [from, to] of [["playground/index.html", "index.html"], ["playground/page.css", "page.css"], ["playground/icon.svg", "icon.svg"], ["playground/share.png", "share.png"], ["dist/scrutable.js", "scrutable.js"], ["dist/scrutable-worker.js", "scrutable-worker.js"], ["dist/us-counties.js", "us-counties.js"], ["dist/inter-license.txt", "inter-license.txt"]]) await copyFile(from, `dist/playground/${to}`);
for (const [file, { bytes }] of Object.entries(made.metafile.outputs)) console.log(`${file}  ${(bytes / 1024).toFixed(1)} KB`);
