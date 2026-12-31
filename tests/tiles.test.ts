// Where the tiles of a map go.
import { test } from "node:test";
import assert from "node:assert/strict";
import { atlasOf, isPlaces, placesFrom, type Places } from "../src/data/places.ts";
import { splitApart } from "../src/draw/globe.ts";
import { isInside } from "../src/draw/map.ts";
import type { ViewSpec } from "../src/draw/view.ts";
import { assign, bordersOf, layoutNames, layoutTiles, listed, TILES } from "../src/draw/tiles.ts";
import { usStates } from "../src/places/us-states.ts";

/** The US states without their hand-made layout, so where the tiles go is worked out from the shapes. */
const { tiles: _, ...worked } = usStates;
const lay = (tiles: typeof TILES[number], places: Places = usStates, names = places.places.map(p => p.name)) => {
  const atlas = atlasOf(places), { drawn, high } = layoutTiles(tiles, places, splitApart({ title: "T", places }, names.map(n => atlas.find(n)!)))(600, 1, 16, () => 0);
  return { high, drawn, spots: new Map([...drawn].map(([place, { box }]) => [place.code ?? place.name, { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, wide: box.right - box.left, ...box }] as const)) };
};
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test("every state has a tile of its own, inside the picture, and most neighbors still touch", () => {
  const main = atlasOf(usStates).places.filter(p => !usStates.apart!.includes(p.name)), borders = bordersOf(main);
  assert.equal(borders.length, 107); // 105 pairs of states, and the District of Columbia's two.
  for (const from of [usStates, worked]) for (const tiles of TILES) {
    const { spots, high } = lay(tiles, from), all = [...spots.values()], size = all[0]!.wide / 0.94;
    assert.equal(all.length, usStates.places.length);
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(far(a, b) > size * 0.99, `${tiles}: two tiles touch`);
    assert.ok(all.every(b => b.left >= 0 && b.right <= 600 && b.top >= 0 && b.bottom <= high), `${tiles}: inside`);
    // Boxes of hexagons in offset rows overlap at their corners, so this looks at the ones right under each other.
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) if (Math.abs(a.x - b.x) < size / 4) assert.ok(a.bottom <= b.top || b.bottom <= a.top, `${tiles}: one tile is over another`);
    const touching = borders.filter(([a, b]) => far(spots.get(main[a]!.code!)!, spots.get(main[b]!.code!)!) < size * 1.5).length;
    assert.ok(touching >= 80, `${tiles}: only ${touching} of 107 neighbors are side by side`);
    const at = (code: string) => spots.get(code)!, lower48 = main.map(p => at(p.code!));
    assert.equal(Math.max(...lower48.map(b => b.y)), at("FL").y, `${tiles}: Florida is at the bottom`);
    assert.equal(Math.min(...lower48.map(b => b.y)), at("ME").y, `${tiles}: Maine is at the top`);
    assert.equal(Math.min(...lower48.map(b => b.x)), at("CA").x, `${tiles}: California is at the left`);
    assert.ok(at("AK").y > at("CA").y && at("AK").x <= at("HI").x, "far places are at the lower left");
  }
});

test("a place's tile is in the same spot whether the data has names or codes", () => {
  const { places } = atlasOf(usStates), inOrder = (key: (p: typeof places[number]) => string) => places.map(key).sort();
  // A new copy each time, because the layout is kept for the same places.
  for (const tiles of TILES) assert.deepEqual(lay(tiles, structuredClone(worked), inOrder(p => p.code!)).spots, lay(tiles, structuredClone(worked), inOrder(p => p.name)).spots, tiles);
});

