// Maps of shapes, dots or tiles, on their own or in a stack, with placesFrom() and readShapefile(), which make places from other files.
import { MOST_ACROSS, partsOf } from "../data/answer.ts";
import { fail, list, onlyThese } from "../data/error.ts";
import { atlasOf, insetFor, isPlaces, isRegions, regionsOf, whyNotRegions, type Places } from "../data/places.ts";
import { checkAt, readSpots, checkMany } from "../data/spots.ts";
import type { NumberSpec, Table } from "../data/table.ts";
import { dots, settle } from "../draw/dots.ts";
import { flows } from "../draw/flows.ts";
import { listOf } from "../draw/kinds.ts";
import { coloredIn, onlyLed } from "../draw/leaders.ts";
import { findPlaces, map } from "../draw/map.ts";
import { addPart } from "../draw/parts.ts";
import { aboveOf, answerIn, heldWith, trailOf, wheresIn, withLayers } from "../draw/stack.ts";
import { listed, MOST_TILES, splitFor, TILES } from "../draw/tiles.ts";
import { askLeaders, checkSettings, isList, namesIn, type AnyView, type MapLayer } from "../draw/view.ts";
import { RAMP } from "../look/ramp.ts";
import { checkAcross } from "./checks.ts";

export { placesFrom, type Places } from "../data/places.ts";
export { readShapefile } from "../data/shapefile.ts";
const STYLE = `
.map svg { display: block; width: 100%; touch-action: manipulation; } .map path { fill-rule: evenodd; } .place path:not(.texture) { fill: var(--background); stroke: var(--ink); stroke-width: var(--border, .75); stroke-linejoin: round; } .dots:not(.close) svg { overflow: visible; } .dots .land { fill: var(--ground); stroke: var(--edge); } .dots .place text { pointer-events: auto; paint-order: stroke; stroke: var(--ground); stroke-width: 3; stroke-linejoin: round; } .place circle { stroke-width: 1.5; } :is(.sized, .under) { fill: var(--series-1); fill-opacity: .4; stroke: var(--series-1); } circle.under { fill: var(--background); } circle:is(.shaded, .blank) { fill: var(--background); fill-opacity: 1; stroke: var(--ink); } circle.under:is(.shaded, .blank) { stroke-dasharray: 3 2; } circle.empty { fill: var(--background); stroke: var(--soft); } .place:hover circle { stroke-width: 2.5; } .place.chosen circle { stroke-width: 3.5; } .place[role=button] { cursor: pointer; } .place:focus { outline: none; } .place path:is(.empty, .out), .land, rect:is(.empty, .out) { fill: var(--background); stroke: var(--soft); stroke-width: var(--border, .75); } .place path.own { fill: var(--wash); } .map .land.around { fill: none; stroke: var(--track); } .place path.gone, :is(rect, circle).gone { fill: var(--track); stroke: var(--ink); } .place path.tied, rect.tied { fill: var(--soft); stroke: var(--ink); } .place .tied ~ text { fill: var(--background); } path.led { stroke: var(--ink); stroke-width: var(--border, .75); } .led + .texture { stroke: none; fill-opacity: .5; } :is([data-textures], [data-high]) .led + .texture { fill-opacity: 1; } .place text { fill: var(--ink); font-size: var(--letters, .8125rem); font-weight: 500; text-anchor: middle; pointer-events: none; } .frame { fill: var(--background); stroke: var(--edge); } .place:hover path { stroke-width: max(.75px, var(--border, .75px) * 2.667); } .place.chosen path { stroke-width: max(1px, var(--border, .75px) * 4); } .place.chosen text { font-weight: 700; } .map :is(.focus, .halo) { stroke-linejoin: round; }
.arrows { pointer-events: none; } .arrows text { fill: var(--ink); stroke: var(--background); stroke-width: 3; stroke-linejoin: round; paint-order: stroke; font-size: var(--letters, .8125rem); font-weight: 600; text-anchor: middle; } .arrow path { fill: none; stroke-linejoin: round; } .arrow .beside { stroke: var(--background); } .arrow .beside:nth-child(2) { fill: var(--background); } :is(.arrow, .marks) .line { stroke: var(--ink); fill: none; } :is(.arrow, .marks) .head { fill: var(--ink); stroke: none; } .arrow.near .line { stroke: var(--accent); } .arrow.near .head { fill: var(--accent); }
.bars:not(.upright) > li { position: relative; } .bars > li > .bar:is([aria-pressed=true], :hover, :focus-visible) { position: relative; z-index: 1; } .bars > [data-over] ~ li .label { padding-inline-start: calc(var(--deep) * 1.125rem); }
.bars > [data-over] ~ li::before { content: ""; position: absolute; top: -.25rem; bottom: 0; inset-inline-start: .125rem; width: .5rem; border-inline-start: 2px solid var(--line); margin-inline-start: calc((var(--deep) - 1) * 1.125rem); pointer-events: none; } .bars > [data-over] ~ li:last-child::before { bottom: 50%; border-block-end: 2px solid var(--line); }
[data-over] .fill { height: calc(1.25rem * var(--tall)); } .fill[data-cut] + svg { position: absolute; z-index: 1; top: -3px; right: 1.25rem; width: .75rem; height: calc(100% + 6px); fill: var(--background); } .fill[data-cut] + svg > path + path { fill: none; stroke: var(--ink); stroke-width: 2; }
@media (forced-colors: active) { path.led { fill: Canvas !important; stroke: CanvasText; } .led + .texture { fill-opacity: 1; } .place :is(.led, .texture) ~ text { fill: CanvasText !important; stroke: Canvas !important; } }
`;

