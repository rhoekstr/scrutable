// Process maps, and phasesFrom(), which turns a list of actions into the columns they use.
import { inOrder, partsOf } from "../data/answer.ts";
import { fail } from "../data/error.ts";
import { AVERAGE, HERE } from "../data/phases.ts";
import type { Table } from "../data/table.ts";
import { addPart } from "../draw/parts.ts";
import { process } from "../draw/process.ts";
import { RIM } from "../draw/texture.ts";
import { namesIn, type AnyView } from "../draw/view.ts";
import { checkOrder } from "./checks.ts";

export { phasesFrom, type Actions, type Phases, type PhaseSpec } from "../data/phases.ts";

const STYLE = `
/* Each phase has a row of its own for its name, its box and its numbers, and they all line up. In one column, those go side by side. */
.process { display: grid; grid-template-rows: auto var(--high) auto; justify-content: center; gap: .25rem 1.25rem; } .process li, .phase { display: grid; grid-row: span 3; grid-template: subgrid / minmax(0, 1fr); } .phase { grid-area: 1 / 1 / span 3; padding: .25rem 0; justify-items: center; text-align: center; } .phase:not(:hover, [aria-pressed=true]) { background: none; } .phase:not([aria-pressed=true]) { border-color: transparent; }
.phase .label { overflow-wrap: anywhere; align-self: end; font-size: .875rem; line-height: 1.3; } .phase .track { position: relative; display: grid; place-items: center; width: 100%; } .phase .box { position: relative; } .phase .fill { position: absolute; inset: 0; border: ${RIM}px solid; border-radius: .25rem; } .box.empty .fill { background: var(--background) !important; border-style: dashed; }
.way { grid-area: 2 / 1; align-self: center; justify-self: stretch; height: 2px; margin-inline: -.6875rem; background: var(--edge); pointer-events: none; } .track .way { position: absolute; grid-area: auto; inset: calc(50% - 1px) 0 auto; margin: 0; } .process li:first-child .way { margin-inline-start: 50%; } .process li:last-child .way { margin-inline-end: 50%; } .process li:only-child .way { display: none; }
.tip-of { position: absolute; inset-inline-start: -.5625rem; top: calc(50% - .3125rem); width: .625rem; height: .625rem; fill: var(--edge); } .process li:first-child .tip-of { display: none; }
.numbers { display: grid; justify-items: center; align-content: start; font-variant-numeric: tabular-nums; } .fact { display: flex; gap: .25rem; align-items: center; } .size { width: .875rem; height: .875rem; fill: none; stroke: var(--soft); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; } .marks .size { stroke: var(--ink); }
.process:has([aria-pressed=true]) .phase:not([aria-pressed=true]) .fill { background-image: linear-gradient(var(--veil) 0 0); } .process { --veil: color-mix(in srgb, var(--track) 70%, transparent); }
.process.stacked { grid-template-rows: none; column-gap: .5rem; row-gap: 1rem; } .process.stacked :is(li, .phase) { grid-row: auto; grid-column: span 3; grid-template: auto / subgrid; align-items: center; } .process.stacked .label { align-self: center; justify-self: start; padding-inline-start: .25rem; text-align: start; } .process.stacked .phase { grid-area: 1 / 1 / auto / -1; } .process.stacked li .way { grid-area: 1 / 2; align-self: stretch; justify-self: center; height: auto; width: 2px; margin: -.5625rem 0; } .process.stacked .track { align-self: stretch; } .process.stacked li .track .way { grid-area: auto; inset: 0 auto 0 calc(50% - 1px); margin: 0; } .process.stacked li:first-child .way { margin-top: 1.75rem; } .process.stacked li:last-child .way { margin-bottom: 1.75rem; } .process.stacked li:is(:first-child, :last-child) .track .way { height: 50%; margin: 0; } .process.stacked li:first-child .track .way { top: 50%; } .process.tight li { grid-column: span 2; } .process.tight li .way { grid-area: 1 / 1; } .process.tight .track { grid-area: 1 / 1 / span 2; } .process.tight :is(.label, .numbers) { grid-column: 2; justify-self: start; padding-inline-start: .25rem; text-align: start; } .process.stacked .tip-of { inset-inline-start: calc(50% - .3125rem); top: -.625rem; transform: rotate(90deg); }
`;

/** The most phases that a process map has. */
const MOST_PHASES = 12;
/** Every phase, in the order they go. */
function checkPhases(view: AnyView, table: Table) {
  const { title, by, value, wide, order = [] } = view, { spec } = table, names = namesIn(table, by!);
  // Any other name that isn't there is refused later, with the ones to choose from.
  for (const [setting, name, what, usual] of [["value", value, "how tall", HERE], ["wide", wide, "how wide", AVERAGE]] as const) if (typeof name !== "string" || name === usual && !partsOf(spec, name)) fail(`"${title}" needs ${setting}: "...", a number column or a rate that says ${what} each box is. Without it, that's "${usual}", which phasesFrom() makes.`);
  if (value === wide) fail(`"${title}" uses "${value}" both ways. Use two different numbers.`);
  const type = Object.hasOwn(spec.columns, by!) ? spec.columns[by!]!.type : undefined;
  if (type === "groups") fail(`"${title}" is split by "${by}", a groups column, and a row can be in only one phase. Use a category column.`);
  checkOrder(view, "phases", by!, type === "category" ? names : undefined);
  if (!names || type !== "category") return; // It's refused later, with the ones to choose from.
  if (names.length > MOST_PHASES) fail(`"${title}" would have ${names.length} phases, and there's room for ${MOST_PHASES}. Join some of them in the data.`);
  return [...new Set([...order, ...names.toSorted(inOrder)])];
}

addPart("process", {
  styles: [STYLE], make: process,
  // It uses the columns from `phasesFrom()`, unless it's told which.
  fill: view => ({ ...view, value: view.value ?? HERE, wide: view.wide ?? AVERAGE }),
  check(view, table) { const order = checkPhases(view, table); return order && { order }; },
});
