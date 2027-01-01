// One bar, split by category.
import { fail } from "../data/error.ts";
import { addPart } from "../draw/parts.ts";
import { stacked } from "../draw/stacked.ts";
import { RIM } from "../draw/texture.ts";
import { KINDS } from "../draw/kinds.ts";
import { namesIn } from "../draw/view.ts";
import { checkOrder } from "./checks.ts";

const STYLE = `
.whole-bar { display: grid; gap: .5rem; } .rod { display: flex; height: calc(2.5rem * var(--tall)); }
.rod > * { display: grid; flex: 0 1 0; min-width: ${2 * RIM}px; } .rod .fill { position: relative; border: ${RIM}px solid; border-radius: .125rem; } .rod [data-twin] { cursor: pointer; } .rod .dimmed { background-image: linear-gradient(color-mix(in srgb, var(--track) 70%, transparent) 0 0); } .rod .pointed { outline: 2px solid var(--ink); outline-offset: 1px; z-index: 1; }
.whole-bar .lines { display: flex; flex-wrap: wrap; gap: .125rem .5rem; max-width: none; margin-inline: -.5rem; } .whole-bar .line-name svg { width: .875rem; height: .875rem; }
.standing { grid-template-columns: 4.5rem minmax(0, max-content); justify-content: center; gap: 1rem; } .standing .rod { flex-direction: column; height: auto; min-height: calc(11rem * var(--tall)); } .standing .rod > * { min-width: 0; min-height: ${2 * RIM}px; } .standing .lines { display: grid; grid-column: 2; align-content: center; margin: 0; }
/* With large text, there's no room beside the bar. */
@container (max-width: 15rem) { .standing { grid-template-columns: minmax(0, max-content); } .standing .rod { width: 4.5rem; } .standing .lines { grid-column: 1; } }
/* Without colors, patterns match each piece to its name. The patterns are drawn in --background. */
@media (forced-colors: active) { .rod .fill { --background: CanvasText; forced-color-adjust: none; background: Canvas !important; border-color: CanvasText !important; } .rod .fill::after { content: ""; position: absolute; inset: 0; } .rod .dimmed::after { content: none; } .whole-bar .value { fill: Canvas !important; stroke: CanvasText; } .whole-bar .texture { display: inline; } }
`;

addPart("stacked", {
  styles: [STYLE], make: stacked,
  check(view, table) {
    if (typeof view.by !== "string") return; // Refused later, in the words every chart uses.
    const { title, by, order } = view, { most } = KINDS.stacked, names = namesIn(table, by!), type = table.spec.columns[by!]?.type;
    if (type === "groups") fail(`"${title}" is split by "${by}", a groups column, and a row can be in several groups, so the shares wouldn't add up. Use bars, or overlap for 2 or 3 groups.`);
    if (order === undefined || type !== "category" || !names) return; // A column that isn't there is refused later, with the ones to choose from.
    checkOrder(view, "names", by!, names);
    if (names.length > most!) fail(`"${title}" has an order, and "${by}" has ${names.length} names. An order works with ${most} at most, so join some of them in the data, or leave it out to show the largest.`);
    return { order: [...new Set([...order, ...names])] };
  },
});
