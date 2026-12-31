// A map of tiles: every place is a hexagon, a circle or a square of the same size, about where the place is.
import { fail } from "../data/error.ts";
import { atlasOf, boxOf, middleOf, type Box, type Place, type Places } from "../data/places.ts";
import { circleAt, px } from "./dial.ts";
import { linesOf, shorten } from "./dom.ts";
import { HEIGHT, splitApart, type Drawn, type Split } from "./globe.ts";
import type { AnyView } from "./view.ts";

export const TILES = ["hexagons", "circles", "squares"] as const;
export type Tiles = typeof TILES[number];
type Spot = [x: number, y: number];

/** How far down the next row of tiles is, next to how far across the next one is. Hexagons and circles sit between the ones above. */
const DOWN: Record<Tiles, number> = { hexagons: Math.sqrt(3) / 2, circles: Math.sqrt(3) / 2, squares: 1 };
const SIX: Spot[] = [[1, 0], [-1, 0], ...[0.5, -0.5].flatMap(x => [Math.sqrt(3) / 2, -Math.sqrt(3) / 2].map((y): Spot => [x, y]))];
/** The ways to the tiles that touch one. */
const WAYS: Record<Tiles, Spot[]> = { hexagons: SIX, circles: SIX, squares: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
/** The most spots there can be for each place, and how many times longer than wide the picture can be, or wider than long. Without these, small islands far apart would need so many spots that the page runs out of memory. */
const SPOTS = 8, LONGEST = 10;
/** How many times it starts again, to keep the best. Many places take longer, so they get fewer. */
const triesFor = (many: number) => Math.max(3, Math.min(16, Math.round(800 / many)));

/** Gives each place a spot of its own, so that all of them together move the least. There are at least as many spots as places. It's the Hungarian method, which always finds the best answer. */
export function assign(places: Spot[], spots: Spot[]) {
  const n = places.length, m = spots.length, cost = (i: number, j: number) => (places[i]![0] - spots[j]![0]) ** 2 + (places[i]![1] - spots[j]![1]) ** 2;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), owner = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    const least = new Float64Array(m + 1).fill(Infinity), used = new Uint8Array(m + 1);
    let at = 0;
    owner[0] = i;
    do {
      used[at] = 1;
      const who = owner[at]!;
      let by = Infinity, next = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const now = cost(who - 1, j - 1) - u[who]! - v[j]!;
        if (now < least[j]!) { least[j] = now; way[j] = at; }
        if (least[j]! < by) { by = least[j]!; next = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[owner[j]!]! += by; v[j]! -= by; } else least[j]! -= by;
      at = next;
    } while (owner[at] !== 0);
    do { const before = way[at]!; owner[at] = owner[before]!; at = before; } while (at);
  }
  const found: number[] = new Array(n);
  for (let j = 1; j <= m; j++) if (owner[j]) found[owner[j]! - 1] = j - 1;
  return found;
}

type Pull = { other: number; x: number; y: number };
/** The places beside each one, and which way they are. */
function neighborsOf(middles: Spot[], pairs: [number, number][]) {
  const near: Pull[][] = middles.map(() => []);
  for (const [a, b] of pairs) {
    const x = middles[b]![0] - middles[a]![0], y = middles[b]![1] - middles[a]![1], far = Math.hypot(x, y) || 1;
    near[a]!.push({ other: b, x: x / far, y: y / far }); near[b]!.push({ other: a, x: -x / far, y: -y / far });
  }
  return near;
}

/** Makes every place the same size: small ones push the others away, and neighbors pull together the way they are on the map. `at` is in tiles, and it's changed. */
function evenOut(at: Spot[], near: Pull[][]) {
  for (let step = 0; step < STEPS; step++) {
    const by = at.map((a, i): Spot => {
      let x = 0, y = 0;
      // A place with many neighbors would go past where they pull it, and farther each time.
      const together = Math.min(TOGETHER, 0.96 / near[i]!.length);
      for (const n of near[i]!) { x += (at[n.other]![0] - a[0] - n.x) * together; y += (at[n.other]![1] - a[1] - n.y) * together; }
      for (const b of at) { const dx = b[0] - a[0], dy = b[1] - a[1], near = dx * dx + dy * dy; if (near > 0 && near < 1) { const far = Math.hypot(dx, dy); x -= dx * (1 / far - 1) * AWAY; y -= dy * (1 / far - 1) * AWAY; } }
      return [x, y];
    });
    at.forEach((a, i) => { a[0] += by[i]![0]; a[1] += by[i]![1]; });
  }
}
/** How many small steps that takes, and how much of the way places go in each one. */
const STEPS = 60, TOGETHER = 0.12, AWAY = 0.4;

