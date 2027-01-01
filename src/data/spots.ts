// Where the dots on a map are, from a latitude and a longitude in the data.
import { fail, list } from "./error.ts";
import { atlasOf, dot, onGlobe, plus, sized, waysFrom, type Place, type Places, type Point, type Vector } from "./places.ts";
import type { NumberSpec, Table } from "./table.ts";

/** The number columns with each row's latitude and longitude, in degrees. They need `across: "none"`. */
export type LocationColumns = {
  /** The number column with the latitude, such as 35.6. */
  latitude: string;
  /** The number column with the longitude. It's below zero in the Americas. */
  longitude: string;
};
/** Where each name is, and the place it's in. Names that aren't in any place, or have no location, aren't here. */
export type Spot = { at: Vector; home: Place };
export type Spots = Map<string, Spot>;

/** The places that have a dot. */
export const homesOf = (spots: Spots) => [...new Set([...spots.values()].map(spot => spot.home))];

/** The most dots on one map. */
export const MOST = 1000;
export function checkMany(title: string, many: number, most = MOST) {
  if (many > most) fail(`"${title}" would have ${many.toLocaleString("en")} ${most > MOST ? "locations" : "dots"}, and a map can have up to ${most.toLocaleString("en")}. Use a column with fewer names, such as cities in place of addresses.`);
}
/** Rows for one name can differ by this many degrees, which is about a kilometer. */
const SAME = 0.01;

/** How far apart two longitudes are, either way around. 179 and -181 are the same. */
const turn = (degrees: number) => Math.abs(degrees - 360 * Math.round(degrees / 360));
/** The same, for two points on the globe. */
export const sameSpot = (a: Vector, b: Vector) => a.every((n, axis) => Math.abs(n - b[axis]!) < SAME * Math.PI / 180 * 1.5);

/** Where every name with a location is, on the globe. */
export function pointsOf(title: string, table: Table, by: string, { latitude, longitude }: LocationColumns, most: number): Map<string, Vector> {
  const { coded, numbers, rows } = table, { codes, names } = coded[by]!, lats = numbers[latitude]!, lons = numbers[longitude]!, found: Point[] = [];
  checkMany(title, names.length, most);
  for (let i = 0; i < rows; i++) {
    const lat = lats[i]!, lon = lons[i]!, k = codes[i]!, was = found[k];
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    if (!was) {
      if (Math.abs(lat) > 90 || Math.abs(lon) > 360) fail(`"${title}" has "${names[k]}" at latitude ${lat} and longitude ${lon}, which isn't on a globe. Check that "${latitude}" and "${longitude}" are in degrees, and aren't the wrong way around.`);
      found[k] = [lon, lat];
    } else if (Math.abs(lat - was[1]) > SAME || turn(lon - was[0]) > SAME) fail(`"${title}" has "${names[k]}" in more than one place: ${was[1]}, ${was[0]} and ${lat}, ${lon}. Give each one its own name, or one location.`);
  }
  if (!found.length) fail(`"${title}" has no dots on its map, because no row has both a "${latitude}" and a "${longitude}".`);
  return new Map(names.flatMap((name, k) => found[k] ? [[name, onGlobe(found[k])]] : []));
}
/** Reads where every name is, and the place it's in. Filters can't move a dot, so it's read once. */
export function readSpots(title: string, table: Table, by: string, at: LocationColumns, places: Places): Spots {
  const { places: all } = atlasOf(places), spots: Spots = new Map(), { names } = table.coded[by]!, { latitude, longitude } = at;
  for (const [name, point] of pointsOf(title, table, by, at, MOST)) { const home = homeOf(point, all); if (home) spots.set(name, { at: point, home }); }
  if (!spots.size) fail(`"${title}" has no dots on its map. Check that "${latitude}" and "${longitude}" are the right way around, and that its places are the right ones. The data has ${list(names.slice(0, 3))}.`);
  return spots;
}
export function checkAt(title: string, at: unknown, { columns }: Pick<Table["spec"], "columns">): asserts at is LocationColumns {
  const { latitude, longitude } = (at ?? {}) as Partial<LocationColumns>;
  if (typeof latitude !== "string" || typeof longitude !== "string" || Object.keys(at as LocationColumns).length > 2) return fail(`"${title}" needs at: { latitude: "...", longitude: "..." }, the two number columns that say where each dot goes.`);
  for (const name of [latitude, longitude]) if (!Object.hasOwn(columns, name) || columns[name]!.type !== "number") fail(`"${title}" uses "${name}" to say where its dots go, and it isn't a number column.`);
  for (const name of [latitude, longitude]) if ((columns[name] as NumberSpec).across === "sum") fail(`"${name}" says where something is, so it can't be added up. Give it across: "none" and overTime: "all".`);
  if (latitude === longitude) fail(`"${title}" uses "${latitude}" for both the latitude and the longitude. Use two different columns.`);
}

