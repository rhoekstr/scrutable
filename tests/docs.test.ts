import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { agentGuide, anchor, guide, PAGES } from "../npm/guide.ts";

/** Without its code, where # and ]( can mean something else. */
const words = (text: string) => text.replace(/^```[^]*?^```$/gm, "").replace(/`[^`\n]*`/g, code => code.slice(1, -1).replace(/[[\]#]/g, ""));
const headings = (text: string) => [...words(text).matchAll(/^#+ (.+)$/gm)].map(([, heading]) => anchor(heading!));
const links = (text: string) => [...words(text).matchAll(/\]\(([^)\s]+)\)/g)].map(([, to]) => to!).filter(to => !/^https?:/.test(to));
/** Whether a page isn't there, or has no such heading. */
const isWrong = async (path: string, part?: string) => !existsSync(path) || !!part && !headings(await readFile(path, "utf8")).includes(part);
const docs = (await readdir("docs")).filter(f => f.endsWith(".md") && !["PLAN.md", "PRD.md"].includes(f)).map(f => `docs/${f}`); // Those two aren't in the repository.

test("every link between the docs goes to a page and a heading that are there", async () => {
  const wrong: string[] = [];
  for (const file of ["README.md", "CONTRIBUTING.md", "examples/README.md", ...docs]) for (const link of links(await readFile(file, "utf8"))) {
    const [path, part] = link.split("#");
    if (await isWrong(path ? join(dirname(file), path) : file, part)) wrong.push(`${file}: ${link}`);
  }
  // npm shows its page on another site, so a link there has the whole address.
  for (const [all, path, part] of (await readFile("npm/README.md", "utf8")).matchAll(/blob\/main\/([\w./-]+)#?([\w-]*)\)/g)) if (await isWrong(path!, part)) wrong.push(`npm/README.md: ${all}`);
  assert.deepEqual(wrong, []);
});

test("the guide in the npm package has every page, and its links stay inside the package", async () => {
  const text = await guide(), here = headings(text);
  assert.deepEqual([...PAGES, "HOW_IT_WORKS", "VISION", "ai-agents", "code"].map(name => `docs/${name}.md`).sort(), docs.sort(), "a new page needs a place in the guide, or here");
  assert.equal(new Set(here).size, here.length, "two headings are the same, so a link could go to the wrong one");
  for (const link of links(text)) assert.ok(link.startsWith("#") ? here.includes(link.slice(1)) : link.startsWith("examples/") || link.startsWith("README.md"), link);
});

test("the guide for AI agents links to parts of the other guide that are there", async () => {
  const text = await agentGuide(), here = headings(text), all = headings(await guide());
  for (const link of links(text)) assert.ok(link.startsWith("#") ? here.includes(link.slice(1)) : link.startsWith("GUIDE.md#") ? all.includes(link.slice(9)) : existsSync(link), link);
});

test("each old heading is still there, with a link to where its part went", async () => {
  const parts = (await readFile("docs/HOW_IT_WORKS.md", "utf8")).split(/^#{2,3} /m).slice(1);
  assert.equal(parts.length, 48);
  for (const part of parts) assert.match(part, /\]\([^)]+\)/, part);
});
