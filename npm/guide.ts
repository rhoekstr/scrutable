// The pages in docs, in one file for the npm package, so people and AI models can search all of it at once.
import { readFile } from "node:fs/promises";

/** In the order to read them. docs/code.md is about working on Scrutable itself, so it stays out. */
export const PAGES = ["use-cases", "your-data", "charts", "maps", "filters-and-dates", "targets-and-scales", "titles-and-words", "looks", "buttons", "accessibility", "builder", "options"];
/** What GitHub makes of a heading, for links to it. */
export const anchor = (heading: string) => heading.toLowerCase().replace(/[^\p{L}\p{N}\-_ ]/gu, "").replaceAll(" ", "-");

export async function guide(): Promise<string> {
  const pages = await Promise.all(PAGES.map(async name => ({ name, text: (await readFile(`docs/${name}.md`, "utf8")).trim() })));
  const titles = new Map(pages.map(({ name, text }) => [name, text.slice(2, text.indexOf("\n"))]));
  /** A link to another page goes to that part of this file. The examples and the README are beside it. */
  const inside = (text: string) => text.replace(/\]\(([\w-]+)\.md(#[^)]+)?\)/g, (all, name: string, part?: string) => titles.has(name) ? `](${part ?? `#${anchor(titles.get(name)!)}`})` : all).replaceAll("](../", "](");
  /** Each page's headings go one level down, under its own. A line in code can start with # too. */
  const lower = (text: string) => text.replace(/^```[^]*?^```$|^#/gm, found => found === "#" ? "##" : found);
  return `# Scrutable: the whole guide\n\nStart with README.md, which has your first dashboard. This has the rest:\n\n${[...titles.values()].map(title => `- [${title}](#${anchor(title)})`).join("\n")}\n\n${pages.map(({ text }) => lower(inside(text))).join("\n\n")}\n`;
}
