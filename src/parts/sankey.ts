// Sankey charts.
import { fail } from "../data/error.ts";
import { addPart } from "../draw/parts.ts";
import { sankey } from "../draw/sankey.ts";

const STYLE = `
.sankey { position: relative; display: grid; } .sankey > svg { grid-area: 1 / 1; display: block; width: 100%; overflow: visible; } .sankey > .slide { width: 100%; }
.stages { position: absolute; inset: 0; pointer-events: none; } .stages > * { position: absolute; } .stages .axis { overflow-wrap: anywhere; padding-inline: calc(.25rem + 1px); font-weight: 600; } .stages { font-size: .875rem; line-height: 1.25rem; }
.stage-name { position: absolute; display: flex; flex-direction: column; justify-content: center; width: 100%; min-height: 24px; padding: .25rem; border-width: 1px; border-style: solid; pointer-events: auto; overflow-wrap: anywhere; } .stage-name:not([aria-pressed=true]) { border-color: transparent; } .stage-name:not(:hover, [aria-pressed=true]) { background: none; } .stage-name strong { white-space: nowrap; font-weight: 500; font-variant-numeric: tabular-nums; } .stage-name .text { color: var(--soft); } [aria-pressed=true] > .text { color: inherit; }
.stages .axis { position: relative; } .stages .between { text-align: center; } .stage-name.between { align-items: center; padding: .125rem .25rem; line-height: 1.125rem; }
[data-view=sankey] :is(th, td):nth-child(2) { text-align: start; }
path.between { fill-opacity: .12; stroke-width: 1.5; } .flow { fill-opacity: .3; stroke-width: .75; }
@media (forced-colors: active) { .flow { fill: CanvasText !important; stroke: CanvasText !important; } path.between { fill: Canvas !important; fill-opacity: 1; stroke: CanvasText !important; } .stage-name:is(p, div):not([aria-pressed=true]) { border-color: Canvas; } .stage-name.between:not([aria-pressed=true]) { border-style: none; padding: calc(.25rem + 1px); } .stop { fill: CanvasText !important; } .flow.part { fill: Highlight !important; } .stop + .texture { display: none; } }
`;

addPart("sankey", {
  styles: [STYLE], make: sankey,
  check({ title, ...view }) {
    const { stages } = view as { stages?: unknown };
    if (!Array.isArray(stages) || stages.length < 2 || stages.length > 4 || stages.some(s => typeof s !== "string")) return fail(`"${title}" needs stages: ["...", "..."], two to four category columns in order.`);
    if (new Set(stages as string[]).size < stages.length) fail(`"${title}" has the same column twice in its stages. Use each one once.`);
    return { stages };
  },
});
