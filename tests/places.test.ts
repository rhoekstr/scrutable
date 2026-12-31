// Where places are: their shapes, how they look from above a globe, and where labels go.
import { test } from "node:test";
import assert from "node:assert/strict";
import { atlasOf, cameraFor, isPlaces, isTooWide, placesFrom, whyNotRegions } from "../src/data/places.ts";
import { splitApart } from "../src/draw/globe.ts";
import { isInside, roomIn } from "../src/draw/map.ts";
import { usStates } from "../src/places/us-states.ts";

const box = (west: number, south: number, east: number, north: number) => [[[west, south], [east, south], [east, north], [west, north], [west, south]]];
const shapes = (...all: [name: string, coordinates: unknown, more?: object][]) => ({ type: "FeatureCollection", features: all.map(([name, coordinates, more]) => ({ type: "Feature", properties: { name, ...more }, geometry: { type: "Polygon", coordinates } })) });
/** The states on the main map, without the ones that get small maps. */
const { places: states, find } = atlasOf(usStates), far = new Set(usStates.apart!.map(find)), near = states.filter(p => !far.has(p)), view = { title: "Map", places: usStates };
const made = (data: unknown, more = {}) => placesFrom({ data, name: "name", source: "Test", what: "district", ...more });

test("every state is there, by its name, its letters or its number", () => {
  const atlas = atlasOf(usStates);
  assert.equal(atlas.places.length, 56);
  for (const { name, also } of usStates.places) for (const word of [name, ...also!]) assert.equal(atlas.find(` ${word.toLowerCase()} `)!.name, name);
  assert.deepEqual([atlas.find("DC")!.name, atlas.find("37")!.name, atlas.find("Narnia")], ["District of Columbia", "North Carolina", undefined]);
  for (const name of usStates.apart!) assert.ok(atlas.find(name));
});

test("every shape is closed, and neighbors use the same points", () => {
  const atlas = atlasOf(usStates), at = (p: readonly number[]) => p.map(v => v.toFixed(9)).join();
  for (const { name, rings } of atlas.places) for (const ring of rings) {
    assert.ok(ring.length >= 3, name);
    // No step is longer than a degree or so, and a ring that didn't close would have one.
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!; assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.03, name); });
  }
  const colorado = new Set(atlas.find("CO")!.rings.flat().map(at)), shared = atlas.find("UT")!.rings.flat().filter(p => colorado.has(at(p)));
  assert.ok(shared.length >= 4);
});

test("the camera is above the middle of what it shows, and north is up", () => {
  const atlas = atlasOf(made(shapes(["West", box(-10, 40, 0, 50)], ["East", box(0, 40, 10, 50)]))), { at, box: b } = cameraFor(atlas.places);
  assert.ok(Math.abs(b.left + b.right) < 1e-6 && Math.abs(b.top + b.bottom) < 1e-6);
  const point = (lon: number, lat: number) => { const [a, c] = [lon, lat].map(d => d * Math.PI / 180) as [number, number]; return at([Math.cos(c) * Math.cos(a), Math.cos(c) * Math.sin(a), Math.sin(c)]); };
  assert.ok(point(5, 45)[0] > 0 && point(-5, 45)[0] < 0 && point(0, 50)[1] < point(0, 40)[1]);
  // Straight up from the middle, a degree is as long as on the globe, and a parallel bends.
  assert.ok(point(0, 50)[1] > point(10, 50)[1] - 0.02 && point(0, 50)[1] !== point(10, 50)[1]);
  assert.equal(point(180, -45)[2], false, "the other side of the globe doesn't show");
});

test("places across the date line stay together, and ones on opposite sides are too far apart", () => {
  const atlas = atlasOf(made(shapes(["Fiji", box(177, -20, 183, -15)], ["Tonga", box(-176, -22, -173, -18)]))), { box: b } = cameraFor(atlas.places);
  assert.ok(b.right - b.left < 0.3);
  assert.equal(isTooWide(atlas.places), false);
  assert.equal(isTooWide(atlasOf(made(shapes(["Here", box(0, 0, 10, 10)], ["There", box(170, 0, 180, 10)]))).places), true);
});

