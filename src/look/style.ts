// The look of a dashboard. Sizes are in rem, so they follow the reader's own text size.
import { RIM, THICK, type Texture } from "../draw/texture.ts";

/** The same patterns as in texture.ts, for bars, which aren't drawn as pictures. Each is lines at an angle, and a dashed one is cut across. */
const lines = (angle: number, color: string, every: number, thick: number) => `repeating-linear-gradient(${angle}deg, transparent 0 ${(every - thick).toFixed(2)}px, ${color} 0 ${every.toFixed(2)}px)`;
const up = (wide = 8) => lines(-45, "var(--background)", wide / Math.SQRT2, THICK), down = lines(45, "var(--background)", 8 / Math.SQRT2, THICK), cut = (angle: number) => `; mask-image: ${lines(angle, "#000", 8 / Math.SQRT2, 4 / Math.SQRT2)}`;
const BAR_TEXTURES = { "series-1": up(), "series-2": down, "series-3": up() + cut(45), "series-4": `${up()}, ${down}`, "series-5": down + cut(-45), others: up(16) } satisfies Record<Texture, string>;

export const STYLE = `
/* The page's own light or dark setting stays, or its styles for this box would change color. */
:host { all: initial; color-scheme: inherit; display: block; container-type: inline-size; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.board { font: 1rem/1.5 var(--font); color: var(--ink); background: var(--ground); padding: min(1rem, 4%); border-radius: .875rem; }
h1, h2, h3, h4, h5, h6, p, ul { margin: 0; padding: 0; } ul { list-style: none; }
.title { font-size: 1.5rem; line-height: 1.25; font-weight: 500; letter-spacing: -.015em; }
.name { font-size: 1.125rem; line-height: 1.35; font-weight: 500; letter-spacing: -.01em; }
.soft { color: var(--soft); font-size: .875rem; }
.filters { display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: end; margin: .75rem 0 1.25rem; }
.filters label { display: grid; font-size: .875rem; color: var(--soft); }
.active { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; min-height: 2.25rem; }
button, select { font: inherit; color: var(--ink); background: var(--background); border: 1px solid var(--edge); border-radius: .5rem; min-height: max(24px, 2.25rem); min-width: 24px; padding: .25rem .625rem; }
button { cursor: pointer; text-align: start; } button:hover { background: var(--wash); }
.active button { font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .75rem; border-radius: 1rem; color: var(--accent); background: var(--wash); border-color: var(--accent); }
.active .plain { color: var(--soft); background: none; border-color: transparent; }
.board:focus { outline: none; }
:focus-visible, .panel:focus { outline: 3px solid var(--focus); outline-offset: 2px; }
.views { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1.5rem; }
/* Cards in a row match, until one opens. Then the others keep their own height. */
.view { grid-column: span 3; } .view[data-width=third] { grid-column: span 2; } .view:is(.whole, [data-width=full], :only-child) { grid-column: 1 / -1; }
.views:has(.panel:not([hidden]), .scroll:not([hidden])) { align-items: start; }
.view { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 1rem min(1.125rem, 4%); background: var(--background); border: 1px solid var(--line); border-radius: .875rem; } .view > * + *:not(.panels, .tip, .notes, .chart) { margin-top: .375rem; }
/* The title is at the upper left, the choices at the upper right, and the notes at the lower left. The chart is centered in what's left. */
.chart { margin-block: auto; } .view > .soft { padding-bottom: .375rem; } .view:has(> .chart[hidden]) .notes { margin-top: auto; } .view:has(.scroll:not([hidden])) .marks { display: none; } .notes > * { padding-top: .375rem; }
/* The buttons have the same room with a date as without one. So pressing one never moves it. */
.notes:has(> .player:not([hidden])) { display: flex; flex-wrap: wrap; column-gap: .75rem; } .caveats:has(~ .player) { flex: 1 1 12rem; }
.player { min-width: min(14rem, 100%); align-self: end; } .now { stroke: var(--ink); stroke-width: 2; }
.full { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: min(1rem, 4%); border: 0; color: inherit; background: var(--ground); overflow: auto; overscroll-behavior: contain; container-type: inline-size; } .full > [role=status] { min-height: 1.5em; } .full[open] { display: grid; grid-template: minmax(min-content, 1fr) auto / minmax(0, 1fr); gap: .5rem; }
.head { display: flex; flex-wrap: wrap; gap: .25rem .75rem; align-items: center; } .head .name { flex: 1 1 8rem; }
.tools { position: relative; } .tools, .player { display: flex; flex-wrap: wrap; justify-content: end; gap: .375rem; align-items: center; margin-inline-start: auto; }
.icon { display: grid; place-items: center; width: 2.25rem; padding: 0; color: var(--soft); background: none; border-color: transparent; } .icon svg { width: 1.25rem; height: 1.25rem; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; }
.icon line { stroke-width: 3; } .icon:is([aria-expanded=true], [aria-pressed=true]) { color: var(--accent); background: var(--wash); }
.small { font-size: .875rem; min-height: max(24px, 1.75rem); padding: .0625rem .5rem; }
.menu, .tip { position: absolute; z-index: 1; width: max-content; background: var(--background); border: 1px solid var(--edge); border-radius: .5rem; box-shadow: 0 .25rem 1rem rgb(0 0 0 / .2); }
.menu { inset: calc(100% + .25rem) 0 auto auto; max-width: min(16rem, 75cqi); padding: .25rem; }
.menu button { width: 100%; border-color: transparent; }
.panel { margin-top: .5rem; padding: .75rem 1rem; background: var(--ground); border-radius: .5rem; font-size: .9375rem; overflow-wrap: anywhere; }
.panel dl { margin: 0 0 .5rem; display: grid; gap: .5rem; } .panel dt { font-weight: 600; } .panel dd { margin: 0; }
.panel li { padding: .25rem 0; } .panel > button { margin-top: .5rem; }
.number { font-size: calc(2.5rem * var(--big, 1)); line-height: 1.2; font-weight: 500; letter-spacing: -.02em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.figure { display: flex; flex-wrap: wrap; gap: .25rem .75rem; align-items: baseline; justify-content: center; text-align: center; } .change { font-size: calc(1.125rem * var(--big, 1)); font-weight: 600; color: var(--accent); }
.dial { display: grid; justify-items: center; } .dial > svg { max-width: 100%; overflow: visible; } .gauge > .figure { flex-direction: column; align-items: center; gap: 0; } .gauge > svg, .gauge > .figure.inside { grid-area: 1 / 1; } .gauge > .figure.inside { align-self: end; margin-bottom: 1.25rem; }
.dial text { fill: var(--soft); font: .8125rem var(--font); } .rail { fill: var(--track); } .dial .good { fill: var(--tint); } .level .inside { fill: var(--wash); } .tube { fill: none; stroke: var(--edge); stroke-width: 1.5; } .value { fill: var(--series-1); }
.limit { stroke: var(--ink); stroke-width: 3; } .gap { stroke: var(--background); stroke-width: 6; } .before { fill: none; stroke: var(--ink); stroke-width: 1.75; stroke-linejoin: round; }
.marks { display: flex; flex-wrap: wrap; gap: .125rem 1rem; font-size: .875rem; } .marks li { display: flex; gap: .375rem; align-items: center; } .marks svg { flex: none; width: .875rem; height: .875rem; } .mark { display: flex; gap: .375rem; align-items: center; font-size: inherit; } button.mark { min-height: max(24px, 1.75rem); padding: .125rem .5rem; } button.mark:not(:hover, [aria-pressed=true]) { background: var(--ground); } button.mark:not([aria-pressed=true]) { border-color: transparent; }
.bars { display: grid; gap: .25rem; }
.bar { display: grid; grid-template-columns: 8.5rem 1fr var(--room); gap: .125rem .75rem; align-items: center; width: calc(100% + .75rem); min-height: max(24px, 2rem * var(--tall)); margin-inline: -.375rem; padding: .125rem .375rem; border-color: transparent; }
.bar .label { overflow-wrap: anywhere; } .bar .track { position: relative; display: block; background: var(--track); border-radius: .25rem; }
.bar .fill { position: relative; display: block; height: calc(.875rem * var(--tall)); border: ${RIM}px solid var(--rim-series-1); border-radius: .25rem; background: var(--series-1); } .rim { fill: none; stroke-width: ${RIM}; stroke-linejoin: round; pointer-events: none; }
.bar .goal { position: absolute; inset-block: -.1875rem; width: 3px; margin-inline-start: -1.5px; background: var(--ink); box-shadow: 0 0 0 1px var(--background); }
/* The marks are thin, so this is what a pointer can hit. */
.goal::before { content: ""; position: absolute; inset: -.25rem -.375rem; } .upright .goal::before { inset: -.375rem 0; } .hit { fill: none; pointer-events: all; stroke: transparent; stroke-width: 16; }
.bars:not(.upright) .track:has(.fill[hidden]) { height: calc(.875rem * var(--tall)); }
.bar .amount { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
.bars.upright { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: .5rem; }
.upright .bar { grid-template: auto auto 1fr / minmax(0, 1fr); justify-items: center; align-items: start; gap: .375rem; width: 100%; height: 100%; margin: 0; padding: .25rem; } .upright .bar .label { grid-area: 3 / 1; max-width: 100%; font-size: .875rem; line-height: 1.3; text-align: center; }
.upright .bar .amount { grid-area: 1 / 1; text-align: center; } .upright .bar .track { grid-area: 2 / 1; width: 100%; max-width: calc(4rem * max(1, var(--tall))); height: calc(11rem * var(--tall)); } .upright .bar .fill { position: absolute; inset-inline: 0; height: auto; } .upright .bar .goal { inset-block: auto; inset-inline: -.1875rem; width: auto; height: 3px; margin: 0 0 -1.5px; }
[aria-pressed=true] { border-color: var(--accent); background: var(--wash); font-weight: 600; }
.tick { display: none; } [aria-pressed=true] .tick { display: inline; }
.trend, .overlap { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: start; }
.trend { position: relative; touch-action: pan-y; } .trend.dual { grid-template-columns: minmax(0, 1fr); } .dual > :is(svg, .slide) { grid-row: 2; } .dual .lines { grid-row: 1; display: flex; flex-wrap: wrap; justify-content: space-between; max-width: none; } .dual .line-name { width: auto; padding-inline: 0; } .dual li:last-child { margin-inline-start: auto; } .slide { grid-area: 1 / 1; margin: 0; appearance: none; background: none; pointer-events: none; border-radius: .25rem; } .slide::-webkit-slider-thumb { appearance: none; width: 1px; height: 1px; opacity: 0; } .slide::-moz-range-thumb { opacity: 0; } .slide::-moz-range-track { background: none; }
.trend > svg { grid-area: 1 / 1; display: block; width: 100%; overflow: visible; } .guide { stroke: var(--edge); stroke-width: 1; } .spot { stroke: var(--background); stroke-width: 1.5; }
.tip { z-index: 2; max-width: min(20rem, 90cqi); padding: .5rem .75rem; font-size: .875rem; overflow-wrap: anywhere; }
.tip-title { font-weight: 600; } .tip-line { display: flex; gap: .5rem; align-items: center; } .tip-line svg { width: 1.75rem; height: .75rem; flex: none; } .tip-name { flex: 1; } .tip strong { font-weight: 600; font-variant-numeric: tabular-nums; } .tip li .soft { display: block; }
.tip dl { margin: .25rem 0 0; padding-top: .25rem; border-top: 1px solid var(--line); } .tip dl div { display: flex; gap: 1rem; justify-content: space-between; } .tip dt { max-width: 50%; flex: none; } .tip dd { margin: 0; text-align: end; font-variant-numeric: tabular-nums; }
.cut { stroke: var(--background); stroke-width: 3; } .band { fill-opacity: .2; } .hatch { fill-opacity: .35; } .sample { fill-opacity: .5; } .sample.hatch { fill-opacity: .8; } .center { display: none; } .center.on { display: inline; }
/* Someone who needs more contrast always gets the outline, because shading has no edge. */
[data-high] .center { display: inline; } [data-high] .center:not(.on) > :not(.outline, .outline + .inlay) { display: none; }
 .outline { fill: none; stroke-width: 2.5; } .trend .halo { stroke-width: 7.5; stroke-linejoin: round; } .far { stroke: var(--background); stroke-width: 1; } .ring { fill: none; stroke: var(--ink); stroke-width: 1.5; } .trend svg .axis { fill: var(--ink); font-weight: 600; }
.middle { fill: none; stroke-width: 2.5; } .middle.quiet { stroke-width: 1.5; } .base { stroke: var(--edge); stroke-width: 1.5; } .slot { fill: var(--track); }
.trend svg text { fill: var(--soft); font: .8125rem var(--font); }
.overlap > svg { display: block; width: 100%; overflow: visible; } .overlap > svg text { font-family: var(--font); }
.piece, .texture { stroke: var(--background); stroke-width: 2; stroke-linejoin: round; } .slice:is([role], [data-twin]) { cursor: pointer; } .outlined { fill: none; stroke: var(--ink); stroke-width: 4; stroke-linejoin: round; pointer-events: none; } .press { fill: transparent; } .plate { fill: var(--background); } .leader { fill: none; stroke: var(--edge); stroke-width: 1.25; }
.slice:focus-visible { outline: none; } .focus, .halo { fill: none; stroke: var(--focus); stroke-width: 3; pointer-events: none; } .halo { stroke: var(--background); stroke-width: 7; } .slice[aria-pressed=true] { font-weight: inherit; }
.sankey { position: relative; display: grid; } .sankey > svg { grid-area: 1 / 1; display: block; width: 100%; overflow: visible; } .sankey > .slide { width: 100%; }
.stages { position: absolute; inset: 0; pointer-events: none; } .stages > * { position: absolute; } .stages .axis { overflow-wrap: anywhere; padding-inline: calc(.25rem + 1px); font-weight: 600; } .stages { font-size: .875rem; line-height: 1.25rem; }
.stage-name { position: absolute; display: flex; flex-direction: column; justify-content: center; width: 100%; min-height: 24px; padding: .25rem; border-width: 1px; border-style: solid; pointer-events: auto; overflow-wrap: anywhere; } .stage-name:not([aria-pressed=true]) { border-color: transparent; } .stage-name:not(:hover, [aria-pressed=true]) { background: none; } .stage-name strong { white-space: nowrap; font-weight: 500; font-variant-numeric: tabular-nums; } .stage-name .text { color: var(--soft); } [aria-pressed=true] > .text { color: inherit; }
.stages .axis { position: relative; } .stages .between { text-align: center; } .stage-name.between { align-items: center; padding: .125rem .25rem; line-height: 1.125rem; }
[data-view=sankey] :is(th, td):nth-child(2) { text-align: start; }
path.between { fill-opacity: .12; stroke-width: 1.5; } .flow { fill-opacity: .3; stroke-width: .75; } .flow.quiet { fill-opacity: .12; } .flow.part { fill-opacity: .75; }
.patterns { position: absolute; } .patterns path { stroke: var(--background); }
.texture { display: none; pointer-events: none; }
[data-textures] .texture, .texture.reused { display: inline; } [data-textures] .overlap text { paint-order: stroke; stroke: var(--halo, none); stroke-width: .35em; stroke-linejoin: round; }
:is([data-textures] .fill, .fill.reused)::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
${Object.entries(BAR_TEXTURES).map(([name, image]) => `.fill[data-texture=${name}]::after { background: ${image}; }`).join("\n")}
.overlap .lines { max-width: 11.5rem; } .overlap .line-name svg { width: 1.5rem; height: 1.5rem; } [data-view=overlap] .marks svg { width: 1.25rem; height: 1.25rem; }
.grid { stroke: var(--line); stroke-width: 1; } .area, .good, .range { fill: var(--wash); } .future { fill: var(--ground); } .range { stroke: var(--series-1); stroke-width: 1; } .range.inner, .over { fill: var(--tint); } .under { fill: var(--edge); } .texture.on { display: inline; stroke: none; }
.goal { fill: none; stroke-width: 3; } .inlay { fill: none; stroke: var(--background); stroke-width: 1.75; stroke-linejoin: round; } :is(.goal, .middle, .outline, .quiet, .only) + .inlay { stroke-width: 1; } .trend svg .note { fill: var(--ink); paint-order: stroke; stroke: var(--background); stroke-width: 4; stroke-linejoin: round; }
.mark { fill: var(--series-1); stroke: var(--background); stroke-width: 1.5; } .path { fill: none; stroke-width: 4.5; stroke-linejoin: round; } .path.only { stroke-width: 3; } .path.quiet { stroke-width: 2.5; }
.lines { display: grid; grid-template-columns: minmax(0, 1fr); gap: .25rem; max-width: 13rem; } .line-name { display: flex; gap: .5rem; align-items: center; width: 100%; font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .5rem; }
button.line-name:not(:hover, [aria-pressed=true]) { background: var(--ground); } button.line-name:not([aria-pressed=true]) { border-color: transparent; }
.line-name svg { width: 1.75rem; height: .75rem; flex: none; } .line-name > span:not(.tick) { min-width: 0; overflow-wrap: anywhere; } .line-name strong { flex: none; max-width: 65%; overflow-wrap: break-word; margin-inline-start: auto; font-weight: 500; text-align: end; font-variant-numeric: tabular-nums; }
.panel summary { cursor: pointer; font-size: .875rem; min-height: max(24px, 1.75rem); padding: .25rem 0; width: fit-content; }
.scroll { position: relative; overflow-x: auto; } .more { align-self: start; }
table { width: 100%; border-collapse: collapse; font-size: .875rem; font-variant-numeric: tabular-nums; } .first { margin-bottom: 1rem; }
/* Small charts. A narrow table becomes one block for each row, with the column's name over each chart. */
.cell { display: grid; grid-template-columns: minmax(0, 1fr) var(--room); gap: .5rem; align-items: center; width: 100%; min-height: 0; padding: .125rem .5rem .125rem .125rem; border-color: transparent; text-align: end; } button.cell:not(:hover) { background: none; } .cell svg { display: block; width: 100%; overflow: visible; } .cell .amount { font-variant-numeric: tabular-nums; white-space: nowrap; } .cell.plain { display: block; padding-inline-end: .5rem; }
.cells { table-layout: fixed; } .cells :is(th, td) { padding: .125rem .25rem; } .cells thead th { vertical-align: bottom; padding-bottom: .375rem; } .cells thead th > span { display: block; padding-inline-end: .25rem; } .cells thead .soft { font-size: .8125rem; font-weight: 400; } .cells thead span:first-child { color: var(--ink); } .column { display: none; }
.cell-name { width: 100%; font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .5rem; overflow-wrap: anywhere; } :is(.cell-name, .ask):not(:hover, [aria-pressed=true]) { background: none; } :is(.cell-name, .ask):not([aria-pressed=true]) { border-color: transparent; }
.stacked .cells, .stacked :is(tbody, tr, tbody th) { display: block; } .stacked thead { display: none; } .stacked tr { padding-block: .375rem; border-bottom: 1px solid var(--line); } .stacked :is(th, td) { border: 0; } .stacked td { display: grid; grid-template-columns: 7rem minmax(0, 1fr); gap: .5rem; align-items: center; } .stacked .column { display: block; padding-inline-start: .5rem; text-align: start; overflow-wrap: anywhere; } .tight td { grid-template-columns: minmax(0, 1fr); gap: 0; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: .75rem 1rem; } .goal.thin { stroke-width: 1.5; }
/* A row for each name, with numbers beside its marks. In columns when there's room, and otherwise one row at a time. */
.rowed :is(.heads, li, .axis) { display: grid; grid-template-columns: var(--columns); column-gap: .75rem; }
.survey { position: relative; } .survey > .slide { position: absolute; inset: 0; width: 100%; height: 100%; }
.rowed .heads { align-items: end; margin-bottom: .25rem; font-size: .875rem; line-height: 1.3; text-align: center; color: var(--soft); } .two .heads > :nth-child(2) { text-align: end; } .two .heads > :nth-child(4) { text-align: start; } .each .heads > :first-child { grid-column-start: 2; } .each .heads .mark { justify-content: center; min-width: 0; padding: .125rem .25rem; text-align: center; overflow-wrap: anywhere; }
.survey .fill { position: absolute; border: ${RIM}px solid var(--rim); background: var(--color); border-radius: .125rem; } .survey .pale { --background: var(--rim); } .survey .pointed { outline: 2px solid var(--ink); outline-offset: 1px; z-index: 1; }
.rowed .ask { min-width: 0; min-height: max(24px, 2rem); padding: .125rem .5rem; margin-inline-start: -.5rem; overflow-wrap: anywhere; line-height: 1.3; }
.rowed .track { position: relative; display: block; } .rowed strong { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
.two li { align-items: center; padding-block: .25rem; } .two .track { height: calc(1.5rem * var(--tall)); } .two .fill { inset-block: 0; } .survey .line { position: absolute; inset-block: -.25rem; width: 2px; margin-inline-start: -1px; background: var(--ink); } .two:not(.stacked) li > * { grid-row: 1; } .two:not(.stacked) .track { grid-column: 3; } .two .part { text-align: center; } .two .part:nth-child(3) { grid-column: 2; text-align: end; } .two .part:nth-child(4) { text-align: start; }
.each li { align-items: end; padding-top: .75rem; } .each .part { display: grid; justify-items: center; } .each .part strong { grid-row: 1; } .each .track { width: 100%; height: calc(3.5rem * var(--tall)); border-bottom: 1.5px solid var(--edge); } .each:not(.stacked) .fill { inset-inline: 22%; bottom: 0; }
.rowed:not(.stacked) .what > .said { inset-inline-start: 0; }
.rowed.stacked .heads { display: flex; flex-wrap: wrap; gap: .25rem .5rem; } .rowed.stacked li { padding-block: .5rem; border-bottom: 1px solid var(--line); } .stacked .what { font-size: .875rem; color: var(--soft); overflow-wrap: anywhere; }
.two.stacked .heads { display: none; } .two.stacked li { display: flex; flex-wrap: wrap; gap: .25rem 1rem; } .two.stacked :is(.ask, .track) { width: 100%; } .two.stacked .part { display: flex; gap: .375rem; align-items: baseline; }
.each.stacked li { grid-template-columns: minmax(0, 1fr); gap: .25rem; } .each.stacked .part { grid-template-columns: minmax(0, 1fr) auto; justify-items: start; gap: 0 .5rem; } .each.stacked .part strong { grid-area: 1 / 2; } .each.stacked .track { grid-area: 2 / 1 / 3 / 3; height: calc(.875rem * var(--tall)); border: 0; } .each.stacked .fill { inset-block: 0; }
.pairs .track { align-self: stretch; min-height: calc(1.5rem * var(--tall)); height: auto; margin-inline: .5rem; } .pairs .track > * { position: absolute; } .tick-line { inset-block: -.25rem; width: 1px; margin-inline-start: -.5px; background: var(--line); }
.link { top: 50%; height: .25rem; margin-top: -.125rem; background: var(--color); } .dot { top: 50%; width: .875rem; height: .875rem; margin-top: -.4375rem; margin-inline-start: -.4375rem; border: 2px solid var(--color); border-radius: 1rem; background: var(--color); } .dot.was { background: var(--background); } .dot::before { content: ""; position: absolute; inset: -.375rem; }
.rowed .axis { font-size: .8125rem; color: var(--soft); } .axis .track { height: 1.375rem; } .axis .track > span { translate: -50%; white-space: nowrap; } .pairs.stacked :is(.track, .axis) { width: auto; } .pairs.stacked .axis { display: block; } .pairs.stacked li .track { flex: 1 0 calc(100% - 2rem); } .pairs.stacked .track { margin-inline: 1rem; } .pairs.stacked .tick-line { inset-block: 0; }
.open { fill: var(--background); stroke: var(--ink); stroke-width: 2; } .full { fill: var(--ink); } .way { fill: none; stroke-width: 3.5; }
.limit.thin { stroke-width: 2; } [data-view=survey] table :is(th, td) { vertical-align: bottom; }
/* Only screen readers get these. A caption repeats the name and dates above it, and Info has a chart's main points. */
caption, .said, .rowed:not(.stacked) .what { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
th, td { padding: .25rem .75rem .25rem 0; border-bottom: 1px solid var(--line); text-align: end; } tr > :first-child { text-align: start; } th { font-weight: 500; } thead th { color: var(--soft); } .dated th { white-space: nowrap; }
.caveats { font-size: .875rem; color: var(--soft); }
.foot { margin-top: 1.25rem; }
[data-high] .view { border-color: var(--edge); } [data-high] .path:not(.quiet, .only) { stroke-width: 5.5; } [data-high] .path.only { stroke-width: 4; } [data-high] .overlap .line-name path:not(.on) { fill: var(--track) !important; stroke: var(--line) !important; } [data-high] :focus-visible { outline-width: 4px; } [data-high] [aria-pressed=true] { border-width: 2px; }
/* For people who ask for less movement. What Scrutable moves itself is in motion.ts, which asks first. */
[data-still] *, [data-still] ::before, [data-still] ::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
@container (max-width: 51.49rem) { .views { grid-template-columns: repeat(2, minmax(0, 1fr)); } .view { grid-column: 1 / -1; } .view[data-width=third] { grid-column: span 1; } }
@container (max-width: 34rem) { .view[data-width=third] { grid-column: 1 / -1; } .trend, .overlap { grid-template-columns: minmax(0, 1fr); } .trend .lines, .overlap .lines { max-width: none; } .bar { grid-template-columns: 1fr auto; } .bar .track { grid-area: 2 / 1 / 3 / 3; } }
@media (forced-colors: active) { :is(.link, .dot) { forced-color-adjust: none; border-color: CanvasText; background: CanvasText; } .dot.was { background: Canvas; } .full, circle.mark { fill: CanvasText !important; } :is(.open, .full, .way) { stroke: CanvasText !important; } .open { fill: Canvas; }  .bar .fill { forced-color-adjust: none; background: CanvasText !important; border-color: CanvasText !important; } .survey .fill { forced-color-adjust: none; background: CanvasText !important; border-color: Canvas !important; } .survey .fill.pale { background: Canvas !important; border-color: CanvasText !important; } .survey .line { background: CanvasText; } .rim { stroke: CanvasText !important; } .inlay { stroke: Canvas; } .area, .good, .future { fill: none; } .good { stroke: GrayText; stroke-dasharray: 1 5; } .range { fill: none; stroke: CanvasText; } .over { fill: Highlight; } :is(.path, .goal, .outline, .middle, .ring, .base) { stroke: CanvasText !important; } .halo, .far, .cut { stroke: Canvas; } .far { fill: CanvasText !important; } .band:not(.hatch) { fill: CanvasText !important; fill-opacity: .07; } .sample:not(.hatch) { fill: none !important; stroke: CanvasText; } .hatch { fill-opacity: .8; } pattern path { stroke: CanvasText !important; } .center { display: inline; } .center:not(.on) > :not(.outline, .outline + .inlay) { display: none; } .bar .goal { forced-color-adjust: none; background: Highlight; box-shadow: 0 0 0 1px Canvas; } .trend circle, .trend svg text, .overlap svg text { fill: CanvasText !important; }
  .flow { fill: CanvasText !important; stroke: CanvasText !important; } path.between { fill: Canvas !important; fill-opacity: 1; stroke: CanvasText !important; } .stage-name:is(p, div):not([aria-pressed=true]) { border-color: Canvas; } .stage-name.between:not([aria-pressed=true]) { border-style: none; padding: calc(.25rem + 1px); } .stop { fill: CanvasText !important; } .flow.part { fill: Highlight !important; } .stop + .texture { display: none; }
  .overlap path:not(.texture, .rim), [data-view=overlap] .marks path { fill: Canvas !important; stroke: CanvasText !important; } .overlap .texture, .patterns path { stroke: CanvasText; } .rail, .dial .good, .level .inside { fill: Canvas; stroke: CanvasText; } .value { fill: CanvasText !important; } .value.pale { fill: Canvas !important; } .value:not(.pale) { stroke: Canvas; stroke-width: 1.5; } .value:not(.pale) + .texture + .rim { display: none; } .dial text { fill: CanvasText; } .dial .texture { display: none; } .tube, .limit, .before { stroke: CanvasText; } .gap { stroke: Canvas; } .overlap svg text { paint-order: stroke; stroke: Canvas !important; } :is(.overlap .line-name, [data-view=overlap] .marks) .on { fill: Highlight !important; stroke: CanvasText; } .piece.chosen { stroke: Highlight !important; stroke-width: 6; } }
`;
