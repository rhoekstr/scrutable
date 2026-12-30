import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { build } from "esbuild";

// The same source always gets the same stamp.
const stamp = createHash("sha256");
for (const file of (await readdir("src", { recursive: true })).filter(f => f.endsWith(".ts")).sort()) stamp.update(await readFile(`src/${file}`));
const shared = { bundle: true, format: "esm", target: "es2023", minify: true, logLevel: "warning", metafile: true, define: { SCRUTABLE_BUILD: JSON.stringify(stamp.digest("hex").slice(0, 12)) } };
const made = await build({ ...shared, outdir: "dist", entryPoints: {
  scrutable: "src/index.ts", "scrutable-worker": "src/data/worker.ts", charts: "proof/charts.ts", speed: "proof/speed.ts", try: "proof/try.ts", notebook: "proof/notebook.ts",
} });
for (const [file, { bytes }] of Object.entries(made.metafile.outputs)) console.log(`${file}  ${(bytes / 1024).toFixed(1)} KB`);
