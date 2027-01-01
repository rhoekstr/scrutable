// Where the places on a map go in its picture: most of them together, and the far ones in small maps of their own.
import { fail, SpecError } from "../data/error.ts";
import { atlasOf, boxOf, cameraFor, insetFor, isTooWide, middleOf, regionsOf, type Box, type Camera, type Place, type Places } from "../data/places.ts";
import { px } from "./dial.ts";
import { svg } from "./dom.ts";
import { moveFrom, SHIFT, type Moves } from "./motion.ts";
import type { AnyView } from "./view.ts";

/** How much larger the picture is than the places in it. */
const SPARE = 1.1;
/** The most a map is tall, the least it is, and how wide a small map is, in rem. */
export const HEIGHT = 30;
const LEAST = 10, APART = 7;
/** A small map of its own, for one place or for a group of them. */
export type Inset = { name: string; places: Place[] };
/** The space between two small maps, in rem. */
const GAP = 0.5;
/** How far a region goes from the middle of the map when regions are pulled apart, next to how far away it already is. Every region keeps its size and shape. */
const PULL = 0.1;
/** The size of a label, in rem, and of one in a tile that's too small for that. */
export const SMALL = 0.8125, SMALLER = 0.6875;
/** How much wider each letter can get when people space them out, next to its height. Names keep that far apart, too. */
export const SPACED = 0.14;
export const isOver = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export type Drawn = { path: string; /** Its largest ring, for its label, and the others, which can be holes in it. */ ring: [number, number][]; others: [number, number][][]; box: Box; /** How wide its border is in a small map, when that isn't the same as on the large one. */ border?: string };

/** Cuts off what's outside a box, one side at a time. */
function cutTo({ left, right, top, bottom }: Box, ring: [number, number][]) {
  for (const [axis, edge, way] of [[0, left, 1], [0, right, -1], [1, top, 1], [1, bottom, -1]] as const) {
    const isIn = (p: [number, number]) => (p[axis] - edge) * way >= 0;
    ring = ring.flatMap((p, i) => {
      const before = ring.at(i - 1)!, share = (edge - before[axis]) / (p[axis] - before[axis]), across: [number, number][] = isIn(before) === isIn(p) ? [] : [[before[0] + (p[0] - before[0]) * share, before[1] + (p[1] - before[1]) * share]];
      return isIn(p) ? [...across, p] : across;
    });
  }
  return ring;
}
const wideOf = (b: Box) => b.right - b.left, highOf = (b: Box) => b.bottom - b.top;

/** The view of all the land in some places, by the names that aren't in it. With thousands of places, finding it takes longer than drawing a closer look, and it's the same for each one. */
const wholes = new WeakMap<Places, Map<string, Camera>>();
function wholeOf(places: Places, land: Place[]): Camera {
  let known = wholes.get(places);
  if (!known) wholes.set(places, known = new Map());
  const all = atlasOf(places).places, isIn = new Set(land), id = JSON.stringify(all.flatMap(p => isIn.has(p) ? [] : [p.name]));
  let whole = known.get(id);
  if (!whole) known.set(id, whole = cameraFor(all.filter(p => isIn.has(p))));
  return whole;
}