/** A circle on the globe around the middle of a place, how far it reaches, as an angle, and its edges, as three numbers for each point. */
type Circle = { middle: Vector; reach: number; near: number; edges: Float64Array[] };
const circles = new WeakMap<Place, Circle>();
export function circleOf(place: Place): Circle {
  let made = circles.get(place);
  if (!made) {
    const points = place.rings.flat(), middle = sized(points.reduce(plus, [0, 0, 0])), reach = Math.acos(Math.max(-1, points.reduce((least, p) => Math.min(least, dot(p, middle)), 1)));
    // Comparing with `near` is much quicker than working out an angle for every dot and every place.
    circles.set(place, made = { middle, reach, near: Math.cos(Math.min(Math.PI, reach + Math.max(spareFor(reach), WIDE))), edges: place.rings.filter(ring => ring.length).map(ring => Float64Array.from(ring.flat())) });
  }
  return made;
}
/** How far outside a place still counts, for one this large. */
const spareFor = (reach: number) => Math.min(reach / 10, Math.PI / 180);
/** How far outside counts for a place that fits, such as a county in the right state. Borders from two files can be this far from each other. */
const WIDE = 0.2 * Math.PI / 180;
/** How many more points of edges can be looked at. Working out areas sets it, so detailed shapes with many locations are refused, and don't freeze the page. */
export const looks = { left: 0 };
/** The most points of edges to look at, which takes about two seconds. All four sets of places that come with Scrutable need about a twentieth of it. */
export const MOST_LOOKS = 3e8;
/** How far a point is from the edge of a place, and below zero inside it. Distances this short are the same on a globe and in its picture. */
function pastEdge(at: Vector, { edges }: Circle) {
  // From straight above it, the point is at 0, 0. This runs for every point of every place that's close, so it makes nothing new.
  const [[ex, ey, ez], [nx, ny, nz]] = waysFrom(at), [mx, my, mz] = at;
  let isIn = false, far = Infinity;
  for (const edge of edges) {
    looks.left -= edge.length / 3;
    let ax = 0, ay = 0, isFirst = true;
    for (let i = edge.length - 3, n = edge.length / 3; n >= 0; n--, i = (i + 3) % edge.length) {
      const x = edge[i]!, y = edge[i + 1]!, z = edge[i + 2]!, isNear = x * mx + y * my + z * mz >= 0;
      let bx = x * ex + y * ey + z * ez, by = -(x * nx + y * ny + z * nz);
      // What's past the edge of the globe stops at the edge.
      if (!isNear) { const size = Math.sqrt(bx * bx + by * by) || 1; bx /= size; by /= size; }
      if (isFirst) isFirst = false;
      else {
        const dx = bx - ax, dy = by - ay;
        if (ay > 0 !== by > 0 && 0 < ax + dx * -ay / dy) isIn = !isIn;
        // The line can be close when both of its ends are far.
        const share = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), cx = ax + dx * share, cy = ay + dy * share;
        if (isNear) far = Math.min(far, cx * cx + cy * cy);
      }
      ax = bx; ay = by;
    }
  }
  return isIn ? -Math.sqrt(far) : Math.sqrt(far);
}
export const isInPlace = (at: Vector, place: Place) => { const circle = circleOf(place); return dot(at, circle.middle) >= circle.near && pastEdge(at, circle) < 0; };
/** The circles of many places in one list, because asking for each one takes most of the time when there are thousands of both. */
const flat = new WeakMap<Place[], Float64Array>();
/** The place a point is in. Shapes are simpler than real coasts, so a harbor can be just outside, and it still counts. So can a town just over a border. With `fits`, a place that does comes before one that doesn't. */
export function homeOf(at: Vector, places: Place[], fits?: (place: Place) => boolean): Place | undefined {
  const near: { place: Place; past: number; spare: number }[] = [];
  let all = flat.get(places);
  if (!all) flat.set(places, all = Float64Array.from(places.flatMap(place => { const { middle, near } = circleOf(place); return [...middle, near]; })));
  const [x, y, z] = at;
  for (let i = 0, k = 0; i < places.length; i++, k += 4) {
    if (x * all[k]! + y * all[k + 1]! + z * all[k + 2]! < all[k + 3]!) continue;
    const place = places[i]!, circle = circleOf(place), past = pastEdge(at, circle), spare = spareFor(circle.reach);
    if (past < 0 && (!fits || fits(place))) return place;
    if (past <= (fits ? Math.max(spare, WIDE) : spare)) near.push({ place, past, spare });
  }
  near.sort((a, b) => a.past - b.past);
  return ((fits && near.find(n => fits(n.place))) ?? near.find(n => n.past <= n.spare))?.place;
}
