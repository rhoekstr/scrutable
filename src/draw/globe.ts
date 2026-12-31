// Where the places on a map go in its picture: most of them together, and the far ones in small maps of their own.
import { fail } from "../data/error.ts";
import { atlasOf, boxOf, cameraFor, isTooWide, middleOf, type Box, type Camera, type Place, type Places } from "../data/places.ts";
import { px } from "./dial.ts";
import { svg } from "./dom.ts";

/** How much larger the picture is than the places in it. */
const SPARE = 1.1;
/** The most a map is tall, the least it is, and how wide a small map is, in rem. */
const HEIGHT = 30, LEAST = 10, APART = 7;
/** The space between two small maps, in rem. */
const GAP = 0.5;
/** The size of a label, in rem. */
export const SMALL = 0.8125;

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
export function splitApart(title: string, all: Place[], places: Places, own = places.apart ?? []) {
  const atlas = atlasOf(places), wanted = new Set(own.map(name => atlas.find(name))), rest = all.filter(p => !wanted.has(p));
  // When everything would be apart, nothing is.
  const main = rest.length ? rest : all, alone = rest.length ? all.filter(p => wanted.has(p)) : [];
  const camera = cameraFor(main);
  if (isTooWide(main, camera)) fail(`"${title}" has places on more of the globe than one side can show. Keep places that are closer together, or name some to go in small maps of their own with apart: ["..."].`);
  // Data for most of the land shows all of it, or the few places without any would be cut off at the edge.
  const usual = new Set([...main, ...alone, ...(places.apart ?? []).map(name => atlas.find(name))]), behind = atlas.places.filter(p => !usual.has(p)), whole = cameraFor([...main, ...behind]);
  const isMost = wideOf(camera.box) > wideOf(whole.box) / 2 && highOf(camera.box) > highOf(whole.box) / 2 && !isTooWide([...main, ...behind], whole);
  return { main, alone, behind, camera: isMost ? whole : camera };
}

/** `main` go together, `alone` each get a small map, and `behind` is the land around them. */
export function layout({ main, alone, camera, behind }: { main: Place[]; alone: Place[]; camera: Camera; behind: Place[] }) {
  // Where a camera goes only depends on the places, so a new size keeps it.
  const cameras = alone.map(place => cameraFor([place]));
  /** Puts the places where they go. It only depends on the room there is, so a filter never moves anything. `reach` is how far a mark can go past the ones on the large map, in pixels. */
  return (wide: number, tall: number, rem: number, reach = 0) => {
    const fit = ({ at, box }: Camera, room: Box, reach = 0): Camera => {
      const within = (long: number) => Math.min(long / SPARE, long - 2 * reach), scale = Math.min(within(wideOf(room)) / wideOf(box), within(highOf(room)) / highOf(box)), x = middleOf(room)[0] - scale * middleOf(box)[0], y = middleOf(room)[1] - scale * middleOf(box)[1];
      return { at: point => { const [px, py, isNear] = at(point); return [x + px * scale, y + py * scale, isNear]; }, box: room };
    };
    const most = HEIGHT * tall * rem, high = Math.max(LEAST * rem, Math.min(most, wide * highOf(camera.box) / wideOf(camera.box))), large = fit(camera, { left: 0, right: wide, top: 0, bottom: high }, reach);
    const drawPlace = (place: Place, { at, box }: Camera): Drawn | undefined => {
      const rings = place.rings.map(ring => { const points = ring.map(at), near = points.some(p => p[2]) ? points.map(([x, y]) => [x, y] as [number, number]) : []; return cutTo(box, near); }), main = rings[place.main]!;
      return rings.some(ring => ring.length) ? { path: rings.filter(r => r.length).map(r => `M${r.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}Z`).join(""), ring: main, others: rings.filter(r => r !== main && r.length), box: boxOf(main) } : undefined;
    };
    const result = new Map<Place, Drawn>(), small = new Map<Place, Camera>(), put = (some: Place[], part: Camera) => { for (const place of some) { const made = drawPlace(place, part); if (made) result.set(place, made); } };
    // The land around them is only there to show where they are, so it stops at the edge.
    put(behind, large); put(main, large);
    // Small maps go in a row at the lower left. They start as high as they can without covering the large one.
    const each = Math.min(APART * rem, (wide + GAP * rem) / Math.min(alone.length, Math.max(2, Math.floor(wide / (5 * rem)))) - GAP * rem), low = each * 0.75, inRow = Math.max(1, Math.floor((wide + GAP * rem) / (each + GAP * rem))), rows = Math.ceil(alone.length / inRow);
    const space = rows * (low + GAP * rem), over = Math.min(alone.length, inRow) * (each + GAP * rem);
    let under = 0;
    if (alone.length) for (const place of [...main, ...behind]) for (const ring of place.rings) for (const point of ring) { const [x, y, isNear] = large.at(point); if (isNear && x > 0 && x < over && y < high) under = Math.max(under, y + GAP * rem); }
    const from = Math.max(under, high - space), frames = alone.map((place, i) => { const left = (i % inRow) * (each + GAP * rem), top = from + Math.floor(i / inRow) * (low + GAP * rem), box = { left, right: left + each, top, bottom: top + low }; const camera = fit(cameras[i]!, box); small.set(place, camera); put([place], camera); return box; });
    return { drawn: result, large, small, frames, high: alone.length ? Math.max(high, from + space - GAP * rem + 1) : high };
  };
}
/** The boxes around small maps. */
export const framesOf = (frames: Box[]) => frames.map(b => svg("rect", { class: "frame", "data-decoration": true, x: px(b.left + 0.5), y: px(b.top + 0.5), width: px(wideOf(b) - 1), height: px(highOf(b) - 1), rx: 6 }));
export const landOf = (d: string) => svg("path", { class: "land", "data-decoration": true, d });
