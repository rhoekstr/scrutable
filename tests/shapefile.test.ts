// Shapefiles: the zipped kind that governments publish, read into places.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { atlasOf, placesFrom } from "../src/data/places.ts";
import { readShapefile } from "../src/data/shapefile.ts";

type Ring = [number, number][];
const DEGREES = 'GEOGCS["GCS_North_American_1983",UNIT["Degree",0.0174532925199433]]';
const box = (west: number, south: number, east: number, north: number): Ring => [[west, south], [west, north], [east, north], [east, south], [west, south]];

function shp(shapes: Ring[][], kind = 5) {
  const records = shapes.map((rings, i) => {
    const points = rings.flat(), b = Buffer.alloc(rings.length ? 52 + rings.length * 4 + points.length * 16 : 12);
    b.writeInt32BE(i + 1, 0); b.writeInt32BE((b.length - 8) / 2, 4); b.writeInt32LE(rings.length ? kind : 0, 8);
    if (!rings.length) return b;
    b.writeInt32LE(rings.length, 44); b.writeInt32LE(points.length, 48);
    let from = 0;
    rings.forEach((ring, k) => { b.writeInt32LE(from, 52 + k * 4); from += ring.length; });
    points.forEach(([x, y], k) => { b.writeDoubleLE(x, 52 + rings.length * 4 + k * 16); b.writeDoubleLE(y, 60 + rings.length * 4 + k * 16); });
    return b;
  }), head = Buffer.alloc(100);
  head.writeInt32BE(9994, 0);
  return Buffer.concat([head, ...records]);
}
function dbf(rows: { NAME: string; N: string }[], letters: BufferEncoding = "utf8") {
  const head = Buffer.alloc(32 + 64 + 1), wide = [20, 6];
  head.writeUInt8(3, 0); head.writeUInt32LE(rows.length, 4); head.writeUInt16LE(head.length, 8); head.writeUInt16LE(27, 10);
  ["NAME", "N"].forEach((name, i) => { head.write(name, 32 + i * 32); head.write(i ? "N" : "C", 43 + i * 32); head.writeUInt8(wide[i]!, 48 + i * 32); });
  head.writeUInt8(13, 96);
  return Buffer.concat([head, ...rows.map(({ NAME, N }) => { const b = Buffer.alloc(27, " "); b.write(NAME, 1, 20, letters); b.write(N.padStart(6), 21); return b; })]);
}
function zip(files: Record<string, Buffer>, { packed = true, size }: { packed?: boolean; size?: number } = {}) {
  const parts: Buffer[] = [], list: Buffer[] = [];
  let at = 0;
  for (const [name, data] of Object.entries(files)) {
    const body = packed ? deflateRawSync(data) : data, own = Buffer.alloc(30 + name.length), entry = Buffer.alloc(46 + name.length);
    own.writeUInt32LE(0x04034b50, 0); own.writeUInt16LE(name.length, 26); own.write(name, 30);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(packed ? 8 : 0, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(size ?? data.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42); entry.write(name, 46);
    parts.push(own, body); list.push(entry); at += own.length + body.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...list, end]));
}
const SHAPES = shp([[box(-100, 40, -98, 42), [...box(-99.5, 40.5, -98.5, 41.5)].reverse()], [box(-98, 40, -97, 42), box(-96, 40, -95, 42)], []]), ROWS = dbf([{ NAME: "Ring", N: "12" }, { NAME: "Peñasco", N: "" }, { NAME: "Nowhere", N: "3" }]);
const FILES = { "wards/wards.shp": SHAPES, "wards/wards.dbf": ROWS, "wards/wards.prj": Buffer.from(DEGREES), "__MACOSX/wards/._wards.shp": Buffer.from("junk"), "wards/readme.txt": Buffer.from("hello") };

