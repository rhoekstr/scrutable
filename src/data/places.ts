// Where places are, and how they look from above a globe.
import { fail, list } from "./error.ts";

export type Point = [lon: number, lat: number];
/** The shapes of places, such as states. Make them with `placesFrom()` and not by hand, because how they're packed can change. Neighbors share the line between them, so there's never a gap. */
export type Places = {
  /** Who made them, for the Info panel. */
  source: string;
  /** What one of them is called, such as "state". */
  what: string;
  /** The names that get a small map of their own, when others are on the main one. A name in `groups` puts all of its places on one. */
  apart?: string[];
  /** Places that go together in a small map, such as the counties of Alaska, with the names or codes in each. */
  groups?: Record<string, string[]>;
  /** Parts of the whole, such as the South, with the names in each. A map can pull them apart. */
  regions?: Record<string, string[]>;
  /** How many steps of a line are in one degree. */
  each: number;
  /** Every line, with a "|" between them. Each is steps east and north, and the first ones start from zero. */
  lines: string;
  /** `shapes` has polygons, each with an outside and maybe holes, made of the places of lines. A line that's turned around is `~at`, as in TopoJSON. */
  places: { name: string;
      /** A short code, such as "NC". It's the label on a map, and data can use it in place of the name. */
      code?: string;
      /** Other ways to write it, such as "37". */
      also?: string[]; shapes: number[][][] }[];
};

const RADIANS = Math.PI / 180;
/** Longer steps than this, in degrees, get points between them, so a border along a parallel bends the way it does on a globe. */
const STEP = 1;
/** More points than this freeze a page, and many more crash it. The US states have about 9,500, and the counties about 111,000. A small file can ask for far more, because long steps get points between them. */
const MOST_POINTS = 1_000_000;
export type Vector = [x: number, y: number, z: number];
export const onGlobe = ([lon, lat]: Point): Vector => { const a = lon * RADIANS, b = lat * RADIANS, c = Math.cos(b); return [c * Math.cos(a), c * Math.sin(a), Math.sin(b)]; };
export const plus = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sized = ([x, y, z]: Vector): Vector => { const size = Math.hypot(x, y, z) || 1; return [x / size, y / size, z / size]; };

/** One place, ready to draw: each ring is points on the globe. */
export type Place = { name: string; code?: string; rings: Vector[][]; /** Which ring is the largest, where its label goes. */ main: number };
export type Atlas = { places: Place[]; /** The place for a name or a code, however its letters are written. */ find(name: string): Place | undefined };

const made = new WeakMap<Places, Atlas>();
const plain = (name: string) => name.trim().normalize().toLowerCase();
/** Reads the lines once for each set of places. */
export function atlasOf(places: Places): Atlas {
  const before = made.get(places);
  if (before) return before;
  let total = 0;
  const count = (more: number) => { if (!((total += more) <= MOST_POINTS)) fail(`The shapes have more than ${MOST_POINTS.toLocaleString("en")} points, or numbers that aren't places on a globe. Simplify them first.`); };
  const { each } = places, lines = places.lines.split("|").map(line => {
    const steps = line.split(" ").map(Number), points: Point[] = [];
    for (let i = 0, lon = 0, lat = 0; i < steps.length; i += 2) {
      const from = [lon, lat] as const;
      lon += steps[i]! / each; lat += steps[i + 1]! / each;
      const many = i ? Math.ceil(Math.max(Math.abs(lon - from[0]), Math.abs(lat - from[1])) / STEP) : 1;
      count(many);
      for (let n = 1; n <= many; n++) points.push([from[0] + (lon - from[0]) * n / many, from[1] + (lat - from[1]) * n / many]);
    }
    return points.map(onGlobe);
  });
  const all = places.places.map(({ name, code, shapes }): Place => {
    // Lines meet at a point, and each ring has it once.
    const rings = shapes.flat().map(ring => ring.flatMap(at => { const line = lines[at < 0 ? ~at : at]!; count(line.length); return (at < 0 ? line.toReversed() : line).slice(1); })), sizes = rings.map(areaOf);
    return { name, ...(code !== undefined && { code }), rings, main: sizes.indexOf(Math.max(...sizes)) };
  });
  // A name always wins over another place's code. A code that two places have finds neither, because either could be wrong.
  const names = new Map(all.map(place => [plain(place.name), place])), codes = new Map<string, Place | undefined>();
  all.forEach((place, i) => { const { code, also = [] } = places.places[i]!; for (const word of new Set([...code === undefined ? [] : [code], ...also].map(plain))) codes.set(word, codes.has(word) ? undefined : place); });
  const exact = new Map(all.map(place => [place.name, place])); // Names in a list can differ only in their capitals.
  const atlas = { places: all, find: (name: string) => exact.get(name) ?? names.get(plain(name)) ?? codes.get(plain(name)) };
  made.set(places, atlas);
  return atlas;
}
/** About how large a ring is. It's only for comparing them. */
const areaOf = (ring: Vector[]) => Math.hypot(...ring.map((p, i) => cross(p, ring[(i + 1) % ring.length]!)).reduce(plus, [0, 0, 0]));