/** What makes a layout worse: each tile between two neighbors, a neighbor in the wrong direction, being far from home, and an empty tile with others around it, for each one past half. With many tiles, home can be a long way off, and a strong pull to it would tear them apart. */
const WORSE = { between: 1.5, turned: 2, away: (many: number) => many > 100 ? 0.25 : 0.4, gap: 1 };
/** An empty tile that's closed in looks like a missing place, so a layout without one wins over any with one. */
const CLOSED = 1000;
/** How often a move pushes a whole run of tiles along by one, how many moves there are for each place, and how much worse a move can be at first. */
const PUSHES = 0.6, MOVES = 120, LOOSE = 1.5;

/** The same numbers every time, so a map always looks the same. */
function chance(seed: number) {
  let state = seed;
  return () => { state = (state + 0x6D2B79F5) | 0; let n = Math.imul(state ^ state >>> 15, 1 | state); n = (n + Math.imul(n ^ n >>> 7, 61 | n)) ^ n; return ((n ^ n >>> 14) >>> 0) / 2 ** 32; };
}

/** Moves tiles around until the layout stops getting better. Worse moves are fine at first and rare at the end (simulated annealing), so it doesn't get stuck. */
function settle(homes: Spot[], near: Pull[][], spots: Spot[], ways: Spot[], seed: number) {
  // This runs hundreds of thousands of times, so the numbers are in flat arrays, which are several times as fast. The last spot is off the edge, and nothing can go there.
  const many = homes.length, away = WORSE.away(many), sides = ways.length, edge = spots.length, keyOf = (x: number, y: number) => `${Math.round(x * 20)},${Math.round(y * 20)}`, find = new Map(spots.map(([x, y], s) => [keyOf(x, y), s]));
  const beside = Int32Array.from([...spots.flatMap(([x, y]) => ways.map(([u, v]) => find.get(keyOf(x + u, y + v)) ?? edge)), ...ways.map(() => edge)]), xs = Float64Array.from(spots, s => s[0]), ys = Float64Array.from(spots, s => s[1]);
  const place = Int32Array.from(assign(homes, spots)), holder = new Int32Array(edge + 1).fill(-1), seen = new Int32Array(edge + 1);
  place.forEach((s, i) => { holder[s] = i; });
  const pull = (i: number) => {
    const x = xs[place[i]!]!, y = ys[place[i]!]!, home = homes[i]!;
    let sum = away * ((x - home[0]) ** 2 + (y - home[1]) ** 2);
    for (const n of near[i]!) { const s = place[n.other]!, u = xs[s]! - x, v = ys[s]! - y, far = Math.sqrt(u * u + v * v); sum += WORSE.between * (far - 1) + WORSE.turned * (1 - (u * n.x + v * n.y) / far); }
    return sum;
  };
  const gap = (s: number) => { if (s === edge || holder[s]! >= 0) return 0; let full = 0; for (let k = s * sides; k < (s + 1) * sides; k++) if (holder[beside[k]!]! >= 0) full++; return WORSE.gap * Math.max(0, full - sides / 2); };
  /** Gaps at two spots and beside them. Each one counts once. */
  let looks = 0;
  const gapsAt = (a: number, b: number) => { let sum = 0; looks++; for (const at of [a, b]) for (let k = -1; k < sides; k++) { const s = k < 0 ? at : beside[at * sides + k]!; if (seen[s] !== looks) { seen[s] = looks; sum += gap(s); } } return sum; };
  const random = chance(seed), pick = (n: number) => Math.floor(random() * n), moves = MOVES * many, run: number[] = [], held: number[] = [];
  const wrong = () => { let sum = held.at(-1)! < 0 ? gapsAt(run[0]!, run.at(-1)!) : 0; for (const j of held) if (j >= 0) sum += pull(j); return sum; };
  const put = (s: number, j: number) => { holder[s] = j; if (j >= 0) place[j] = s; };
  for (let move = 0; move < moves; move++) {
    const i = pick(many), from = place[i]!, way = pick(sides);
    run.length = held.length = 0; run.push(from);
    let to = beside[from * sides + way]!;
    if (random() < PUSHES) for (; holder[to]! >= 0; to = beside[to * sides + way]!) run.push(to);
    // To a tile beside this one, or beside a neighbor.
    else if (near[i]!.length && random() < 0.4) to = beside[place[near[i]![pick(near[i]!.length)]!.other]! * sides + way]!;
    if (to === edge || to === from) continue;
    run.push(to);
    for (const s of run) held.push(holder[s]!);
    const before = wrong();
    for (let k = 0; k < run.length; k++) put(run[k]!, held[(k || run.length) - 1]!);
    const worse = wrong() - before;
    if (worse > 0 && random() >= Math.exp(-worse / (LOOSE * (1 - move / moves) ** 2))) for (let k = 0; k < run.length; k++) put(run[k]!, held[k]!);
  }
  /** The empty tiles there's a way to from the edge, through other empty ones. */
  const opened = () => {
    const open = new Set(spots.flatMap((_, s) => holder[s]! < 0 && beside.subarray(s * sides, (s + 1) * sides).includes(edge) ? [s] : []));
    for (const s of open) for (let k = s * sides; k < (s + 1) * sides; k++) { const to = beside[k]!; if (to !== edge && holder[to]! < 0) open.add(to); }
    return open;
  };
  // Any that are still closed in get filled: the tiles on one side of it all move over by one, whichever way is the least wrong.
  let open = opened();
  for (let left = edge - many - open.size; left > 0; left--) {
    const hole = spots.findIndex((_, s) => holder[s]! < 0 && !open.has(s));
    if (hole < 0) break;
    let best = Infinity, way = -1;
    const pullIn = (way: number) => {
      run.length = held.length = 0; run.push(hole);
      let to = beside[hole * sides + way]!;
      for (; holder[to]! >= 0; to = beside[to * sides + way]!) run.push(to);
      for (const s of run) held.push(holder[s]!);
      const before = wrong(), isOut = open.has(to);
      for (let k = 0; k < run.length; k++) put(run[k]!, held[(k + 1) % run.length]!);
      return isOut ? wrong() - before : Infinity;
    };
    for (let k = 0; k < sides; k++) { const by = pullIn(k); for (let i = 0; i < run.length; i++) put(run[i]!, held[i]!); if (by < best) { best = by; way = k; } }
    if (way < 0) break;
    pullIn(way); open = opened();
  }
  let sum = CLOSED * (edge - many - open.size);
  for (let i = 0; i < many; i++) sum += pull(i);
  for (let s = 0; s < edge; s++) sum += gap(s);
  return { wrong: sum, spots: Array.from(place, s => spots[s]!) };
}

