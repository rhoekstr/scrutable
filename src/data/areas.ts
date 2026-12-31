// Which state, county or other area each location is in. The data only has locations, or the names of small places, and the shapes say the rest.
import { fail } from "./error.ts";
import { atlasOf, dot, sized, type Place, type Places, type Vector } from "./places.ts";
import { circleOf, homeOf, isInPlace, looks, MOST_LOOKS, pointsOf, type LocationColumns } from "./spots.ts";
import { inOrder, type CodedColumn, type Table } from "./table.ts";

/** The locations in one set of shapes. */
export type Layer = {
  places: Places;
  /** The column with each row's area: the data's own, when it has the same areas, or a new one. A new one's name starts with a null, which no column of an app's can. */
  column: string; coded: CodedColumn;
  /** Where each name in the data is, for the ones that are in an area. */
  homes: Map<string, Place>;
};
/** Every location, and the area it's in on each layer, from the largest to the smallest. Without a latitude and longitude there are no points, and the last layer has the places that the data names. */
export type Areas = { points: Map<string, Vector>; layers: Layer[] };

type Node = { layer?: Layer; next: Map<Places, Node> };
/** What has been worked out for each table. New data is a new table, and a view with other layers only adds what's missing. */
const known = new WeakMap<Table, { many: number; all: Map<string, { points: Map<string, Vector>; first: Node }> }>();
/** More names than this take too long to look up. */
const MOST = 20_000;

/** What a layer calls the rows that aren't in any of its areas. */
export const noneOf = ({ what }: Places) => `Not in any ${what}`;

export function areasFor(title: string, table: Table, by: string, at: LocationColumns | undefined, all: Places[]): Areas {
  const cache = known.get(table) ?? { many: 0, all: new Map() }, key = JSON.stringify([by, at?.latitude, at?.longitude]);
  known.set(table, cache);
  let found = cache.all.get(key);
  if (!found) cache.all.set(key, found = { points: at ? pointsOf(title, table, by, at, MOST) : new Map(), first: { next: new Map() } });
  const { points } = found, layers: Layer[] = [], own = at ? undefined : all.at(-1)!;
  let node = found.first;
  looks.left = MOST_LOOKS;
  const goTo = (places: Places) => { let next = node.next.get(places); if (!next) node.next.set(places, next = { next: new Map() }); return node = next; };
  // Which areas the data's own places are in depends on their shapes, so what's under them is kept for those.
  const last = own && (goTo(own).layer ??= { places: own, column: by, coded: table.coded[by]!, homes: new Map(table.coded[by]!.names.flatMap(name => { const place = atlasOf(own).find(name); return place ? [[name, place]] : []; })) });
  for (const places of own ? all.slice(0, -1) : all) layers.push(goTo(places).layer ??= makeLayer(title, table, by, last?.homes ?? points, places, [...layers], `\0area${cache.many++} ${places.what}`));
  if (last) layers.push(last);
  const empty = layers.find(l => !l.homes.size);
  if (empty) fail(`"${title}" has no locations in any ${empty.places.what}. ${at ? `Check that "${at.latitude}" and "${at.longitude}" are the right way around, and that its layers have the right places.` : "Check that its layers have the right places."}`);
  return { points, layers };
}

