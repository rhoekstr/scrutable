// What goes from each place to each other one. The data has a column for where each row starts and one for where it ends, and a map needs both in one, so choosing a place keeps everything that starts or ends there.
import { homesFor, noneOf, type Areas, type Layer } from "./areas.ts";
import { fail } from "./error.ts";
import { atlasOf, type Place, type Places, type Vector } from "./places.ts";
import { looks, MOST_LOOKS, pointsOf, sameSpot, type LocationColumns } from "./spots.ts";
import { codesFor, type CodedColumn, type Table } from "./table.ts";

/** The columns with where each row starts and ends, and where those are, when places have to be worked out from locations. */
export type Ends = { by: string; to: string; at?: LocationColumns | undefined; toAt?: LocationColumns | undefined };
/** The same as `Areas`, with a pair of places in each column. `own` is for the names in the data, when those have locations. Without, the last layer has them. */
export type FlowAreas = Areas & { own?: Pick<Layer, "column" | "coded"> | undefined };

/** More pairs than this are too many to add up for every filter. */
const MOST_PAIRS = 50_000, MOST_NAMES = 20_000;
/** Every row's pair, before the places are joined into larger ones. */
type Base = { names: string[]; codes: ArrayLike<number>; pairs: [from: number, to: number][]; points: Map<string, Vector>; made: Map<Places, Map<string, Layer>>; own?: FlowAreas["own"] };
let many = 0;
/** What has been worked out for each table. Two maps of the same places then have the same column, so choosing a place filters both. */
const known = new WeakMap<Table, Map<string, Base>>();
/** A number for each set of places. Two can have the same word for one of them, such as districts from different years. */
const ids = new WeakMap<Places, number>(), idOf = (places: Places | undefined) => { if (!places) return 0; let id = ids.get(places); if (!id) ids.set(places, id = ++many); return id; };

function baseFor(title: string, table: Table, { by, to, at, toAt }: Ends): Base {
  const from = table.coded[by]!, end = table.coded[to]!, names = [...new Set([...from.names, ...end.names])], place = new Map(names.map((name, i) => [name, i])), wide = names.length;
  if (wide > MOST_NAMES) fail(`"${title}" would have ${wide.toLocaleString("en")} places, and a map can have up to ${MOST_NAMES.toLocaleString("en")}. Join the smallest ones in the data.`);
  const starts = from.names.map(name => place.get(name)!), ends = end.names.map(name => place.get(name)!), codes = new Uint32Array(table.rows), pairs: Base["pairs"] = [];
  // A list is much quicker than a lookup, and with thousands of names it would be too long.
  const isShort = wide * wide <= 4_000_000, list = isShort ? new Int32Array(wide * wide).fill(-1) : undefined, found = new Map<number, number>();
  for (let row = 0; row < codes.length; row++) {
    const a = starts[from.codes[row]!]!, b = ends[end.codes[row]!]!, key = a * wide + b;
    let code = list ? list[key]! : found.get(key) ?? -1;
    if (code < 0) { code = pairs.push([a, b]) - 1; if (list) list[key] = code; else found.set(key, code); }
    codes[row] = code;
  }
  const points = at ? pointsOf(title, table, by, at, MOST_NAMES) : new Map<string, Vector>();
  if (toAt) for (const [name, point] of pointsOf(title, table, to, toAt, MOST_NAMES)) {
    const was = points.get(name);
    if (was && !sameSpot(was, point)) fail(`"${title}" has "${name}" in one place where things start and in another where they end. Give each one its own name, or one location.`);
    points.set(name, was ?? point);
  }
  return { names, codes, pairs, points, made: new Map() };
}