/** The places on the main map, the ones that get small maps, and the land around them. It's refused when one side of the globe can't show the main ones. */
export function splitApart({ title, places: shapes, apart, regions }: Pick<AnyView, "title" | "places" | "apart" | "regions">, all: Place[], isPart = false) {
  const places = shapes!, own = apart ?? places.apart ?? [], atlas = atlasOf(places), given = new Set(all), insets = own.map((name): Inset => ({ name, places: insetFor(places, name) })).filter(inset => inset.places.some(p => given.has(p))), wanted = new Set(insets.flatMap(inset => inset.places));
  // Always in the same order, or adding up their points in another one could move a tile.
  all = atlas.places.filter(p => given.has(p));
  const rest = all.filter(p => !wanted.has(p));
  // When everything would be apart, nothing is.
  const main = rest.length ? rest : all, alone = rest.length ? insets : [];
  const camera = cameraFor(main);
  if (isTooWide(main, camera)) fail(`"${title}" has places on more of the globe than one side can show. Keep places that are closer together, or name some to go in small maps of their own with apart: ["..."].`);
  // Data for most of the land shows all of it, or the few places without any would be cut off at the edge. With `isPart`, there's nothing to add, because `all` has the ones without any too.
  const usual = new Set([...main, ...[...alone, ...(places.apart ?? []).map(name => ({ places: insetFor(places, name) }))].flatMap(inset => inset.places)]), behind = atlas.places.filter(p => !usual.has(p)), land = [...main, ...behind], whole = wholeOf(places, land);
  const isMost = !isPart && wideOf(camera.box) > wideOf(whole.box) / 2 && highOf(camera.box) > highOf(whole.box) / 2 && !isTooWide(land, whole);
  const shown = isMost ? land : main, seen = isMost ? whole : camera, { at, box } = seen, regionOf = new Map(Object.entries(regionsOf(places, regions)).flatMap(([region, names]) => names.map(name => [atlas.find(name), region]))), sides = new Map<string | undefined, Camera["at"]>();
  // Going through the places once for each region would freeze a page when a file has thousands of both.
  const parts = new Map<string | undefined, Place[]>();
  if (regionOf.size) for (const place of land) { const region = regionOf.get(place), part = parts.get(region); if (part) part.push(place); else parts.set(region, [place]); }
  // Where a region goes depends on the map and which places it shows, and never on their numbers.
  const [midX, midY] = middleOf(box), pulls = [...parts].map(([region, part]) => { const [x, y] = middleOf(boxOf(part.flatMap(p => p.rings.flat().map(at)))); return { region, x: x - midX, y: y - midY }; });
  const inView = new Set(shown.map(p => regionOf.get(p))), farthest = Math.max(...pulls.map(({ region, x, y }) => inView.has(region) ? Math.hypot(x, y) : 0));
  // A map of a few places can be far from the middles of its regions, so they'd slide too far for it.
  const pull = PULL * Math.min(1, Math.max(wideOf(box), highOf(box)) / 2 / farthest);
  for (const { region, x, y } of pulls) sides.set(region, point => { const [px, py, isNear] = at(point); return [px + x * pull, py + y * pull, isNear]; });
  /** Where the points of a place are on the main map. */
  const atFor = (place: Place) => sides.get(regionOf.get(place)) ?? at;
  return { main, alone, behind, atFor, /** Every place in the picture, apart from the small maps, and the view of them before regions move. */ shown, camera: seen, /** The regions with a gap between them. */ regions: inView.size > 1 ? Object.keys(regionsOf(places, regions)).filter(region => inView.has(region)) : [], /** The name of its region. */ regionOf: (place: Place) => regionOf.get(place), /** The same, to go after its name, for people who can't see the gaps. */ regionFor: (place: Place) => regionOf.has(place) ? `, ${regionOf.get(place)}` : "", box: regionOf.size ? boxOf(shown.flatMap(p => p.rings.flat().map(atFor(p)))) : box };
}

export type Split = ReturnType<typeof splitApart>;