test("the US states are where people know them to be", () => {
  const codes = atlasOf(usStates).places.filter(p => !usStates.apart!.includes(p.name)).map(p => p.code!).toSorted();
  for (const rows of Object.values(usStates.tiles!)) assert.deepEqual(rows.flatMap(row => row.split(" ")).filter(code => code !== ".").toSorted(), codes, "each is there once");
  for (const tiles of TILES) {
    const { spots } = lay(tiles), at = (code: string) => spots.get(code)!, isBeside = (a: string, b: string) => far(at(a), at(b)) < at(a).wide / 0.94 * 1.42;
    for (const [north, south] of [["VA", "NC"], ["KS", "OK"], ["OK", "TX"], ["GA", "FL"], ["ND", "SD"], ["OR", "CA"], ["ME", "NH"], ["WI", "IL"]] as const) assert.ok(at(north).y < at(south).y && isBeside(north, south), `${tiles}: ${north} is above ${south}`);
    for (const [west, east] of [["TN", "NC"], ["NV", "UT"], ["AZ", "NM"], ["IL", "IN"], ["IN", "OH"], ["PA", "NJ"], ["VT", "NH"], ["MS", "AL"], ["AL", "GA"]] as const) assert.ok(at(west).x < at(east).x && isBeside(west, east), `${tiles}: ${west} is left of ${east}`);
  }
});

test("a layout made by hand isn't used when it's missing a place, and refused when it isn't rows of codes", () => {
  assert.equal(lay("hexagons", { ...usStates, tiles: { hexagons: ["NC SC"], squares: [] } }).spots.size, usStates.places.length);
  // NC and SC would be apart in the whole country's layout.
  for (const tiles of TILES) { const { spots } = lay(tiles, usStates, ["NC", "SC"]), [a, b] = [...spots.values()]; assert.ok(far(a!, b!) < a!.wide / 0.94 * 1.01, `${tiles}: two states on their own touch`); }
  for (const tiles of [{ hexagons: 1, squares: [] }, { hexagons: [] }, null]) assert.equal(isPlaces({ ...usStates, tiles }), false);
});

test("extra spaces in a layout made by hand move nothing, and never hold a place without a code", () => {
  const square = (code: string | undefined, i: number) => ({ properties: { name: `P${i}`, ...(code && { code }) }, geometry: { type: "Polygon", coordinates: [[[i, 0], [i + 1, 0], [i + 1, 1], [i, 1], [i, 0]]] } });
  const own = (codes: (string | undefined)[], rows?: string[]) => lay("squares", { ...placesFrom({ data: { features: codes.map(square) }, name: "name", code: "code", source: "S", what: "ward" }), ...(rows && { tiles: { hexagons: rows, squares: rows } }) }).spots;
  assert.deepEqual(own(["A", "B", "C"], ["  A   . B ", " .  C"]), own(["A", "B", "C"], ["A . B", ". C"]));
  assert.deepEqual(own(["A", "B", undefined], ["B  A", "", ""]), own(["A", "B", undefined]), "it's worked out from the shapes");
  const [a, b] = [...lay("squares", { ...listed(["P", "Q"], "ward"), tiles: { hexagons: [], squares: ["A"] }, places: usStates.places.slice(3, 5).map(p => ({ ...p, code: "A" })), lines: usStates.lines, each: usStates.each }).drawn.values()];
  assert.notDeepEqual(a!.box, b!.box, "two places with one code have a tile each");
});

test("no layout that's worked out leaves a gap inland", () => {
  const inland = usStates.places.map(p => p.name).filter(n => !usStates.apart!.includes(n));
  for (const tiles of TILES) for (const names of [inland, inland.slice(0, 30), inland.slice(10)]) {
    const all = [...lay(tiles, structuredClone(worked), names).spots.values()], size = all[0]!.wide / 0.94, sides = tiles === "squares" ? 4 : 6;
    const beside = (x: number, y: number) => all.filter(t => Math.abs(far(t, { x, y }) - size) < size * 0.05).length, isTaken = (x: number, y: number) => all.some(t => far(t, { x, y }) < size * 0.5);
    const gaps = all.flatMap(({ x, y }) => Array.from({ length: sides }, (_, i) => [x + size * Math.cos(i * 2 * Math.PI / sides), y + size * Math.sin(i * 2 * Math.PI / sides)] as const)).filter(([x, y]) => !isTaken(x, y) && beside(x, y) >= sides - 1);
    assert.equal(gaps.length, 0, `${tiles}, ${names.length} places`);
  }
});

