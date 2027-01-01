// Where a pop-up goes: right beside what it's about, and never over it.

/** Places on the screen, in pixels. */
export type Point = { x: number; y: number };
export type Box = { left: number; right: number; top: number; bottom: number };

export const cornersOf = ({ left, right, top, bottom }: Box): Point[] => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
/** Points along the edge of something drawn. There are enough of them for a donut's piece or a band that bends. */
export function edgeOf(path: SVGGeometryElement, many = 64): Point[] {
  const long = path.getTotalLength(), onScreen = path.getScreenCTM()!;
  return Array.from({ length: many }, (_, i) => path.getPointAtLength(long * i / many).matrixTransform(onScreen));
}
export function middleOf(shape: Point[]): Point {
  const [x, y] = (["x", "y"] as const).map(way => { const all = shape.map(p => p[way]); return (Math.min(...all) + Math.max(...all)) / 2; }) as [number, number];
  return { x, y };
}

const within = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
/** How far a shape reaches one way, counting only the part of it from `low` to `high` the other way. */
function reach(shape: Point[], way: "x" | "y", low: number, high: number) {
  const other = way === "x" ? "y" : "x", found: number[] = [];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]!, long = b[other] - a[other];
    if (Math.max(a[other], b[other]) < low || Math.min(a[other], b[other]) > high) return;
    for (const share of long ? [low, high].map(end => within((end - a[other]) / long, 0, 1)) : [0, 1]) found.push(a[way] + share * (b[way] - a[way]));
  });
  return found;
}

/** The least space between a pop-up and what it's about, in pixels. */
export const GAP = 6;
/** Room around a pointer, in pixels. */
const NEAR = 12;
/** What's being pointed at. A `row` is wide, with others over and under it. A `column` is tall, with others on both sides. A `name` is in a list, with room beside it. */
export type Kind = "row" | "column" | "name";
/** `at` is the pointer, or the middle of the shape. A row's box goes over or under it, and a column's or a name's goes to a side, when there's room. Anything else takes the side closest to the pointer.
 * Beside a row or a column, it also starts a little past the pointer. So people can move along the others, either way, without running into it.
 * `clear` is another place it shouldn't cover if it doesn't have to. With a kind, the box goes to the side away from it. */
export function placeBeside(shape: Point[], { width, height }: { width: number; height: number }, at: Point, room: Box, { kind, clear, gap = GAP, isLast = false }: { kind?: Kind | undefined; clear?: Point | undefined; gap?: number; isLast?: boolean } = {}): { left: number; top: number } {
  const wantsSide = kind === "column" || kind === "name", isShifted = kind === "row" || kind === "column";
  /** Where it goes the other way: past the pointer, before it, or as close to its middle as there's room for. */
  const across = (at: number, long: number, low: number, high: number) => isShifted && at + NEAR + long <= high ? at + NEAR : isShifted && at - NEAR - long >= low ? at - NEAR - long : within(at - long / 2, low, Math.max(low, high - long));
  const places = (["right", "left", "below", "above"] as const).map((side, i) => {
    const isSide = i < 2, isPast = i % 2 === 0, way = isSide ? "x" : "y", long = isSide ? width : height, wide = isSide ? height : width, [low, high] = isSide ? [room.left, room.right] : [room.top, room.bottom];
    const other = isSide ? across(at.y, height, room.top, room.bottom) : across(at.x, width, room.left, room.right);
    const there = [at[way], ...reach(shape, way, other - gap, other + wide + gap)], start = side === "right" || side === "below" ? Math.max(...there) + gap : Math.min(...there) - gap - long, [left, top] = isSide ? [start, other] : [other, start];
    return { left, top, over: Math.max(0, low - start, start + long - high), isLater: Number(kind ? isSide !== wantsSide : !!clear && clear.x > left && clear.x < left + width && clear.y > top && clear.y < top + height), far: wantsSide || kind && clear ? i + (clear && isSide === wantsSide && isPast === clear[way] > at[way] ? 2 : 0) : Math.hypot(Math.max(left - at.x, 0, at.x - left - width), Math.max(top - at.y, 0, at.y - top - height)) };
  });
  const [best] = places.filter(p => p.over < 1).sort((a, b) => a.isLater - b.isLater || a.far - b.far);
  if (best) return best;
  // It can always go past the bottom, where people can scroll to it.
  if (isLast) return places.slice(2).sort((a, b) => a.over - b.over)[0]!;
  // Something as tall as the screen has no room beside it on a phone, so the box only keeps clear of the finger.
  return placeBeside(cornersOf({ left: at.x - NEAR, right: at.x + NEAR, top: at.y - NEAR, bottom: at.y + NEAR }), { width, height }, at, room, { gap, isLast: true });
}
