// The look of a dashboard. Sizes are in rem, so they follow the reader's own text size.
export const STYLE = `
:host { all: initial; display: block; container-type: inline-size; }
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
:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.views { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1.75rem 2rem; align-items: start; }
.view { min-width: 0; } .view > * + * { margin-top: .375rem; }
.number { font-size: 2.5rem; line-height: 1.2; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.bars { display: grid; gap: .25rem; }
.bar { display: grid; grid-template-columns: 9rem 1fr; gap: .125rem .625rem; align-items: center; width: 100%; min-height: max(24px, 2rem); padding: .125rem .375rem; border-color: transparent; }
.bar .label { overflow-wrap: anywhere; } .bar .track { display: flex; align-items: center; gap: .5rem; min-width: 0; }
.bar .fill { display: block; flex: none; height: 1.125rem; background: var(--series-1); border-radius: 0 .1875rem .1875rem 0; }
.bar .fill.others { background: var(--others); } .bar .amount { font-variant-numeric: tabular-nums; white-space: nowrap; }
[aria-pressed=true] { border-color: var(--ink); border-width: 2px; font-weight: 600; }
[aria-pressed=true] .label::before, .line-name[aria-pressed=true]::before { content: "✓ "; }
.trend { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: start; }
.trend svg { display: block; width: 100%; height: 15rem; overflow: visible; }
.trend svg text { fill: var(--soft); font: .8125rem var(--font); }
.grid { stroke: var(--line); stroke-width: 1; } .path { fill: none; stroke-width: 2.5; stroke-linejoin: round; }
.lines { display: grid; gap: .25rem; max-width: 13rem; } .line-name { display: flex; gap: .5rem; align-items: center; width: 100%; font-size: .875rem; min-height: max(24px, 1.875rem); padding: .125rem .5rem; }
.line-name svg { width: 1.75rem; height: .75rem; flex: none; }
details summary { cursor: pointer; font-size: .875rem; min-height: max(24px, 1.75rem); padding: .25rem 0; width: fit-content; }
.scroll { max-height: 20rem; overflow: auto; }
table { border-collapse: collapse; font-size: .875rem; font-variant-numeric: tabular-nums; } caption { text-align: start; color: var(--soft); padding-bottom: .25rem; }
th, td { padding: .25rem .75rem .25rem 0; border-bottom: 1px solid var(--line); text-align: end; } tr > :first-child { text-align: start; } th { font-weight: 600; }
.foot { margin-top: 1.25rem; }
@container (max-width: 34rem) { .trend { grid-template-columns: 1fr; } .lines { max-width: none; } .bar { grid-template-columns: 1fr; } }
@media (forced-colors: active) { .bar .fill { forced-color-adjust: none; background: CanvasText; } .path { stroke: CanvasText; } circle { fill: CanvasText; } }
`;
