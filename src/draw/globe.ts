// Where the places on a map go in its picture: most of them together, and the far ones in small maps of their own.
import { fail } from "../data/error.ts";
import { atlasOf, boxOf, cameraFor, isTooWide, middleOf, regionsOf, type Box, type Camera, type Place } from "../data/places.ts";
import { px } from "./dial.ts";
import { svg } from "./dom.ts";
import type { AnyView } from "./view.ts";

/** How much larger the picture is than the places in it. */
const SPARE = 1.1;
/** The most a map is tall, the least it is, and how wide a small map is, in rem. */
export const HEIGHT = 30;
const LEAST = 10, APART = 7;
/** The space between two small maps, in rem. */
const GAP = 0.5;
/** How far a region goes from the middle of the map when regions are pulled apart, next to how far away it already is. Every region keeps its size and shape. */
const PULL = 0.1;
/** The size of a label, in rem. */
export const SMALL = 0.8125;
/** How much wider each letter can get when people space them out, next to its height. Names keep that far apart, too. */
export const SPACED = 0.14;
export const isOver = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export type Drawn = { path: string; /** Its largest ring, for its label, and the others, which can be holes in it. */ ring: [number, number][]; others: [number, number][][]; box: Box };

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

/** The places on the main map, the ones that get small maps, and the land around them. It's refused when one side of the globe can't show the main ones. */
export function splitApart({ title, places: given, apart, regions }: Pick<AnyView, "title" | "places" | "apart" | "regions">, all: Place[]) {
  const places = given!, own = apart ?? places.apart ?? [], atlas = atlasOf(places), wanted = new Set(own.map(name => atlas.find(name))), rest = all.filter(p => !wanted.has(p));
  // When everything would be apart, nothing is.
  const main = rest.length ? rest : all, alone = rest.length ? all.filter(p => wanted.has(p)) : [];
  const camera = cameraFor(main);
  if (isTooWide(main, camera)) fail(`"${title}" has places on more of the globe than one side can show. Keep places that are closer together, or name some to go in small maps of their own with apart: ["..."].`);
  // Data for most of the land shows all of it, or the few places without any would be cut off at the edge.
  const usual = new Set([...main, ...alone, ...(places.apart ?? []).map(name => atlas.find(name))]), behind = atlas.places.filter(p => !usual.has(p)), land = [...main, ...behind], whole = cameraFor(land);
  const isMost = wideOf(camera.box) > wideOf(whole.box) / 2 && highOf(camera.box) > highOf(whole.box) / 2 && !isTooWide(land, whole);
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
  return { main, alone, behind, atFor, /** Every place in the picture, apart from the small maps, and the view of them before regions move. */ shown, camera: seen, /** The regions with a gap between them. */ regions: inView.size > 1 ? Object.keys(regionsOf(places, regions)).filter(region => inView.has(region)) : [], /** The name of its region. */ regionOf: (place: Place) => regionOf.get(place), /** The same, to go after its name, for people who can't see the gaps. */ regionFor: (place: Place) => regionOf.has(place) ? `, ${regionOf.get(place)}` : "", box: boxOf((isMost ? land : main).flatMap(p => p.rings.flat().map(atFor(p)))) };
}

export type Split = ReturnType<typeof splitApart>;

/** `main` go together, `alone` each get a small map, and `behind` is the land around them. */
export function layout({ main, alone, behind, box: around, atFor }: Split) {
  // Where a camera goes only depends on the places, so a new size keeps it.
  const cameras = alone.map(place => cameraFor([place]));
  /** Puts the places where they go. It only depends on the room there is, so a filter never moves anything. `reach` is how far a mark can go past the ones on the large map, in pixels. */
  return (wide: number, tall: number, rem: number, reach = 0) => {
    const fit = ({ at, box }: Camera, room: Box, reach = 0): Camera => {
      const within = (long: number) => Math.min(long / SPARE, long - 2 * reach), scale = Math.min(within(wideOf(room)) / wideOf(box), within(highOf(room)) / highOf(box)), x = middleOf(room)[0] - scale * middleOf(box)[0], y = middleOf(room)[1] - scale * middleOf(box)[1];
      return { at: point => { const [px, py, isNear] = at(point); return [x + px * scale, y + py * scale, isNear]; }, box: room };
    };
    const most = HEIGHT * tall * rem, high = Math.max(LEAST * rem, Math.min(most, wide * highOf(around) / wideOf(around))), room = { left: 0, right: wide, top: 0, bottom: high },
      small = new Map<Place, Camera>(), cameraOf = (place: Place) => small.get(place) ?? fit({ at: atFor(place), box: around }, room, reach);
    const drawPlace = (place: Place, { at, box }: Camera): Drawn | undefined => {
      const rings = place.rings.map(ring => { const points = ring.map(at), near = points.some(p => p[2]) ? points.map(([x, y]) => [x, y] as [number, number]) : []; return cutTo(box, near); }), main = rings[place.main]!;
      return rings.some(ring => ring.length) ? { path: rings.filter(r => r.length).map(r => `M${r.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}Z`).join(""), ring: main, others: rings.filter(r => r !== main && r.length), box: boxOf(main) } : undefined;
    };
    // Small maps go in a row at the lower left. They start as high as they can without covering the large one.
    const each = Math.min(APART * rem, (wide + GAP * rem) / Math.min(alone.length, Math.max(2, Math.floor(wide / (5 * rem)))) - GAP * rem), low = each * 0.75, inRow = Math.max(1, Math.floor((wide + GAP * rem) / (each + GAP * rem))), rows = Math.ceil(alone.length / inRow);
    const space = rows * (low + GAP * rem), over = Math.min(alone.length, inRow) * (each + GAP * rem);
    let under = 0;
    if (alone.length) for (const place of [...main, ...behind]) for (const [x, y, isNear] of place.rings.flat().map(cameraOf(place).at)) if (isNear && x > 0 && x < over && y < high) under = Math.max(under, y + GAP * rem);
    const from = Math.max(under, high - space), frames = alone.map((place, i) => { const left = (i % inRow) * (each + GAP * rem), top = from + Math.floor(i / inRow) * (low + GAP * rem), box = { left, right: left + each, top, bottom: top + low }; small.set(place, fit(cameras[i]!, box)); return box; });
    // The land around them is only there to show where they are, so it stops at the edge.
    const drawn = new Map([...behind, ...main, ...alone].flatMap(place => { const made = drawPlace(place, cameraOf(place)); return made ? [[place, made] as const] : []; }));
    return { drawn, cameraOf, small, frames, high: alone.length ? Math.max(high, from + space - GAP * rem + 1) : high };
  };
}
/** The boxes around small maps. */
export const framesOf = (frames: Box[]) => frames.map(b => svg("rect", { class: "frame", "data-decoration": true, x: px(b.left + 0.5), y: px(b.top + 0.5), width: px(wideOf(b) - 1), height: px(highOf(b) - 1), rx: 6 }));
export const landOf = (d: string) => svg("path", { class: "land", "data-decoration": true, d });
