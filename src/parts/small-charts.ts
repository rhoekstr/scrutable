// A table of charts, and a chart for each name.
import { fail } from "../data/error.ts";
import { Grid, only } from "../draw/grid.ts";
import { KINDS, kindsThat, listOf, type Kind } from "../draw/kinds.ts";
import { addPart } from "../draw/parts.ts";
import type { AnyView } from "../draw/view.ts";

export const SMALL_STYLE = `
/* Small charts. A narrow table becomes one block for each row, with the column's name over each chart. */
.cell { display: grid; grid-template-columns: minmax(0, 1fr) var(--room); gap: .5rem; align-items: center; width: 100%; min-height: 0; padding: .125rem .5rem .125rem .125rem; border-color: transparent; text-align: end; } button.cell:not(:hover) { background: none; } .cell > svg { display: block; width: 100%; overflow: visible; } .cell .amount { font-variant-numeric: tabular-nums; white-space: nowrap; } .cell.plain { display: block; padding-inline-end: .5rem; }
.cells { table-layout: fixed; } .cells > * > tr > * { padding: .125rem .25rem; } .cells thead th { vertical-align: bottom; padding-bottom: .375rem; } .cells thead th > span { display: block; padding-inline-end: .25rem; } .cells thead .soft { font-size: .8125rem; font-weight: 400; } .cells thead span:first-child { color: var(--ink); } .column { display: none; }
.cell-name { width: 100%; font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .5rem; overflow-wrap: anywhere; }
.stacked > .cells > tbody > tr > td > .column { display: block; padding-inline-start: .5rem; text-align: start; overflow-wrap: anywhere; } .tight > .cells > tbody > tr > td { grid-template-columns: minmax(0, 1fr); gap: 0; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: .75rem 1rem; } .goal.thin { stroke-width: 1.5; }
.limit.thin { stroke-width: 2; }
`;

/** These are only words, so they go in a table and not beside others like them. */
const isWords = (kind: string) => kind === "number" || kind === "pill";
/** The most small charts across a table. */
const MOST_COLUMNS = 6;
/** The small charts in one card. An Expanding Card's row has no names, so it can't have the kinds that compare them, and it can go without any. */
export function checkSmall({ kind, title, by, columns, chart, scales }: AnyView) {
  const isTable = kind !== "multiples", isRow = kind === "expand" && !by, fits = (k: Kind) => !!k.isSmall && !(isRow && k.by === "always");
  if (isRow && (!Array.isArray(columns) || columns.length > MOST_COLUMNS)) fail(`"${title}" can have up to ${MOST_COLUMNS} small charts in its row, as columns: [{ kind: "trend", value: "..." }].`);
  if (isTable ? !Array.isArray(columns) || !columns.length && !isRow || columns.length > MOST_COLUMNS : !chart) fail(`"${title}" needs ${isTable ? `columns: [{ kind: "trend", value: "..." }], with one to ${MOST_COLUMNS} of them` : 'chart: { kind: "trend", value: "..." }, the chart to repeat'}.`);
  if (scales !== undefined && !["shared", "separate"].includes(scales)) fail(`"${title}" has scales: "${scales}". Use shared or separate.`);
  const one: AnyView[] = isTable ? columns! : [chart!];
  for (const column of one) {
    if (typeof column !== "object" || !column || typeof column.kind !== "string" || !Object.hasOwn(KINDS, column.kind)) fail(`"${title}" has a small chart of the kind "${column?.kind}". Use ${kindsThat(fits)}.`);
    if (!KINDS[column.kind].isSmall || !isTable && isWords(column.kind)) fail(`"${title}" can't use ${KINDS[column.kind].name} as a small chart, because it ${isWords(column.kind) ? "has nothing to draw" : "can't be read at that size"}. Use ${listOf(Object.entries(KINDS).filter(([name, k]) => fits(k) && (isTable || !isWords(name))).map(([name]) => name))}.`);
    if (column.title !== undefined && (typeof column.title !== "string" || !column.title.trim())) fail(`A small chart in "${title}" has the title "${column.title}". Use words, or leave it out.`);
  }
  const titles = one.map(c => c.title), twice = titles.find((t, i) => titles.indexOf(t) < i);
  if (twice !== undefined) fail(`"${title}" has two columns called "${twice}". Give each one its own title.`);
}

/** Adds one of the two kinds. They have an import each, and share everything else. */
export const addSmall = (kind: "table" | "multiples") => addPart(kind, { styles: [SMALL_STYLE], grid: { Grid, only }, check: checkSmall });
