// The edge of the part of a grid that's above a level, as closed shapes.

type Point = [x: number, y: number];
/** For each way a square's corners can be inside, which side each line comes in and goes out. Sides are 0 for the top, then clockwise. The inside is always on the same hand, so lines join up. */
const TURNS: [from: number, to: number][][] = [
  [], [[0, 3]], [[1, 0]], [[1, 3]], [[2, 1]], [[0, 3], [2, 1]], [[2, 0]], [[2, 3]], [[3, 2]], [[0, 2]], [[1, 0], [3, 2]], [[1, 2]], [[3, 1]], [[0, 1]], [[3, 0]], []];

/** Where a line goes from one edge of the grid to the next one, it goes around by the corner between them. */
function corner([a, b]: Point, [c, d]: Point, across: number, up: number): Point | undefined {
  const x = [a, c].find(v => v === 0 || v === across), y = [b, d].find(v => v === 0 || v === up);
  return x !== undefined && y !== undefined && a !== c && b !== d && Math.abs(a - c) < 1 && Math.abs(b - d) < 1 ? [x, y] : undefined;
}
/** Cells go up a column, then on to the next one across, and a number belongs to the middle of its cell. Everything past the edge is empty, so a shape that reaches the edge goes right up to it. */
export function contours(field: ArrayLike<number>, across: number, up: number, level: number): Point[][] {
  const at = (x: number, y: number) => x < 0 || y < 0 || x >= across || y >= up ? 0 : field[x * up + y]!, wide = across + 1, count = wide * (up + 2);
  // Each side of a square is a place between two cells. Going out of one square is coming in to the next.
  const next = new Map<number, number>(), points = new Map<number, Point>();
  if (!(level > 0)) return [];
  for (let x = -1; x < across; x++) for (let y = -1; y < up; y++) {
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1), kind = Number(a >= level) + 2 * Number(b >= level) + 4 * Number(c >= level) + 8 * Number(d >= level);
    if (!kind || kind === 15) continue;
    const share = (from: number, to: number) => (level - from) / (to - from), isEdge = x < 0 || x + 1 === across, isFloor = y < 0 || y + 1 === up, part = (from: number, to: number) => isEdge ? 0.5 : share(from, to), rise = (from: number, to: number) => isFloor ? 0.5 : share(from, to), keep = (v: number, most: number) => Math.max(0, Math.min(most, v));
    const flat = (row: number) => (row + 1) * wide + x + 1, tall = (column: number) => count + (y + 1) * (wide + 1) + column + 1;
    const side = [
      (): [number, Point] => [flat(y), [x + 0.5 + part(a, b), y + 0.5]], (): [number, Point] => [tall(x + 1), [x + 1.5, y + 0.5 + rise(b, c)]],
      (): [number, Point] => [flat(y + 1), [x + 0.5 + part(d, c), y + 1.5]], (): [number, Point] => [tall(x), [x + 0.5, y + 0.5 + rise(a, d)]]];
    for (const [from, to] of TURNS[kind]!) {
      const [start, [px, py]] = side[from]!(), [end] = side[to]!();
      next.set(start, end); points.set(start, [keep(px, across), keep(py, up)]);
    }
  }
  const loops: Point[][] = [];
  for (const start of next.keys()) {
    const loop: Point[] = [];
    for (let at: number | undefined = start; at !== undefined && next.has(at);) { loop.push(points.get(at)!); const to: number = next.get(at)!; next.delete(at); at = to; }
    if (loop.length > 2) loops.push(loop.flatMap((point, i) => { const turn = corner(point, loop[(i + 1) % loop.length]!, across, up); return turn ? [point, turn] : [point]; }));
  }
  return loops;
}
