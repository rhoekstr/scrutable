// The look of a dashboard. Sizes are in rem, so they follow the reader's own text size.
export const STYLE = `
/* The page's own light or dark setting stays, or its styles for this box would change color. */
:host { all: initial; color-scheme: inherit; display: block; container-type: inline-size; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.board { font: 1rem/1.5 var(--font); color: var(--ink); background: var(--background); padding: 1rem; }
h1, h2, h3, h4, h5, h6, p, ul { margin: 0; padding: 0; } ul { list-style: none; }
.title { font-size: 1.375rem; line-height: 1.3; font-weight: 600; }
.name { font-size: 1.0625rem; line-height: 1.4; font-weight: 600; }
.soft { color: var(--soft); font-size: .875rem; }
.filters { display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: end; margin: .75rem 0 1rem; }
.filters label { display: grid; font-size: .875rem; color: var(--soft); }
.active { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; min-height: 2.25rem; }
button, select { font: inherit; color: var(--ink); background: var(--background); border: 1px solid var(--edge); border-radius: .375rem; min-height: max(24px, 2.25rem); min-width: 24px; padding: .25rem .625rem; }
button { cursor: pointer; text-align: start; }
.board:focus { outline: none; }
:focus-visible, .panel:focus { outline: 3px solid var(--focus); outline-offset: 2px; }
.views { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1.75rem 2rem; align-items: start; }
.view { min-width: 0; } .view > * + *:not(.panels) { margin-top: .375rem; }
.head { display: flex; flex-wrap: wrap; gap: .25rem .75rem; align-items: center; } .head .name { flex: 1 1 10rem; }
.tools { position: relative; display: flex; gap: .375rem; align-items: center; margin-inline-start: auto; }
.small { font-size: .875rem; min-height: max(24px, 1.75rem); padding: .0625rem .5rem; }
.menu { position: absolute; z-index: 1; inset: calc(100% + .25rem) 0 auto auto; width: max-content; max-width: 16rem; padding: .25rem; background: var(--background); border: 1px solid var(--edge); border-radius: .375rem; box-shadow: 0 .25rem 1rem rgb(0 0 0 / .2); }
.menu button { width: 100%; border-color: transparent; }
.panel { margin-top: .5rem; padding: .75rem; border: 1px solid var(--edge); border-radius: .375rem; font-size: .9375rem; overflow-wrap: anywhere; }
.panel dl { margin: 0 0 .5rem; display: grid; gap: .5rem; } .panel dt { font-weight: 600; } .panel dd { margin: 0; }
.panel li { padding: .25rem 0; } .panel > button { margin-top: .5rem; }
.number { font-size: 2.5rem; line-height: 1.2; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.bars { display: grid; gap: .25rem; }
.bar { display: grid; grid-template-columns: 9rem 1fr; gap: .125rem .625rem; align-items: center; width: 100%; min-height: max(24px, 2rem); padding: .125rem .375rem; border-color: transparent; }
.bar .label { overflow-wrap: anywhere; } .bar .track { display: flex; align-items: center; gap: .5rem; min-width: 0; }
.bar .fill { display: block; flex: none; height: 1.125rem; background: var(--series-1); border-radius: 0 .1875rem .1875rem 0; }
.bar .fill.others { background: var(--others); } .bar .amount { font-variant-numeric: tabular-nums; white-space: nowrap; }
[aria-pressed=true] { border-color: var(--ink); border-width: 2px; font-weight: 600; }
.tick { display: none; } [aria-pressed=true] .tick { display: inline; }
.trend, .overlap { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: start; }
.trend svg { display: block; width: 100%; height: 15rem; overflow: visible; }
.trend svg text { fill: var(--soft); font: .8125rem var(--font); }
.overlap > svg { display: block; width: 100%; height: 17rem; overflow: visible; } .overlap > svg text { font-family: var(--font); pointer-events: none; }
.piece { stroke: var(--background); stroke-width: 2; stroke-linejoin: round; } .piece[data-twin] { cursor: pointer; } .piece.chosen { stroke: var(--ink); stroke-width: 4; }
.overlap .line-name svg { width: 1.5rem; height: 1.5rem; }
.grid { stroke: var(--line); stroke-width: 1; } .path { fill: none; stroke-width: 2.5; stroke-linejoin: round; }
.lines { display: grid; gap: .25rem; max-width: 13rem; } .line-name { display: flex; gap: .5rem; align-items: center; width: 100%; font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .5rem; }
.line-name svg { width: 1.75rem; height: .75rem; flex: none; }
details summary { cursor: pointer; font-size: .875rem; min-height: max(24px, 1.75rem); padding: .25rem 0; width: fit-content; }
.scroll { max-height: 20rem; overflow: auto; }
table { border-collapse: collapse; font-size: .875rem; font-variant-numeric: tabular-nums; } caption { text-align: start; color: var(--soft); padding-bottom: .25rem; }
th, td { padding: .25rem .75rem .25rem 0; border-bottom: 1px solid var(--line); text-align: end; } tr > :first-child { text-align: start; } th { font-weight: 600; }
.foot { margin-top: 1.25rem; }
@container (max-width: 34rem) { .trend, .overlap { grid-template-columns: 1fr; } .lines { max-width: none; } .bar { grid-template-columns: 1fr; } }
@media (forced-colors: active) { .bar .fill { forced-color-adjust: none; background: CanvasText !important; } .path { stroke: CanvasText !important; } circle, .trend svg text, .overlap svg text { fill: CanvasText !important; }
  .overlap path { fill: Canvas !important; stroke: CanvasText !important; } .overlap .line-name path:last-child { fill: Highlight !important; } .piece.chosen { stroke: Highlight !important; stroke-width: 6; } }
`;
