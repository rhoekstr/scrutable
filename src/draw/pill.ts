// A yes or no answer in a pill, such as pass or fail. It has an icon and a word, so nobody needs its color.
import { STATUS, type Answer } from "../data/answer.ts";
import { format } from "../data/format.ts";
import { html, svg } from "./dom.ts";
import type { Cell } from "./export.ts";
import type { Chart, Settled } from "./view.ts";
import { full, nameItem } from "./words.ts";

/** What true and false are called. */
export type Names = { yes: string; no: string };
export type Look = "yes" | "no" | "some" | "unknown";
type Pill = { look: Look; words: string };

const NONE = "Not known", { short } = format(",.0f");
const ICONS: Record<Look, string> = { yes: "M3 8.5l3.25 3.25L13 5", no: "M4 4l8 8M12 4l-8 8", some: "M3 8h10", unknown: "M5.75 6a2.25 2.25 0 1 1 3.4 1.95C8.4 8.4 8 8.8 8 9.75M7 13h2" };

type Count = number | undefined;
/** How many are yes, no and not known. Undefined for one that's hidden. */
function countsOf({ also }: Answer, k: number): [yes: Count, no: Count, unknown: Count] {
  const [yes, known, unknown] = also.map(({ values, status }) => status[k] === STATUS.hidden ? undefined : values[k] || 0);
  return [yes, yes === undefined || known === undefined ? undefined : known - yes, unknown];
}
const say = (n: Count) => n === undefined ? "Hidden" : short(n);

/** Only a plain "Pass" when every one passed. One that nobody knows about never counts as a pass. */
export function readPill({ answer, yesNo }: Settled, k: number): Pill {
  const [yes, no, unknown] = countsOf(answer, k), names = yesNo!;
  if (yes === undefined || no === undefined || unknown === undefined) return { look: "unknown", words: "Hidden" };
  const known = yes + no;
  if (!known) return { look: "unknown", words: unknown ? NONE : "No data" };
  if (!unknown && !no) return { look: "yes", words: names.yes };
  if (!unknown && !yes) return { look: "no", words: names.no };
  return { look: yes ? "some" : "no", words: `${names.yes}: ${short(yes)} of ${short(known)}${unknown ? `, ${short(unknown)} not known` : ""}` };
}

export const pillOf = ({ look, words }: Pill) =>
  html("span", { class: `pill ${look}` }, svg("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, svg("path", { d: ICONS[look], "data-decoration": true })), words);

export function pill(): Chart {
  const element = html("p", { class: "verdict", "data-summary": true });
  /** One check needs no counts beside it. */
  const isPlain = ({ answer }: Settled) => answer.items.every((_, k) => countsOf(answer, k).reduce<number>((sum, n) => sum + (n ?? 2), 0) < 2);
  const columns = ({ yesNo }: Settled) => [yesNo!.yes, yesNo!.no, NONE];
  return {
    element,
    draw(shown) { element.replaceChildren(pillOf(readPill(shown, 0))); },
    // In a table, people who can't see the pills hear how many are plain. A pill on its own already says everything.
    summary: shown => shown.splits.length ? `"${shown.yesNo!.yes}" for ${shown.answer.items.filter((_, k) => readPill(shown, k).look === "yes").length} of ${shown.answer.items.length}.` : "",
    own: {
      about: ({ yesNo }) => `"${yesNo!.yes}" on its own means that every answer is "${yesNo!.yes}". One that isn't known never counts as "${yesNo!.yes}" or "${yesNo!.no}", and the pill says how many there are.`,
      made: ({ label }) => `${label}, counted from the rows that match.`,
      many: ({ answer }) => answer.items.length,
      rows(shown, isFile, most) {
        const { answer, label, splits } = shown, plain = isPlain(shown), cell = (n: Count): Cell => isFile && n !== undefined ? full(n) : say(n);
        return [[splits[0]?.label ?? "", label, ...(plain ? [] : columns(shown))], ...answer.items.slice(0, most).map((item, k): Cell[] => [nameItem(item), readPill(shown, k).words, ...(plain ? [] : countsOf(answer, k).map(cell))])];
      },
      read(shown, { k = 0 }) {
        const { answer, label } = shown;
        return { title: nameItem(answer.items[k]!) || label, lines: [{ k, name: label, value: readPill(shown, k).words }], more: isPlain(shown) ? [] : countsOf(answer, k).map((n, i): [string, string] => [columns(shown)[i]!, say(n)]) };
      },
    },
  };
}
