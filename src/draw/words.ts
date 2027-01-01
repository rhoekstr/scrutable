// How answers read in words, the same in every chart, table and export.
import { isOthers, STATUS, type Answer, type Extent, type Item, type Numbers } from "../data/answer.ts";
import { format, readDate, type Format } from "../data/format.ts";
import type { TableSpec } from "../data/table.ts";

/** What a chart knows an item by. "Others" is "", because how many it holds can change. */
export const keyOf = (item: Item) => isOthers(item) ? "" : item.name;
export const nameItem = (item: Item) => isOthers(item) ? `Others (${item.others})` : item.name;

export function readValue({ values, status }: Numbers, at: number, format: Format, isSpoken = false) {
  return status[at] === STATUS.dividedByZero ? "Can't divide by 0" : status[at] === STATUS.hidden ? "Hidden" : format[isSpoken ? "spoken" : "short"](values[at]!);
}

const PERCENT = format(".0%");
/** A part of a whole, such as 47%. One that isn't zero never reads "0%". */
export const sayPercent = (share: number) => Number.isNaN(share) ? "–" : share > 0 && share < 0.005 ? "<1%" : PERCENT.short(share);

/** What a chart says on the dates that have no number, so it can leave room for those words. */
export const sayGaps = ({ gaps }: Pick<Extent, "gaps">, format: Format) => Array.from(gaps, status => readValue({ values: Float64Array.of(NaN), status: Uint8Array.of(status) }, 0, format));

/** A number for a tooltip or a table, which also say when some of what's behind it is missing. */
export const readWhole = (numbers: Numbers, at: number, format: Format) => readValue(numbers, at, format) + (numbers.status[at] === STATUS.partial ? " (some missing)" : "");

/** The same, for one number that isn't in a list. */
export const readOne = (value: number, status: number, format: Format) => status === STATUS.hidden ? "Hidden" : format.short(value) + (status === STATUS.partial ? " (some missing)" : "");

/** Which small maps have a scale of their own, and which names aren't on a map, with what `read` says about them. */
export function sayLost(alone: string[], { items }: Answer, isThere: (name: string) => boolean, read: (at: number) => string, between = ", ") {
  const lost = items.flatMap((item, k) => !isThere(nameItem(item)) ? [`${nameItem(item)}: ${read(k)}`] : []);
  return [alone.length && `Not to scale: ${listAll(alone, true)}.`, lost.length && `Not on the map: ${lost.slice(0, 3).join(between)}${lost.length > 3 ? `${between}and ${lost.length - 3} more` : ""}.`].filter(Boolean).join(" ");
}
/** The highest and the lowest of some numbers, for a summary. `name` says whose each one is. */
export function sayEnds(numbers: Numbers, format: Format, name: (at: number) => string, isWhole = true) {
  const { values } = numbers, places = [...values.keys()].filter(at => !Number.isNaN(values[at]!)), shown = isWhole && places.length === values.length ? "" : " shown";
  if (!places.length) return "";
  const known = places.map(at => values[at]!), least = known.reduce((a, b) => Math.min(a, b)), most = known.reduce((a, b) => Math.max(a, b));
  const say = (value: number) => { const [first, ...rest] = places.filter(at => values[at] === value) as [number, ...number[]]; return `${name(first)}, at ${readValue(numbers, first, format)}${rest.length ? ` (and ${rest.length} more the same)` : ""}`; };
  if (places.length === 1) return `Only one number${shown}: ${say(least)}.`;
  return least === most ? `Every number${shown} is ${readValue(numbers, places[0]!, format)}.` : `Highest${shown}: ${say(most)}. Lowest${shown}: ${say(least)}.`;
}

