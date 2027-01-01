// Puts the npm package in dist/npm: the built pieces, and the files listed here. Anything unexpected stops it.
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { PARTS, PLACES } from "./parts.ts";

const TO = "dist/npm", TYPES = "dist/types", MODULES = "dist/modules";
/** Each import, and the file of its types. */
const IMPORTS = Object.entries({ index: "index", ...Object.fromEntries(PARTS.map(name => [name, `parts/${name}`])), ...Object.fromEntries(PLACES.map(name => [name, `places/${name}`])) });
const { version, description, homepage, repository, bugs, author, license, keywords } = JSON.parse(await readFile("package.json", "utf8"));
await rm(TO, { recursive: true, force: true });
const copies = (await Promise.all([MODULES, TYPES, "examples"].map(async folder => (await readdir(folder, { recursive: true })).map(f => join(folder, f))))).flat().filter(f => / \d+(\.|\/|$)/.test(f));
if (copies.length) throw new Error(`These look like copies that a synced folder made: ${copies.join(", ")}`);
await mkdir(join(TO, "shared"), { recursive: true });

// The build empties this folder first, so it only has this version's files.
for (const file of (await readdir(MODULES, { recursive: true })).filter(f => f.endsWith(".js"))) await copyFile(join(MODULES, file), join(TO, file));
for (const [from, to] of [["dist/scrutable.js", "scrutable.js"], ["dist/scrutable-worker.js", "scrutable-worker.js"], ["dist/inter-license.txt", "inter-license.txt"], ["LICENSE", "LICENSE"], ["npm/README.md", "README.md"], ["CHANGELOG.md", "CHANGELOG.md"]]) await copyFile(from, join(TO, to));

// The examples, for people and AI agents to start from.
await mkdir(join(TO, "examples"));
for (const file of (await readdir("examples")).filter(f => f !== "tsconfig.json")) await copyFile(join("examples", file), join(TO, "examples", file));

// The guide's last part is about working on Scrutable itself.
const guide = await readFile("docs/HOW_IT_WORKS.md", "utf8"), end = guide.indexOf("\n## The code\n");
if (end < 0) throw new Error("docs/HOW_IT_WORKS.md has no part called \"The code\", so the guide can't be cut before it.");
await writeFile(join(TO, "GUIDE.md"), guide.slice(0, end));

// Only the types that people can reach from these.
const files = new Set(IMPORTS.map(([, types]) => `${types}.d.ts`));
for (const file of files) {
  const text = await readFile(join(TYPES, file), "utf8");
  for (const [, path] of text.matchAll(/(?:from |import\()"(\.[^"]+)\.ts"/g)) files.add(join(dirname(file), `${path}.d.ts`));
  await mkdir(join(TO, "types", dirname(file)), { recursive: true });
  await writeFile(join(TO, "types", file), text.replace(/((?:from |import\()"\.[^"]+)\.ts"/g, '$1.js"'));
}

// Everything here becomes public, so anything unexpected stops it, and nothing is left to publish by mistake.
const stop = async why => { await rm(TO, { recursive: true }); throw new Error(why); };
const listed = await readFile("examples/README.md", "utf8");
const made = (await readdir(TO, { recursive: true, withFileTypes: true })).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(TO.length + 1)).sort();
await writeFile(join(TO, "package.json"), `${JSON.stringify({
  name: "@awrylabs/scrutable", version, description, keywords, homepage, repository, bugs, author, license, type: "module",
  exports: { ...Object.fromEntries(IMPORTS.map(([name, types]) => [name === "index" ? "." : `./${name}`, { types: `./types/${types}.d.ts`, default: `./${name}.js` }])), "./scrutable.js": { types: "./types/parts/all.d.ts", default: "./scrutable.js" }, "./scrutable-worker.js": "./scrutable-worker.js", "./package.json": "./package.json" },
  types: "./types/index.d.ts",
  publishConfig: { access: "public" },
  // npm packs only these, and any README or LICENSE. A folder that syncs can add copies, such as "index 2.js", before someone publishes.
  files: made.map(f => `/${f}`),
}, null, 2)}\n`);
made.push("package.json");
const strange = made.filter(f => !["CHANGELOG.md", "GUIDE.md", "LICENSE", "README.md", "inter-license.txt", "package.json", "scrutable-worker.js", "scrutable.js", ...IMPORTS.map(([name]) => `${name}.js`)].includes(f) && !/^shared\/[A-Z0-9]+\.js$/.test(f) && !/^examples\/[\w-]+\.(ts|json|html|md)$/.test(f) && !/^types\/[\w/-]+\.d\.ts$/.test(f));
if (strange.length) await stop(`These files don't belong in the package: ${strange.join(", ")}`);
for (const file of made.filter(f => f.startsWith("examples/") && f !== "examples/README.md")) if (!listed.includes(`(${file.slice(9)})`)) await stop(`${file} isn't in the list in examples/README.md.`);
for (const file of made) {
  const found = (await readFile(join(TO, file), "utf8")).match(/\/Users\/|\/home\/|\/private\/|[A-Z]:\\Users|\b(?:gh[pousr]|npm)_\w{20,}|PRIVATE KEY|sourceMappingURL|CLAUDE\.md|[\w.+-]+@(?!awrylabs\b)[\w-]+\.(?:com|org|net|gov|edu|mil|us|io|dev|co)\b/);
  if (found) await stop(`${file} has "${found[0]}" in it, which shouldn't be public.`);
}
console.log(`${TO}: version ${version}, ${made.length} files`);
