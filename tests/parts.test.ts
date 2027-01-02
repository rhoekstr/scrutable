// The list of charts that are loaded on their own: each kind is either always there or has an import, and brings what it promises.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PARTS } from "../npm/parts.ts";
import { KINDS } from "../src/draw/kinds.ts";
import { partOf, partStyles } from "../src/draw/parts.ts";
import { smallOf } from "../src/draw/small.ts";

type Kind = keyof typeof KINDS;
/** The ones that the main import has. */
const CORE: Kind[] = ["trend", "lines", "dual", "bars", "number", "pill"];
const OWN = PARTS.filter(name => !["all", "inter", "setup", "read", "builder"].includes(name)) as Kind[];

test("every kind of chart is always there or has an import, and the import with everything has them all", async () => {
  assert.deepEqual([...CORE, ...OWN].sort(), Object.keys(KINDS).sort());
  const all = await readFile(new URL("../src/parts/all.ts", import.meta.url), "utf8");
  assert.deepEqual([...all.matchAll(/^import "\.\/([\w-]+)\.ts";$/gm)].map(([, name]) => name).sort(), [...OWN, "inter", "setup"].sort());
});

test("each import adds its own kind, with a way to draw it, and a small version when the kind has one", async () => {
  for (const kind of OWN) {
    assert.equal(partOf(kind), undefined, `${kind} isn't there until it's imported`);
    await import(`../src/parts/${kind}.ts`);
    const part = partOf(kind);
    assert.ok(part?.make || part?.grid, kind);
  }
  // Numbers and pills are only words.
  for (const [kind, { isSmall }] of Object.entries(KINDS)) assert.equal(!!smallOf(kind as Kind), isSmall && kind !== "number" && kind !== "pill", kind);
  const styles = partStyles();
  assert.equal(new Set(styles).size, styles.length, "styles that two charts share are there once");
});