test("a shapefile becomes places, with holes, parts, accents and numbers", async () => {
  for (const packed of [true, false]) {
    const data = await readShapefile(zip(FILES, { packed }));
    assert.deepEqual(data.features.map(f => f.properties), [{ NAME: "Ring", N: 12 }, { NAME: "Peñasco", N: null }, { NAME: "Nowhere", N: 3 }]);
    assert.deepEqual(data.features.map(f => f.geometry?.coordinates.map(p => p.length)), [[2], [1, 1], undefined], "one shape with a hole, one with two parts, and one with neither");
    const { places } = atlasOf(placesFrom({ data, name: "NAME", source: "City of Test", what: "ward" }));
    assert.deepEqual(places.map(p => p.name).sort(), ["Peñasco", "Ring"]);
  }
});

test("older files with Windows letters, and shapes with heights, are read too", async () => {
  const { features } = await readShapefile(zip({ "a.shp": shp([[box(0, 0, 1, 1)]], 15), "a.dbf": dbf([{ NAME: "Peñasco", N: "1" }], "latin1") }).buffer);
  assert.equal(features[0]!.properties.NAME, "Peñasco");
  // The .cpg file says which letters, and stars are a number that didn't fit.
  const rows = dbf([{ NAME: "?ód?", N: "******" }], "latin1"), at = rows.length - 26;
  rows[at] = 0xa3; rows[at + 3] = 0x9f;
  for (const letters of ["1250", "windows-1250"]) assert.deepEqual((await readShapefile(zip({ "a.shp": shp([[box(0, 0, 1, 1)]]), "a.dbf": rows, "a.cpg": Buffer.from(letters) }))).features[0]!.properties, { NAME: "Łódź", N: null });
});

test("a small file can't ask for more than it holds", async () => {
  const at = 100 + 52, change = (from: Buffer, set: (b: Buffer) => void) => { const b = Buffer.from(from); set(b); return b; };
  // A point from the next shape, a part that starts before the first point, and fewer parts than none.
  for (const set of [(b: Buffer) => b.writeInt32LE(11, 148), (b: Buffer) => b.writeInt32LE(-1, at), (b: Buffer) => b.writeInt32LE(-1, 144)]) await assert.rejects(readShapefile(zip({ "a.shp": change(SHAPES, set), "a.dbf": ROWS })), { name: "SpecError", message: /ends before/ });
  // Parts that go back to the start, so each of them could have every point again.
  const many = shp([[box(0, 0, 1, 1), box(2, 0, 3, 1), box(4, 0, 5, 1)]]);
  await assert.rejects(readShapefile(zip({ "a.shp": change(many, b => { b.writeInt32LE(15, at + 4); b.writeInt32LE(0, at + 8); }), "a.dbf": ROWS })), { name: "SpecError", message: /ends before/ });
  // A table of millions of rows with nothing in them, and one with columns wider than its rows.
  const empty = Buffer.alloc(33); empty.writeUInt32LE(5_000_000, 4); empty.writeUInt16LE(33, 8); empty.writeUInt8(13, 32);
  const { features } = await readShapefile(zip({ "a.shp": SHAPES, "a.dbf": empty }));
  assert.deepEqual(features.map(f => f.properties), [{}, {}, {}]);
  await assert.rejects(readShapefile(zip({ "a.shp": SHAPES, "a.dbf": change(ROWS, b => b.writeUInt8(255, 48)) })), { name: "SpecError", message: /ends before/ });
  await assert.rejects(readShapefile(zip({ "a.shp": Buffer.concat([SHAPES, Buffer.alloc(8_000_100)]), "a.dbf": ROWS })), { name: "SpecError", message: /too large/ });
  // 2,000 columns of one letter each, for 10,001 shapes with nothing in them.
  const wide = 2000, head = Buffer.alloc(33 + wide * 32), nothing = Buffer.alloc(12);
  head.writeUInt32LE(10_001, 4); head.writeUInt16LE(head.length, 8); head.writeUInt16LE(wide + 1, 10); head.writeUInt8(13, head.length - 1); nothing.writeInt32BE(2, 4);
  for (let i = 0; i < wide; i++) { head.write(`c${i}`, 32 + i * 32); head.write("C", 43 + i * 32); head.writeUInt8(1, 48 + i * 32); }
  await assert.rejects(readShapefile(zip({ "a.shp": Buffer.concat([SHAPES.subarray(0, 100), ...Array(10_001).fill(nothing)]), "a.dbf": Buffer.concat([head, Buffer.alloc(10_001 * (wide + 1), " ")]) })), { name: "SpecError", message: /too large/ });
  // Each says it's under the most, and together they aren't.
  await assert.rejects(readShapefile(zip(FILES, { size: 200_000_000 })), { name: "SpecError", message: /too large/ });
});

