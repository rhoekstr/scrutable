// Process maps, and phasesFrom(), which turns a list of actions into the columns they use.
import { inOrder, MOST, overTimeOf, partsOf } from "../data/answer.ts";
import { fail } from "../data/error.ts";
import { ARRIVED, AVERAGE, HERE, LEFT, NEXT } from "../data/own.ts";
import { isSecond, isDated, type NumberSpec, type Table } from "../data/table.ts";
import { addPart } from "../draw/parts.ts";
import { CHANGE, process } from "../draw/process.ts";
import { RIM } from "../draw/texture.ts";
import { namesIn, type AnyView } from "../draw/view.ts";
import { checkOrder } from "./checks.ts";

export { phasesFrom, type Actions, type Phases, type PhaseSpec, type RowNames } from "../data/phases.ts";

const STYLE = `
/* Each phase has a row of its own for its name, its box and its numbers, and they all line up. In one column, those go side by side. */
.process { display: grid; grid-template-rows: auto var(--high) auto; justify-content: center; gap: .25rem 1.25rem; } .process li, .phase { display: grid; grid-row: span 3; grid-template: subgrid / minmax(0, 1fr); } .phase { grid-area: 1 / 1 / span 3; padding: .25rem 0; justify-items: center; text-align: center; } .phase:not(:hover, [aria-pressed=true]) { background: none; } .phase:not([aria-pressed=true]) { border-color: transparent; }
.phase .label { overflow-wrap: anywhere; align-self: end; font-size: .875rem; line-height: 1.3; } .phase .track { position: relative; display: grid; place-items: center; width: 100%; } .phase .box { position: relative; } .phase .fill { position: absolute; inset: 0; border: ${RIM}px solid; border-radius: .25rem; } .box.empty .fill { background: var(--background) !important; border-style: dashed; }
.way { grid-area: 2 / 1; align-self: center; justify-self: stretch; height: 2px; margin-inline: -.6875rem; background: var(--edge); pointer-events: none; } .track .way { position: absolute; grid-area: auto; inset: calc(50% - 1px) 0 auto; margin: 0; } .process li:first-child .way { margin-inline-start: 50%; } .process li:last-child .way { margin-inline-end: 50%; } .process li:only-child .way { display: none; }
.tip-of { position: absolute; inset-inline-start: -.5625rem; top: calc(50% - .3125rem); width: .625rem; height: .625rem; fill: var(--edge); } .process li:first-child .tip-of { display: none; }
.numbers { display: grid; justify-items: center; align-content: start; font-variant-numeric: tabular-nums; } .fact { display: flex; gap: .25rem; align-items: center; } .size { width: .875rem; height: .875rem; fill: none; stroke: var(--soft); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; } .marks .size { stroke: var(--ink); }
.process:has([aria-pressed=true]) .phase:not([aria-pressed=true]) .fill { background-image: linear-gradient(var(--veil) 0 0); } .process { --veil: color-mix(in srgb, var(--track) 70%, transparent); }
/* A process that plays has room between its boxes, and over and under them, for what moves. Each box is filled from its floor. */
.well { display: contents; } .process.moving { position: relative; } .moving .well { position: relative; display: grid; align-items: end; background: var(--track); border-radius: .25rem; }
.process.moving { column-gap: var(--between); padding-inline: var(--between); } .process.moving .way { margin-inline: calc(var(--between) / -2 - 1px); } .process.moving .track .way { margin: 0; }
.sky { position: relative; grid-area: 2 / 1; pointer-events: none; } .process.stacked .sky { grid-area: 1 / 2; align-self: stretch; } .bubbles { position: absolute; width: 1px; height: 1px; overflow: visible; z-index: 1; } 
.bubbles.live { inset: 0 auto auto 0; z-index: 2; pointer-events: none; } .bubble { fill: var(--series-1); } :is(.bubbles, .bubble) circle { stroke: var(--background); stroke-width: 1; } .bubble { width: .875rem; height: .875rem; }
.process.stacked { grid-template-rows: none; column-gap: .5rem; row-gap: 1rem; } .process.stacked :is(li, .phase) { grid-row: auto; grid-column: span 3; grid-template: auto / subgrid; align-items: center; } .process.stacked .label { align-self: center; justify-self: start; padding-inline-start: .25rem; text-align: start; } .process.moving.stacked { row-gap: var(--between); padding: var(--between) 0; } .process.stacked .phase { grid-area: 1 / 1 / auto / -1; } .process.stacked li .way { grid-area: 1 / 2; align-self: stretch; justify-self: center; height: auto; width: 2px; margin: -.5625rem 0; } .process.moving.stacked li .way { margin: calc(var(--between) / -2 - 1px) 0; } .process.stacked .track { align-self: stretch; } .process.stacked li .track .way { grid-area: auto; inset: 0 auto 0 calc(50% - 1px); margin: 0; } .process.stacked li:first-child .way { margin-top: 1.75rem; } .process.stacked li:last-child .way { margin-bottom: 1.75rem; } .process.stacked li:is(:first-child, :last-child) .track .way { height: 50%; margin: 0; } .process.stacked li:first-child .track .way { top: 50%; } .process.tight li { grid-column: span 2; } .process.tight li .way { grid-area: 1 / 1; } .process.tight .track { grid-area: 1 / 1 / span 2; } .process.tight :is(.label, .numbers) { grid-column: 2; justify-self: start; padding-inline-start: .25rem; text-align: start; } .process.stacked .tip-of { inset-inline-start: calc(50% - .3125rem); top: -.625rem; transform: rotate(90deg); }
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
  return [...new Set([...order, ...isSecond(spec.columns[by!]) ? names : names.toSorted(inOrder)])];
}

/** The most names that rows can go to next: every phase, and the ways to finish. */
const MOST_NEXT = 50;
const RUNNING = { most: { start: MOST, label: "Most at once" }, change: { start: CHANGE, label: "Filling or emptying" } };
/** Finds the columns that `phasesFrom()` makes with a row for each move. Then it adds a column for each other way to read a running number. That has the same numbers in it, and only how its dates combine is different. */
function derive(view: AnyView, table: Table) {
  const { title, value, valueAs, wide, wideAs } = view, { columns, hide } = table.spec;
  if (value === HERE && view.to === undefined && view.moves === undefined && overTimeOf(table.spec, HERE) === "running" && [NEXT, LEFT].every(name => Object.hasOwn(columns, name))) {
    // Hiding small counts takes too long with more names than this, so then it doesn't play.
    if (!hide || [view.by!, NEXT].every(name => (namesIn(table, name)?.length ?? 0) <= 8)) view = { ...view, to: NEXT, moves: LEFT, ...(Object.hasOwn(columns, ARRIVED) && { arrivals: ARRIVED }) };
  }
  if (valueAs !== undefined && value === wide && valueAs === wideAs) fail(`"${title}" uses "${value}" the same way for its height and its width. Give valueAs and wideAs different words, or use two numbers.`);
  for (const [setting, as] of [["value", "valueAs"], ["wide", "wideAs"]] as const) {
    const name = view[setting]!, how = view[as];
    if (how === undefined) continue;
    if (!Object.hasOwn(RUNNING, how)) fail(`"${title}" has ${as}: "${how}". Use most or change.`);
    if (!isDated(table.spec)) fail(`"${title}" has ${as}: "${how}", which is about dates, and the table has none. Leave it out.`);
    if (overTimeOf(table.spec, name) !== "running") fail(`"${title}" has ${as}: "${how}", and "${name}" isn't a running number. Use a column with overTime: "running", such as the one phasesFrom() makes with dates: "moved".`);
    const { columns } = table.spec, own = columns[name] as NumberSpec, { start, label } = RUNNING[how], column = start + name;
    table = { ...table, spec: { ...table.spec, columns: { ...columns, [column]: { ...own, label, ...(how === "most" ? {} : { overTime: "sum", format: `+${own.format.replace("+", "")}` }) } } }, numbers: { ...table.numbers, [column]: table.numbers[name]! } };
    view = { ...view, [setting]: column };
  }
  return { view, table };
}