/** What "Others" adds up to, when a chart doesn't draw it. */
export function sayOthers(answer: Answer, format: Format) {
  const at = answer.items.findIndex(isOthers);
  return at < 0 || answer.status[at] === STATUS.noRows ? "" : `${nameItem(answer.items[at]!)}, not drawn: ${readValue(answer, at, format)}.`;
}
/** A number for a file, without the noise from adding up decimals. */
export const full = (value: number) => Number.isNaN(value) ? "" : Number(value.toPrecision(15));
/** A number for a file, in full, or for a table. A hidden one is a word in both. */
export const cellOf = (numbers: Numbers, at: number, format: Format, isFile: boolean) => isFile && numbers.status[at] !== STATUS.hidden ? full(numbers.values[at]!) : readWhole(numbers, at, format);
/** Joins labels, such as "Riders, trips and hours", or with `isNames`, names of their own such as "North", which keep their capitals. */
export const listAll = (names: string[], isNames = false) => { const all = names.map((n, i) => i && !isNames ? lower(n) : n); return all.length < 2 ? all.join() : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`; };
/** More than one of something, such as "counties". */
export const several = (what: string) => /[^aeiou]y$/.test(what) ? `${what.slice(0, -1)}ies` : /(s|x|z|ch|sh)$/.test(what) ? `${what}es` : `${what}s`;
export const upper = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);
/** A label in the middle of a sentence. One like "FTE plan" or "New York" keeps its capitals. */
export const lower = (text: string) => /^\p{Lu}\p{Ll}/u.test(text) && !/^\S+ \p{Lu}\p{Ll}|^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;

/** Why a chart has nothing to show, or nothing at all when it does. */
export function whyEmpty({ values, status, spread, field }: Answer, filtered: boolean) {
  const isShape = !!(spread || field);
  if (isShape ? values.some(n => n > 0) : !values.every(Number.isNaN)) return "";
  if (status.includes(STATUS.hidden)) return "There's nothing to show, because the count behind it is too small.";
  if (status.includes(STATUS.missing)) return "The numbers are missing from the data.";
  if (status.includes(STATUS.dividedByZero)) return "This can't be worked out, because it would divide by zero.";
  if (status.includes(STATUS.nothing)) return "There's nothing to work this out from yet.";
  if (values.some(n => n === 0)) return "There's nothing to show, because they all count as zero.";
  return filtered ? "Nothing matches these filters." : "There is no data.";
}

/** True when a line breaks because the data has no rows there. It may be missing, or there may never have been any. */
export const someEmpty = ({ status }: Answer) => status.includes(STATUS.noRows);
export const someMissing = ({ status, grid }: Pick<Answer, "status" | "grid">) => [...status, ...(grid?.status ?? [])].some(s => s === STATUS.partial || s === STATUS.missing);
const statuses = ({ status, also, earlier, flow, survey, grid }: Answer) => [status, ...[grid, survey, earlier, ...also].flatMap(numbers => numbers ? [numbers.status] : []), ...(flow ? [...flow.stages.map(s => s.status), flow.links.map(l => l.status)] : [])];
export const someHidden = (answer: Answer) => statuses(answer).some(s => s.includes(STATUS.hidden));
/** True when this number, or one it's shown beside, is hidden. */
export const isHidden = (answer: Answer, at: number) => statuses(answer).some(s => s[at] === STATUS.hidden);
/** Such as "Hidden: any number from fewer than 5 employees, and any that would give one away." With `per`, each item counts once, however many rows it has. */
export const sayHidden = ({ hide, columns }: TableSpec, per?: string) => hide ? `Hidden: any number from fewer than ${hide.below} ${hide.count ? lower(columns[hide.count]!.label) : per ? "items" : "rows"}, and any that would give one away.` : "";
export const readSource = ({ source, asOf }: TableSpec) => `${source.replace(/\.$/, "")}. As of ${readDate(asOf)}.`;

/** For the middle of a sentence, such as "the week of Dec 28, 2026". */
export const sayDate = (date: string) => readDate(date).replace(/^Week/, "the week");
export const readRange = (from: string, to: string, day = readDate) => from === to ? day(from) : `${day(from)} to ${day(to)}`;

/** The dates behind an answer. The two halves of a rate can cover different ones. */
export function readPeriod({ covers }: Answer, labelOf: (column: string) => string, day = readDate) {
  const ranges = covers.map(({ from, to }) => readRange(from, to, day));
  return new Set(ranges).size === 1 ? ranges[0]! : covers.map(({ column }, i) => `${labelOf(column)}: ${ranges[i]}`).join(". ");
}
/** What a number is compared with. An earlier period comes with its dates. */
export const nameBefore = (compare: { label: string }, before?: { label: string; from: string; to: string; isMoment: boolean }) => compare !== before ? compare.label
  : `${before.label} (${before.isMoment ? `as of ${readDate(before.to)}` : [...new Set([before.from, before.to])].map(readDate).join(" – ")})`;
