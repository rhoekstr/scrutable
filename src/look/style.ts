// The look of a dashboard. Sizes are in rem, so they follow the reader's own text size.
import { RIM, THICK, type InkTexture } from "../draw/texture.ts";

/** The same patterns as in texture.ts, for bars, which aren't drawn as pictures. Each is lines at an angle, and a dashed one is cut across. */
const lines = (angle: number, color: string, every: number, thick: number) => `repeating-linear-gradient(${angle}deg, transparent 0 ${(every - thick).toFixed(2)}px, ${color} 0 ${every.toFixed(2)}px)`;
const up = (wide = 8) => lines(-45, "var(--background)", wide / Math.SQRT2, THICK), down = (wide = 8) => lines(45, "var(--background)", wide / Math.SQRT2, THICK), cut = (angle: number) => `; mask-image: ${lines(angle, "#000", 8 / Math.SQRT2, 4 / Math.SQRT2)}`;
const BAR_TEXTURES = { "series-1": up(), "series-2": down(), "series-3": up() + cut(45), "series-4": `${up()}, ${down()}`, "series-5": down() + cut(-45), spare: down(16), others: up(16) } satisfies Record<InkTexture, string>;

/** What every dashboard has. A chart that's loaded on its own brings the rest, which goes after this. */
export const STYLE = `
/* The page's own light or dark setting stays, or its styles for this box would change color. */
:host { all: initial; color-scheme: inherit; display: block; container-type: inline-size; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.board { font: 1rem/1.5 var(--font); color: var(--ink); background: var(--ground); padding: min(1rem, 4%); border-radius: .875rem; }
h1, h2, h3, h4, h5, h6, p, ul, ol { margin: 0; padding: 0; } ul, ol { list-style: none; }
.title { font-size: 1.5rem; line-height: 1.25; font-weight: 500; letter-spacing: -.015em; }
.heading { grid-column: 1 / -1; font-size: 1.25rem; line-height: 1.3; font-weight: 500; letter-spacing: -.01em; } .name { font-size: 1.125rem; line-height: 1.35; font-weight: 500; letter-spacing: -.01em; }
.soft { color: var(--soft); font-size: .875rem; }
.filters { position: relative; display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: end; margin: .75rem 0 1.25rem; }
.field { gap: .125rem; min-width: 0; max-width: 100%; } .field, .field label { display: grid; font-size: .875rem; color: var(--soft); }
/* What opens from them lies over the charts. */
.drop { position: relative; } .drop-box { position: absolute; z-index: 3; margin-top: .25rem; width: max-content; min-width: min(14rem, 90cqi); max-width: min(24rem, 90cqi); padding: .5rem; color: var(--ink); background: var(--background); border: 1px solid var(--edge); border-radius: .5rem; box-shadow: 0 .25rem 1rem rgb(0 0 0 / .2); } .drop-box:focus { outline: none; }
/* The arrow is made of borders, because forced colors take gradients away. */
.opener { display: grid; grid-template-columns: minmax(0, 1fr); font-size: 1rem; max-width: min(26rem, 100%); padding-inline-end: 1.875rem; position: relative; } .picked { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .opener::after { content: "" / ""; position: absolute; top: calc(50% - .3125rem); right: .75rem; width: .4375rem; height: .4375rem; border: solid; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); } .find { width: 100%; } ::placeholder { color: var(--soft); opacity: 1; }
.options { max-height: min(18rem, 50vh); overflow-y: auto; margin: .25rem -.25rem 0; padding: .25rem; } .option { display: flex; gap: .5rem; align-items: center; width: 100%; min-height: max(24px, 2rem); padding: .125rem .375rem; font-size: .9375rem; background: none; border-color: transparent; overflow-wrap: anywhere; }
.option::before { content: "" / ""; flex: none; display: grid; place-items: center; width: 1rem; height: 1rem; border: 1px solid var(--edge); border-radius: .25rem; font-size: .75rem; line-height: 1; font-weight: 700; } .option[aria-checked=true]::before { content: "✓" / ""; color: var(--background); background: var(--accent); border-color: var(--accent); }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; } .pair input { width: 100%; } .pair + p { margin-top: .375rem; font-size: .875rem; font-weight: 600; color: var(--ink); } .pair [aria-invalid] { border-width: 2px; border-color: var(--ink); }
/* Two sliders in one place. Only their handles can be pressed, so neither one covers the other. */
.slider { position: relative; height: 2.25rem; margin-block: .5rem; } .slider::before, .slid { content: ""; position: absolute; inset: calc(50% - .125rem) .75rem auto; height: .25rem; border-radius: .125rem; background: var(--edge); } .slid { background: var(--accent); inset-inline: calc(.75rem + (100% - 1.5rem) * var(--from)) calc(.75rem + (100% - 1.5rem) * (1 - var(--to))); }
.slider input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; appearance: none; background: none; pointer-events: none; border-radius: .5rem; }
${["-webkit-slider", "-moz-range"].map(own => `.slider input::${own}-thumb { appearance: none; box-sizing: border-box; pointer-events: auto; cursor: pointer; width: 1.5rem; height: 1.5rem; border: 3px solid var(--background); border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 1px var(--edge); } .slider input:focus-visible::${own}-thumb { outline: 3px solid var(--focus); outline-offset: 1px; }`).join("\n")}
.slider input::-moz-range-track { background: none; }
.quick { display: flex; flex-wrap: wrap; gap: .375rem; }
.active { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; min-height: 2.25rem; }
button, input:not([type=range]) { font: inherit; color: var(--ink); background: var(--background); border: 1px solid var(--edge); border-radius: .5rem; min-height: max(24px, 2.25rem); min-width: 24px; padding: .25rem .625rem; }
button { cursor: pointer; text-align: start; } button:hover { background-color: var(--wash); }
.filter-on { display: flex; flex-wrap: wrap; gap: .25rem; } .active > button, .filter-on > button, .filter-on .plain { font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .75rem; border-radius: 1rem; color: var(--accent); background: var(--wash); border-color: var(--accent); }
.active .plain { color: var(--soft); background: none; border-color: transparent; }
.trail ol { display: flex; flex-wrap: wrap; align-items: center; gap: 0 .25rem; font-size: .875rem; } .trail li { display: flex; align-items: center; gap: .25rem; } .trail li + li::before { content: "\\203A" / ""; color: var(--soft); } .trail button { min-height: 24px; padding: 0 .375rem; color: var(--accent); background: none; border-color: transparent; text-decoration: underline; } .trail span { padding: 0 .375rem; } .trail [aria-current] { font-weight: 700; }
/* Room for the words that come later, so that they don't move the charts. */
.board > [role=status] { min-height: 1lh; } .board:focus { outline: none; }
:focus-visible, .panel:focus { outline: 3px solid var(--focus); outline-offset: 2px; }
.views { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1.5rem; }
/* Cards in a row match, until one opens. Then the others keep their own height. */
.view { grid-column: span 3; } .view[data-width=third] { grid-column: span 2; } .view:is(.whole, [data-width=full], :only-child) { grid-column: 1 / -1; }
.views:has(.panel:not([hidden]), .scroll:not([hidden])) { align-items: start; }
/* Nor do the ones beside a long list get as tall as it is. */
.view:has(+ .long:not(.whole, [data-width=full])), .long:not(.whole, [data-width=full]) + .view, .view[data-width=third]:has(+ .view + .long[data-width=third]), .long[data-width=third] + .view + .view[data-width=third] { align-self: start; }
.view { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 1rem min(1.125rem, 4%); background: var(--background); border: 1px solid var(--line); border-radius: .875rem; } .view > * + *:not(.panels, .tip, .notes, .chart) { margin-top: .375rem; }
/* The title is at the upper left, the choices at the upper right, and the notes at the lower left. The chart is centered in what's left. */
.chart { margin-block: auto; } .view > .soft { padding-bottom: .375rem; } .view:has(> .chart[hidden]) .notes { margin-top: auto; } .view:has(> .scroll:not([hidden])) > .notes .marks { display: none; } .notes > * { padding-top: .375rem; }
/* The buttons have the same room with a date as without one. So pressing one never moves it. */
.notes:has(> .player:not([hidden])) { display: flex; flex-wrap: wrap; column-gap: .75rem; } .caveats:has(~ .player) { flex: 1 1 12rem; align-self: end; } .marks:has(+ .caveats:not(.said, [hidden])) { flex: 1 1 100%; }
.player { min-width: min(14rem, 100%); align-self: end; } .now { stroke: var(--ink); stroke-width: 2; }
.full { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: min(1rem, 4%); border: 0; color: inherit; background: var(--ground); overflow: auto; overscroll-behavior: contain; container-type: inline-size; } .full > [role=status] { min-height: 1.5em; } .full[open] { display: grid; grid-template: minmax(min-content, 1fr) auto / minmax(0, 1fr); gap: .5rem; }
.head { display: flex; flex-wrap: wrap; gap: .25rem .75rem; align-items: center; } .head .name { flex: 1 1 8rem; }
.tools, .player { display: flex; flex-wrap: wrap; justify-content: end; gap: .375rem; align-items: center; margin-inline-start: auto; } .tools { position: relative; gap: .125rem; }
.icon { display: grid; place-items: center; width: 2.25rem; padding: 0; color: var(--soft); background: none; border-color: transparent; } .icon svg { width: 1.25rem; height: 1.25rem; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; }
.tools .icon { width: 1.75rem; min-height: max(24px, 1.75rem); } .filtered svg { fill: currentColor; } .tools .tip-name { flex: 1 0 auto; max-width: 50%; }
.icon line { stroke-width: 3; } .icon:is([aria-expanded=true], [aria-pressed=true], .filtered) { color: var(--accent); background: var(--wash); }
.small { font-size: .875rem; min-height: max(24px, 1.75rem); padding: .0625rem .5rem; }
.menu, .tip { position: absolute; z-index: 1; width: max-content; background: var(--background); border: 1px solid var(--edge); border-radius: .5rem; box-shadow: 0 .25rem 1rem rgb(0 0 0 / .2); }
.menu { inset: calc(100% + .25rem) 0 auto auto; max-width: min(16rem, 75cqi); padding: .25rem; }
.menu button { width: 100%; border-color: transparent; }
.panel { margin-top: .5rem; padding: .75rem 1rem; background: var(--ground); border-radius: .5rem; font-size: .9375rem; overflow-wrap: anywhere; }
.panel dl { margin: 0 0 .5rem; display: grid; gap: .5rem; } .panel dt { font-weight: 600; } .panel dd { margin: 0; }
.panel > button { margin-top: .5rem; } .panel > button + button { margin-inline-start: .5rem; } .board > .panel { margin-block: 0 1.25rem; }
.number { font-size: calc(2.5rem * var(--big, 1)); line-height: 1.2; font-weight: 500; letter-spacing: -.02em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
/* Yes is tinted, no is solid, and not known is only an outline of dashes, so they differ without their colors. */
.verdict { display: flex; justify-content: center; font-size: calc(1.5rem * var(--big, 1)); } .pill { display: inline-flex; align-items: center; gap: .375em; max-width: 100%; padding: .1875em .75em .1875em .5em; border: 1.5px solid var(--ink); border-radius: 1em; font-size: .875em; line-height: 1.35; font-weight: 600; text-align: start; white-space: normal; overflow-wrap: anywhere; } .pill > svg { flex: none; width: 1em; height: 1em; fill: none; stroke: currentColor; stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; }
.pill.yes { color: var(--accent); background: var(--wash); border-color: var(--accent); } .pill.no { color: var(--background); background: var(--ink); } .pill.unknown { color: var(--soft); border: 1.5px dashed var(--edge); font-weight: 500; }
/* The 508 check. Each bar's line is what's needed, halfway along in every row. On a narrow screen, a row becomes a block. */
.checked { width: 100%; border-collapse: collapse; margin-block: .75rem; } .checked :is(th, td) { padding: .5rem .5rem .5rem 0; text-align: start; vertical-align: top; border-bottom: 1px solid var(--line); font-weight: 400; } .checked thead th { color: var(--soft); font-size: .875rem; } .checked tbody th { width: 34%; font-weight: 500; } .checked td:nth-child(3) { width: 38%; } .checked :is(th, td):last-child:not(:first-child) { text-align: end; } .checked a { display: inline-block; min-height: 24px; color: var(--accent); }
.panel .pill { font-size: .8125rem; }
.meter { position: relative; display: block; height: .75rem; margin-block: .25rem; background: var(--background); border: 1px solid var(--line); border-radius: .25rem; } .meter .fill { position: absolute; inset: 0 auto 0 0; background: var(--series-1); border: 1px solid var(--rim-series-1); border-radius: .25rem; } .meter .goal { position: absolute; inset: -.1875rem auto -.1875rem 50%; width: 3px; margin-inline-start: -1.5px; background: var(--ink); box-shadow: 0 0 0 1px var(--background); }
@container (max-width: 34rem) { .checked thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .checked tbody { display: block; } .checked tbody tr { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: .25rem .75rem; padding-block: .5rem; border-bottom: 1px solid var(--line); } .checked tbody :is(th, td) { width: auto; border: 0; padding: 0; } .checked tbody td:nth-child(3) { grid-area: 2 / 1 / auto / -1; width: auto; } }
.figure { display: flex; flex-wrap: wrap; gap: .25rem .75rem; align-items: baseline; justify-content: center; text-align: center; } .change { font-size: calc(1.125rem * var(--big, 1)); font-weight: 600; color: var(--accent); }
.rail { fill: var(--track); }
.limit { fill: none; stroke: var(--ink); stroke-width: 3; } .gap { stroke: var(--background); stroke-width: 6; } .before { fill: none; stroke: var(--ink); stroke-width: 1.75; stroke-linejoin: round; }
.marks { display: flex; flex-wrap: wrap; gap: .125rem 1rem; font-size: .875rem; } .marks li { display: flex; gap: .375rem; align-items: center; } .marks svg { flex: none; width: .875rem; height: .875rem; } .mark { display: flex; gap: .375rem; align-items: center; font-size: inherit; } button.mark { min-height: max(24px, 1.75rem); padding: .125rem .5rem; } button.mark:not(:hover, [aria-pressed=true]) { background: var(--ground); } button.mark:not([aria-pressed=true]) { border-color: transparent; }
.bars { display: grid; gap: .25rem; }
.bar { display: grid; grid-template-columns: clamp(8.5rem, var(--named), 36%) 1fr var(--room); gap: .125rem .75rem; align-items: center; width: calc(100% + .75rem); min-height: max(24px, 2rem * var(--tall)); margin-inline: -.375rem; padding: .125rem .375rem; border-color: transparent; }
.bar .label { overflow-wrap: anywhere; } .bar .track { position: relative; display: block; background: var(--track); border-radius: .25rem; }
.bar .fill { position: relative; display: block; height: calc(.875rem * var(--tall)); border: ${RIM}px solid var(--rim-series-1); border-radius: .25rem; background: var(--series-1); } .rim { fill: none; stroke-width: ${RIM}; stroke-linejoin: round; pointer-events: none; }
.bar .goal { position: absolute; inset-block: -.1875rem; width: 3px; margin-inline-start: -1.5px; background: var(--ink); box-shadow: 0 0 0 1px var(--background); }
/* The marks are thin, so this is what a pointer can hit. Its sides are in pixels, or larger text would push it past the end of the bar. */
.goal::before { content: ""; position: absolute; inset: -.25rem -4px; } .upright .goal::before { inset: -.375rem 0; } .hit { fill: none; pointer-events: all; stroke: transparent; stroke-width: 16; }
.bars:not(.upright) .track:has(.fill[hidden]) { height: calc(.875rem * var(--tall)); }
.bar .amount { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
.bars.upright { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: .5rem; }
.upright .bar { grid-template: auto auto 1fr / minmax(0, 1fr); justify-items: center; align-items: start; gap: .375rem; width: 100%; height: 100%; margin: 0; padding: .25rem; } .upright .bar .label { grid-area: 3 / 1; max-width: 100%; font-size: .875rem; line-height: 1.3; text-align: center; }
.bars { --veil: color-mix(in srgb, var(--track) 70%, transparent); } .bars:has(li:not([data-over]) > [aria-pressed=true]) li:not([data-over]) > .bar:not([aria-pressed=true]) .fill { background-image: linear-gradient(var(--veil) 0 0); } .upright .bar .amount { grid-area: 1 / 1; text-align: center; } .upright .bar .track { grid-area: 2 / 1; width: 100%; max-width: calc(4rem * max(1, var(--tall))); height: calc(11rem * var(--tall)); } .upright .bar .fill { position: absolute; inset-inline: 0; height: auto; } .upright .bar .goal { inset-block: auto; inset-inline: -.1875rem; width: auto; height: 3px; margin: 0 0 -1.5px; }
[aria-pressed=true] { border-color: var(--accent); background: var(--wash); font-weight: 600; }
.tick { display: none; } [aria-pressed=true] .tick { display: inline; }
.trend, .overlap { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: start; }
.trend { position: relative; touch-action: pan-y; } .trend.dual { grid-template-columns: minmax(0, 1fr); } .dual > :is(svg, .slide) { grid-row: 2; } .dual .lines { grid-row: 1; display: flex; flex-wrap: wrap; justify-content: space-between; max-width: none; } .dual .line-name { width: auto; padding-inline: 0; } .dual li:last-child { margin-inline-start: auto; } .slide { grid-area: 1 / 1; margin: 0; appearance: none; background: none; pointer-events: none; border-radius: .25rem; } .slide::-webkit-slider-thumb { appearance: none; width: 1px; height: 1px; opacity: 0; } .slide::-moz-range-thumb { opacity: 0; } .slide::-moz-range-track { background: none; }
.trend > svg { grid-area: 1 / 1; display: block; width: 100%; overflow: visible; } .guide { stroke: var(--edge); stroke-width: 1; } .spot { stroke: var(--background); stroke-width: 1.5; }
.tip { z-index: 2; max-width: min(30rem, 90cqi); padding: .5rem .75rem; font-size: .875rem; overflow-wrap: anywhere; }
.tip-title { font-weight: 600; } .tip-line { display: flex; gap: .5rem; align-items: center; } .tip-line svg { width: 1.75rem; height: .75rem; flex: none; } .tip-name { flex: 1; } .tip strong { font-weight: 600; font-variant-numeric: tabular-nums; } .tip li .soft { display: block; }
.tip dl { margin: .25rem 0 0; padding-top: .25rem; border-top: 1px solid var(--line); } .tip dl div { display: flex; gap: 1rem; justify-content: space-between; } .tip dd { margin: 0; text-align: end; font-variant-numeric: tabular-nums; }
.cut { stroke: var(--background); stroke-width: 3; } .band { fill-opacity: .2; } .sample { fill-opacity: .5; }
.trend .halo { stroke-width: 7.5; stroke-linejoin: round; } .trend svg .axis { fill: var(--ink); font-weight: 600; }
.middle { fill: none; stroke-width: 2.5; } .base { stroke: var(--edge); stroke-width: 1.5; } .slot { fill: var(--track); }
.trend svg text { fill: var(--soft); font: .8125rem var(--font); }
.piece, .texture { stroke: var(--background); stroke-width: 2; stroke-linejoin: round; }
.focus, .halo { fill: none; stroke: var(--focus); stroke-width: 3; pointer-events: none; } .halo { stroke: var(--background); stroke-width: 7; }
.patterns { position: absolute; } .patterns path { stroke: var(--background); } .patterns .dots-in { stroke: var(--ink); } .texture[data-texture^=shade] { --texture: var(--ink); stroke: none; }
.texture { display: none; pointer-events: none; }
[data-textures] .texture, .texture.reused { display: inline; } [data-textures] :is(.overlap text, .place .texture ~ text), .place .led ~ text { paint-order: stroke; stroke: var(--halo, none); stroke-width: .35em; stroke-linejoin: round; }
:is([data-textures] .fill, .fill.reused)::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
${Object.entries(BAR_TEXTURES).map(([name, image]) => `.fill[data-texture=${name}]::after { background: ${image}; }`).join("\n")}
.grid { stroke: var(--line); stroke-width: 1; } .area, .good, .range { fill: var(--wash); } .future { fill: var(--ground); } .range { stroke: var(--series-1); stroke-width: 1; } .range.inner, .over { fill: var(--tint); } .under { fill: var(--series-1); fill-opacity: .4; stroke: var(--series-1); } .value { fill: var(--series-1); } .outline { fill: none; stroke-width: 2.5; } .ring { fill: none; stroke: var(--ink); stroke-width: 1.5; } .texture.on { display: inline; stroke: none; }
.goal { fill: none; stroke-width: 3; } .inlay { fill: none; stroke: var(--background); stroke-width: 1.75; stroke-linejoin: round; } :is(.goal, .middle, .outline, .only) + .inlay { stroke-width: 1; } .trend svg .note { fill: var(--ink); paint-order: stroke; stroke: var(--background); stroke-width: 4; stroke-linejoin: round; }
.mark { fill: var(--series-1); stroke: var(--background); stroke-width: 1.5; } .path { fill: none; stroke-width: 4.5; stroke-linejoin: round; } .path.only { stroke-width: 3; }
.lines { display: grid; grid-template-columns: minmax(0, 1fr); gap: .25rem; max-width: 13rem; } .line-name { display: flex; gap: .5rem; align-items: center; width: 100%; font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .5rem; }
button.line-name:not(:hover, [aria-pressed=true]) { background: var(--ground); } button.line-name:not([aria-pressed=true]) { border-color: transparent; }
.line-name svg { width: 1.75rem; height: .75rem; flex: none; } .line-name > span:not(.tick) { min-width: 0; overflow-wrap: anywhere; } .line-name strong { flex: none; max-width: 65%; overflow-wrap: break-word; margin-inline-start: auto; font-weight: 500; text-align: end; font-variant-numeric: tabular-nums; }
.scroll { position: relative; overflow-x: auto; } :is(.more, .above) { align-self: start; }
table { width: 100%; border-collapse: collapse; font-size: .875rem; font-variant-numeric: tabular-nums; } .first { margin-bottom: 1rem; }
:is(.cell-name, .ask):not(:hover, [aria-pressed=true]) { background: none; } :is(.cell-name, .ask):not([aria-pressed=true]) { border-color: transparent; }
.stacked > table, .stacked > table > tbody, .stacked > table > tbody > tr, .stacked > table > tbody > tr > th { display: block; } .stacked > table > thead { display: none; } .stacked > table:has(> tbody:empty) { display: none; } .stacked > table > tbody > tr { padding-block: .375rem; border-bottom: 1px solid var(--line); } .stacked > table > tbody > tr > * { border: 0; } .stacked > table > tbody > tr > td { display: grid; grid-template-columns: 7rem minmax(0, 1fr); gap: .5rem; align-items: center; }
.marks li:has(> .mark) { min-width: 0; max-width: 100%; } .marks li > .mark { min-width: 0; overflow-wrap: anywhere; }
/* Only screen readers get these. A caption repeats the name and dates above it, and Info has a chart's main points. */
caption, .said, .rowed:not(.stacked) .what { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
th, td { padding: .25rem .75rem .25rem 0; border-bottom: 1px solid var(--line); text-align: end; } tr > :first-child { text-align: start; } tr > .words { min-width: 12rem; padding-inline-start: .75rem; text-align: start; } .scroll tbody th { min-width: 6rem; } th { font-weight: 500; } thead th { color: var(--soft); } .dated th { white-space: nowrap; }
.caveats { font-size: .875rem; color: var(--soft); }
.foot { margin-top: 1.25rem; }
[data-high] .view { border-color: var(--edge); } [data-high] .path:not(.only) { stroke-width: 5.5; } [data-high] .path.only { stroke-width: 4; } [data-high] :focus-visible { outline-width: 4px; } [data-high] [aria-pressed=true] { border-width: 2px; }
/* For people who ask for less movement. What Scrutable moves itself is in motion.ts, which asks first. */
[data-still] *, [data-still] ::before, [data-still] ::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
@container (max-width: 51.49rem) { .views { grid-template-columns: repeat(2, minmax(0, 1fr)); } .view { grid-column: 1 / -1; } .view[data-width=third] { grid-column: span 1; } }
@container (max-width: 34rem) { .drop { position: static; } .drop-box { left: 0 !important; right: 0; width: auto; max-width: none; } .view[data-width=third] { grid-column: 1 / -1; } .trend, .overlap { grid-template-columns: minmax(0, 1fr); } .trend .lines { max-width: none; } .bar { grid-template-columns: 1fr auto; } .bar .track { grid-area: 2 / 1 / 3 / 3; } }
@media (forced-colors: active) { .slider::before { background: GrayText; } .slid { background: CanvasText; } .slider::before, .slid { forced-color-adjust: none; } .dot-now, circle.mark { fill: CanvasText !important; } :is(.bar, .meter) .fill, .pill.no { forced-color-adjust: none; color: Canvas; background: CanvasText !important; border-color: CanvasText !important; } .rim { stroke: CanvasText !important; } .inlay { stroke: Canvas; } .area, .good, .future { fill: none; } .good { stroke: GrayText; stroke-dasharray: 1 5; } .range { fill: none; stroke: CanvasText; } .over { fill: Highlight; } :is(.path, .goal, .outline, .middle, .ring, .base, .dot-was, .dot-now, .dot-way) { stroke: CanvasText !important; } .halo, .cut { stroke: Canvas; } .band:not(.hatch) { fill: CanvasText !important; fill-opacity: .07; } .sample:not(.hatch) { fill: none !important; stroke: CanvasText; } pattern path { stroke: CanvasText !important; } :is(.bar, .meter) .goal { forced-color-adjust: none; background: Highlight; box-shadow: 0 0 0 1px Canvas; } .trend circle, .trend svg text, .overlap svg text { fill: CanvasText !important; } .overlap .texture, .patterns path { stroke: CanvasText; } .rail { fill: Canvas; stroke: CanvasText; } .value { fill: CanvasText !important; } .value.pale { fill: Canvas !important; } .value:not(.pale) { stroke: Canvas; stroke-width: 1.5; } .value:not(.pale) + .texture + .rim { display: none; } .limit, .before { stroke: CanvasText; } .gap { stroke: Canvas; } }
`;
