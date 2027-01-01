// Titles that follow the filters: "{state} population" is "All states population", then "Selected states (3) population", then "New Hampshire population".
import { fail, isGiven } from "../data/error.ts";
import { listOf } from "./kinds.ts";
import { lower, several } from "./words.ts";

export const TAG = /\{([^{}:]*)(?::([^{}]*))?\}/g;
/** What a title can ask about: a column people can filter by, or the places on a layer of a map, by what one of them is called. */
export type Tags = Map<string, { columns: string[]; label: string }>;

/** `labels` has every column that people can filter by, with what one of its names is. */
export function tagsFor(labels: [column: string, label: string][]): Tags {
  const tags: Tags = new Map();
  for (const [column, label] of labels) if (isGiven(column)) tags.set(column, { columns: [column], label });
  // Two maps can each have states of their own, and the data can too. They're all states to a reader, so a title follows any of them.
  for (const [column, label] of labels) if (!isGiven(column)) {
    const same = [...tags].filter(([tag, t]) => tag === lower(label) || lower(t.label) === lower(label));
    if (same.length) for (const [, tag] of same) tag.columns.push(column); else tags.set(lower(label), { columns: [column], label });
  }
  return tags;
}
export const hasTags = (title: string) => /[{}]/.test(title);
/** Refuses a title that couldn't be filled in. */
export function checkTitle(title: string, tags: Tags, isDated = true, what = "title") {
  for (const [, tag, several] of title.matchAll(TAG)) {
    if (tag === "dates" && !isDated) fail(`The ${what} "${title}" has {dates}, and the table has no dates. Leave it out.`);
    if (tag !== "dates" && !tags.has(tag!)) fail(`The ${what} "${title}" has {${tag}}, which isn't something people can filter by here. Use ${listOf([...tags.keys(), ...(isDated ? ["dates"] : [])].map(t => `{${t}}`))}.`);
    if (several !== undefined && (tag === "dates" || !several.trim())) fail(`The ${what} "${title}" has ${tag === "dates" ? "words after {dates}, which has none of its own" : `no word after {${tag}:`}. Write a tag as {state}, or as {state:states} to choose the word for more than one.`);
  }
  if (hasTags(title.replace(TAG, ""))) fail(`The ${what} "${title}" has a brace without its pair.`);
}
/** The title for the filters that are on. */
export function fillTitle(title: string, tags: Tags, chosen: ReadonlyMap<string, ReadonlySet<string>>, dates: string) {
  return title.replace(TAG, (_, tag: string, words: string | undefined, at: number) => {
    if (tag === "dates") return dates;
    const { columns, label } = tags.get(tag)!, names = [...new Set(columns.flatMap(column => [...chosen.get(column) ?? []]))], many = words?.trim() ?? several(lower(label)), say = (word: string) => /[^:.?!\s]\s*$/.test(title.slice(0, at)) ? word.toLowerCase() : word; // A new part of the title starts after a colon.
    return names.length === 1 ? names[0]! : names.length ? `${say("Selected")} ${many} (${names.length.toLocaleString("en-US")})` : `${say("All")} ${many}`;
  });
}
/** What in a card has its title, to change it later. It's read once, before the title is filled in, so nothing else can look like it. */
export function labelsWith(title: string, roots: Element[]): ((now: string) => void)[] {
  return roots.flatMap(root => [root, ...root.querySelectorAll("[aria-label], caption")]).flatMap(element => {
    const label = element.getAttribute("aria-label");
    return label?.includes(title) ? [(now: string) => element.setAttribute("aria-label", label.replace(title, () => now))] : element.localName === "caption" && element.textContent === title ? [(now: string) => { element.textContent = now; }] : [];
  });
}