addPart("process", {
  styles: [STYLE], make: process, derive,
  // It uses the columns from `phasesFrom()`, unless it's told which.
  fill: view => ({ ...view, value: view.value ?? HERE, wide: view.wide ?? AVERAGE }),
  check(view, table) {
    const order = checkPhases(view, table), { to, moves, arrivals, title, value, wide, by } = view, { spec } = table;
    if ((to === undefined) !== (moves === undefined) || arrivals !== undefined && to === undefined) fail(`"${title}" needs both to: "...", the column with the phase each row went to next, and moves: "...", how many went there. arrivals can only go with those.`);
    if (to !== undefined && to === by) fail(`"${title}" uses "${to}" for its phases and for where each row went next. Use two different columns.`);
    const went = [moves, arrivals].filter(name => name !== undefined), rate = went.find(name => partsOf(spec, name)?.length === 2);
    if (moves !== undefined && !rate) {
      const { coded: { [by!]: from, [to!]: next }, numbers: { [moves]: many } } = table;
      const isSame = next && from && many && next.names.map(name => from.names.indexOf(name));
      if (isSame) for (let at = 0; at < table.rows; at++) if (many[at] !== 0 && isSame[next.codes[at]!] === from.codes[at]) fail(`"${title}" has a row where "${moves}" went from "${from.names[from.codes[at]!]}" to the same phase. Nothing moved there, so give it 0.`);
    }
    if (rate) fail(`"${title}" can't count moves with "${rate}", because it's a rate. Use a number column that adds up.`);
    // Everywhere it went is listed in one cell.
    const many = to === undefined ? 0 : namesIn(table, to)?.length ?? 0;
    if (many > MOST_NEXT) fail(`"${title}" can have at most ${MOST_NEXT} names in "${to}", and it has ${many}. Join some of them, such as every way to finish.`);
    // The chart counts on this order.
    const also = [wide!, ...went], zeros = [value, ...also].filter(name => name.startsWith(CHANGE) || overTimeOf(spec, name) === "running" || went.includes(name));
    return { also: also.map(value => ({ value })), ...(zeros.length && { zeros }), ...(order && { order }) };
  },
  asks: ({ by, to, moves }) => to === undefined ? [] : [{ value: moves!, stages: [by!, to], isMoves: true }],
});
