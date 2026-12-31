// Donuts for groups that overlap.
import { fail } from "../data/error.ts";
import { groupsIn } from "../data/filter.ts";
import { overlap } from "../draw/overlap.ts";
import { addPart } from "../draw/parts.ts";

const STYLE = `
.overlap > svg { display: block; width: 100%; overflow: visible; } .overlap > svg text { font-family: var(--font); }
.slice:is([role], [data-twin]) { cursor: pointer; } .outlined { fill: none; stroke: var(--ink); stroke-width: 4; stroke-linejoin: round; pointer-events: none; } .press { fill: transparent; } .plate { fill: var(--background); } .leader { fill: none; stroke: var(--edge); stroke-width: 1.25; }
.slice:focus-visible { outline: none; } .slice[aria-pressed=true] { font-weight: inherit; }
.overlap .lines { max-width: 11.5rem; } .overlap .line-name svg { width: 1.5rem; height: 1.5rem; } [data-view=overlap] .marks svg { width: 1.25rem; height: 1.25rem; }
[data-high] .overlap .line-name path:not(.on) { fill: var(--track) !important; stroke: var(--line) !important; }
/* This goes here and not with the core's, because those come first, and the width above would win. */
@container (max-width: 34rem) { .overlap .lines { max-width: none; } }
@media (forced-colors: active) { .overlap path:not(.texture, .rim), [data-view=overlap] .marks path { fill: Canvas !important; stroke: CanvasText !important; } .overlap svg text { paint-order: stroke; stroke: Canvas !important; } :is(.overlap .line-name, [data-view=overlap] .marks) .on { fill: Highlight !important; stroke: CanvasText; } .piece.chosen { stroke: Highlight !important; stroke-width: 6; } }
`;

addPart("overlap", {
  styles: [STYLE], make: overlap,
  check({ title, by }, { coded }) {
    const column = coded[by ?? ""], groups = column ? groupsIn(column).length : 0;
    if (!groups) fail(`"${title}" needs by: "...", a groups column.`);
    if (groups < 2 || groups > 3) fail(`"${title}" can show how 2 or 3 groups overlap, and "${by}" has ${groups}. Use bars instead.`);
  },
});
