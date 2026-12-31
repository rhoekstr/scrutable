// Puts the npm package in dist/npm. Nothing else in the repository can get in: only what's listed here is copied.
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const TO = "dist/npm", TYPES = "dist/types", PLACES = ["us-states", "us-counties", "us-metro-areas", "us-congress"];
const { version, description, homepage, author, license, keywords } = JSON.parse(await readFile("package.json", "utf8"));
await rm(TO, { recursive: true, force: true });
await mkdir(TO, { recursive: true });

for (const [from, to] of [["dist/scrutable.js", "scrutable.js"], ["dist/scrutable-worker.js", "scrutable-worker.js"], ...PLACES.map(name => [`dist/${name}.js`, `${name}.js`]), ["dist/inter-license.txt", "inter-license.txt"], ["LICENSE", "LICENSE"], ["npm/README.md", "README.md"], ["CHANGELOG.md", "CHANGELOG.md"]]) await copyFile(from, join(TO, to));

// The guide's last part is about working on Scrutable itself.
const guide = await readFile("docs/HOW_IT_WORKS.md", "utf8"), end = guide.indexOf("\n## The code\n");
if (end < 0) throw new Error("docs/HOW_IT_WORKS.md has no part called \"The code\", so the guide can't be cut before it.");
await writeFile(join(TO, "GUIDE.md"), guide.slice(0, end));

// Only the types that people can reach from these.
const files = new Set(["index.d.ts", ...PLACES.map(name => `places/${name}.d.ts`)]);
for (const file of files) {
  const text = await readFile(join(TYPES, file), "utf8");
  for (const [, path] of text.matchAll(/(?:from |import\()"(\.[^"]+)\.ts"/g)) files.add(join(dirname(file), `${path}.d.ts`));
  await mkdir(join(TO, "types", dirname(file)), { recursive: true });
  await writeFile(join(TO, "types", file), text.replace(/((?:from |import\()"\.[^"]+)\.ts"/g, '$1.js"'));
}

await writeFile(join(TO, "package.json"), `${JSON.stringify({
  name: "@awrylabs/scrutable", version, description, keywords, homepage, author, license, type: "module",
  exports: { ".": { types: "./types/index.d.ts", default: "./scrutable.js" }, ...Object.fromEntries(PLACES.map(name => [`./${name}`, { types: `./types/places/${name}.d.ts`, default: `./${name}.js` }])), "./scrutable-worker.js": "./scrutable-worker.js", "./package.json": "./package.json" },
  types: "./types/index.d.ts",
  publishConfig: { access: "public" },
}, null, 2)}\n`);
// Everything here becomes public, so anything unexpected stops it.
const made = (await readdir(TO, { recursive: true, withFileTypes: true })).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(TO.length + 1)).sort();
const strange = made.filter(f => !["CHANGELOG.md", "GUIDE.md", "LICENSE", "README.md", "inter-license.txt", "package.json", "scrutable-worker.js", "scrutable.js", ...PLACES.map(name => `${name}.js`)].includes(f) && !/^types\/[\w/-]+\.d\.ts$/.test(f));
if (strange.length) throw new Error(`These files don't belong in the package: ${strange.join(", ")}`);
for (const file of made) {
  const found = (await readFile(join(TO, file), "utf8")).match(/\/Users\/|\/home\/|sourceMappingURL|CLAUDE\.md|[\w.+-]+@(?!awrylabs\b)[\w-]+\.(?:com|org|net)\b/);
  if (found) throw new Error(`${file} has "${found[0]}" in it, which shouldn't be public.`);
}
console.log(`${TO}: version ${version}, ${made.length} files`);