/** A column with a pair of places in each row. `nameOf` is the larger place that each name in the data is in. */
function pairUp(title: string, { names, codes: rows, pairs }: Base, nameOf: (name: string) => string): CodedColumn {
  const ids = new Map<string, number>(), own = names.map(name => { const place = nameOf(name); let id = ids.get(place); if (id === undefined) ids.set(place, id = ids.size); return id; }), places = [...ids.keys()], found = new Map<number, number>(), members: string[][] = [];
  const to = pairs.map(([a, b]) => { const from = own[a]!, end = own[b]!, key = from * places.length + end, was = found.get(key); if (was !== undefined) return was; found.set(key, members.length); return members.push(from === end ? [places[from]!] : [places[from]!, places[end]!]) - 1; });
  if (members.length > MOST_PAIRS) fail(`"${title}" has ${members.length.toLocaleString("en")} pairs of places, and a map can have up to ${MOST_PAIRS.toLocaleString("en")}. Use larger places, or leave out the smallest flows.`);
  const codes = codesFor(members.length, rows.length);
  for (let row = 0; row < codes.length; row++) codes[row] = to[rows[row]!]!;
  return { codes, names: members.map(([a, b]) => `${a} → ${b ?? a}`), members, isFlow: true };
}

export function flowsFor(title: string, table: Table, ends: Ends, all: Places[]): FlowAreas {
  const { by, to, at, toAt } = ends, cache = known.get(table) ?? new Map<string, Base>(), key = JSON.stringify([by, to, at?.latitude, at?.longitude, toAt?.latitude, toAt?.longitude]);
  known.set(table, cache);
  let base = cache.get(key);
  if (!base) cache.set(key, base = baseFor(title, table, ends));
  const { made, names, points } = base, layers: Layer[] = [];
  looks.left = MOST_LOOKS;
  /** Each column is made once for the places it's from. What a layer has can depend on the ones over it. */
  const once = (places: Places, over: string, make: () => Layer) => { let own = made.get(places); if (!own) made.set(places, own = new Map()); let layer = own.get(over); if (!layer) own.set(over, layer = make()); return layer; };
  const layerOf = (places: Places, homes: Map<string, Place>, nameOf: (name: string) => string): Layer => {
    // Another map can have the same pairs already, such as one whose data names the states that this one works out. Then choosing a place in either is one filter.
    const coded = pairUp(title, base, nameOf), same = [...cache.values()].flatMap(b => [...b.made.values()].flatMap(l => [...l.values()])).find(({ coded: { names, codes } }) => names.length === coded.names.length && names.every((name, i) => name === coded.names[i]) && codes.every((code, row) => code === coded.codes[row]));
    return { places, homes, column: same?.column ?? `\0flow${many++} ${places.what}`, coded: same?.coded ?? coded };
  };
  // Without a latitude and longitude, the names in the data are the last layer's places.
  const last = at ? undefined : all.at(-1)!, named = last && new Map(names.flatMap(name => { const place = atlasOf(last).find(name); return place ? [[name, place], [place.name, place]] as const : []; }));
  for (const [i, places] of (last ? all.slice(0, -1) : all).entries()) layers.push(once(places, `${idOf(last)} ${layers.map(l => l.column).join()}`, () => {
    const homes = homesFor(title, named ?? points, places, layers[i - 1]);
    return layerOf(places, homes, name => homes.get(name)?.name ?? noneOf(places));
  }));
  // Two ways to write a place are one place, and a name that isn't on the map stays as it is.
  if (last) layers.push(once(last, "own", () => layerOf(last, named!, name => named!.get(name)?.name ?? name)));
  const empty = layers.find(l => !l.homes.size);
  if (empty) fail(`"${title}" has no places in any ${empty.places.what}. ${at ? `Check that "${at.latitude}" and "${at.longitude}" are the right way around.` : `Its places have names like ${atlasOf(empty.places).places.slice(0, 3).map(p => `"${p.name}"`).join(", ")}, and the data has ${names.slice(0, 3).map(n => `"${n}"`).join(", ")}.`}`);
  return { points, layers, own: at && (base.own ??= { column: `\0flow${many++} location`, coded: pairUp(title, base, name => name) }) };
}