/** The place that each name is in. One in the larger place that `above` has for it comes first. */
export function homesFor(title: string, from: Map<string, Vector | Place>, places: Places, above: Pick<Layer, "homes" | "places"> | undefined) {
  const { places: all } = atlasOf(places), homes = new Map<string, Place>();
  for (const [name, at] of from) {
    const larger = above?.homes.get(name), home = Array.isArray(at) ? homeOf(at, all, larger && (place => isPartOf(place, larger, above!.places))) : largerOf(at, places);
    if (home) homes.set(name, home);
    if (looks.left < 0) fail(`"${title}" would take too long to load, because the shapes of each ${places.what} have too many points for this many places. Simplify the shapes, or use fewer of them.`);
  }
  return homes;
}
function makeLayer(title: string, { spec, coded }: Table, by: string, from: Map<string, Vector | Place>, places: Places, over: Layer[], column: string): Layer {
  const { codes, names } = coded[by]!, homes = homesFor(title, from, places, over.at(-1));
  const none = noneOf(places), { place, codes: made, names: sorted } = inOrder(names.map(name => homes.get(name)?.name ?? none), codes);
  // The data can have the same column already, such as each county's state. Then choosing a state here and in another chart is one filter.
  const same = Object.keys(spec.columns).find(name => {
    if (spec.columns[name]!.type !== "category" || name === by || over.some(l => l.column === name)) return false;
    const { codes, names } = coded[name]!, to = names.map(n => place.get(n));
    return made.every((area, row) => to[codes[row]!] === area);
  });
  return { places, homes, ...same !== undefined ? { column: same, coded: coded[same]! } : { column, coded: { codes: made, names: sorted } } };
}

/** How many points along an edge to try, how far in from it they are, next to the way to the middle, and how many have to be inside. Two files never have quite the same border, so the edge itself can be on either side. */
const TRIES = 24, INSIDE = 0.25, SHARE = 0.2;
/** How much of a place has to be in a larger one before it belongs there and nowhere else. */
const MAIN = 0.5;
const parts = new WeakMap<Place, Map<Place, boolean>>();
/** The larger place that a name says it's in, such as "Wake County, North Carolina". Two files can draw one river differently, or leave out an island, so the name comes before the shape. */
function saidIn({ name }: Place, larger: Places) { const from = name.lastIndexOf(", "); return from < 0 ? undefined : atlasOf(larger).find(name.slice(from + 2)); }
/** The larger place that most of a place is in. */
function largerOf(place: Place, larger: Places) {
  let best = saidIn(place, larger), most = MAIN;
  if (best) return best;
  // The one under its middle is nearly always the one, so that's first.
  const { places: all } = atlasOf(larger), first = homeOf(circleOf(place).middle, all);
  for (const other of first ? [first, ...all.filter(p => p !== first)] : all) { looks.left -= 10; const share = shareIn(place, other); if (share > most) { most = share; best = other; } if (share === 1) break; }
  return best;
}
/** Whether some of a place is in a larger one, such as a county in a state. A metro area can be in several. */
export function isPartOf(place: Place, larger: Place, all: Places): boolean {
  const said = saidIn(place, all);
  if (said) return said === larger;
  let of = parts.get(place);
  if (!of) parts.set(place, of = new Map());
  let is = of.get(larger);
  if (is === undefined) of.set(larger, is = isInPlace(circleOf(place).middle, larger) || shareIn(place, larger) >= SHARE);
  return is;
}
/** How much of a place is in a larger one, from 0 to 1. */
function shareIn(place: Place, larger: Place) {
  const { middle } = circleOf(place), { middle: far, reach } = circleOf(larger), ring = place.rings[place.main]!, step = Math.max(1, Math.floor(ring.length / TRIES));
  if (Math.acos(Math.min(1, dot(middle, far))) > reach + circleOf(place).reach) return 0;
  const tried = ring.filter((_, i) => i % step === 0);
  return tried.filter(point => isInPlace(sized(point.map((n, axis) => n + (middle[axis]! - n) * INSIDE) as Vector), larger)).length / tried.length;
}
/** The names of the areas on a layer that are in some larger ones, whether or not they have any data. */
export function areasIn({ layers }: Areas, at: number, larger: ReadonlySet<string>): Set<string> {
  const { places, homes } = layers[at]!, above = layers[at - 1]!, { find } = atlasOf(above.places), all = [...larger].flatMap(name => find(name) ?? []);
  // A location can be in a town just over a border, so the areas with one always count.
  const own = new Set([...homes].flatMap(([name, home]) => larger.has(above.homes.get(name)?.name ?? "") ? [home.name] : []));
  for (const place of atlasOf(places).places) if (!own.has(place.name) && all.some(a => isPartOf(place, a, above.places))) own.add(place.name);
  return own;
}
