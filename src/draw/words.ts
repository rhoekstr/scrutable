// How answers read in words, the same in every chart, table and export.
import { isOthers, STATUS, type Answer, type Item, type Numbers } from "../data/answer.ts";
import { readDate, type Format } from "../data/format.ts";
import type { TableSpec } from "../data/table.ts";

/** What a chart knows an item by. "Others" is "", because how many it holds can change. */
export const keyOf = (item: Item) => isOthers(item) ? "" : item.name;
export const nameItem = (item: Item) => isOthers(item) ? `Others (${item.others})` : item.name;

export function readValue({ values, status }: Numbers, at: number, format: Format, isSpoken = false) {
  return status[at] === STATUS.dividedByZero ? "Can't divide by 0" : status[at] === STATUS.hidden ? "Hidden" : format[isSpoken ? "spoken" : "short"](values[at]!);
}

/** The highest and the lowest of some numbers. `known` is where they are, without any that are missing. */
export function sayEnds(numbers: Numbers, known: number[], nameAt: (at: number) => string, format: Format, isAll: boolean) {
  if (!known.length) return "";
  const { values } = numbers, high = known.reduce((a, b) => values[b]! > values[a]! ? b : a), low = known.reduce((a, b) => values[b]! < values[a]! ? b : a), shown = isAll ? "" : " shown";
  const say = (at: number) => { const ties = known.filter(o => values[o] === values[at]).length - 1; return `${nameAt(at)}, at ${readValue(numbers, at, format)}${ties ? ` (and ${ties} more the same)` : ""}`; };
  if (known.length === 1) return `Only one number${shown}: ${say(high)}.`;
  return values[high] === values[low] ? `Every number${shown} is ${readValue(numbers, high, format)}.` : `Highest${shown}: ${say(high)}. Lowest${shown}: ${say(low)}.`;
}

/** A number for a file, without the noise from adding up decimals. */
export const full = (value: number) => Number.isNaN(value) ? "" : Number(value.toPrecision(15));
/** Such as "Riders, trips and hours", with only the first one's capital. */
/** Joins labels, or with `isNames`, names of their own such as "North", which keep their capitals. */
export const listAll = (names: string[], isNames = false) => { const all = names.map((n, i) => i && !isNames ? lower(n) : n); return all.length < 2 ? all.join() : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`; };
export const upper = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);
/** A label in the middle of a sentence. One like "FTE plan" or "Prior Year" keeps its capitals. */
export const lower = (text: string) => /^\p{Lu}\p{Ll}/u.test(text) && !/^\S+ \p{Lu}\p{Ll}/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;

/** Why a chart has nothing to show, or nothing at all when it does. */
export function whyEmpty({ values, status, spread, field }: Answer, filtered: boolean) {
  const isShape = !!(spread || field);
  if (isShape ? values.some(n => n > 0) : !values.every(Number.isNaN)) return "";
  if (status.includes(STATUS.hidden)) return "There's nothing to show, because the count behind it is too small.";
  if (status.includes(STATUS.missing)) return "The numbers are missing from the data.";
  if (status.includes(STATUS.dividedByZero)) return "This can't be worked out, because it would divide by zero.";
  if (values.some(n => n === 0)) return "There's nothing to show, because they all count as zero.";
  return filtered ? "Nothing matches these filters." : "There is no data.";
}

/** True when a line breaks because the data has no rows there. It may be missing, or there may never have been any. */
export const someEmpty = ({ status }: Answer) => status.includes(STATUS.noRows);
export const someMissing = ({ status, grid }: Answer) => [...status, ...(grid?.status ?? [])].some(s => s === STATUS.partial || s === STATUS.missing);
const statuses = ({ status, also, earlier, flow, survey, grid }: Answer) => [status, ...[grid, survey, earlier, ...also].flatMap(numbers => numbers ? [numbers.status] : []), ...(flow ? [...flow.stages.map(s => s.status), flow.links.map(l => l.status)] : [])];
export const someHidden = (answer: Answer) => statuses(answer).some(s => s.includes(STATUS.hidden));
/** True when this number, or one it's shown beside, is hidden. */
export const isHidden = (answer: Answer, at: number) => statuses(answer).some(s => s[at] === STATUS.hidden);
/** Such as "Hidden: any number from fewer than 5 employees, and any that would give one away." */
export const sayHidden = ({ hide, columns }: TableSpec) => hide ? `Hidden: any number from fewer than ${hide.below} ${hide.count ? lower(columns[hide.count]!.label) : "rows"}, and any that would give one away.` : "";
export const readSource = ({ source, asOf }: TableSpec) => `${source.replace(/\.$/, "")}. As of ${readDate(asOf)}.`;

export const readRange = (from: string, to: string, day = readDate) => from === to ? day(from) : `${day(from)} to ${day(to)}`;

/** The dates behind an answer. The two halves of a rate can cover different ones. */
export function readPeriod({ covers }: Answer, labelOf: (column: string) => string, day = readDate) {
  const ranges = covers.map(({ from, to }) => readRange(from, to, day));
  return new Set(ranges).size === 1 ? ranges[0]! : covers.map(({ column }, i) => `${labelOf(column)}: ${ranges[i]}`).join(". ");
}
/** What a number is compared with. An earlier period comes with its dates. */
export const nameBefore = (compare: { label: string }, before?: { label: string; from: string; to: string; isMoment: boolean }) => compare !== before ? compare.label
  : `${before.label} (${before.isMoment ? `as of ${readDate(before.to)}` : [...new Set([before.from, before.to])].map(readDate).join(" – ")})`;
