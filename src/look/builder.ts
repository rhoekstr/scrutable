// The builder around a dashboard. It uses the dashboard's own colors, buttons and boxes.
export const BUILDER = `
.ed { font: 1rem/1.5 var(--font); color: var(--ink); background: var(--ground); border: 1px solid var(--line); border-radius: .875rem; container-type: inline-size; }
.ed-top, .ed-view { display: flex; flex-wrap: wrap; gap: .5rem; padding: .75rem min(1rem, 4%); border-bottom: 1px solid var(--line); background: var(--background); } .ed-top, .ed-top[hidden] + .ed-view { border-radius: .875rem .875rem 0 0; }
.ed-top > *, .ed-row { display: flex; flex-wrap: wrap; gap: .375rem; } .ed-top > :last-child { margin-inline-start: auto; }
.ed-view { align-items: center; gap: .25rem 1rem; padding-block: .5rem; font-size: .875rem; }
.ed-view .ed-field:not(.ed-check, [hidden]) { display: flex; align-items: center; gap: .5rem; } .ed-view label { white-space: nowrap; } .ed-view .ed-field label { font-size: .875rem; font-weight: 400; } .ed-view select { width: auto; }
.ed-top [aria-current=page] { color: var(--accent); background: var(--wash); border-color: var(--accent); font-weight: 600; }
.ed button[aria-disabled=true] { color: var(--soft); border-color: var(--line); cursor: default; } .ed button[aria-disabled=true]:hover { background-color: var(--background); }
@media (forced-colors: active) { .ed button[aria-disabled=true] { color: GrayText; border-color: GrayText; } }
.ed-body { display: grid; grid-template-columns: 20rem minmax(0, 1fr); align-items: start; }
.ed-side { padding: 1rem; border-inline-end: 1px solid var(--line); background: var(--background); position: sticky; top: 0; max-height: 100vh; overflow-y: auto; border-end-start-radius: .875rem; }
.ed:focus, .ed-side:focus { outline: none; }
.ed-side h2 { font-size: 1.125rem; font-weight: 500; line-height: 1.35; } .ed-side h3 { font-size: 1rem; font-weight: 600; margin-top: 1rem; }
.ed-side > * + *, .ed-side details > * + *, .ed-side fieldset > * + * { margin-top: .75rem; }
.ed-stage { min-width: 0; min-height: 16rem; }
.ed[data-empty] .ed-side { display: none; } .ed:is([data-empty], :not([data-tab=build])) .ed-body { grid-template-columns: minmax(0, 1fr); }
.ed:not([data-tab=build]) .ed-side { position: static; max-height: none; border-inline-end: 0; border-radius: 0; } .ed[data-tab=preview] .ed-side { border-bottom: 1px solid var(--line); }
.ed:not([data-tab=build]) .ed-side > * { max-width: 72rem; } .ed[data-tab=setup] .ed-side h3 { margin-top: 2rem; font-size: 1.125rem; font-weight: 500; } .ed[data-tab=setup] .ed-side h3 + .soft { margin-top: .125rem; }
/* It's still drawn, so a column that a chart needs can't be left out. */
.ed[data-tab=setup]:not([data-empty]) .ed-stage { visibility: hidden; height: 0; min-height: 0; overflow: hidden; }
.ed-stage > [data-width=tablet] { max-width: 48rem; margin-inline: auto; } .ed-stage > [data-width=phone] { max-width: 24rem; margin-inline: auto; }
.ed-across { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); gap: .75rem 1rem; align-items: start; } .ed-one .ed-check { align-self: end; } .ed-one { padding-top: .125rem; } .ed-side .ed-one > .soft { margin-top: 0; } .ed-side .ed-one > .ed-across { margin-top: .5rem; }
.ed-levels { margin: .5rem 0 0; padding: 0; list-style: none; } .ed-levels li + li { margin-top: .25rem; }
.ed-field { display: grid; gap: .25rem; } .ed-field label, legend { font-size: .875rem; font-weight: 600; } .ed-field input:not([type=checkbox]), .ed-field textarea, .ed-field select { width: 100%; min-width: 0; }
.ed select, .ed textarea { font: inherit; color: var(--ink); background: var(--background); border: 1px solid var(--edge); border-radius: .5rem; min-height: max(24px, 2.25rem); padding: .25rem .5rem; } .ed textarea { resize: vertical; }
.ed-check { grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: .5rem; } .ed-check label { font-weight: 400; font-size: .9375rem; } .ed-check p { grid-column: 2; } .ed input[type=checkbox] { min-height: 0; width: 1.25rem; height: 1.25rem; min-width: 0; margin: .125rem; accent-color: var(--accent); }
.ed-wrong { color: var(--ink); font-size: .875rem; font-weight: 600; padding: .375rem .5rem; border: 2px solid var(--ink); border-radius: .375rem; overflow-wrap: anywhere; } .ed [aria-invalid=true] { border: 2px solid var(--ink); }
.ed fieldset { margin-inline: 0; padding: .5rem .75rem .75rem; border: 1px solid var(--line); border-radius: .5rem; min-width: 0; } legend { padding-inline: .25rem; }
.ed summary { cursor: pointer; padding: .25rem 0; min-height: 24px; overflow-wrap: anywhere; } .ed details + details { margin-top: .25rem; }
.ed-list { display: grid; gap: .375rem; } .ed-list button { width: 100%; display: grid; cursor: grab; } .ed-list button span { font-size: .875rem; color: var(--soft); } .ed-list b { font-weight: 600; }
.ed-main { color: var(--background); background: var(--accent); border-color: var(--accent); font-weight: 600; } .ed-main:hover { color: var(--accent); background: var(--background); }
.ed-start { display: grid; gap: 1rem; max-width: 44rem; margin-inline: auto; padding: 1.5rem min(1rem, 4%); } .ed-start h2 { font-size: 1.5rem; font-weight: 500; line-height: 1.25; }
.ed-drop { display: grid; gap: .5rem; justify-items: center; padding: 1.5rem 1rem; text-align: center; border: 2px dashed var(--edge); border-radius: .875rem; background: var(--background); } .ed-drop[data-over] { border-color: var(--accent); background: var(--wash); }
.ed input[type=file] { width: 100%; max-width: 24rem; min-width: 0; }
.ed pre { margin: 0; max-height: 24rem; padding: .625rem; overflow: auto; font-size: .8125rem; line-height: 1.5; background: var(--ground); border: 1px solid var(--line); border-radius: .5rem; }
.ed-ghost { position: fixed; z-index: 9; inset: 0 auto auto 0; padding: .375rem .75rem; font-weight: 600; color: var(--ink); background: var(--background); border: 2px solid var(--accent); border-radius: .5rem; pointer-events: none; }
.ed-mark { position: fixed; z-index: 8; background: var(--accent); border-radius: 2px; pointer-events: none; forced-color-adjust: none; }
.ed[data-dragging] { cursor: grabbing; user-select: none; }
/* What has focus is never under that line. */
.ed :is(button, input, select, textarea, summary) { scroll-margin-block: 3rem; }
/* It stays in view, because what it says can be about something far down the page. */
.ed > [role=status] { position: sticky; bottom: 0; z-index: 4; padding: .375rem 1rem; min-height: 2.125rem; font-size: .875rem; background: var(--background); border-top: 1px solid var(--line); border-radius: 0 0 .875rem .875rem; }
/* It's still there when it's empty, so a screen reader says what comes next. */
.ed > [role=status]:empty { background: none; border-color: transparent; }
@container (max-width: 52rem) { .ed-body { grid-template-columns: minmax(0, 1fr); } .ed-side { position: static; max-height: none; border-inline-end: 0; border-bottom: 1px solid var(--line); border-radius: 0; } }
@media print { .ed-top, .ed-view, .ed-side, .ed > [role=status] { display: none; } }
`;
/** What goes on each card while it's being edited. This is inside the dashboard. */
export const HANDLES = `
.ed-bar { display: flex; align-items: center; gap: .375rem; margin: 0 0 .5rem; grid-column: 1 / -1; } .ed-bar:has(+ .heading) { margin: 0 0 -1rem; }
:is(button, input, select, a, [tabindex]) { scroll-margin-block: 3rem; }
.ed-bar button { font-size: .875rem; min-height: max(24px, 1.75rem); padding: .125rem .625rem; } .ed-bar button[aria-pressed=true] { color: var(--accent); background: var(--wash); border-color: var(--accent); }
.ed-grip { display: grid; place-items: center; width: 1.75rem; height: 1.75rem; cursor: grab; touch-action: none; color: var(--soft); border-radius: .375rem; } .ed-grip:hover { background: var(--wash); } .ed-grip svg { width: 1rem; height: 1rem; fill: currentColor; }
.view:has(> .ed-bar [aria-pressed=true]) { outline: 3px solid var(--accent); outline-offset: 2px; }
`;
