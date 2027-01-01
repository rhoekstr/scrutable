// Reads a shapefile, the way most governments publish boundaries: a zip with the shapes, their columns and their projection.
import { fail } from "./error.ts";
import { boxOf, isInside } from "./places.ts";

type Ring = [x: number, y: number][];
type Polygons = { type: "FeatureCollection"; features: { type: "Feature"; properties: Record<string, string | number | null>; geometry: { type: "MultiPolygon"; coordinates: Ring[][] } | null }[] };

/** A zip can say it holds far more than it does, and unpacking that would freeze the page. */
const MOST_BYTES = 300_000_000;
/** A shape can be only 12 bytes and a cell in its table only one, so a small zip can hold enough of them to run out of memory. */
const MOST_SHAPES = 1_000_000, MOST_CELLS = 4_000_000;
/** The most points to look at while finding which outside each hole is in, which takes about three seconds. */
const MOST_LOOKS = 5e8;
const tooLarge = () => fail("That shapefile is too large for a page. Use one with less detail.");

/** Turns a zipped shapefile into GeoJSON, for `placesFrom()`. It needs degrees, which is what the US Census Bureau uses. */
export async function readShapefile(zip: ArrayBuffer | Uint8Array): Promise<Polygons> {
  if (!(zip instanceof ArrayBuffer) && !ArrayBuffer.isView(zip)) fail("readShapefile() needs the bytes of a zip file, such as await (await fetch(\"districts.zip\")).arrayBuffer().");
  const files = await unzip(zip instanceof ArrayBuffer ? new Uint8Array(zip) : zip), shapes = files.get("shp"), columns = files.get("dbf");
  if (!shapes || !columns) return fail(`That zip has no ${shapes ? ".dbf" : ".shp"} file, so it isn't a whole shapefile. It needs both.`);
  const projection = new TextDecoder().decode(files.get("prj")).trim();
  if (/^PROJ/i.test(projection)) fail(`That shapefile is in the projection ${/"([^"]*)"/.exec(projection)?.[1] ?? "of a flat map"}, and a map needs degrees. Save it again as WGS 84 or NAD 83.`);
  try {
    const all = readPolygons(shapes), rows = readColumns(columns, new TextDecoder().decode(files.get("cpg")), all.length);
    return { type: "FeatureCollection", features: all.map((coordinates, i) => ({ type: "Feature", properties: rows[i] ?? {}, geometry: coordinates.length ? { type: "MultiPolygon", coordinates } : null })) };
  } catch (error) {
    if (error instanceof RangeError) fail("That shapefile ends before all of its shapes. Download it again.");
    throw error;
  }
}

/** The files in a zip, by the end of their names. The list of them is at the end. */
async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = new Map<string, Uint8Array<ArrayBuffer>>();
  let end = bytes.length - 22, room = MOST_BYTES;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return fail("That isn't a zip file. A shapefile is a zip with .shp, .dbf and .prj files in it.");
  try {
    for (let left = view.getUint16(end + 10, true), at = view.getUint32(end + 16, true); left > 0; left--) {
      const way = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true), [name, more, note] = [28, 30, 32].map(o => view.getUint16(at + o, true)) as [number, number, number], from = view.getUint32(at + 42, true);
      const kind = /(?:^|\/)[^/.][^/]*\.(shp|dbf|prj|cpg)$/i.exec(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)))?.[1]!.toLowerCase();
      at += 46 + name + more + note;
      if (!kind) continue;
      if (files.has(kind)) fail("That zip has more than one shapefile in it. Use a zip with one.");
      if ((room -= size) < 0) tooLarge();
      const start = from + 30 + view.getUint16(from + 26, true) + view.getUint16(from + 28, true), data = bytes.slice(start, start + packed);
      files.set(kind, way === 0 ? data : way === 8 ? await inflate(data, size) : fail("That zip is packed in a way that a browser can't open. Zip it again."));
    }
  } catch (error) { if (error instanceof RangeError) fail("That zip file is damaged. Download it again."); throw error; }
  return files;
}
/** Unpacks into the room that the zip says it needs, and stops there. */
async function inflate(data: Uint8Array<ArrayBuffer>, size: number) {
  const made = new Uint8Array(size), reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  let at = 0;
  try { for (let next = await reader.read(); !next.done; next = await reader.read()) { made.set(next.value, at); at += next.value.length; } }
  catch { fail("That zip file is damaged. Download it again."); }
  finally { reader.cancel().catch(() => {}); }
  return made;
}

