// The look of a key to shades, for heat tables and maps.
export const RAMP = `
.marks .shades { flex-wrap: wrap; } .marks svg.ramp { width: auto; height: .875rem; } .ramp-edge { fill: none; stroke: var(--edge); }
@media (forced-colors: active) { .view:not([data-view=map]) .shades { display: none; } .shades { forced-color-adjust: none; color: CanvasText; } }
`;