/** `main` go together, `alone` each get a small map, and `behind` is the land around them. */
export function layout({ main, alone, behind, box: around, atFor }: Split) {
  // Where a camera goes only depends on the places, so a new size keeps it.
  const cameras = alone.map(({ places }) => cameraFor(places));
  /** Puts the places where they go. It only depends on the room there is, so new numbers never move anything. `reach` is how far a mark can go past the ones on the large map, in pixels. `asked` is how high it has to be, or it fits the places. */
  return (wide: number, tall: number, rem: number, reach = 0, asked?: number) => {
    const fit = ({ at, box }: Camera, room: Box, reach = 0): Camera => {
      const within = (long: number) => Math.min(long / SPARE, long - 2 * reach), scale = Math.min(within(wideOf(room)) / wideOf(box), within(highOf(room)) / highOf(box)), x = middleOf(room)[0] - scale * middleOf(box)[0], y = middleOf(room)[1] - scale * middleOf(box)[1];
      return { at: point => { const [px, py, isNear] = at(point); return [x + px * scale, y + py * scale, isNear]; }, box: room };
    };
    // Small maps go in a row at the lower left. They start as high as they can without covering the large one.
    const each = Math.min(APART * rem, (wide + GAP * rem) / Math.min(alone.length, Math.max(2, Math.floor(wide / (5 * rem)))) - GAP * rem), low = each * 0.75, inRow = Math.max(1, Math.floor((wide + GAP * rem) / (each + GAP * rem))), rows = Math.ceil(alone.length / inRow);
    const space = rows * (low + GAP * rem), over = Math.min(alone.length, inRow) * (each + GAP * rem);
    const most = HEIGHT * tall * rem, high = asked === undefined ? Math.max(LEAST * rem, Math.min(most, wide * highOf(around) / wideOf(around))) : asked - space, room = { left: 0, right: wide, top: 0, bottom: high },
      small = new Map<Place, Camera>(), cameraOf = (place: Place) => small.get(place) ?? fit({ at: atFor(place), box: around }, room, reach);
    const drawPlace = (place: Place, { at, box }: Camera): Drawn | undefined => {
      // A cut goes just outside the picture, so there's no line along it. Dots can go past the edge of a whole map, so its land can't.
      const { left, right, top, bottom } = box, off = box === room && (!reach || asked !== undefined) ? 2 : 0, edge = { left: left - off, right: right + off, top: top - off, bottom: bottom + off };
      // Most of a country can be outside a closer look, and cutting it all off a point at a time would be slow.
      let isIn = false, isLeft = true, isRight = true, isAbove = true, isBelow = true;
      const flat = place.rings.map(ring => ring.map(point => { const p = at(point); isIn ||= p[2]; isLeft &&= p[0] < edge.left; isRight &&= p[0] > edge.right; isAbove &&= p[1] < edge.top; isBelow &&= p[1] > edge.bottom; return p; }));
      if (!isIn || isLeft || isRight || isAbove || isBelow) return;
      const rings = flat.map(points => { const near = points.some(p => p[2]) ? points.map(([x, y]) => [x, y] as [number, number]) : []; return cutTo(edge, near); }), main = rings[place.main]!;
      return rings.some(ring => ring.length) ? { path: rings.filter(r => r.length).map(r => `M${r.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}Z`).join(""), ring: main, others: rings.filter(r => r !== main && r.length), box: boxOf(main) } : undefined;
    };
    let under = 0;
    if (alone.length) for (const place of [...main, ...behind]) for (const [x, y, isNear] of place.rings.flat().map(cameraOf(place).at)) if (isNear && x > 0 && x < over && y < high) under = Math.max(under, y + GAP * rem);
    const from = asked === undefined ? Math.max(under, high - space) : high + GAP * rem - 1, frames = alone.map(({ places }, i) => { const left = (i % inRow) * (each + GAP * rem), top = from + Math.floor(i / inRow) * (low + GAP * rem), box = { left, right: left + each, top, bottom: top + low }; const camera = fit(cameras[i]!, box); for (const place of places) small.set(place, camera); return box; });
    // The land around them is only there to show where they are, so it stops at the edge.
    const drawn = new Map([...behind, ...main, ...alone.flatMap(a => a.places)].flatMap(place => { const made = drawPlace(place, cameraOf(place)); return made ? [[place, made] as const] : []; }));
    for (const { places } of alone) { const all = places.flatMap(p => drawn.get(p) ?? []), border = borderFor(all); for (const made of all) made.border = border; }
    return { drawn, cameraOf, small, frames, high: alone.length ? Math.max(high, from + space - GAP * rem + 1, asked ?? 0) : high };
  };
}
/** What `make` gives for a closer look at a few places. Now and then those can't be shown on their own, such as when they're on both sides of the globe, and then the whole map stays. */
export function closer<T>(make: () => T): T | undefined {
  try { return make(); } catch (error) { if (error instanceof SpecError) return; throw error; }
}
/** Moves a whole map from one view of it to another. `was` and `now` are where the same place is in each. */
export function zoom(moves: Moves, stage: SVGElement, was: Box, now: Box) {
  const scale = Math.max(wideOf(was), highOf(was)) / Math.max(wideOf(now), highOf(now)), [x, y] = middleOf(was), [u, v] = middleOf(now), picture = stage.ownerSVGElement!, edge = { clipPath: "inset(0px)" };
  if (!Number.isFinite(scale) || !scale) return;
  // While it moves, what's past the edge of the picture stays out of the card.
  moves.add(() => () => { moveFrom(stage, { transform: `translate(${px(x - scale * u)}px, ${px(y - scale * v)}px) scale(${scale})` }, SHIFT); moveFrom(picture, [edge, edge], SHIFT); });
}
/** With fewer places than this, such as a few islands, borders are always as wide as they can be, because there's more sea to see them against. */
const CROWD = 20;
/** How wide borders are, in pixels. On a phone, thousands of counties are a few pixels each, and wider borders would cover their colors. */
export function borderFor(all: Drawn[]) {
  const sizes = Float64Array.from(all, ({ box }) => Math.sqrt(wideOf(box) * highOf(box))).sort();
  return `${px(all.length < CROWD ? 0.75 : Math.min(0.75, sizes[sizes.length >> 1]! / 20))}px`;
}
/** The boxes around small maps. */
export const framesOf = (frames: Box[]) => frames.map(b => svg("rect", { class: "frame", "data-decoration": true, x: px(b.left + 0.5), y: px(b.top + 0.5), width: px(wideOf(b) - 1), height: px(highOf(b) - 1), rx: 6 }));
export function landOf(d: string, isAround = false, border = "") {
  const land = svg("path", { class: isAround ? "land around" : "land", "data-decoration": true, d });
  land.style.setProperty("--border", border);
  return land;
}
