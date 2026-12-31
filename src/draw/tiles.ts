// A map of tiles: every place is a hexagon, a circle or a square of the same size, about where the place is.
import { atlasOf, boxOf, middleOf, type Box, type Place, type Places } from "../data/places.ts";
import { circleAt, px } from "./dial.ts";
import { linesOf } from "./dom.ts";
import { HEIGHT, type Drawn, type Split } from "./globe.ts";
import { shorten } from "./overlap.ts";

export const TILES = ["hexagons", "circles", "squares"] as const;
export type Tiles = typeof TILES[number];
type Spot = [x: number, y: number];

/** How many rows the land is looked at in, to see where there's room for a tile. */
const ROWS = 160;
/** How far down the next row of tiles is, next to how far across the next one is. Hexagons and circles sit between the ones above. */
const DOWN: Record<Tiles, number> = { hexagons: Math.sqrt(3) / 2, circles: Math.sqrt(3) / 2, squares: 1 };
const SIX: Spot[] = [[1, 0], [-1, 0], ...[0.5, -0.5].flatMap(x => [Math.sqrt(3) / 2, -Math.sqrt(3) / 2].map((y): Spot => [x, y]))];
/** The ways to the tiles that touch one. */
const WAYS: Record<Tiles, Spot[]> = { hexagons: SIX, circles: SIX, squares: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
/** The most spots there can be for each place, and how many times longer than wide the picture can be, or wider than long. Without these, small islands far apart would need so many spots that the page runs out of memory. */
const SPOTS = 8, LONGEST = 10;
/** How many ways it tries to lay the tiles over the land, each way. Many places take longer, so they get fewer. */
const triesFor = (many: number) => many > 80 ? 2 : 4;

/** Whether a point is on land. Each row is filled between the lines it crosses, which is far quicker than asking about every point. */
function landIn(shapes: Spot[][][], { left, right, top, bottom }: Box) {
  const step = (bottom - top) / ROWS, wide = Math.ceil((right - left) / step), land = new Uint8Array(wide * ROWS);
  for (const rings of shapes) {
    const crossed: number[][] = Array.from({ length: ROWS }, () => []);
    for (const ring of rings) ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length]!, low = Math.min(ay, by), high = Math.max(ay, by);
      for (let row = Math.max(0, Math.ceil((low - top) / step - 0.5)); row < ROWS && top + (row + 0.5) * step < high; row++) crossed[row]!.push(ax + (top + (row + 0.5) * step - ay) / (by - ay) * (bx - ax));
    });
    crossed.forEach((all, row) => { all.sort((a, b) => a - b); for (let i = 0; i + 1 < all.length; i += 2) land.fill(1, row * wide + Math.max(0, Math.round((all[i]! - left) / step)), row * wide + Math.min(wide, Math.round((all[i + 1]! - left) / step))); });
  }
  return { area: land.reduce((sum, on) => sum + on, 0) * step * step, has: ([x, y]: Spot) => { const col = Math.floor((x - left) / step), row = Math.floor((y - top) / step); return col >= 0 && col < wide && row >= 0 && row < ROWS && land[row * wide + col] === 1; } };
}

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
  let total = 0;
  for (let j = 1; j <= m; j++) if (owner[j]) { found[owner[j]! - 1] = j - 1; total += cost(owner[j]! - 1, j - 1); }
  return { found, total };
}

type Lattice = { across: number; down: number; off: Spot; isOffset: boolean };
const spotAt = ({ across, down, off: [x, y], isOffset }: Lattice, col: number, row: number): Spot => [(col + x + (isOffset && row % 2 ? 0.5 : 0)) * across, (row + y) * down];

