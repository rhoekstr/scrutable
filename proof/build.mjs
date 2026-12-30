import { build } from "esbuild";
const shared = { bundle: true, format: "esm", target: "es2023", minify: true, logLevel: "warning", metafile: true };
const made = await build({ ...shared, outdir: "dist", entryPoints: {
  scrutable: "src/index.ts", "scrutable-worker": "src/data/worker.ts", charts: "proof/charts.ts", speed: "proof/speed.ts", try: "proof/try.ts", notebook: "proof/notebook.ts",
} });
for (const [file, { bytes }] of Object.entries(made.metafile.outputs)) console.log(`${file}  ${(bytes / 1024).toFixed(1)} KB`);
