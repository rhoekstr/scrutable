// Which state, county or other area each location is in. The data only has locations, and the shapes say the rest.
import { fail } from "./error.ts";
import { atlasOf, dot, sized, type Place, type Places, type Vector } from "./places.ts";
import { circleOf, homeOf, isInPlace, pointsOf, type LocationColumns } from "./spots.ts";
import { codesFor, type CodedColumn, type Table } from "./table.ts";

/** The locations in one set of shapes. */
export type Level = {
  places: Places;
  /** The column with each row's area. Its name starts with a null, which no column of an app's can. */
  column: string; coded: CodedColumn;
  /** Where each name in the data is, for the ones that are in an area. */
  homes: Map<string, Place>;
};
/** Every location, and the area it's in at each level, from the largest to the smallest. */
export type Areas = { points: Map<string, Vector>; levels: Level[] };

type Node = { level?: Level; next: Map<Places, Node> };
/** What has been worked out for each table. New data is a new table, and a view with other levels only adds what's missing. */
const known = new WeakMap<Table, { many: number; all: Map<string, { points: Map<string, Vector>; first: Node }> }>();
/** More names than this take too long to look up. */
const MOST = 20_000;

/** What a level calls the rows that aren't in any of its areas. */
export const noneOf = ({ what }: Places) => `Not in any ${what}`;

export function areasFor(title: string, table: Table, by: string, at: LocationColumns, all: Places[]): Areas {
  const cache = known.get(table) ?? { many: 0, all: new Map() }, key = JSON.stringify([by, at.latitude, at.longitude]);
  known.set(table, cache);
  let found = cache.all.get(key);
  if (!found) cache.all.set(key, found = { points: pointsOf(title, table, by, at, MOST), first: { next: new Map() } });
  const { points } = found, levels: Level[] = [];
  let node = found.first;
  for (const places of all) {
    let next = node.next.get(places);
    if (!next) node.next.set(places, next = { next: new Map() });
    levels.push(next.level ??= makeLevel(table, by, points, places, levels.at(-1), `\0area${cache.many++} ${places.what}`));
    node = next;
  }
  const empty = levels.find(l => !l.homes.size);
  if (empty) fail(`"${title}" has no locations in any ${empty.places.what}. Check that "${at.latitude}" and "${at.longitude}" are the right way around, and that its levels have the right places.`);
  return { points, levels };
}

function makeLevel({ coded, rows }: Table, by: string, points: Map<string, Vector>, places: Places, above: Level | undefined, column: string): Level {
  const { places: all } = atlasOf(places), { codes, names } = coded[by]!, homes = new Map<string, Place>();
  for (const [name, at] of points) {
    const larger = above?.homes.get(name), home = homeOf(at, all, larger && (place => isPartOf(place, larger)));
    if (home) homes.set(name, home);
  }
  const none = noneOf(places), own = names.map(name => homes.get(name)?.name ?? none), sorted = [...new Set(own)].sort(), place = new Map(sorted.map((name, i) => [name, i])), move = own.map(name => place.get(name)!), made = codesFor(sorted.length, rows);
  for (let row = 0; row < rows; row++) made[row] = move[codes[row]!]!;
  return { places, column, coded: { codes: made, names: sorted }, homes };
}

/** How many points along an edge to try, how far in from it they are, next to the way to the middle, and how many have to be inside. Two files never have quite the same border, so the edge itself can be on either side. */
const TRIES = 24, INSIDE = 0.25, SHARE = 0.2;
const parts = new WeakMap<Place, Map<Place, boolean>>();
/** Whether some of a place is in a larger one, such as a county in a state. A metro area can be in several. */
export function isPartOf(place: Place, larger: Place): boolean {
  let of = parts.get(place);
  if (!of) parts.set(place, of = new Map());
  let is = of.get(larger);
  if (is === undefined) of.set(larger, is = findPart(place, larger));
  return is;
}
function findPart(place: Place, larger: Place) {
  const { middle } = circleOf(place), { middle: far, reach } = circleOf(larger), ring = place.rings[place.main]!, step = Math.max(1, Math.floor(ring.length / TRIES));
  if (Math.acos(Math.min(1, dot(middle, far))) > reach + circleOf(place).reach) return false;
  if (isInPlace(middle, larger)) return true;
  const tried = ring.filter((_, i) => i % step === 0);
  return tried.filter(point => isInPlace(sized(point.map((n, axis) => n + (middle[axis]! - n) * INSIDE) as Vector), larger)).length >= tried.length * SHARE;
}
/** The names of the areas at a level that are in some larger ones, whether or not they have any data. */
export function areasIn({ levels }: Areas, at: number, larger: ReadonlySet<string>): Set<string> {
  const { places, homes } = levels[at]!, above = levels[at - 1]!, { find } = atlasOf(above.places), all = [...larger].flatMap(name => find(name) ?? []);
  // A location can be in a town just over a border, so the areas with one always count.
  const own = new Set([...homes].flatMap(([name, home]) => larger.has(above.homes.get(name)?.name ?? "") ? [home.name] : []));
  for (const place of atlasOf(places).places) if (!own.has(place.name) && all.some(a => isPartOf(place, a))) own.add(place.name);
  return own;
}
