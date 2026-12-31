// Before and after.
import { fail } from "../data/error.ts";
import { change, dotIcon, lookOf } from "../draw/change.ts";
import { px } from "../draw/dial.ts";
import { svg } from "../draw/dom.ts";
import { DOT, EDGE, numbersOf, type Small } from "../draw/mini.ts";
import { pairOf } from "../draw/pairs.ts";
import { addPart } from "../draw/parts.ts";
import { ROWED } from "../look/rowed.ts";

const STYLE = `
.pairs .track { align-self: stretch; min-height: calc(1.5rem * var(--tall)); height: auto; margin-inline: .5rem; } .pairs .axis .track { height: 1.375rem; } .pairs .track > * { position: absolute; } .tick-line { inset-block: -.25rem; width: 1px; margin-inline-start: -.5px; background: var(--line); }
.link { top: 50%; height: .25rem; margin-top: -.125rem; background: var(--color); } .dot { top: 50%; width: .875rem; height: .875rem; margin-top: -.4375rem; margin-inline-start: -.4375rem; border: 2px solid var(--color); border-radius: 1rem; background: var(--color); } .dot.was { background: var(--background); } .dot::before { content: ""; position: absolute; inset: -.375rem; }
.pairs.stacked .track { width: auto; } .pairs.stacked .axis { display: block; } .pairs.stacked li .track { flex: 1 0 calc(100% - 2rem); } .pairs.stacked .track { margin-inline: 1rem; } .pairs.stacked .tick-line { inset-block: 0; }
.dot-was { fill: var(--background); stroke: var(--ink); stroke-width: 2; } .dot-now { fill: var(--ink); } .dot-way { fill: none; stroke-width: 3.5; }
@media (forced-colors: active) { :is(.link, .dot) { forced-color-adjust: none; border-color: CanvasText; background: CanvasText; } .dot.was { background: Canvas; } .dot-was { fill: Canvas; } }
`;

const small: Small = {
  ends: (shown, k, { zero }) => { const all = [...numbersOf(shown, k)], ends = zero ? [0, ...all] : all; return all.length ? [Math.min(...ends), Math.max(...ends)] : [0, 0]; },
  draw({ shown, k, wide, high, ends: [low, top], ink, named }) {
    const look = lookOf(shown, k, ink), { now, was } = pairOf(shown, k), y = px(high / 2), x = (v: number) => px(top > low ? EDGE + (v - low) / (top - low) * (wide - 2 * EDGE) : wide / 2);
    const dot = (name: string, at: number) => Number.isNaN(at) ? [] : [named(name, svg("circle", { class: name, cx: x(at), cy: y, r: DOT }))], parts = [...Number.isNaN(now + was) ? [] : [named("way", svg("path", { class: "dot-way", d: `M${x(was)} ${y}H${x(now)}` }))], ...dot("dot-was", was), ...dot("dot-now", now)];
    for (const part of parts) { part.style.stroke = `var(--${look.color})`; if (part.matches(".dot-now")) part.style.fill = `var(--${look.color})`; }
    return parts;
  },
  icon: () => dotIcon(true),
};

addPart("change", {
  styles: [ROWED, STYLE], make: change, small,
  // Without anything to compare with, it uses the earlier period.
  fill: view => view.compare === undefined && view.earlier === undefined ? { ...view, earlier: true } : view,
  check({ title, compare, earlier }) { if (compare === undefined && !earlier) fail(`"${title}" is a before and after chart, so it needs something to compare with. Leave out earlier: false, or use compare.`); },
});
