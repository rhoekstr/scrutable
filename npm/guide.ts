// The pages in docs, in one file for the npm package, so people and AI models can search all of it at once.
import { readFile } from "node:fs/promises";

/** In the order to read them. docs/code.md is about working on Scrutable itself, so it stays out, and docs/ai-agents.md is a file of its own. */
export const PAGES = ["use-cases", "your-data", "charts", "maps", "filters-and-dates", "targets-and-scales", "titles-and-words", "looks", "buttons", "accessibility", "builder", "options"];
/** The guide for AI agents, beside the other one in the package. It's short enough to read whole, and links to the rest. */
export async function agentGuide(): Promise<string> {
  const titles = new Map(await Promise.all(PAGES.map(async name => { const text = await readFile(`docs/${name}.md`, "utf8"); return [name, text.slice(2, text.indexOf("\n"))] as const; })));
  return (await readFile("docs/ai-agents.md", "utf8")).replace(/\]\(([\w-]+)\.md(#[^)]+)?\)/g, (all, name: string, part?: string) => titles.has(name) ? `](GUIDE.md${part ?? `#${anchor(titles.get(name)!)}`})` : all).replaceAll("](../", "](");
}
/** What GitHub makes of a heading, for links to it. */
export const anchor = (heading: string) => heading.toLowerCase().replace(/[^\p{L}\p{N}\-_ ]/gu, "").replaceAll(" ", "-");

export async function guide(): Promise<string> {
  const pages = await Promise.all(PAGES.map(async name => ({ name, text: (await readFile(`docs/${name}.md`, "utf8")).trim() })));
  const titles = new Map(pages.map(({ name, text }) => [name, text.slice(2, text.indexOf("\n"))]));
  /** A link to another page goes to that part of this file. The examples and the README are beside it. */
  const inside = (text: string) => text.replace(/\]\(([\w-]+)\.md(#[^)]+)?\)/g, (all, name: string, part?: string) => titles.has(name) ? `](${part ?? `#${anchor(titles.get(name)!)}`})` : all).replaceAll("](../", "](");
  /** Each page's headings go one level down, under its own. A line in code can start with # too. */
  const lower = (text: string) => text.replace(/^```[^]*?^```$|^#/gm, found => found === "#" ? "##" : found);
  return `# Scrutable: the whole guide\n\nStart with README.md, which has your first dashboard. AI_AGENTS.md is for AI agents, and goes from a data file to a checked page. This has the rest:\n\n${[...titles.values()].map(title => `- [${title}](#${anchor(title)})`).join("\n")}\n\n${pages.map(({ text }) => lower(inside(text))).join("\n\n")}\n`;
}
