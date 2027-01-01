// Titles that follow the filters: "{state} population" is "All states population", then "Selected states (3) population", then "New Hampshire population".
import { fail, isGiven } from "../data/error.ts";
import { listOf } from "./kinds.ts";
import { lower, several, upper } from "./words.ts";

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
/** Refuses a title that couldn't be filled in. `hasLevel` is for a card that can use {level}. A column with that name comes first. */
export function checkTitle(title: string, tags: Tags, isDated = true, what = "title", hasLevel = false) {
  for (const [, tag, several] of title.matchAll(TAG)) {
    if (tag === "dates" && !isDated) fail(`The ${what} "${title}" has {dates}, and the table has no dates. Leave it out.`);
    const isLevel = tag === "level" && hasLevel && !tags.has(tag), isPlain = isLevel || tag === "dates";
    if (!isPlain && !tags.has(tag!)) fail(`The ${what} "${title}" has {${tag}}, which isn't something people can filter by here. Use ${listOf([...tags.keys(), ...(isDated ? ["dates"] : [])].map(t => `{${t}}`))}.`);
    if (several !== undefined && (isPlain || !several.trim())) fail(`The ${what} "${title}" has ${isPlain ? `words after {${tag}}, which has none of its own` : `no word after {${tag}:`}. Write a tag as {state}, or as {state:states} to choose the word for more than one.`);
  }
  if (hasTags(title.replace(TAG, ""))) fail(`The ${what} "${title}" has a brace without its pair.`);
}
/** The title for the filters that are on. {level} is what a card that goes from one kind of place to the next shows now, such as "Counties", and `level` is what one of those is called. */
export function fillTitle(title: string, tags: Tags, chosen: ReadonlyMap<string, ReadonlySet<string>>, dates: string, level?: string) {
  return title.replace(TAG, (_, tag: string, words: string | undefined, at: number) => {
    if (tag === "dates") return dates;
    if (tag === "level" && level !== undefined && !tags.has(tag)) return at ? several(lower(level)) : upper(several(lower(level)));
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