const areaOf = (ring: Spot[]) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]!; return sum + x * v - u * y; }, 0)) / 2;

/** Where each place's tile goes, with 1 for the distance between two tiles side by side. `pairs` are the places that share a border. It works the same way for any places: they all grow or shrink to one size, and then move as little as they can to line up. */
function tileSpots(shapes: Spot[][][], middles: Spot[], pairs: [number, number][], box: Box, tiles: Tiles): Spot[] {
  const many = middles.length, across = box.right - box.left, tall = box.bottom - box.top, land = shapes.flat().reduce((sum, ring) => sum + areaOf(ring), 0);
  // About one tile for each place's share of the land. Shapes with no size at all still get some.
  const scale = Math.sqrt(many / Math.max(land, across * tall / SPOTS, Math.max(across, tall, 1e-7) ** 2 / LONGEST / SPOTS));
  const near = neighborsOf(middles, pairs), homes = middles.map(([x, y]): Spot => [(x - box.left) * scale, (y - box.top) * scale]), down = DOWN[tiles];
  evenOut(homes, near);
  const { left, right, top, bottom } = boxOf(homes), tries = triesFor(many);
  let best: ReturnType<typeof settle> | undefined;
  for (let i = 0; i < tries; i++) {
    // Each try starts from tiles that are a little farther along.
    const x = left + i % 2 / 2, y = top + Math.floor(i / 2) / Math.ceil(tries / 2) * down;
    let spots: Spot[] = [];
    for (let room = 1; spots.length < 2 * many; room++) {
      spots = [];
      for (let row = -room; row * down < bottom - top + (room + 1) * down; row++) for (let col = -room; col < right - left + room + 1; col++) spots.push([x + col + (tiles !== "squares" && row & 1 ? 0.5 : 0), y + row * down]);
    }
    const made = settle(homes, near, spots, WAYS[tiles], i + 1);
    if (!best || made.wrong < best.wrong) best = made;
  }
  return best!.spots;
}