/** Moves tiles, one at a time or two at once, until no move brings neighbors closer to being side by side, the way they are on land. */
function settle(at: Spot[], homes: Spot[], pairs: [a: number, b: number, way: Spot][], free: Spot[], ways: Spot[]) {
  const near: { other: number; wayX: number; wayY: number }[][] = at.map(() => []);
  for (const [a, b, [x, y]] of pairs) { near[a]!.push({ other: b, wayX: x, wayY: y }); near[b]!.push({ other: a, wayX: -x, wayY: -y }); }
  // This runs millions of times, so the numbers are in flat arrays, which are several times as fast as pairs.
  const spots = [...at, ...free], many = at.length, xs = Float64Array.from(spots, s => s[0]), ys = Float64Array.from(spots, s => s[1]), homeXs = Float64Array.from(homes, h => h[0]), homeYs = Float64Array.from(homes, h => h[1]), place = Int32Array.from(at, (_, i) => i), holder = Int32Array.from(spots, (_, s) => s < many ? s : -1);
  const fromHome = (i: number, spot: number) => HOME * ((xs[spot]! - homeXs[i]!) ** 2 + (ys[spot]! - homeYs[i]!) ** 2);
  /** How wrong one place would be at a spot. */
  const wrong = (i: number, spot: number) => {
    const x = xs[spot]!, y = ys[spot]!;
    let sum = fromHome(i, spot);
    for (const { other, wayX, wayY } of near[i]!) { const to = place[other]!; sum += (xs[to]! - x - wayX) ** 2 + (ys[to]! - y - wayY) ** 2; }
    return sum;
  };
  // How wrong each place is now, and how many moves there had been when it last looked at every spot.
  const now = Float64Array.from(at, (_, i) => wrong(i, i)), looked = new Int32Array(many).fill(-1);
  const again = (i: number) => { now[i] = wrong(i, place[i]!); for (const { other } of near[i]!) now[other] = wrong(other, place[other]!); };
  let moves = 0;
  for (let sweep = 0, moved = true; moved && sweep < SWEEPS; sweep++) {
    moved = false;
    for (let i = 0; i < many; i++) {
      if (looked[i] === moves) continue; // Nothing has moved since, so it would find nothing again.
      looked[i] = moves;
      for (let to = 0; to < spots.length; to++) {
        const from = place[i]!, other = holder[to]!;
        if (to === from) continue;
        // Being wrong only adds up, so most moves are ruled out by how far they are from home.
        const most = now[i]! + (other < 0 ? 0 : now[other]!) - 1e-9;
        if (fromHome(i, to) >= most) continue;
        place[i] = to; if (other >= 0) place[other] = from;
        const mine = wrong(i, to);
        if (mine < most && mine + (other < 0 ? 0 : wrong(other, from)) < most) { holder[to] = i; holder[from] = other; again(i); if (other >= 0) again(other); moves++; moved = true; }
        else { place[i] = from; if (other >= 0) place[other] = to; }
      }
    }
  }
  // What's left are gaps inland, which no single move can close. Sliding a run of tiles over by one does.
  const find = new Map(spots.map(([x, y], s) => [keyOf(x, y), s])), beside = ways.map(([x, y]) => Int32Array.from(spots, at => find.get(keyOf(at[0] + x, at[1] + y)) ?? -1));
  const total = () => { let sum = 0; for (let i = 0; i < many; i++) sum += wrong(i, place[i]!); return sum; }, isGap = (s: number) => holder[s]! < 0 && beside.filter(next => next[s]! >= 0 && holder[next[s]!]! >= 0).length >= ways.length - 1;
  const back = ways.map(([x, y]) => beside[ways.findIndex(([u, v]) => u === -x && v === -y)]!);
  /** Moves the next tile along into a gap, again and again, so the gap goes toward the edge, or as far as `end`. It gives back where the gap is then. */
  const slide = (gap: number, next: Int32Array, end = -1) => {
    let at = gap;
    for (let from = next[at]!; at !== end && from >= 0 && holder[from]! >= 0; from = next[at]!) { const i = holder[from]!; place[i] = at; holder[at] = i; holder[from] = -1; at = from; }
    return at;
  };
  for (let sweep = 0, moved = true; moved && sweep < SWEEPS; sweep++) {
    moved = false;
    for (let gap = 0; gap < spots.length; gap++) {
      if (!isGap(gap)) continue;
      const before = total();
      let best: Int32Array | undefined, least = Infinity;
      beside.forEach((next, k) => {
        // It's judged only once the gap gets to the edge. Sliding the same tiles the other way puts them back.
        const end = slide(gap, next), sum = isGap(end) ? Infinity : total();
        if (sum < least) { least = sum; best = next; }
        slide(end, back[k]!, gap);
      });
      if (best && least < before + GAP) { slide(gap, best); moved = true; }
    }
  }
  return { spots: Array.from(place, s => spots[s]!), wrong: total() + GAP * spots.filter((_, s) => isGap(s)).length };
}
const keyOf = (x: number, y: number) => `${Math.round(x * 20)},${Math.round(y * 20)}`;
/** How wrong a gap inland is, next to a tile that's one away from where it should be. */
const GAP = 12;
/** How much it matters that a tile is near its place's real middle, next to how much its neighbors matter. */
const HOME = 0.1;
/** The most times it goes through every place. It nearly always stops long before. */
const SWEEPS = 40;

