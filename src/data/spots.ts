// Where the dots on a map are, from a latitude and a longitude in the data.
import { fail, list } from "./error.ts";
import { atlasOf, dot, onGlobe, plus, sized, viewFrom, type Place, type Places, type Point, type Vector } from "./places.ts";
import type { NumberSpec, Table } from "./table.ts";

/** The number columns with each row's latitude and longitude, in degrees. They need `across: "none"`. */
export type LocationColumns = { latitude: string; longitude: string };
/** Where each name is, and the place it's in. Names that aren't in any place, or have no location, aren't here. */
export type Spot = { at: Vector; home: Place };
export type Spots = Map<string, Spot>;

/** The places that have a dot. */
export const homesOf = (spots: Spots) => [...new Set([...spots.values()].map(spot => spot.home))];

/** The most dots on one map. */
const MOST = 1000;
/** Rows for one name can differ by this many degrees, which is about a kilometer. */
const SAME = 0.01;

/** How far apart two longitudes are, either way around. 179 and -181 are the same. */
const turn = (degrees: number) => Math.abs(degrees - 360 * Math.round(degrees / 360));

/** Reads where every name is. Filters can't move a dot, so it's read once. */
export function readSpots(title: string, table: Table, by: string, { latitude, longitude }: LocationColumns, places: Places): Spots {
  const { coded, numbers, rows } = table, { codes, names } = coded[by]!, lats = numbers[latitude]!, lons = numbers[longitude]!, found: Point[] = [];
  if (names.length > MOST) fail(`"${title}" would have ${names.length.toLocaleString("en")} dots, and a map can have up to ${MOST.toLocaleString("en")}. Use a column with fewer names, such as cities in place of addresses.`);
  for (let i = 0; i < rows; i++) {
    const lat = lats[i]!, lon = lons[i]!, k = codes[i]!, was = found[k];
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    if (!was) {
      if (Math.abs(lat) > 90 || Math.abs(lon) > 360) fail(`"${title}" has "${names[k]}" at latitude ${lat} and longitude ${lon}, which isn't on a globe. Check that "${latitude}" and "${longitude}" are in degrees, and aren't the wrong way around.`);
      found[k] = [lon, lat];
    } else if (Math.abs(lat - was[1]) > SAME || turn(lon - was[0]) > SAME) fail(`"${title}" has "${names[k]}" in more than one place: ${was[1]}, ${was[0]} and ${lat}, ${lon}. Give each one its own name, or one location.`);
  }
  if (!found.length) fail(`"${title}" has no dots on its map, because no row has both a "${latitude}" and a "${longitude}".`);
  const { places: all } = atlasOf(places), spots: Spots = new Map();
  names.forEach((name, k) => {
    if (!found[k]) return;
    const at = onGlobe(found[k]), home = homeOf(at, all);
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

/** A circle on the globe around the middle of a place, and how far it reaches, as an angle. */
const circles = new WeakMap<Place, { middle: Vector; reach: number }>();
function circleOf(place: Place) {
  let made = circles.get(place);
  if (!made) {
    const points = place.rings.flat(), middle = sized(points.reduce(plus, [0, 0, 0]));
    circles.set(place, made = { middle, reach: Math.acos(Math.max(-1, points.reduce((least, p) => Math.min(least, dot(p, middle)), 1))) });
  }
  return made;
}
/** The place a point is in. Shapes are simpler than real coasts, so a harbor can be just outside, and it still counts. So can a town just over a border. */
function homeOf(at: Vector, places: Place[]): Place | undefined {
  const look = viewFrom(at), near: { place: Place; far: number }[] = [];
  for (const place of places) {
    const { middle, reach } = circleOf(place), spare = Math.min(reach / 10, Math.PI / 180);
    if (Math.acos(Math.min(1, dot(at, middle))) > reach + spare) continue;
    let isIn = false, far = Infinity;
    // From straight above it, the point is at 0, 0.
    for (const ring of place.rings) {
      if (!ring.length) continue; // One with a single point, which has no area.
      let [ax, ay] = look(ring.at(-1)!);
      for (const point of ring) {
        const [bx, by, isNear] = look(point), dx = bx - ax, dy = by - ay;
        if (ay > 0 !== by > 0 && 0 < ax + dx * -ay / dy) isIn = !isIn;
        // The line can be close when both of its ends are far. Distances this short are the same on a globe and in its picture.
        const share = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        if (isNear) far = Math.min(far, Math.hypot(ax + dx * share, ay + dy * share));
        ax = bx; ay = by;
      }
    }
    if (isIn) return place;
    if (far <= spare) near.push({ place, far });
  }
  return near.sort((a, b) => a.far - b.far)[0]?.place;
}