/** The most places that meet at one point of a border. Where more do, shapes are on top of each other, and going through every pair of them would freeze a page. */
const MEET = 8;
/** The most borders there can be for each place. A flat map of whole shapes has fewer than 3. With far more, tiles would be moved for minutes, so they only go near their places. */
const MOST_BORDERS = 6;
/** Every pair of places with a border in common, by their numbers. Touching at one corner doesn't count. */
export function bordersOf(places: Place[]) {
  const owners = new Map<string, Set<number>>(), shared = new Map<number, number>();
  places.forEach((place, i) => { for (const point of place.rings.flat()) { const key = point.map(n => Math.round(n * 1e7)).join(), all = owners.get(key); if (all) all.add(i); else owners.set(key, new Set([i])); } });
  for (const all of owners.values()) if (all.size > 1 && all.size <= MEET) for (const a of all) for (const b of all) if (a < b) shared.set(a * places.length + b, (shared.get(a * places.length + b) ?? 0) + 1);
  const pairs = [...shared].flatMap(([key, many]): [number, number][] => many > 1 ? [[Math.floor(key / places.length), key % places.length]] : []);
  return pairs.length > MOST_BORDERS * places.length ? [] : pairs;
}

/** The most tiles there can be. Each place is moved past every other, so many more would freeze a page, and nobody could read them. */
export const MOST_TILES = 300;
/** The same as `splitApart`, and with `tiles`, it refuses more than there's room for. Empty ones count too. */
export function splitFor(view: Pick<AnyView, "title" | "places" | "apart" | "regions" | "tiles">, all: Place[], isPart = false) {
  const split = splitApart(view, all, isPart && !!view.tiles), many = !view.tiles ? 0 : split.shown.length + split.alone.flatMap(a => a.places).length;
  if (many > MOST_TILES) fail(`"${view.title}" would have ${many} tiles, and there's room for ${MOST_TILES}. Use larger places, or fewer.`);
  return split;
}
/** In rem: the most and the least a tile is across, on a map and in a list of names, and the room around a name. */
const ACROSS = 4.5, NAMED = { least: 5, most: 9 }, AROUND = 0.75;
/** How much of its place a tile fills, so there's a line of space between them. */
const FILL = 0.94;
/** How far under the others the tiles of far places start, in tiles. */
const APART = 1.35;

/** How far the top of a tile is from its middle, in tiles. */
const TIP: Record<Tiles, number> = { hexagons: 1 / Math.sqrt(3), circles: 0.5, squares: 0.5 };

/** The outline of one tile, around its middle. */
function outlineOf(tiles: Tiles, [x, y]: Spot, across: number): Drawn {
  const half = across * FILL / 2, sides = { hexagons: 6, circles: 36, squares: 4 }[tiles], turn = Math.PI / sides, far = half / Math.cos(turn);
  const ring = Array.from({ length: sides }, (_, i): [number, number] => [x + far * Math.cos(turn * (2 * i + 1)), y + far * Math.sin(turn * (2 * i + 1))]);
  return { path: tiles === "circles" ? circleAt(x, y, half) : `M${ring.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}Z`, ring, others: [], box: boxOf(ring) };
}

/** Draws tiles this large, with the first column this far from the left, and the first row this far down. */
function drawAll(tiles: Tiles, spots: Map<Place, Spot>, size: number, from: number, under = 0) {
  const { left, top, bottom } = boxOf([...spots.values()]), tip = TIP[tiles];
  return { drawn: new Map([...spots].map(([place, [x, y]]) => [place, outlineOf(tiles, [from + (x - left + 0.5) * size, under + (y - top + tip) * size], size)])), frames: [], high: (bottom - top + 2 * tip) * size };
}

/** Names that aren't places on a map, as places without shapes. Their tiles go in order by name. */
export const listed = (names: string[], what: string): Places => ({ source: "", what, each: 1, lines: "", places: names.toSorted((a, b) => a.localeCompare(b, "en", { numeric: true })).map(name => ({ name, shapes: [] })) });
export const isListed = ({ source, lines }: Places) => !source && !lines;

/** Puts tiles where they go in this much room. `wideOf` is how wide a label is once people space its letters out, and `linesFor` says what of it fits in a tile, a line at a time. */
export type LayTiles = (wide: number, tall: number, rem: number, wideOf: (text: string) => number) => { drawn: Map<Place, Drawn>; frames: Box[]; high: number; linesFor?(text: string): string[] };

/** Breaks a name into lines that fit in a tile, or nothing when they don't. Rounder tiles have less room above and below the middle. */
function wrap(name: string, tiles: Tiles, size: number, rem: number, wideOf: (text: string) => number): string[] | undefined {
  const text = name.trim(), inner = size * FILL;
  for (let many = 1; many <= LINES; many++) {
    const up = many * LINE * rem / 2, room = (tiles === "circles" ? 2 * Math.sqrt(Math.max(0, (inner / 2) ** 2 - up ** 2)) : tiles === "hexagons" ? Math.min(inner, 2 * inner - 2 * Math.sqrt(3) * up) : inner) - AROUND * rem;
    if (up > inner / 2) return;
    // A word that's too long would be cut.
    const lines = text.split(/\s+/).every(word => wideOf(word) <= room) ? linesOf(text, room, wideOf) : [];
    if (lines.length && lines.length <= many) return lines;
  }
  return;
}
/** The most lines a name can have in its tile, and how far apart they are, in rem. */
const LINES = 3;
export const LINE = 1;