test("your own shapes keep their holes, their codes and their numbers", () => {
  const hole = [...box(0, 0, 4, 4), ...box(1, 1, 2, 2)], places = made(shapes(["Ring", hole, { code: 7 }], ["Island", box(1, 1, 2, 2)]), { also: ["code"] }), atlas = atlasOf(places);
  assert.equal(atlas.find("7")!.rings.length, 2); assert.equal(atlas.find("7")!.main, 0);
  const refused = (data: unknown, more: object, why: RegExp) => assert.throws(() => made(data, more), why);
  refused({ type: "Topology" }, {}, /needs GeoJSON with a list of features/);
  refused(shapes(["A", box(0, 0, 1, 1)]), { name: "title" }, /have no "title": number 1/);
  refused(shapes(["A", box(500000, 4e6, 500100, 4000100)]), {}, /aren't a longitude and a latitude/);
  refused({ features: [{ geometry: { type: "Point", coordinates: [0, 0] }, properties: { name: "A" } }] }, {}, /no polygons/);
  refused(shapes(["A", box(0, 0, 1, 1)]), { source: "" }, /needs a source/);
  refused(shapes(["A", box(0, 0, 1, 1)]), { name: undefined }, /needs a name/);
  refused(shapes(["A", box(0, 0, 1, 1)]), { also: "code" }, /an also that isn't a list of properties/);
  refused(shapes(["A", box(0, 0, 1, 1)]), { apart: ["B"] }, /apart that aren't in its shapes: B/);
  refused(shapes(["A", box(0, 0, 1, 1)]), { regions: { North: ["B"] } }, /regions with places that aren't on its map: B/);
  for (const regions of [["A"], {}, { " ": ["A"] }]) refused(shapes(["A", box(0, 0, 1, 1)]), { regions }, /regions that aren't names with a list/);
  refused(shapes(["A", box(0, 0, 1, 1)], ["a ", box(2, 0, 3, 1)]), {}, /More than one shape is called a/);
});

test("an entry with no shape is skipped", () => {
  assert.deepEqual(made(shapes(["A", box(0, 0, 1, 1)], ["B", []], ["C", [[]]])).places.map(p => p.name), ["A"]);
  assert.throws(() => made(shapes(["B", []])), /no polygons/);
});

test("a city block keeps its corners", () => {
  const [ring] = atlasOf(made(shapes(["Block", box(-83.2201, 35.3701, -83.2194, 35.3706)]))).places[0]!.rings, degrees = ring!.map(([x, y, z]) => [Math.atan2(y, x), Math.asin(z)].map(a => (a * 180 / Math.PI).toFixed(4)));
  assert.deepEqual(degrees, [["-83.2194", "35.3701"], ["-83.2194", "35.3706"], ["-83.2201", "35.3706"], ["-83.2201", "35.3701"]]);
});

test("a name wins over another place's code, and a code that two places have finds neither", () => {
  const { find } = atlasOf(made(shapes(["1", box(0, 0, 1, 1), { code: "2" }], ["2", box(2, 0, 3, 1), { code: "X" }], ["3", box(4, 0, 5, 1), { code: "X" }]), { also: ["code"] }));
  assert.deepEqual([find("1")!.name, find("2")!.name, find("X")], ["1", "2", undefined]);
  const { places: [one], find: seek } = atlasOf(made(shapes(["First", box(0, 0, 1, 1), { code: "D1", old: 7 }]), { code: "code", also: ["old"] }));
  assert.deepEqual([one!.code, seek("d1"), seek("7")], ["D1", one, one]);
});

test("your own shapes are read however they're written", () => {
  const square = box(0, 0, 1, 1)[0]!;
  assert.equal(atlasOf(made(shapes(["Open", [square.slice(0, -1)]]))).places[0]!.rings[0]!.length, 4, "a ring that isn't closed keeps its first corner");
  const { box: b } = cameraFor(atlasOf(made(shapes(["Cross", [[[178, 0], [-178, 0], [-178, 3], [178, 3], [178, 0]]]]))).places);
  assert.ok(b.right - b.left < 0.1, "it goes the short way across the date line");
  assert.ok(atlasOf(made(shapes(["Sa\u0303o", box(0, 0, 1, 1)]))).find("S\u00e3o"));
  const { features } = shapes(["A", box(0, 0, 1, 1)]);
  assert.equal(made({ features: [null, ...features] }).places.length, 1);
});

test("shapes from somewhere else can't freeze a page, or lose a place without saying so", () => {
  // Under a megabyte of long steps would be tens of millions of points.
  const zigzag = [Array.from({ length: 12_000 }, (_, i) => [i % 2 ? 90 : -89, 9])];
  assert.throws(() => atlasOf(made(shapes(["A", zigzag]))), /more than 1,000,000 points/);
  assert.throws(() => made(shapes(["A", [[[], [], []]]])), /aren't a longitude and a latitude/);
  const one = { source: "Test", what: "district", each: 1, lines: "0 0 1 0 0 1 -1 -1", places: [{ name: "A", shapes: [[[0]]] }] };
  assert.ok(isPlaces(one) && isPlaces(usStates) && isPlaces(JSON.parse(JSON.stringify(usStates))));
  for (const lines of ["0 0 1e308 0", "0 0 1e999 0", "0 0 x 0"]) assert.throws(() => atlasOf({ ...one, lines }), /more than 1,000,000 points/);
  assert.throws(() => atlasOf({ ...one, places: [{ name: "A", shapes: [[Array(300_000).fill(0)]] }] }), /more than 1,000,000 points/);
  const place = { name: "A", shapes: [[[0]]] };
  for (const wrong of [{ source: undefined }, { what: 1 }, { each: 0 }, { each: NaN }, { lines: 1 }, { apart: "Alaska" }, { regions: ["A"] }, { regions: {} }, { regions: { "": ["A"] } }, { regions: { North: "A" } }, { regions: { North: [] } }, { places: [null] }, ...[{ name: 5 }, { code: 5 }, { also: [5] }, { shapes: undefined }, { shapes: [] }, { shapes: [0] }, { shapes: [[[1]]] }].map(part => ({ places: [{ ...place, ...part }] }))]) assert.equal(isPlaces({ ...one, ...wrong }), false, JSON.stringify(wrong));
  assert.ok(![null, "x", 5].some(isPlaces));
});

test("thousands of regions from a file don't freeze a page, and their names are only words", () => {
  const many = 10_000, names = Array.from({ length: many }, (_, i) => `P${i}`), given = { source: "Test", what: "plot", each: 100, lines: names.map((_, i) => `${(i % 200) * 20 - 2000} ${Math.floor(i / 200) * 20} 10 0 0 10 -10 0 0 -10`).join("|"), places: names.map((name, i) => ({ name, shapes: [[[i]]] })), regions: Object.fromEntries(names.map(name => [`In ${name}`, [name]])) };
  const { places } = atlasOf(given), timed = (act: () => unknown) => { const from = performance.now(); act(); return performance.now() - from; }, plainly = timed(() => splitApart({ title: "Map", places: given }, places));
  assert.ok(timed(() => splitApart({ title: "Map", places: given, regions: true }, places)) < 500 + 10 * plainly);
  // The last place, over and over, would take a look through all the others each time.
  assert.ok(timed(() => assert.match(whyNotRegions({ All: [...names, ...Array(100_000).fill(names.at(-1))] }, given)!, /more than once/)) < 1000);
  const odd = JSON.parse('{"__proto__":["P0"],"constructor":["P1"],"<b>":["P2"]}'), split = splitApart({ title: "Map", places: given, regions: odd }, places);
  assert.deepEqual(places.slice(0, 4).map(split.regionFor), [", __proto__", ", constructor", ", <b>", ""]);
});

test("data for most of the land shows all of it, and data for a few places stays close to them", () => {
  const wide = ({ box }: ReturnType<typeof splitApart>) => box.right - box.left;
  const whole = wide(splitApart(view, near)), edges = ["Maine", "Florida", "Washington", "California"].map(find);
  assert.ok(wide(splitApart(view, near.filter(p => !edges.includes(p)))) === whole, "the states at the edges have no data, and still show");
  assert.ok(wide(splitApart(view, [find("Ohio")!, find("Indiana")!])) < whole / 3);
});

test("regions pulled apart keep their shapes, and none covers another", () => {
  const together = splitApart(view, near), split = splitApart({ ...view, regions: true }, near);
  const drawn = near.map(p => ({ region: split.regionFor(p), rings: p.rings.map(ring => ring.map(point => split.atFor(p)(point).slice(0, 2) as [number, number])) }));
  assert.deepEqual([...new Set(drawn.map(d => d.region))].sort(), [", Midwest", ", Northeast", ", South", ", West"]);
  for (const { region, rings } of drawn) for (const other of drawn) if (other.region !== region) assert.ok(!other.rings.flat().some(point => isInside(rings[0]!, ...point)), `${other.region} is over ${region}`);
  // Every point of a region moves the same way, so its shape and size stay.
  const move = (name: string) => { const p = find(name)!; return p.rings.flat().map(point => { const a = together.atFor(p)(point), b = split.atFor(p)(point); return [b[0] - a[0], b[1] - a[1]].map(n => n.toFixed(9)).join(); }); };
  assert.equal(new Set([...move("Maine"), ...move("Pennsylvania")]).size, 1); assert.notEqual(move("Maine")[0], move("Texas")[0]);
  // A view's own regions win, and the places in none of them are a part of their own.
  const own = splitApart({ ...view, regions: { Coast: ["CA", "Oregon", "53"] } }, near);
  assert.deepEqual(["Oregon", "Nevada"].map(n => own.regionFor(find(n)!)), [", Coast", ""]);
  assert.deepEqual(splitApart({ ...view, regions: false }, near).box, together.box);
});

test("the gap between regions stays small on a map of a few places, and only the regions it shows are named", () => {
  for (const codes of [["Delaware", "New Jersey"], ["Kansas", "Colorado"], ["Ohio", "Kentucky"]]) {
    const some = codes.map(name => find(name)!), split = splitApart({ ...view, regions: true }, some), one = splitApart(view, some), gone = some.map(p => { const [x, y] = split.atFor(p)(p.rings[0]![0]!), [u, v] = one.atFor(p)(p.rings[0]![0]!); return [x - u, y - v]; }), size = Math.max(one.box.right - one.box.left, one.box.bottom - one.box.top);
    const gap = Math.hypot(gone[0]![0]! - gone[1]![0]!, gone[0]![1]! - gone[1]![1]!);
    assert.ok(gap > size / 100 && gap <= size / 10 * 1.001, `${codes}: ${gap / size}`);
  }
  assert.deepEqual(splitApart({ ...view, regions: true }, [find("Kansas")!, find("Colorado")!]).regions, ["Midwest", "West"]);
  assert.deepEqual(splitApart({ ...view, regions: true }, [find("Georgia")!, find("Florida")!]).regions, [], "one region has no gap");
});

test("a label goes where it fits, and never outside its place", () => {
  assert.deepEqual(roomIn([[0, 0], [100, 0], [100, 100], [0, 100]], 20, 10), [50, 50]);
  assert.equal(roomIn([[0, 0], [100, 0], [100, 8], [0, 8]], 20, 10), undefined);
  const [, below] = roomIn([[0, 0], [100, 0], [100, 100], [0, 100]], 20, 10, [[[25, 25], [75, 25], [75, 75], [25, 75]]])!;
  assert.ok(below < 25 || below > 75, "not in a hole");
  // An L has nothing in the middle of its box.
  const [x, y] = roomIn([[0, 0], [30, 0], [30, 70], [100, 70], [100, 100], [0, 100]], 20, 10)!;
  assert.ok(x - 10 >= 0 && y + 5 <= 100 && (x + 10 <= 30 || y - 5 >= 70), `${x}, ${y}`);
});