test("places get the spots that move them the least, which trying every way agrees with", () => {
  let seed = 7; const next = () => (seed = seed * 16807 % 2147483647) / 2147483647, spot = (): [number, number] => [next(), next()];
  const ways = (all: number[], many: number): number[][] => many ? all.flatMap(i => ways(all.filter(o => o !== i), many - 1).map(rest => [i, ...rest])) : [[]];
  for (let round = 0; round < 30; round++) {
    const places = Array.from({ length: 4 }, spot), spots = Array.from({ length: 6 }, spot), { found, total } = assign(places, spots);
    assert.equal(new Set(found).size, 4);
    const best = Math.min(...ways([0, 1, 2, 3, 4, 5], 4).map(way => way.reduce((sum, s, i) => sum + (places[i]![0] - spots[s]![0]) ** 2 + (places[i]![1] - spots[s]![1]) ** 2, 0)));
    assert.ok(Math.abs(total - best) < 1e-9, `${total} and ${best}`);
  }
});

test("one place, two places, islands and a long row all get tiles", () => {
  const square = (name: string, lon: number, lat: number) => ({ properties: { name }, geometry: { type: "Polygon", coordinates: [[[lon, lat], [lon + 1, lat], [lon + 1, lat + 1], [lon, lat + 1], [lon, lat]]] } });
  const made = (all: ReturnType<typeof square>[]) => placesFrom({ data: { features: all }, name: "name", source: "S", what: "place" });
  for (const all of [[square("A", 0, 0)], [square("A", 0, 0), square("B", 20, 5)], Array.from({ length: 12 }, (_, i) => square(`P${i}`, i * 3, 0)), Array.from({ length: 30 }, (_, i) => square(`Q${i}`, i % 6, Math.floor(i / 6)))]) for (const tiles of TILES) {
    const { spots } = lay(tiles, made(all)), boxes = [...spots.values()];
    assert.equal(boxes.length, all.length);
    assert.ok(boxes.every((a, i) => boxes.every((b, j) => i === j || far(a, b) > a.wide)), `${tiles}, ${all.length}`);
    assert.ok(boxes.every(b => Object.values(b).every(Number.isFinite)));
  }
});

test("small islands far apart get tiles that can be seen, and quickly", () => {
  const isle = (name: string, lon: number, lat: number, wide: number) => ({ properties: { name }, geometry: { type: "Polygon", coordinates: [[[lon, lat], [lon + wide, lat], [lon + wide, lat + wide], [lon, lat + wide], [lon, lat]]] } });
  for (const [all, least] of [[[isle("A", 0, 0, 0.01), isle("B", 40, 40, 0.01)], 60], [[isle("A", 0, 0, 0.1), isle("B", 60, 0, 0.1)], 24], [Array.from({ length: 30 }, (_, i) => isle(`P${i}`, i * 37 % 60, i * 23 % 50, 0.3)), 24]] as const) for (const tiles of TILES) {
    const started = performance.now(), { spots } = lay(tiles, placesFrom({ data: { features: [...all] }, name: "name", source: "S", what: "place" })), boxes = [...spots.values()];
    assert.equal(boxes.length, all.length);
    assert.ok(boxes[0]!.wide > least, `${tiles}: ${boxes[0]!.wide} pixels wide`);
    assert.ok(boxes.every((a, i) => boxes.every((b, j) => i === j || far(a, b) > a.wide)), `${tiles}, ${all.length}`);
    assert.ok(performance.now() - started < 1000);
  }
});