/** Where each place's tile goes, with 1 for the distance between two tiles side by side. `pairs` are the places that share a border. */
export function tileSpots(shapes: Spot[][][], middles: Spot[], pairs: [number, number][], box: Box, tiles: Tiles): Spot[] {
  const [midX, midY] = middleOf(box), least = Math.max(box.right - box.left, box.bottom - box.top, 1e-7) / LONGEST / 2; // Shapes with no size at all still get some.
  const left = Math.min(box.left, midX - least), right = Math.max(box.right, midX + least), top = Math.min(box.top, midY - least), bottom = Math.max(box.bottom, midY + least);
  const land = landIn(shapes, { left, right, top, bottom }), down = DOWN[tiles], many = middles.length, smallest = Math.sqrt((right - left) * (bottom - top) / (SPOTS * many * down));
  let best: ReturnType<typeof settle> | undefined;
  const tries = triesFor(many);
  for (let i = 0; i < tries; i++) for (let j = 0; j < tries; j++) {
    const lattice = (across: number): Lattice => ({ across, down: across * down, off: [i / tries - 1, j / tries - 1], isOffset: tiles !== "squares" });
    const spotsOf = (across: number) => {
      const made = lattice(across), on: Spot[] = [], off: Spot[] = [];
      for (let row = 0; row * made.down < bottom - top + 2 * made.down; row++) for (let col = 0; col * across < right - left + 2 * across; col++) { const [x, y] = spotAt(made, col, row); (land.has([left + x, top + y]) ? on : off).push([x, y]); }
      return { on, off };
    };
    // Tiles as large as they can be while there's still one on land for each place.
    let low = Math.sqrt(land.area / many / down) / 3, high = low * 6;
    for (let n = 0; n < 14; n++) { const mid = (low + high) / 2; if (mid < smallest || spotsOf(mid).on.length >= many) low = mid; else high = mid; }
    low = Math.max(low, smallest);
    const { on, off } = spotsOf(low), sized = ([x, y]: Spot): Spot => [x / low, y / low], homes = middles.map(([x, y]) => sized([x - left, y - top]));
    // Small islands can have too little land for that, so their tiles can be in the sea too.
    const isSea = on.length < many, spots = (isSea ? [...on, ...off] : on).map(sized), { found } = assign(homes, spots), taken = new Set(found);
    const toward = pairs.map(([a, b]): [number, number, Spot] => { const x = homes[b]![0] - homes[a]![0], y = homes[b]![1] - homes[a]![1], far = Math.hypot(x, y) || 1; return [a, b, [x / far, y / far]]; });
    const made = settle(found.map(s => spots[s]!), homes, toward, [...spots.filter((_, s) => !taken.has(s)), ...(isSea ? [] : off.map(sized))], WAYS[tiles]);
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
export const MOST_TILES = 200;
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

/** Draws tiles this large, with the first column this far from the left. */
function drawAll(tiles: Tiles, spots: Map<Place, Spot>, size: number, from: number) {
  const { left, top, bottom } = boxOf([...spots.values()]), tip = TIP[tiles];
  return { drawn: new Map([...spots].map(([place, [x, y]]) => [place, outlineOf(tiles, [from + (x - left + 0.5) * size, (y - top + tip) * size], size)])), frames: [], high: (bottom - top + 2 * tip) * size };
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

/** Where a layout made by hand puts these places, or nothing when it isn't for exactly these, or puts two in one spot. */
function givenSpots(tiles: Tiles, places: Places, shown: Place[]) {
  const isOffset = tiles !== "squares", rows = places.tiles?.[isOffset ? "hexagons" : "squares"] ?? [];
  const at = new Map(rows.flatMap((row, r) => row.trim().split(/\s+/).map((code, c): [string, Spot] => [code, [c + (isOffset && r % 2 ? 0.5 : 0), r * DOWN[tiles]]])));
  const spots = shown.map(({ code }) => code ? at.get(code) : undefined);
  at.delete(".");
  return spots.every(spot => spot !== undefined) && spots.length === at.size && new Set(spots).size === at.size ? spots : undefined;
}

/** Where tiles go for these places, so that drawing the same map again doesn't work it out again. */
const known = new WeakMap<Places, Map<string, Spot[]>>();
/** Puts places about where they are on the map, with the far ones in a row at the lower left. */
export function layoutTiles(tiles: Tiles, places: Places, split: Split): LayTiles {
  // In the order the places came in. The data's order is another one when it has codes and not names, and tiles would go somewhere else.
  const inOrder = (some: Place[]) => { const all = new Set(some); return atlasOf(places).places.filter(p => all.has(p)); };
  const { camera: { at, box: around } } = split, shown = inOrder(split.shown), alone = inOrder(split.alone);
  const key = JSON.stringify([tiles, ...shown.map(p => p.name)]), made = known.get(places) ?? new Map<string, Spot[]>();
  known.set(places, made);
  let spots = made.get(key) ?? givenSpots(tiles, places, shown);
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
    const size = Math.min(ACROSS * rem, wide / across, HEIGHT * tall * rem / down);
    // A code is a few letters, so it can go nearly to the edge on a small screen.
    return { ...drawAll(tiles, all, size, (wide - across * size) / 2), linesFor: text => wrap(text, tiles, size, rem, wideOf) ?? [shorten(text, part => wideOf(part) <= size)] };
  };
}
