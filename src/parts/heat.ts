// Heat tables.
import { MOST_ACROSS } from "../data/answer.ts";
import { EACH } from "../data/periods.ts";
import { fail } from "../data/error.ts";
import type { Table } from "../data/table.ts";
import { heat } from "../draw/heat.ts";
import { listOf } from "../draw/kinds.ts";
import { addPart } from "../draw/parts.ts";
import { namesIn, type AnyView } from "../draw/view.ts";
import { RAMP } from "../look/ramp.ts";
import { checkAcross, checkOrder } from "./checks.ts";

const STYLE = `
.heat table { border-collapse: separate; border-spacing: 2px; table-layout: fixed; } .heat :is(th, td) { padding: .25rem .375rem; border: 0; } .heat th:first-child { width: max(var(--name), 22%); padding-inline-start: 0; } .heat thead th { vertical-align: bottom; line-height: 1.3; text-align: center; overflow-wrap: anywhere; } .heat thead th:first-child { text-align: start; } .heat thead .mark { justify-content: center; width: 100%; min-width: 0; padding: .125rem .25rem; }
.heat td { height: calc(2rem * var(--tall)); text-align: center; border-radius: .125rem; } .heat td.none { font-size: .8125rem; color: var(--soft); } .heat strong { font-weight: 500; } .heat .ask { width: calc(100% + .5rem); min-width: 0; min-height: max(24px, 2rem); padding: .125rem .5rem; margin-inline-start: -.5rem; overflow-wrap: anywhere; line-height: 1.3; } .heat .pointed, .heat.stacked .now { outline: 2px solid var(--ink); outline-offset: -1px; } .heat thead .now { box-shadow: inset 0 -2px var(--ink); color: var(--ink); } .heat:not(.stacked) .what { display: none; }
.heat.stacked tr { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, max(4.5rem, var(--least) + .75rem)), 1fr)); gap: 2px; border: 0; } .heat.stacked tbody th { grid-column: 1 / -1; width: auto; } .heat.stacked td { display: block; align-content: center; height: auto; min-height: calc(2.75rem * var(--tall)); } .heat.stacked :is(.what, strong) { display: block; } .heat.stacked .what { overflow-wrap: anywhere; font-size: .8125rem; color: var(--ink); }
@media (forced-colors: active) { .heat:not(.stacked) thead .now { outline: 2px solid CanvasText; outline-offset: -1px; } }
`;

function checkHeat(view: AnyView, table: Table) {
  const { title, by, across, order, each } = view;
  if (each !== undefined && (across !== undefined || ![...EACH, "day"].includes(each))) fail(`"${title}" has each: "${each}". ${across !== undefined ? "That's for dates, and its columns are names, so leave it out" : `Use ${listOf(["day", ...EACH.slice(1)])}`}.`);
  if (across === undefined) { if (order !== undefined) fail(`"${title}" has an order, and its columns are dates, which are always in order. Leave it out, or name a column with across.`); return; }
  checkAcross(title, by!, across, table, ", and there's a column for each date");
  const names = namesIn(table, across);
  checkOrder(view, "names", across, names);
  if (!names) return;
  const many = (order ?? names).length;
  if (many > MOST_ACROSS) fail(`"${title}" would have ${many} columns, and there's room for ${MOST_ACROSS}. ${order ? "List fewer" : `Use order to say which ones${(namesIn(table, by!)?.length ?? 0) > MOST_ACROSS ? "" : `, or split it by "${across}" and put "${by}" across`}`}.`);
}

addPart("heat", {
  styles: [RAMP, STYLE], make: heat,
  check(view, table) { checkHeat(view, table); return { across: view.across, grid: { order: view.order, each: view.each === "day" ? "date" : view.each } }; },
});
