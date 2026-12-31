// Where the dots on a map are, from a latitude and a longitude in the data.
import { fail, list } from "./error.ts";
import { atlasOf, dot, onGlobe, sized, viewFrom, type Place, type Places, type Vector } from "./places.ts";
import type { NumberSpec, Table } from "./table.ts";

/** The number columns with each row's latitude and longitude, in degrees. They need `across: "none"`. */
export type LocationColumns = { latitude: string; longitude: string };
/** Where each name is, and the place it's in. Names that aren't in any place, or have no location, aren't here. */
export type Spots = Map<string, { at: Vector; home: Place }>;

/** The places that have a dot. */
export const homesOf = (spots: Spots) => [...new Set([...spots.values()].map(spot => spot.home))];

/** The most dots on one map. */
const MOST = 1000;
/** Rows for one name can differ by this many degrees, which is about a kilometer. */
const SAME = 0.01;

/** How far apart two longitudes are, either way around. 179 and -181 are the same. */
const turn = (degrees: number) => Math.abs(degrees - 360 * Math.round(degrees / 360));

/** Reads where every name is. Filters can't move a dot, so it's read once. */
export function readSpots(title: string, { coded, numbers, rows }: Table, by: string, { latitude, longitude }: LocationColumns, places: Places): Spots {
  const { codes, names } = coded[by]!, lats = numbers[latitude]!, lons = numbers[longitude]!, found = new Float64Array(names.length * 2).fill(NaN);
  if (names.length > MOST) fail(`"${title}" would have ${names.length.toLocaleString("en")} dots, and a map can have up to ${MOST.toLocaleString("en")}. Use a column with fewer names, such as cities in place of addresses.`);
  for (let i = 0; i < rows; i++) {
    const lat = lats[i]!, lon = lons[i]!, k = codes[i]! * 2;
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    if (Number.isNaN(found[k]!)) {
      if (Math.abs(lat) > 90 || Math.abs(lon) > 360) fail(`"${title}" has "${names[codes[i]!]}" at latitude ${lat} and longitude ${lon}, which isn't on a globe. Check that "${latitude}" and "${longitude}" are in degrees, and aren't the wrong way around.`);
      found[k] = lat; found[k + 1] = lon;
    } else if (Math.abs(lat - found[k]!) > SAME || turn(lon - found[k + 1]!) > SAME) fail(`"${title}" has "${names[codes[i]!]}" in more than one place: ${found[k]}, ${found[k + 1]} and ${lat}, ${lon}. Give each one its own name, or one location.`);
  }
  if (found.every(Number.isNaN)) fail(`"${title}" has no dots on its map, because no row has both a "${latitude}" and a "${longitude}".`);
  const { places: all } = atlasOf(places), spots: Spots = new Map();
  names.forEach((name, i) => {
    if (Number.isNaN(found[i * 2]!)) return;
    const at = onGlobe([found[i * 2 + 1]!, found[i * 2]!]), home = homeOf(at, all);
    if (home) spots.set(name, { at, home });
  });
  if (!spots.size) fail(`"${title}" has no dots on its map. Check that "${latitude}" and "${longitude}" are the right way around, and that its places are the right ones. The data has ${list(names.slice(0, 3))}.`);
  return spots;
}
export function checkAt(title: string, at: unknown, { columns }: Table["spec"]): asserts at is LocationColumns {
  const { latitude, longitude } = (at ?? {}) as Partial<LocationColumns>;
  if (typeof latitude !== "string" || typeof longitude !== "string" || Object.keys(at as LocationColumns).length > 2) return fail(`"${title}" needs at: { latitude: "...", longitude: "..." }, the two number columns that say where each dot goes.`);
  for (const name of [latitude, longitude]) if (!Object.hasOwn(columns, name) || columns[name]!.type !== "number") fail(`"${title}" uses "${name}" to say where its dots go, and it isn't a number column.`);
  for (const name of [latitude, longitude]) if ((columns[name] as NumberSpec).across === "sum") fail(`"${name}" says where something is, so it can't be added up. Give it across: "none" and overTime: "all".`);
  if (latitude === longitude) fail(`"${title}" uses "${latitude}" for both the latitude and the longitude. Use two different columns.`);
}

/** The smallest circle on the globe around the middle of a place, as the cosine of how far it reaches. */
const circles = new WeakMap<Place, { middle: Vector; reach: number }>();
function circleOf(place: Place) {
  let made = circles.get(place);
  if (!made) {
    const points = place.rings.flat(), middle = sized(points.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]));
    circles.set(place, made = { middle, reach: points.reduce((least, p) => Math.min(least, dot(p, middle)), 1) });
  }
  return made;
}
/** The place a point is in. Shapes are simpler than real coasts, so a harbor can be just outside, and it still counts. So can a town just over a border. */
function homeOf(at: Vector, places: Place[]): Place | undefined {
  const look = viewFrom(at), near: { place: Place; far: number }[] = [];
  for (const place of places) {
    const { middle, reach } = circleOf(place), size = Math.acos(Math.max(-1, reach)), spare = Math.min(size / 10, Math.PI / 180);
    if (Math.acos(Math.min(1, dot(at, middle))) > size + spare) continue;
    let isIn = false, best = -1;
    // From straight above it, the point is at 0, 0.
    for (const ring of place.rings) {
      if (!ring.length) continue; // One with a single point, which has no area.
      let [ax, ay] = look(ring.at(-1)!);
      for (const point of ring) {
        const [bx, by] = look(point);
        if (ay > 0 !== by > 0 && 0 < ax + (bx - ax) * -ay / (by - ay)) isIn = !isIn;
        ax = bx; ay = by; best = Math.max(best, dot(at, point));
      }
    }
    if (isIn) return place;
    const far = Math.acos(Math.min(1, best));
    if (far <= spare) near.push({ place, far });
  }
  return near.sort((a, b) => a.far - b.far)[0]?.place;
}