/** Puts names in rows, with tiles wide enough for the longest name. */
export function layoutNames(tiles: Tiles, all: Place[]): LayTiles {
  return (wide, _tall, rem, wideOf) => {
    const isOffset = tiles !== "squares", widest = Math.min(wide / (isOffset && all.length > 1 ? 1.5 : 1), NAMED.most * rem);
    let size = Math.min(widest, NAMED.least * rem);
    while (size < widest && all.some(({ name }) => !wrap(name, tiles, size, rem, wideOf))) size = Math.min(widest, size + rem / 2);
    const most = Math.max(1, Math.floor(wide / size - (isOffset && all.length * size > wide ? 0.5 : 0))), rows = Math.ceil(all.length / most), inRow = Math.ceil(all.length / rows);
    const spots = new Map(all.map((place, i): [Place, Spot] => { const row = Math.floor(i / inRow); return [place, [i % inRow + (isOffset && row % 2 ? 0.5 : 0), row * DOWN[tiles]]]; }));
    return { ...drawAll(tiles, spots, size, (wide - (inRow + (isOffset && rows > 1 ? 0.5 : 0)) * size) / 2), linesFor: text => wrap(text, tiles, size, rem, wideOf) ?? [shorten(text, part => wideOf(part) <= size * FILL - AROUND * rem)] };
  };
}

/** Where tiles go for these places, so that drawing the same map again doesn't work it out again. */
const known = new WeakMap<Places, Map<string, Spot[]>>();
/** Puts places about where they are on the map, with the far ones in a row at the lower left. `high` is how tall the picture has to be, or it fits the tiles. */
export function layoutTiles(tiles: Tiles, places: Places, split: Split, high?: number): LayTiles {
  // In the order the places came in. The data's order is another one when it has codes and not names, and tiles would go somewhere else.
  const inOrder = (some: Place[]) => { const all = new Set(some); return atlasOf(places).places.filter(p => all.has(p)); };
  const { camera: { at, box: around } } = split, shown = inOrder(split.shown), alone = inOrder(split.alone.flatMap(a => a.places));
  const key = JSON.stringify([tiles, ...shown.map(p => p.name)]), made = known.get(places) ?? new Map<string, Spot[]>();
  known.set(places, made);
  let spots = made.get(key);
  if (!spots) {
    // A shape whose points are all in one place has none left, so its tile starts from the middle of the others. Without a number to start from, giving out the spots would never end.
    const box = Number.isFinite(around.left) ? around : { left: 0, right: 0, top: 0, bottom: 0 };
    const shapes = shown.map(p => p.rings.map(ring => ring.map((point): Spot => { const [x, y] = at(point); return [x, y]; }))), middles = shapes.map((rings, i): Spot => { const ring = rings[shown[i]!.main]!; return [...middleOf(ring.length ? boxOf(ring) : box)]; });
    made.set(key, spots = tileSpots(shapes, middles, bordersOf(shown), box, tiles));
  }
  const { left, right, top, bottom } = boxOf(spots), across = right - left + 1, inRow = Math.max(1, Math.min(alone.length, Math.floor(across / 2)));
  // They start as high as they can without touching the ones above them. Hexagons right under each other need room for their tips.
  const each = 2 * TIP[tiles], rows = Math.ceil(alone.length / inRow), over = Math.max(...spots.filter(([x]) => x < left + inRow + 0.5).map(([, y]) => y)), from = Math.max(over + APART, bottom - (rows - 1) * each);
  const all = new Map([...shown.map((place, i): [Place, Spot] => [place, spots[i]!]), ...alone.map((place, i): [Place, Spot] => [place, [left + i % inRow, from + Math.floor(i / inRow) * each]])]), down = boxOf([...all.values()]).bottom - top + each;
  return (wide, tall, rem, wideOf) => {
    const size = Math.min(ACROSS * rem, wide / across, (high ?? HEIGHT * tall * rem) / down);
    // A code is a few letters, so it can go nearly to the edge on a small screen.
    return { ...drawAll(tiles, all, size, (wide - across * size) / 2, high === undefined ? 0 : (high - down * size) / 2), ...(high !== undefined && { high }), linesFor: text => wrap(text, tiles, size, rem, wideOf) ?? [shorten(text, part => wideOf(part) <= size)] };
  };
}