/** Whether a point is inside a flat ring. */
export const isInside = (ring: [number, number][], x: number, y: number) => ring.reduce((isIn, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]!; return ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay) ? !isIn : isIn; }, false);

/** A camera straight above the middle of what it shows. `at` gives where a point is, with 1 for the radius of the globe, and whether it's on the side that shows. */
export type Camera = { at(point: Vector): [x: number, y: number, isNear: boolean]; box: Box };
export type Box = { left: number; right: number; top: number; bottom: number };
/** The smallest box around some points. */
export const boxOf = (points: [number, number, ...unknown[]][]): Box => points.reduce((b, [x, y]) => ({ left: Math.min(b.left, x), right: Math.max(b.right, x), top: Math.min(b.top, y), bottom: Math.max(b.bottom, y) }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
/** The box around all of these. */
export const around = (boxes: Box[]) => boxes.length ? boxOf(boxes.flatMap(b => [[b.left, b.top], [b.right, b.bottom]] as [number, number][])) : undefined;
export const middleOf = (box: Box) => [(box.left + box.right) / 2, (box.top + box.bottom) / 2] as const;

/** Turns the globe until the places are in the middle. */
export function cameraFor(places: Place[]): Camera {
  const points = places.flatMap(p => p.rings.flat());
  // The middle of a box around them, moved until it stays. An average of the points would lean toward the side with the most detailed coast.
  let middle = sized(points.reduce(plus, [0, 0, 0]));
  for (let moves = 0; ; moves++) {
    const at = viewFrom(middle), box: Box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    // Boundary files have a hundred thousand points or more, and making a list or a box for each one would take most of the time.
    for (const point of points) { const [x, y] = at(point); box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y); }
    const [x, y] = middleOf(box);
    if (moves === 8 || Math.hypot(x, y) < 1e-6) return { at, box };
    middle = pointAt(middle, x, y);
  }
}
/** Which way east and north are, from a point. At a pole, any way would do. */
export function waysFrom(middle: Vector): [east: Vector, north: Vector] {
  const east = Math.hypot(middle[0], middle[1]) < 1e-9 ? [0, 1, 0] as Vector : sized([-middle[1], middle[0], 0]);
  return [east, cross(middle, east)];
}
/** What the globe looks like from straight above a point, which is at 0, 0. */
function viewFrom(middle: Vector) {
  const [east, north] = waysFrom(middle);
  return (point: Vector): [number, number, boolean] => {
    const x = dot(point, east), y = -dot(point, north), isNear = dot(point, middle) >= 0;
    if (isNear) return [x, y, true];
    // What's past the edge of the globe stops at the edge.
    const far = Math.hypot(x, y) || 1;
    return [x / far, y / far, false];
  };
}
/** The point on the globe that's at x and y in a picture taken from above `middle`. */
function pointAt(middle: Vector, x: number, y: number): Vector {
  const [east, north] = waysFrom(middle), size = Math.min(1, Math.hypot(x, y)), depth = Math.sqrt(Math.max(0, 1 - size ** 2));
  return sized([0, 1, 2].map(i => middle[i]! * depth + east[i]! * x - north[i]! * y) as Vector);
}
/** Whether places are farther apart than one side of the globe, which is the most a view from above can show. */
export const isTooWide = (places: Place[], { at } = cameraFor(places)) => places.some(p => p.rings[p.main]!.some(point => !at(point)[2]));

const areWords = (all: unknown): all is string[] => Array.isArray(all) && all.every(word => typeof word === "string");
/** Names, with a list of places in each. There has to be one, and none can be blank, because Info and a screen reader say them. */
export const isRegions = (given: unknown): given is Record<string, string[]> => !!given && typeof given === "object" && !Array.isArray(given) && Object.keys(given).length > 0 && Object.entries(given).every(([region, all]) => region.trim() !== "" && areWords(all) && all.length > 0);
/** The regions a view asks for, which are the ones that come with its places when it only says `true`. */
export const regionsOf = (places: Places, regions: boolean | Record<string, string[]> | undefined) => (regions === true ? places.regions : regions) || {};
/** The places that a name in `apart` stands for: one, or a whole group. */
export function insetFor(places: Places, name: string): Place[] {
  const { find } = atlasOf(places), one = find(name);
  // "Hawaii" is the code of a county too, and the group is what's meant.
  return Object.hasOwn(places.groups ?? {}, name) ? places.groups![name]!.flatMap(own => find(own) ?? []) : one ? [one] : [];
}
/** What's wrong with regions, for the end of a message. */
export function whyNotRegions(regions: Record<string, string[]>, places: Places) {
  const { find } = atlasOf(places), all = Object.values(regions).flat(), lost: string[] = [], twice: string[] = [], seen = new Set<Place>();
  for (const name of all) { const home = find(name); if (!home) lost.push(name); else if (seen.has(home)) twice.push(name); else seen.add(home); }
  return lost.length ? `places that aren't on its map: ${list(lost)}. Check how they're written.` : twice.length ? `${list(twice)} more than once. A place can be in only one region.` : undefined;
}

/** Whether every part is there and is what it should be, because an app can build places by hand or load them from a file. */
export function isPlaces(given: unknown): given is Places {
  const { source, what, apart = [], groups, regions, each, lines, places } = (given ?? {}) as Partial<Places>;
  if (typeof source !== "string" || typeof what !== "string" || !areWords(apart) || [groups, regions].some(all => all !== undefined && !isRegions(all)) || !(each! > 0) || typeof lines !== "string" || !Array.isArray(places)) return false;
  const many = lines.split("|").length;
  return places.every(place => areWords([place?.name, place?.code ?? "", ...[place?.also ?? []].flat()]) && Array.isArray(place.shapes) && place.shapes.flat().length > 0
    && place.shapes.every(polygon => Array.isArray(polygon) && polygon.every(Array.isArray)) && place.shapes.flat(2).every(at => Number.isInteger(at) && (at < 0 ? ~at : at) < many));
}

type Feature = { properties?: Record<string, unknown> | null; geometry?: { type: string; coordinates?: unknown } | null };
/** Steps in a degree, for an app's own shapes. One is about 10 cm, so even a city block keeps its corners. */
const FINE = 1e6;
/** Makes places from GeoJSON, such as an app's own districts. `name` is the property with each one's name, `code` is one with a short code for its label, and `also` are properties with other ways to write it. `source` says who made the shapes, for the Info panel. `what` is what one of them is called, such as "district". `apart` has the names that get a small map of their own, and `groups` has the places that share one under a name in `apart`. `regions` has the names in each region, for maps that pull them apart. */
export function placesFrom({ data, name, code, also = [], source, what, apart, groups, regions }: { data: unknown; name: string; code?: string; also?: string[]; source: string; what: string; apart?: string[]; groups?: Record<string, string[]>; regions?: Record<string, string[]> }): Places {
  const features = (data as { features?: Feature[] } | null)?.features;
  if (!Array.isArray(features)) return fail("placesFrom() needs GeoJSON with a list of features, which is a FeatureCollection. For TopoJSON, change it with topojson-client first.");
  if (typeof source !== "string" || !source.trim() || typeof what !== "string" || !what.trim()) fail(`placesFrom() needs a source, which says who made the shapes, and what one of them is called, such as what: "district".`);
  if (typeof name !== "string" || !name) fail(`placesFrom() needs a name, which is the property with each shape's name, such as name: "DISTRICT".`);
  if (code !== undefined && (typeof code !== "string" || !code)) fail(`placesFrom() has a code that isn't the name of a property. Use code: "...", or leave it out.`);
  for (const [key, words] of Object.entries({ also, apart })) if (words !== undefined && !areWords(words)) fail(`placesFrom() has ${key === "also" ? "an also that isn't a list of properties" : "an apart that isn't a list of names"}. Use ${key}: ["...", "..."].`);
  for (const [key, all] of Object.entries({ groups, regions })) if (all !== undefined && !isRegions(all)) fail(`placesFrom() has ${key} that aren't names with a list of places in each. Use ${key}: { North: ["...", "..."], South: ["...", "..."] }.`);
  const each = FINE, lines: string[] = [], unnamed: number[] = [], add = (ring: Point[]) => {
    const [first, last] = [ring[0]!, ring.at(-1)!], isClosed = first[0] === last[0] && first[1] === last[1], around = 360 * each;
    let x = 0, y = 0, turn = 0;
    lines.push((isClosed ? ring : [...ring, first]).flatMap(([lon, lat], i) => {
      const far = Math.round(lon * each) + turn - x;
      // A step of more than half the way around is a short one across the 180° line.
      if (i && Math.abs(far) > around / 2 && Math.abs(far) < around) turn -= Math.sign(far) * around;
      const toX = Math.round(lon * each) + turn, toY = Math.round(lat * each), step = [toX - x, toY - y];
      x = toX; y = toY;
      return step;
    }).join(" "));
    return [lines.length - 1];
  };
  const places = features.flatMap((feature, at) => {
    const { geometry, properties } = feature ?? {}, own = properties?.[name], polygons = geometry?.type === "Polygon" ? [geometry.coordinates] : geometry?.type === "MultiPolygon" ? geometry.coordinates : undefined;
    if (!polygons) return []; // Points and lines have no area to fill.
    if (typeof own !== "string" && typeof own !== "number") { unnamed.push(at + 1); return []; }
    const rings = (polygons as Point[][][]).filter(polygon => polygon?.[0]?.length).map(polygon => polygon.filter(ring => ring?.length));
    if (!rings.length) return []; // An empty shape has nothing to fill either.
    if (rings.flat(2).some(p => !Array.isArray(p) || p.length < 2 || !p.slice(0, 2).every(Number.isFinite) || Math.abs(p[0]) > 360 || Math.abs(p[1]) > 90)) fail(`The shape of "${own}" has numbers that aren't a longitude and a latitude. GeoJSON always uses degrees, so change it from another projection first.`);
    const wordsIn = (keys: string[]) => keys.map(key => properties![key]).filter(v => v !== undefined && v !== null).map(String), [short] = code === undefined ? [] : wordsIn([code]);
    return [{ name: String(own), ...(short && { code: short }), also: wordsIn(also), shapes: rings.map(polygon => polygon.map(add)) }];
  });
  if (unnamed.length) fail(`Some shapes have no "${name}": number ${list(unnamed.map(String))} in the list. Choose the property that has their names.`);
  if (!places.length) fail("There are no polygons in that GeoJSON, so there's nothing to fill.");
  const seen = new Set<string>(), twice = new Set(places.map(p => p.name).filter(own => seen.size === seen.add(plain(own)).size));
  if (twice.size) fail(`More than one shape is called ${list(twice)}. Join the parts of one place into a MultiPolygon, or choose a property that's different for each.`);
  const made: Places = { source, what, each, lines: lines.join("|"), places, ...(apart && { apart }), ...(groups && { groups }), ...(regions && { regions }) }, wrong = regions && whyNotRegions(regions, made), { find } = atlasOf(made), strange = Object.values(groups ?? {}).flat().filter(own => !find(own)), lost = apart?.filter(own => !insetFor(made, own).length) ?? [];
  if (strange.length) fail(`placesFrom() has groups with places that aren't in its shapes: ${list(strange)}. Check how they're written.`);
  if (lost.length) fail(`placesFrom() puts places apart that aren't in its shapes: ${list(lost)}. Check how they're written.`);
  if (wrong) fail(`placesFrom() has regions with ${wrong}`);
  return made;
}
