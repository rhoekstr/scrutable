// An app's own sentence for a chart, with the numbers on screen filled in.
import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { fail } from "../data/error.ts";
import { readDate } from "../data/format.ts";
import { extremes, pairOf } from "./change.ts";
import { KINDS, listOf } from "./kinds.ts";
import type { AnyView, Settled } from "./view.ts";
import { nameItem, readPeriod } from "./words.ts";

const IN_BRACES = /\{([^{}]*)\}/g, ENDS = ["earliest", "latest"], EXTREMES = ["highest", "lowest"], /** The largest changes, for before and after. */ WAYS = ["rise", "fall"];

/** The names a view's sentence can have in braces. */
function namesFor({ kind, target, compare, earlier }: AnyView): string[] {
  const { isOne, eachDate } = KINDS[kind], both = (whats: string[], which: string[]) => whats.flatMap(what => which.map(w => `${what}.${w}`));
  if (!isOne && !eachDate) return [...both(["name", "value"], EXTREMES), ...(kind === "change" ? both(["name", "value", "change"], WAYS) : []), "dates"];
  return [...(eachDate ? both(["value", "date"], [...ENDS, ...EXTREMES]) : ["value"]), "name", "dates",
    ...[target?.min !== undefined && "target.min", target?.max !== undefined && "target.max", compare !== undefined && "compare", earlier && "earlier"].filter(name => !!name) as string[]];
}

/** Refuses a sentence that couldn't be filled in. */
export function checkSentence(view: AnyView) {
  const { title } = view, sentence = (view as { sentence?: string | false | null }).sentence ?? false;
  if (sentence === false) return; // One that's off does no harm.
  const names = namesFor(view), use = `Use ${listOf(names.map(n => `{${n}}`))}`;
  if (typeof sentence !== "string" || !sentence.trim()) fail(`"${title}" has the sentence "${sentence}". Use words, or leave it out.`);
  const asked = [...sentence.matchAll(IN_BRACES)].map(m => m[1]!), strange = asked.find(name => !names.includes(name));
  if (strange !== undefined) fail(`The sentence of "${title}" has {${strange}}, which this chart doesn't have. ${use}.`);
  if (/[{}]/.test(sentence.replace(IN_BRACES, ""))) fail(`The sentence of "${title}" has a brace without its pair.`);
  if (asked.every(name => name === "name")) fail(`The sentence of "${title}" has ${asked.length ? "only {name}" : "nothing"} in braces, so it would stay the same when people filter. ${use}.`);
}

type Asked = { shown: Settled; labelOf(column: string): string; /** A chart opened from a small one is all about one name, so its answer doesn't have it. */ about?: string | undefined };

/** One sentence for each name on a trend, and one for any other chart. It's empty when something in it can't be said, such as the highest of numbers when some are hidden. The built-in sentence says what it can then. */
export function fillAll(sentence: string, isTrend: boolean, asked: Asked): string {
  const all = (isTrend ? asked.shown.answer.items : [0]).map((_, k) => fill(sentence, k, isTrend, asked));
  return all.every(Boolean) ? all.join(" ") : "";
}

/** The sentence for one name, or for a whole bar chart. */
export function fill(sentence: string, k: number, isTrend: boolean, { shown, labelOf, about }: Asked): string {
  const { answer, extras, format: usual, formats, label } = shown, { items, dates, projected } = answer, format = formats?.[k] ?? usual, last = (isTrend ? projected - 1 : 0) * items.length + k;
  let isKnown = true;
  const say = (n = NaN) => { if (Number.isNaN(n)) isKnown = false; return format.spoken(n); };
  const words = sentence.replace(IN_BRACES, (_, asked: string) => {
    const [what, which] = asked.split(".") as [string, string?];
    if (what === "dates") return readPeriod(answer, labelOf);
    if (what === "target") return say(extras[which as "min" | "max"]?.(last));
    if (what === "compare") return say(extras.compare?.at(last));
    if (what === "earlier") return say(extras.before?.at(last));
    if (what === "name" && !which) return about || nameItem(items[k]!) || label;
    if (!which) return say(answer.values[k]);
    if (WAYS.includes(which)) {
      const at = most(shown, which), { difference = NaN } = at === undefined ? {} : pairOf(shown, at);
      if (what === "change") { if (Number.isNaN(difference)) isKnown = false; return format.gap(difference, true); }
      return at === undefined ? say() : what === "name" ? nameItem(items[at]!) : say(answer.values[at]);
    }
    const at = isTrend ? placeOnLine(answer, k, which) : placeInBars(answer, which);
    // Two bars that tie have one highest number, and no highest name.
    if (what === "name" && items.some((_, i) => i !== at && answer.values[i] === answer.values[at!])) return say();
    if (at === undefined) return say();
    return what === "value" ? say(answer.values[at]) : what === "date" ? readDate(dates[Math.floor(at / items.length)]!) : nameItem(items[at]!);
  });
  // Others can follow it, and so can warnings.
  return !isKnown ? "" : /[.!?]$/.test(words.trimEnd()) ? words.trim() : `${words.trim()}.`;
}

/** The place of one line's first, last, highest or lowest number. Projections don't count. */
function placeOnLine({ items, values, status, projected }: Answer, k: number, which: string) {
  const width = items.length, end = projected * width, sign = which === "highest" ? 1 : -1;
  if (ENDS.includes(which)) {
    const at = which === "earliest" ? k : end - width + k;
    // From one date to the same date isn't a change, and a date without a number isn't where a line starts or ends.
    return which === "earliest" && projected < 2 || Number.isNaN(values[at]!) ? undefined : at;
  }
  // One loop and no lists, because a table can have hundreds of names with a sentence each.
  let best: number | undefined, most = -Infinity;
  for (let at = k; at < end; at += width) {
    if (status[at] === STATUS.hidden) return;
    const n = values[at]! * sign;
    if (n > most) { most = n; best = at; }
  }
  return best;
}
/** The place of the highest or lowest bar. With names left out, hidden or added up as "Others", it may not be one of those showing. */
function placeInBars({ items, values, status, largerInOthers, leftOut }: Answer, which: string) {
  const all = items.map((_, k) => k).filter(k => !isOthers(items[k]!));
  if (leftOut || status.includes(STATUS.hidden) || (which === "highest" ? largerInOthers : all.length < items.length)) return;
  return extreme(values, all, which);
}
/** The place of the largest rise or fall. It's nothing when none went that way, two tie, or one that's hidden or left out could be larger. */
function most(shown: Settled, which: string) {
  const { known, isUnsure } = extremes(shown), [first, next] = which === "rise" ? known : known.toReversed(), size = (k?: number) => k === undefined ? NaN : pairOf(shown, k).difference;
  return !isUnsure && (which === "rise" ? size(first) > 0 : size(first) < 0) && size(first) !== size(next) ? first : undefined;
}
/** Of one bar, there's no highest or lowest. */
function extreme(values: ArrayLike<number>, places: number[], which: string) {
  const known = places.filter(at => !Number.isNaN(values[at]!));
  return known.length > 1 ? known.reduce((best, at) => (which === "highest" ? values[at]! > values[best]! : values[at]! < values[best]!) ? at : best) : undefined;
}
