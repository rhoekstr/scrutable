// How large each import is in an app: what the app's own build makes from the pieces, minified and zipped.
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { PARTS, PLACES } from "./parts.ts";

/** The main import and these together, in KB. */
async function size(names: string[]): Promise<number> {
  const contents = ["index", ...names].map((name, i) => `import * as x${i} from "./${name}.js"; globalThis.x${i} = x${i};`).join("\n");
  const { outputFiles } = await build({ stdin: { contents, resolveDir: fileURLToPath(new URL("../dist/modules", import.meta.url)) }, bundle: true, minify: true, format: "esm", target: "es2023", write: false });
  return gzipSync(outputFiles[0]!.contents).length / 1000;
}
/** What each import adds to the main one, which is `index`. `all` is everything, with the main one. */
export async function sizes(): Promise<Record<string, number>> {
  const main = await size([]);
  return { index: main, ...Object.fromEntries(await Promise.all([...PARTS, ...PLACES].map(async name => [name, await size([name]) - (name === "all" ? 0 : main)] as const))) };
}
