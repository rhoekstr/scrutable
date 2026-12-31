// Which area each location is in, for maps that zoom from states to counties to dots.
import { test } from "node:test";
import assert from "node:assert/strict";
import { areasFor, areasIn, isPartOf } from "../src/data/areas.ts";
import { atlasOf, insetFor, isPlaces } from "../src/data/places.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { splitApart } from "../src/draw/globe.ts";
import { usCongress } from "../src/places/us-congress.ts";
import { usCounties } from "../src/places/us-counties.ts";
import { usMetroAreas } from "../src/places/us-metro-areas.ts";
import { usStates } from "../src/places/us-states.ts";

const degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const, AT = { latitude: "lat", longitude: "lon" };
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, site: { type: "category", label: "Site" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" } } };
const SITES: [string, number, number][] = [["Raleigh", 35.78, -78.64], ["Asheville", 35.6, -82.55], ["Raleigh", 35.78, -78.64], ["Dallas", 32.78, -96.8], ["Anchorage", 61.22, -149.9], ["Paris", 48.86, 2.35]];
const made = (sites = SITES) => table(spec, { month: sites.map(() => "2026-12"), site: sites.map(s => s[0]), lat: sites.map(s => s[1]), lon: sites.map(s => s[2]) });
const find = (name: string, places = usCounties) => atlasOf(places).find(name)!;

test("locations are all it takes to know the state and the county", () => {
  const { levels } = areasFor("Visits", made(), "site", AT, [usStates, usCounties]), rows = levels.map(({ coded }) => [...coded.codes].map(code => coded.names[code]));
  assert.deepEqual(rows[0], ["North Carolina", "North Carolina", "North Carolina", "Texas", "Alaska", "Not in any state"]);
  assert.deepEqual(rows[1], ["Wake County, North Carolina", "Buncombe County, North Carolina", "Wake County, North Carolina", "Dallas County, Texas", "Anchorage Municipality, Alaska", "Not in any county"]);
});

test("areas are worked out once for each table, and another level only adds what's new", () => {
  const data = made(), first = areasFor("A", data, "site", AT, [usStates, usCounties]), again = areasFor("B", data, "site", AT, [usStates, usCounties]), other = areasFor("C", data, "site", AT, [usStates, usCongress]);
  assert.deepEqual(first.levels.map((l, i) => l === again.levels[i]), [true, true]);
  assert.equal(other.levels[0], first.levels[0]); assert.notEqual(other.levels[1]!.column, first.levels[1]!.column);
  assert.notEqual(areasFor("A", made(), "site", AT, [usStates]).levels[0], first.levels[0], "new data is worked out again");
});

test("a county is part of its own state and not of the one next to it", () => {
  const states = atlasOf(usStates).places, own = (code: string) => atlasOf(usCounties).places.filter(p => isPartOf(p, find(code, usStates))).map(p => p.name);
  const carolina = own("NC");
  assert.equal(carolina.length, 100); assert.ok(carolina.every(name => name.endsWith(", North Carolina")));
  assert.equal(own("RI").length, 5);
  assert.deepEqual(states.filter(s => isPartOf(find("Kansas City, MO-KS", usMetroAreas), s)).map(s => s.name).sort(), ["Kansas", "Missouri"], "a metro area can be in two");
  // Every county in the state shows, with data or not.
  const areas = areasFor("A", made(), "site", AT, [usStates, usCounties]);
  assert.equal(areasIn(areas, 1, new Set(["North Carolina"])).size, 100);
});

test("locations that are nowhere near any shape are refused", () => {
  assert.throws(() => areasFor("Visits", made([["Paris", 48.86, 2.35]]), "site", AT, [usStates]), /"Visits" has no locations in any state\. Check that "lat" and "lon" are the right way around/);
});

test("more locations than a map with levels can have are refused, and the message says so", () => {
  const many = Array.from({ length: 20_001 }, (_, i): [string, number, number] => [`Site ${i}`, 40, -100]);
  assert.throws(() => areasFor("Visits", made(many), "site", AT, [usStates]), /20,001 dots, and a map with levels can have up to 20,000/);
});

test("the boundary files have every area, and the far states are in small maps", () => {
  for (const [places, many] of [[usStates, 56], [usCounties, 3235], [usMetroAreas, 935], [usCongress, 441]] as const) {
    assert.ok(isPlaces(places)); assert.equal(atlasOf(places).places.length, many); assert.equal(places.source, "US Census Bureau, 2025");
    assert.ok(places.apart!.every(name => insetFor(places, name).length > 0));
  }
  assert.equal(find("37183").name, "Wake County, North Carolina"); assert.equal(find("wake county, nc").name, "Wake County, North Carolina");
  assert.equal(find("NC-11", usCongress).name, "North Carolina, district 11");
  assert.equal(insetFor(usCounties, "Hawaii").length, 5, "the state, and not the county with the same name"); assert.equal(insetFor(usCounties, "Alaska").length, 30);
});

test("a closer look at a few places only looks at the land around them once", () => {
  // Thousands of counties have a hundred thousand points, and every step into a map with levels would go through them all again.
  const { places } = atlasOf(usStates), find = (name: string) => places.find(p => p.name === name)!, far = find("Oregon"), { rings } = far, view = { title: "Map", places: usStates };
  let asked = 0;
  Object.defineProperty(far, "rings", { configurable: true, get: () => { asked++; return rings; } });
  try {
    splitApart(view, [find("Ohio")]);
    const first = asked;
    assert.ok(first > 0);
    splitApart(view, [find("Texas")]); splitApart(view, [find("Ohio"), find("Iowa")]);
    assert.equal(asked, first);
  } finally { Object.defineProperty(far, "rings", { configurable: true, enumerable: true, writable: true, value: rings }); }
});