test("places share a border along the equator, where rounding can put a point just above or below zero", () => {
  // Each ring gets to the equator in different steps, so one has 0 there, and the other has a tiny number under it.
  const place = (name: string, ring: number[][]) => ({ properties: { name }, geometry: { type: "Polygon", coordinates: [ring] } });
  const north = place("North", [[10, 0], [11, 0], [11, 1], [10, 1], [10, 0]]), south = place("South", [[10, 0.3], [10, 0.1], [10, 0], [11, 0], [11, -1], [10, -1], [10, 0.3]]);
  assert.deepEqual(bordersOf(atlasOf(placesFrom({ data: { features: [north, south] }, name: "name", source: "S", what: "place" })).places), [[0, 1]]);
});

test("the most tiles there can be are laid out in under a second", () => {
  const all = Array.from({ length: 200 }, (_, i) => { const lon = i % 20, lat = Math.floor(i / 20); return { properties: { name: `P${i}` }, geometry: { type: "Polygon", coordinates: [[[lon, lat], [lon + 1, lat], [lon + 1, lat + 1], [lon, lat + 1], [lon, lat]]] } }; });
  const started = performance.now(); lay("hexagons", placesFrom({ data: { features: all }, name: "name", source: "S", what: "place" }));
  const took = performance.now() - started; assert.ok(took < 1000, `${Math.round(took)} ms`);
});

test("names that aren't places go in order, in even rows, wide enough for the longest", () => {
  const places = listed(["Item 10", "Item 2", "Item 1", "A very long name indeed", "Zoo", "Bay"], "name"), all = atlasOf(places).places;
  assert.deepEqual(all.map(p => p.name), ["A very long name indeed", "Bay", "Item 1", "Item 2", "Item 10", "Zoo"]);
  for (const tiles of TILES) for (const wide of [160, 300, 700]) {
    const { drawn, high } = layoutNames(tiles, all)(wide, 1, 16, text => text.length * 7), boxes = [...drawn.values()].map(d => d.box);
    assert.ok(boxes.every(b => b.left >= -0.01 && b.right <= wide + 0.01 && b.bottom <= high + 0.01), `${tiles} at ${wide}`);
    const rows = [...new Set(boxes.map(b => Math.round(b.top)))].map(top => boxes.filter(b => Math.round(b.top) === top).length);
    assert.ok(Math.max(...rows) - Math.min(...rows) <= 1 || rows.slice(0, -1).every(n => n === rows[0]), `${tiles} at ${wide}: ${rows}`);
  }
});

test("every line of a name is inside its tile", () => {
  const wideOf = (text: string) => text.length * 7, all = atlasOf(listed(["Research and policy", "Human resources and training", "Data", "Telecommunications", "Office of the general counsel"], "name")).places;
  for (const tiles of TILES) for (const wide of [160, 300, 700]) {
    const { drawn, linesFor } = layoutNames(tiles, all)(wide, 1, 16, wideOf);
    for (const [{ name }, { ring, box }] of drawn) {
      const lines = linesFor!(name), x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
      // Letters are about 0.7 rem tall, and lines are 1 rem apart.
      lines.forEach((line, i) => { for (const side of [-1, 1]) for (const end of [-1, 1]) assert.ok(isInside(ring, x + side * wideOf(line) / 2, y + (i - (lines.length - 1) / 2) * 16 + end * 0.35 * 16), `${tiles} at ${wide}: ${line}`); });
    }
  }
});