// Without the limits, this takes many minutes.
test("a small file can't keep the page busy", { timeout: 120_000 }, async () => {
  const ROW = dbf([{ NAME: "A", N: "1" }]), around = [[0, 0], [0, 10], ...Array.from({ length: 20_000 }, (_, i) => [i % 2 ? 4 : 6, 10]), [10, 10], [10, 0], [0, 0]], hole = [[5, 5], [5.1, 5], [5.1, 5.1], [5, 5]];
  await assert.rejects(readShapefile(zip({ "a.shp": shp([[around, around, ...Array(30_000).fill(hole)]]), "a.dbf": ROW })), { name: "SpecError", message: /too large/ });
  const { features } = await readShapefile(zip({ "a.shp": shp([[around, ...Array(30_000).fill(hole)]]), "a.dbf": ROW }));
  assert.equal(features[0]!.geometry!.coordinates[0]!.length, 30_001, "with one outside, every hole is in it");
  const latin = dbf([{ NAME: "?", N: "1" }], "latin1"); latin[latin.indexOf("?")] = 0xe9;
  await readShapefile(zip({ "a.shp": shp([[box(0, 0, 1, 1)]]), "a.dbf": latin, "a.cpg": Buffer.from("1".repeat(1_000_000) + "x") }));
});

test("a column can have any name, such as __proto__", async () => {
  const columns = Buffer.from(ROWS); columns.write("__proto__", 32);
  const data = await readShapefile(zip({ "a.shp": SHAPES, "a.dbf": columns }));
  assert.equal(Object.getPrototypeOf(data.features[0]!.properties), Object.prototype);
  assert.equal(placesFrom({ data, name: "__proto__", source: "Test", what: "ward" }).places[0]!.name, "Ring");
});

test("a file that can't be used says why", async () => {
  const flat = Buffer.from('PROJCS["WGS_1984_Web_Mercator",GEOGCS["GCS"]]'), whole = zip(FILES);
  for (const [given, why] of [
    ["wards.zip", /needs the bytes of a zip file/], [new Uint8Array(50), /isn't a zip file/], [zip({ "a.shp": SHAPES }), /no \.dbf file/], [zip({ "a.dbf": ROWS }), /no \.shp file/],
    [zip({ ...FILES, "wards/wards.prj": flat }), /in the projection WGS_1984_Web_Mercator, and a map needs degrees/], [zip({ ...FILES, "b.shp": SHAPES }), /more than one shapefile/], [zip({ "a.shp": shp([[box(0, 0, 1, 1)]], 3), "a.dbf": ROWS }), /points or lines/],
    [zip({ "a.shp": Buffer.from("not a shapefile at all"), "a.dbf": ROWS }), /isn't one/], [zip({ "a.shp": SHAPES.subarray(0, 180), "a.dbf": ROWS }), /ends before all of its shapes/], [zip({ "a.shp": SHAPES, "a.dbf": ROWS.subarray(0, 120) }), /ends before/],
    [zip(FILES, { size: 400_000_000 }), /too large/], [zip(FILES, { size: 10 }), /damaged/], [whole.map((n, i) => i > 60 && i < 120 ? 255 : n), /damaged/],
  ] as [unknown, RegExp][]) await assert.rejects(readShapefile(given as Uint8Array), { name: "SpecError", message: why }, String(why));
});
