// Makes src/places/us-states.ts from the us-atlas package, which has the US Census Bureau's boundaries.
// Run it only to change them: node proof/make-places.mjs <path to states-10m.json>
import { readFile, writeFile } from "node:fs/promises";

const KEEP = 0.0012; // Corners that matter less than this many square degrees go, unless a line would be left with too few.
const CODES = "Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,District of Columbia DC,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY,Puerto Rico PR,Guam GU,American Samoa AS,Commonwealth of the Northern Mariana Islands MP,United States Virgin Islands VI";
const codeOf = new Map(CODES.split(",").map(pair => [pair.slice(0, -3), pair.slice(-2)]));
const file = JSON.parse(await readFile(process.argv[2], "utf8")), { scale: [sx, sy], translate: [tx, ty] } = file.transform;
const degrees = file.arcs.map(arc => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]); });

/** Takes away the corner that makes the smallest triangle, again and again (Visvalingam's way). */
function simpler(line) {
  const isRing = line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1], least = isRing ? 4 : 2, points = [...line];
  const area = ([ax, ay], [bx, by], [cx, cy]) => Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2 * Math.cos(by * Math.PI / 180);
  while (points.length > least) {
    let at = -1, smallest = isRing && points.length <= 6 ? 0 : KEEP;
    for (let i = 1; i < points.length - 1; i++) { const a = area(points[i - 1], points[i], points[i + 1]); if (a < smallest) { smallest = a; at = i; } }
    if (at < 0) break;
    points.splice(at, 1);
  }
  return points;
}
const ROUND = 100, used = new Set(), sizeOf = ring => { const line = ring.flatMap(a => a < 0 ? degrees[~a].toReversed() : degrees[a]); let sum = 0; line.forEach(([x, y], i) => { const [u, v] = line[(i + 1) % line.length]; sum += x * v - u * y; }); return Math.abs(sum) / 2; };
const places = file.objects.states.geometries.map(({ properties: { name }, type, arcs, id }) => {
  const all = (type === "Polygon" ? [arcs] : arcs).map(polygon => ({ polygon, size: sizeOf(polygon[0]) })).sort((a, b) => b.size - a.size);
  // Very small islands go, unless the place has nothing larger.
  const polygons = all.filter(({ size }, i) => !i || size > Math.min(0.02, all[0].size * 0.02)).map(p => p.polygon);
  polygons.flat(2).forEach(a => used.add(a < 0 ? ~a : a));
  const short = name.replace("Commonwealth of the ", "").replace("United States Virgin", "US Virgin");
  return { name: short, code: codeOf.get(name), also: [id, ...(short === name ? [] : [name])], polygons };
}).sort((a, b) => a.name.localeCompare(b.name, "en"));
const order = [...used].sort((a, b) => a - b), placeOf = new Map(order.map((a, i) => [a, i])), renumber = a => a < 0 ? ~placeOf.get(~a) : placeOf.get(a);
const lines = order.map(a => { let x = 0, y = 0; return simpler(degrees[a]).map(([lon, lat]) => [Math.round(lon * ROUND), Math.round(lat * ROUND)]).filter(([lon, lat], i, all) => !i || i === all.length - 1 || lon !== all[i - 1][0] || lat !== all[i - 1][1]).flatMap(([lon, lat]) => { const step = [lon - x, lat - y]; x = lon; y = lat; return step; }).join(" "); });
await writeFile(new URL("../src/places/us-states.ts", import.meta.url), `// Made by proof/make-places.mjs. To change it, change that and run it again.
/*! State shapes from us-atlas 3.0.1, made from the US Census Bureau's 2017 cartographic boundary files. Its license, which has to stay with it:
Copyright 2013-2019 Michael Bostock

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE. */
import type { Places } from "../data/places.ts";

/** The states, the District of Columbia and the territories of the United States. */
export const usStates: Places = {
  source: "US Census Bureau, 2017 (us-atlas)", what: "state",
  apart: ["Alaska", "Hawaii", "Puerto Rico", "US Virgin Islands", "Guam", "Northern Mariana Islands", "American Samoa"],
  // The four regions of the US Census Bureau. The territories aren't in any of them.
  regions: {
    Northeast: ["CT", "ME", "MA", "NH", "RI", "VT", "NJ", "NY", "PA"],
    Midwest: ["IL", "IN", "MI", "OH", "WI", "IA", "KS", "MN", "MO", "NE", "ND", "SD"],
    South: ["DE", "DC", "FL", "GA", "MD", "NC", "SC", "VA", "WV", "AL", "KY", "MS", "TN", "AR", "LA", "OK", "TX"],
    West: ["AZ", "CO", "ID", "MT", "NV", "NM", "UT", "WY", "AK", "CA", "HI", "OR", "WA"],
  },
  // Everyone knows this map by heart, so it's laid out by hand, with neighbors on the right side of each other. Every second row of hexagons is half a tile to the right.
  tiles: {
    hexagons: [
      ". . . . . . . . . ME",
      ". . . . . . . VT NH .",
      ". WA MT ND MN . MI NY MA RI",
      "OR ID WY SD IA WI OH PA CT .",
      "CA NV UT CO NE IL IN WV NJ .",
      ". AZ NM KS MO KY VA MD DE .",
      ". . . . OK AR TN NC DC .",
      ". . . TX LA MS AL GA SC .",
      ". . . . . . . FL . .",
    ],
    squares: [
      ". . . . . . . . . . ME",
      ". . . . . . . . . VT NH",
      ". WA MT ND MN . . . NY MA RI",
      "OR ID WY SD IA WI MI OH PA NJ CT",
      "CA NV UT CO NE IL IN WV MD DE .",
      ". . AZ NM KS MO KY VA DC . .",
      ". . . . OK AR TN NC SC . .",
      ". . . . TX LA MS AL GA . .",
      ". . . . . . . . FL . .",
    ],
  },
  each: ${ROUND},
  lines: ${JSON.stringify(lines.join("|"))},
  places: [
${places.map(({ name, code, also, polygons }) => `    { name: ${JSON.stringify(name)}, code: ${JSON.stringify(code)}, also: ${JSON.stringify(also)}, shapes: ${JSON.stringify(polygons.map(p => p.map(ring => ring.map(renumber))))} },`).join("\n")}
  ],
};
`);
console.log(lines.length, "lines", lines.reduce((n, l) => n + l.split(" ").length / 2, 0), "points");