/** The most maps in a stack, and what each can have. */
const MOST_LAYERS = 5, IN_LAYERS = ["places", "tiles", "across", "shade", "scale", "apart", "regions"] as const;
/** A map with one layer is that layer, and `levels` is short for filled layers with dots after them. */
function fillMap(view: AnyView): AnyView {
  if (view.to !== undefined && view.layers === undefined && view.levels === undefined) {
    // A map of flows is a stack of one, because its places are worked out the same way.
    const { places, tiles, apart, regions, scale, across, shade, ...others } = view;
    return { ...others, layers: [{ ...(view.at && { dots: true }), places, tiles, apart, regions, scale, across, shade } as MapLayer] };
  }
  const { levels, apart, regions, ...rest } = view, [only, ...others] = Array.isArray(view.layers) ? view.layers : [];
  if (view.layers === undefined && Array.isArray(levels) && levels.length && levels.length < MOST_LAYERS && view.at && !IN_LAYERS.some(s => (rest as AnyView)[s] !== undefined)) return { ...rest, layers: [...levels.map((places, i) => ({ places, ...(!i && { apart, regions }) })), { dots: true }] };
  // Filled places with a latitude and longitude are worked out from those, as they are in a taller stack.
  if (typeof only !== "object" || !only || others.length || only.bars !== undefined || view.to !== undefined || !only.dots !== !view.at || IN_LAYERS.some(s => view[s] !== undefined)) return view;
  const { dots, ...layer } = only;
  onlyThese(only, ["dots", ...IN_LAYERS], `Layer 1 of "${view.title}"`);
  return { ...view, layers: undefined, ...layer };
}
/** Checks what turns a map into one of flows. */
function checkFlow({ title, by, to, at, toAt, value }: AnyView, table: Table) {
  const { spec } = table, column = typeof to === "string" && Object.hasOwn(spec.columns, to) ? spec.columns[to]! : undefined, parts = partsOf(spec, value);
  if (to === undefined) { if (toAt !== undefined) fail(`"${title}" has toAt, which says where the places in to are. Add to: "...", the column with where each row ends.`); return; }
  if (column?.type !== "category") fail(`"${title}" goes to "${to}", which isn't a category column. Name the column with where each row ends.`);
  if (to === by) fail(`"${title}" goes from "${by}" to the same column. Use one column for where each row starts, and another for where it ends.`);
  if (parts && (parts.length > 1 || (spec.columns[value] as NumberSpec | undefined)?.across === "none")) fail(`"${title}" shows what goes from place to place, so its value has to add up, and "${value}" doesn't. Use a number column with across: "sum".`);
  if ((at === undefined) !== (toAt === undefined)) fail(`"${title}" needs both at and toAt: the latitude and longitude of where each row starts, and of where it ends.`);
  if (toAt !== undefined) checkAt(title, toAt, spec);
}
/** Bars at the end of a stack are for a category column, because names need no shapes. */
function checkBars({ title, by, at, to }: AnyView, column: string, many: number, table: Table) {
  if (to !== undefined) fail(`"${title}" shows what goes from place to place, so it can't have a layer of bars. Leave it out.`);
  if (!many) fail(`"${title}" has only a layer of bars. Put a map before it, such as { places: usCounties }, or use bars on their own.`);
  if (!namesIn(table, column)) fail(`"${title}" has a layer with bars: "${column}", which isn't a category column. Name the column with the smaller places, such as bars: "city".`);
  if (column === by && at === undefined) fail(`"${title}" has a layer with bars: "${column}", and the map before it shows those already. Use a column with smaller places.`);
}
function checkStack(view: AnyView, table: Table) {
  const { title, by, at, to, levels, layers } = view, { spec } = table;
  if (levels !== undefined && Array.isArray(levels) && levels.length && levels.length < MOST_LAYERS && at === undefined) fail(`"${title}" has levels, which end with dots, so it needs at: { latitude: "...", longitude: "..." }, the two number columns that say where each one goes. For a map without dots, use layers.`);
  if (levels !== undefined) fail(`"${title}" needs levels: [usStates, usCounties], one to ${MOST_LAYERS - 1} sets of places with the largest first, and nothing else about its places. For more than that, use layers: [{ places: usStates }, { places: usCounties, tiles: "hexagons" }, { dots: true }].`);
  if (!Array.isArray(layers) || !layers.length || layers.length > MOST_LAYERS || !layers.every(l => typeof l === "object" && l)) return fail(`"${title}" needs layers: [{ places: usStates }, { places: usCounties }], one to ${MOST_LAYERS} maps with the largest places first.`);
  for (const setting of IN_LAYERS) if (view[setting] !== undefined) fail(`"${title}" has layers and ${setting}. Put ${setting} in the layer it's for.`);
  const last = layers.at(-1)!, filled = layers.filter(l => !l.dots && l.bars === undefined);
  if (last.bars !== undefined) checkBars(view, last.bars, filled.length, table);
  if (last.dots && at === undefined) fail(`"${title}" has a layer of dots, so it needs at: { latitude: "...", longitude: "..." }, the two number columns that say where each one goes.`);
  layers.forEach((layer, i) => {
    const what = `Layer ${i + 1} of "${title}"`;
    if (layer.bars !== undefined) {
      onlyThese(layer, ["bars"], what);
      if (layer !== last) fail(`${what} has bars, and there's nothing to go into after those. Put them last.`);
      return;
    }
    onlyThese(layer, layer.dots && !(to && layers.length === 1) ? ["dots", "shade", "scale"] : ["dots", ...IN_LAYERS], what);
    for (const setting of ["across", "shade"] as const) if (to !== undefined && layer[setting] !== undefined) fail(`"${title}" has to, so each place is shaded by its net. Leave out ${setting}.`);
    if (layer.dots && layer !== last) fail(`${what} has dots, and there's nothing to go into after those. Put them last.`);
    for (const setting of ["apart", "regions"] as const) if (i && layer[setting] !== undefined) fail(`${what} has ${setting}, and only the first layer shows every place at once. Leave it out.`);
    if (!layer.dots && !isPlaces(layer.places)) fail(`${what} needs places, such as usStates, or your own from placesFrom().`);
    if (filled.slice(0, i).some(l => l.places.what === layer.places?.what)) fail(`"${title}" has two layers of places called "${layer.places!.what}". Use each kind of place once.`);
    checkSettings({ kind: "map", title: what, scale: layer.scale } as AnyView);
    // On its own it would be a map like any other, so it's checked like one. Which places it has isn't known until the locations are.
    checkLook({ ...view, layers: undefined, at: layer.dots ? at : undefined, ...layer, places: (layer.places ?? filled.at(-1)?.places)!, title: layers.length > 1 ? `${title}, layer ${i + 1}` : title }, table);
  });
  const names = namesIn(table, by!);
  if (at !== undefined) checkAt(title, at, spec); else if (names && to === undefined) findPlaces(title, by!, names, (last.places ?? filled.at(-1)?.places)!);
}
function checkMap(view: AnyView, table: Table) {
  checkFlow(view, table);
  if (view.layers !== undefined || view.levels !== undefined) return checkStack(view, table);
  const { title, by, at, tiles } = view, names = checkLook(view, table), places = view.places!;
  if (!names) return;
  if (!view.places) { if (names.length > MOST_TILES) fail(`"${title}" would have ${names.length} tiles, and there's room for ${MOST_TILES}. Join the smallest ones in the data.`); return; }
  // Splitting them refuses places that are too far apart.
  if (at === undefined) splitFor(view, [...findPlaces(title, by!, names, places, tiles !== undefined).keys()]);
  else checkAt(title, at, table.spec);
}
/** Checks everything about one map but where its places are, and gives back its names. */
function checkLook(view: AnyView, table: Table) {
  const { title, by, value, at, apart, regions, scale, across, shade, tiles } = view;
  const { spec } = table, parts = partsOf(spec, value)?.length, names = namesIn(table, by!);
  if (tiles !== undefined) {
    if (!TILES.includes(tiles)) fail(`"${title}" has tiles: "${tiles}". Use ${listOf([...TILES])}.`);
    if (at !== undefined) fail(`"${title}" has dots, and tiles take the place of shapes. Leave out tiles, or leave out at. To add up the locations in each place instead, use layers: [{ places: usStates, tiles: "hexagons" }].`);
    if (regions) fail(`"${title}" has regions pulled apart, and tiles don't move apart. Leave out regions, or leave out tiles.`);
    if (!view.places && apart !== undefined) fail(`"${title}" has an apart, and its tiles go in order by name. Leave out apart, or add places.`);
  }
  const isNames = tiles !== undefined && view.places === undefined, places = (isNames ? listed(names ?? [], "name") : view.places) as Places; // Checked right here, because specs can come from anywhere.
  if (!isNames && !isPlaces(places)) fail(`"${title}" needs places, the shapes to ${at === undefined ? "fill" : "go behind its dots"}. Use usStates, which comes with Scrutable, or make your own with placesFrom().${at === undefined ? ` For names that aren't on a map, use tiles: "squares" and leave out places.` : ""}`);
  if (!names) return; // It's refused later, with the ones to choose from.
  if (spec.columns[by!]!.type === "groups") fail(`"${title}" is split by "${by}", a groups column, and a row can be in only one ${isNames ? "tile" : at === undefined ? places.what : "place"}. Use a category column.`);
  if (apart !== undefined && !isList(apart, 0)) fail(`"${title}" has an apart that isn't a list of different names. Use apart: ["...", "..."].`);
  const lost = apart?.filter(name => !insetFor(places, name).length) ?? [];
  if (lost.length) fail(`"${title}" puts places apart that aren't on its map: ${list(lost)}. Check how they're written.`);
  if (regions !== undefined && typeof regions !== "boolean" && !isRegions(regions)) fail(`"${title}" has regions that aren't names with a list of places in each. Use regions: true for the ones that come with the map, or regions: { North: ["...", "..."], South: ["...", "..."] }.`);
  if (regions === true && !places.regions) fail(`"${title}" asks for regions, and its places don't come with any. Say which places are in each one: regions: { North: ["...", "..."], South: ["...", "..."] }.`);
  // The ones that come with places are checked too, because a file can have any names.
  const wrong = whyNotRegions(regionsOf(places, regions), places);
  if (wrong) fail(`"${title}" has regions with ${wrong}`);
  if (across !== undefined) {
    if (at !== undefined) fail(`"${title}" has dots, and color by category is for filled places. Leave out across, or leave out at.`);
    if (scale !== undefined) fail(`"${title}" has a scale, and its colors are categories. Leave out scale or across.`);
    checkAcross(title, by!, across, table);
    if (Object.hasOwn(spec.columns, across) && spec.columns[across]!.type === "groups") fail(`"${title}" compares the names in "${across}", a groups column, and a row can be in several of them. Use a category column.`);
    const many = namesIn(table, across)?.length ?? 0;
    if (many > MOST_ACROSS) fail(`"${title}" would compare ${many} names from "${across}" in each place, and there's room for ${MOST_ACROSS}. Join the smallest ones in the data.`);
  }
  if (shade !== undefined) {
    if (typeof shade !== "string" || !shade) fail(`"${title}" has a shade that isn't the name of a number. Name a number column or a rate.`);
    if (at === undefined) fail(`"${title}" has shade: "${shade}", which is for dots. A filled map already shades each place by its value, so leave it out.`);
    if (shade === value) fail(`"${title}" uses "${value}" for the size of its dots and their shade. Use two different numbers, or leave out shade.`);
    if (parts === 2) fail(`"${title}" can't size its dots by "${value}", because it's a rate. Use a number that adds up as the value, and the rate as the shade.`);
  }
  if (at !== undefined && scale !== undefined && shade === undefined && parts === 1) fail(`"${title}" has a scale, and the size of its dots always starts at zero and ends at the largest number. Leave out scale${view.to === undefined ? ", or add a shade" : ""}.`);
  return names;
}
/** The same as `withLayers`, and it refuses a first layer that can't be drawn, while the last dashboard is still there. */
function stack(views: AnyView[], table: Table) {
  const made = withLayers(views, table);
  for (const { steps: [first] = [] } of made.views) if (first?.spots) { checkMany(first.title, first.spots.size); settle(first, first.spots); } else if (first?.zoom) splitFor(first, [...new Set(first.zoom!.areas.layers[0]!.homes.values())]);
  return made;
}
/** Finds what a map needs from the whole table, before it gives up the columns that nothing counts: where dots go, or the names that get tiles when there are no places. */
function withSpots(view: AnyView, table: Table): AnyView {
  const { title, by, at, places, tiles } = view;
  if (tiles && !places) return { ...view, places: listed(namesIn(table, by!)!, "name") };
  if (!at || view.layers) return view;
  const spots = readSpots(title, table, by!, at, places!);
  settle(view, spots); // It refuses dots that can't be shown together, while the last dashboard is still there.
  return { ...view, spots };
}

addPart("map", {
  styles: [RAMP, STYLE], make: spec => spec.to !== undefined ? flows(spec) : spec.spots ? dots(spec, spec.spots) : map(spec),
  fill: fillMap,
  check(view, table) { checkMap(view, table); return askLeaders(view); },
  map: { withSpots, atlasOf, withLayers: stack, wheresIn, answerIn, heldWith, aboveOf, trailOf, coloredIn, onlyLed },
});
