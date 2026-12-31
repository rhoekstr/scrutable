// Survey answers.
import { fail, list, onlyThese } from "../data/error.ts";
import type { Table } from "../data/table.ts";
import { px } from "../draw/dial.ts";
import { svg } from "../draw/dom.ts";
import type { Ink } from "../draw/inks.ts";
import { BAR, EDGE, round, type Small } from "../draw/mini.ts";
import { addPart } from "../draw/parts.ts";
import { headline, inkAt, looksOf, mainOf, MOST_ANSWERS, reachOf, rowOf, sidesOf, spansOf, survey } from "../draw/survey.ts";
import { inInk, RIM } from "../draw/texture.ts";
import { isList, namesIn, type AnyView } from "../draw/view.ts";
import { ROWED } from "../look/rowed.ts";

const STYLE = `
.survey { position: relative; } .survey > .slide { position: absolute; inset: 0; width: 100%; height: 100%; }
.each .heads > :first-child { grid-column-start: 2; } .each .heads .mark { justify-content: center; min-width: 0; padding: .125rem .25rem; text-align: center; overflow-wrap: anywhere; }
.survey .fill { position: absolute; border: ${RIM}px solid var(--rim); background: var(--color); border-radius: .125rem; } .survey .pale { --background: var(--rim); } .survey .pointed { outline: 2px solid var(--ink); outline-offset: 1px; z-index: 1; }
.survey .line { position: absolute; inset-block: -.25rem; width: 2px; margin-inline-start: -1px; background: var(--ink); }
.each li { align-items: end; padding-top: .75rem; } .each .part { display: grid; justify-items: center; } .each .part strong { grid-row: 1; } .each .track { width: 100%; height: calc(3.5rem * var(--tall)); border-bottom: 1.5px solid var(--edge); } .each:not(.stacked) .fill { inset-inline: 22%; bottom: 0; }
.each.stacked li { grid-template-columns: minmax(0, 1fr); gap: .25rem; } .each.stacked .part { grid-template-columns: minmax(0, 1fr) auto; justify-items: start; gap: 0 .5rem; } .each.stacked .part strong { grid-area: 1 / 2; } .each.stacked .track { grid-area: 2 / 1 / 3 / 3; height: calc(.875rem * var(--tall)); border: 0; } .each.stacked .fill { inset-block: 0; }
[data-view=survey] table :is(th, td) { vertical-align: bottom; }
@media (forced-colors: active) { .survey .fill { forced-color-adjust: none; background: CanvasText !important; border-color: Canvas !important; } .survey .fill.pale { background: Canvas !important; border-color: CanvasText !important; } .survey .line { background: CanvasText; } }
`;

/** The most answers that aren't on the scale. */
const MOST_NONE = 2;
function checkAnswers({ title, by, answers, sides, questions }: AnyView, table: Table) {
  if (typeof answers !== "object" || !answers || typeof answers.column !== "string") return fail(`"${title}" needs answers: { column: "...", order: ["...", "..."] }, the column with the answers, and every answer in order.`);
  const { column, order, none = [] } = answers;
  onlyThese(answers, ["column", "order", "none"], `The answers of "${title}"`);
  if (!isList(order, 2, MOST_ANSWERS)) fail(`The answers of "${title}" need order: ["...", "..."], two to ${MOST_ANSWERS} different answers from one end to the other.`);
  if (!isList(none, 0, MOST_NONE) || none.some(n => order.includes(n))) fail(`The answers of "${title}" can have none: ["..."], one or two answers that aren't in order.`);
  if (column === by) fail(`"${title}" uses "${column}" for the questions and the answers. Use two different columns.`);
  if (sides !== undefined && typeof sides !== "boolean" && !(isList(sides, 2, 2))) fail(`"${title}" has sides: ${JSON.stringify(sides)}. Use true or false, or two different names, such as ["Disagree", "Agree"].`);
  if (Object.hasOwn(table.spec.columns, column) && table.spec.columns[column]!.type !== "category") fail(`"${title}" can't use "${column}" for its answers, because it isn't a category column.`);
  const extra = namesIn(table, column)?.filter(name => !order.includes(name) && !none.includes(name)) ?? [];
  if (extra.length) fail(`"${title}" doesn't say where these answers go: ${list(extra)}. Add them to order, or to none if they aren't on the scale.`);
  if (questions === undefined) return;
  if (!isList(questions)) fail(`"${title}" has questions that aren't a list of different names. Use questions: ["...", "..."].`);
  const asked = namesIn(table, by!), lost = asked ? questions.filter(q => !asked.includes(q)) : [];
  if (lost.length) fail(`"${title}" lists questions that aren't in "${by}": ${list(lost)}. Check how they're written.`);
}

const small: Small = {
  ends(shown, k, { sides }) {
    return reachOf(rowOf(shown, k), shown.answer.survey!, sides);
  },
  least: 0, // Shares are always on one scale.
  draw({ shown, k, wide, high, rem, ends: [low, top], sides, named }) {
    const survey = shown.answer.survey!, { many } = survey, row = rowOf(shown, k), looks = looksOf(shown), filled = (a: number, ink: Ink, d: string) => inInk(ink, d).map((part, i) => named(`${a} ${i}`, part)), size = top - low;
    if (!row.isWhole || !size) return [];
    if (sides) {
      const tall = Math.min(BAR * rem, high - 2 * EDGE), y = (high - tall) / 2, x = (v: number) => EDGE + (v - low) / size * (wide - 2 * EDGE), middle = `M${px(x(0))} ${px(y - 3)}V${px(y + tall + 3)}`;
      return [...spansOf(row, survey, sides).flatMap(([from, to], a) => to > from ? filled(a, looks[a]!, round(x(from), y, Math.max(3, x(to) - x(from)), tall, 1)) : []), svg("path", { class: "limit thin", d: middle })];
    }
    const step = (wide - 2 * EDGE) / many, bar = Math.min(step * 0.7, 1.5 * rem), floor = high - EDGE, tops = row.top();
    return [...sidesOf(survey).all.flatMap(a => { const tall = row.share(a) / size * (floor - EDGE); return tall > 0 ? filled(a, inkAt(shown, looks, tops, a), round(EDGE + step * a + (step - bar) / 2, floor - Math.max(3, tall), bar, Math.max(3, tall), 1)) : []; }),
      svg("path", { class: "base", d: `M${EDGE} ${floor}H${wide - EDGE}`, "data-decoration": true })];
  },
  amount: headline,
  what: ({ answer: { survey } }, { sides }) => mainOf(survey!, sides)?.name ?? "Most common answer",
};

addPart("survey", {
  styles: [ROWED, STYLE], make: survey, small,
  check(view, table) { checkAnswers(view, table); return { answers: { ...view.answers!, rows: view.questions } }; },
});