/** Each record's polygons, and none for a record without a shape. Every number in it is checked before it's used, because a few bytes could ask for the same points thousands of times. */
function readPolygons(bytes: Uint8Array): Ring[][][] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), all: Ring[][][] = [], looks = { left: MOST_LOOKS };
  if (view.getInt32(0) !== 9994) fail("The .shp file in that zip isn't one.");
  for (let at = 100; at + 8 < bytes.length;) {
    if (all.length === MOST_SHAPES) tooLarge();
    const next = at + 8 + view.getInt32(at + 4) * 2, kind = view.getInt32(at + 8, true);
    // 5 is a polygon. 15 and 25 are ones with heights or measures after their points.
    if (kind && kind % 10 !== 5) fail("That shapefile has points or lines, and a map fills areas. Use one with polygons.");
    const rings: Ring[] = [];
    if (kind) {
      const parts = view.getInt32(at + 44, true), points = view.getInt32(at + 48, true), from = at + 52 + parts * 4, startOf = (part: number) => part < parts ? view.getInt32(at + 52 + part * 4, true) : points;
      if (parts < 0 || points < 0 || from + points * 16 > next) throw new RangeError();
      for (let part = 0; part < parts; part++) {
        if (startOf(part) < 0 || startOf(part) > startOf(part + 1) || startOf(part + 1) > points) throw new RangeError();
        const ring: Ring = [];
        for (let i = startOf(part); i < startOf(part + 1); i++) ring.push([view.getFloat64(from + i * 16, true), view.getFloat64(from + i * 16 + 8, true)]);
        rings.push(ring);
      }
    }
    all.push(polygonsOf(rings, looks));
    if (next <= at) throw new RangeError();
    at = next;
  }
  return all;
}
/** An outside goes clockwise and a hole goes the other way. Each hole goes with the outside it's in. */
function polygonsOf(rings: Ring[], looks: { left: number }): Ring[][] {
  const turn = (ring: Ring) => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]!; return sum + (u - x) * (v + y); }, 0), made = rings.filter(r => turn(r) >= 0).map(r => [r]);
  if (!made.length) return rings.map(r => [r]);
  if (made.length === 1) return [[...made[0]!, ...rings.filter(r => turn(r) < 0)]];
  const boxes = made.map(([outside]) => boxOf(outside!)); // Most holes are far from most outsides, and a box is quick to rule out.
  for (const hole of rings.filter(r => turn(r) < 0)) {
    const [x, y] = hole[0]!;
    (made.find(([outside], i) => { const { left, right, top, bottom } = boxes[i]!; if (!(x >= left && x <= right && y >= top && y <= bottom)) { looks.left--; return false; } looks.left -= outside!.length; return isInside(outside!, x, y); }) ?? made[0]!).push(hole);
    if (looks.left < 0) tooLarge();
  }
  return made;
}

/** The rows of a dBase table. There's one for each shape, whatever the table says. */
function readColumns(bytes: Uint8Array, letters: string, shapes: number) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), many = view.getUint32(4, true), first = view.getUint16(8, true), long = view.getUint16(10, true), columns: { name: string; isNumber: boolean; from: number; to: number }[] = [];
  const isUtf8 = /utf-?8|65001/i.test(letters) || isValid(bytes.subarray(first)), text = isUtf8 ? new TextDecoder() : decoderFor(letters.trim()), read = (from: number, to: number) => text.decode(bytes.subarray(from, to)).replace(/\0[^]*/, "").trim();
  for (let at = 32, from = 1; at < first - 1 && view.getUint8(at) !== 13; at += 32) {
    const wide = view.getUint8(at + 16);
    columns.push({ name: read(at, at + 11), isNumber: "NF".includes(String.fromCharCode(view.getUint8(at + 11))), from, to: from + wide });
    from += wide;
  }
  if (first + many * long > bytes.length || (columns.at(-1)?.to ?? 0) > long) throw new RangeError();
  const rows = Math.min(many, shapes);
  if (rows * columns.length > MOST_CELLS) tooLarge();
  return Array.from({ length: rows }, (_, i) => Object.fromEntries(columns.map(({ name, isNumber, from, to }) => { const word = read(first + i * long + from, first + i * long + to); return [name, !word || isNumber && Number.isNaN(Number(word)) ? null : isNumber ? Number(word) : word]; }))); // Stars mean a number that didn't fit.
}
/** Reads the letters that a .cpg file names, such as "1250" or "ISO-8859-2". Without one that a browser knows, it's the usual Windows ones. */
function decoderFor(letters: string) {
  for (const name of [letters, `windows-${/\d+$/.exec(letters.slice(0, 40))?.[0]}`]) try { return new TextDecoder(name); } catch { /* The next one can be right. */ }
  return new TextDecoder("windows-1252");
}
function isValid(bytes: Uint8Array) { try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); return true; } catch { return false; } }