test("tiny islands, flat shapes and shapes on top of each other never freeze a page", () => {
  type Ring = [number, number][];
  const shape = (name: string, ...rings: Ring[]) => ({ properties: { name }, geometry: { type: "MultiPolygon", coordinates: rings.map(ring => [ring]) } }), box = (lon: number, lat: number, wide: number, high = wide): Ring => [[lon, lat], [lon + wide, lat], [lon + wide, lat + high], [lon, lat + high], [lon, lat]];
  // Every pair of 60 places has a border in common, which no real map does.
  const crowd = Array.from({ length: 60 }, () => [] as Ring[]);
  let k = 0; for (let a = 0; a < 60; a++) for (let b = a + 1; b < 60; b++, k++) for (const i of [a, b]) crowd[i]!.push(box(k % 50 * 0.3, Math.floor(k / 50) * 0.3, 0.1));
  const all = {
    "islands far apart": [shape("A", box(0, 0, 0.01)), shape("B", box(20, 10, 0.01)), shape("C", box(5, 18, 0.01))],
    "a long thin row": Array.from({ length: 5 }, (_, i) => shape(`P${i}`, box(i * 10, 0, 10, 0.0001))),
    "a tall thin row": Array.from({ length: 5 }, (_, i) => shape(`P${i}`, box(0, i * 5, 0.0001, 5))),
    "no height at all": [shape("A", box(0, 0, 10, 0)), shape("B", box(10, 0, 10, 0))],
    "one with no size": [shape("A", box(0, 0, 1)), shape("B", box(1, 0, 1)), shape("C", box(2, 0, 0))],
    "nothing with a size": [shape("A", box(5, 5, 0))],
    "all in one place": Array.from({ length: 200 }, (_, i) => shape(`P${i}`, box(0, 0, 5))),
    "all of them neighbors": crowd.map((rings, i) => shape(`P${i}`, ...rings)),
  };
  for (const [why, features] of Object.entries(all)) for (const tiles of TILES) {
    const started = performance.now(), { spots } = lay(tiles, placesFrom({ data: { features }, name: "name", source: "S", what: "place" })), boxes = [...spots.values()], took = performance.now() - started;
    assert.equal(boxes.length, features.length, why); assert.ok(boxes.every(b => Object.values(b).every(Number.isFinite)), why);
    assert.ok(boxes.every((a, i) => boxes.every((b, j) => i === j || far(a, b) > a.wide)), `${why}: no two tiles touch`);
    assert.ok(took < 5000, `${why}: ${Math.round(took)} ms`);
  }
});

test("a line break in a name doesn't mix up two maps of the same places", () => {
  const square = (name: string, lon: number) => ({ properties: { name }, geometry: { type: "Polygon", coordinates: [[[lon, 0], [lon + 1, 0], [lon + 1, 1], [lon, 1], [lon, 0]]] } });
  const places = placesFrom({ data: { features: [square("A\nB", 0), square("A", 3), square("B", 4), square("C", 40), square("D", 60)] }, name: "name", source: "S", what: "place" }), atlas = atlasOf(places);
  // Only the places in the picture count, so the ones far away are left out of both.
  const tilesFor = (names: string[]) => { const main = names.map(n => atlas.find(n)!), split = splitApart({ title: "T", places }, main); return layoutTiles("squares", places, { ...split, shown: main, alone: [] })(600, 1, 16, () => 0).drawn.size; };
  assert.equal(tilesFor(["A\nB", "C"]), 2); assert.equal(tilesFor(["A", "B", "C"]), 3);
});

// TypeScript checks these. The messages for them are tested in the browser.
const NAMES = { kind: "map", title: "M", value: "n", by: "team", tiles: "circles" } as const, MAP = { kind: "map", title: "M", value: "n", by: "place", places: {} as Places } as const, at = { latitude: "lat", longitude: "lon" };
export const FINE: ViewSpec[] = [NAMES, { ...NAMES, across: "kind" }, { ...MAP, tiles: "hexagons", apart: ["A"], regions: false }, { ...MAP, regions: true }];
// @ts-expect-error Only tiles work without places.
export const BARE: ViewSpec = { kind: "map", title: "M", value: "n", by: "place" };
// @ts-expect-error Dots don't have tiles.
export const DOTTED: ViewSpec = { ...MAP, tiles: "squares", at };
// @ts-expect-error Tiles don't pull regions apart.
export const PULLED: ViewSpec = { ...MAP, tiles: "squares", regions: true };
// @ts-expect-error Names that aren't places have none to put apart.
export const APART: ViewSpec = { ...NAMES, apart: ["A"] };
