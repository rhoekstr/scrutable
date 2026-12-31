// Density fields.
import { fail } from "../data/error.ts";
import { density } from "../draw/density.ts";
import { addPart } from "../draw/parts.ts";

const STYLE = `
.hatch { fill-opacity: .35; } .sample.hatch { fill-opacity: .8; }
/* Someone who needs more contrast always gets the outline, because shading has no edge. */
.board:not([data-high]) [data-view=density] .around:not(.on) { display: none; } .far { stroke: var(--background); stroke-width: 1; }
@media (forced-colors: active) { .far { fill: CanvasText !important; stroke: Canvas; } .hatch { fill-opacity: .8; } .center { display: inline; } .center:not(.on) > :not(.outline, .outline + .inlay) { display: none; } }
`;

addPart("density", {
  styles: [STYLE], make: density,
  check({ title, value, along }) {
    if (typeof along !== "string" || !along) fail(`"${title}" needs along: "...", the number to go across.`);
    if (along === value) fail(`"${title}" has "${value}" both ways. Use two different numbers, or a distribution for one.`);
  },
});
