// The look of charts with a row for each name: before and after, and survey answers.
export const ROWED = `
/* A row for each name, with numbers beside its marks. In columns when there's room, and otherwise one row at a time. */
.rowed :is(.heads, li, .axis) { display: grid; grid-template-columns: var(--columns); column-gap: .75rem; }
.rowed .heads { align-items: end; margin-bottom: .25rem; font-size: .875rem; line-height: 1.3; text-align: center; color: var(--soft); }
.rowed .ask { min-width: 0; min-height: max(24px, 2rem); padding: .125rem .5rem; margin-inline-start: -.5rem; overflow-wrap: anywhere; line-height: 1.3; }
.rowed .track { position: relative; display: block; } .rowed strong { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rowed:not(.stacked) .what > .said { inset-inline-start: 0; }
.rowed.stacked .heads { display: flex; flex-wrap: wrap; gap: .25rem .5rem; } .rowed.stacked li { padding-block: .5rem; border-bottom: 1px solid var(--line); } .stacked .what { font-size: .875rem; color: var(--soft); overflow-wrap: anywhere; }
.two li { align-items: center; padding-block: .25rem; } .two .track { height: calc(1.5rem * var(--tall)); } .two .fill { inset-block: 0; } .two:not(.stacked) li > * { grid-row: 1; } .two:not(.stacked) .track { grid-column: 3; } .two .part { text-align: center; } .two .part:nth-child(3) { grid-column: 2; text-align: end; } .two .part:nth-child(4) { text-align: start; }
.rowed .axis { font-size: .8125rem; color: var(--soft); } .axis .track { height: 1.375rem; } .axis .track > span { translate: -50%; white-space: nowrap; }
.two .heads > :nth-child(2) { text-align: end; } .two .heads > :nth-child(4) { text-align: start; }
.two.stacked .heads { display: none; } .two.stacked li { display: flex; flex-wrap: wrap; gap: .25rem 1rem; } .two.stacked :is(.ask, .track) { width: 100%; } .two.stacked .part { display: flex; flex-wrap: wrap; gap: 0 .375rem; align-items: baseline; }
`;
