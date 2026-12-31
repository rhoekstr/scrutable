// Where the dots on a map go: each name's location, and the place it's in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAt, readSpots } from "../src/data/spots.ts";
import { placesFrom, type Places } from "../src/data/places.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { usStates } from "../src/places/us-states.ts";

const degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const;
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, city: { type: "category", label: "City" }, lat: { ...degrees, label: "Latitude" }, lon: { ...degrees, label: "Longitude" }, n: { type: "number", label: "Visits", format: ",.0f", across: "sum", overTime: "sum" } } };
type Row = [city: string, lat: number | null, lon: number | null];
const AT = { latitude: "lat", longitude: "lon" }, made = (...rows: Row[]) => table(spec, { month: rows.map(() => "2026-12"), city: rows.map(r => r[0]), lat: rows.map(r => r[1]), lon: rows.map(r => r[2]), n: rows.map(() => 1) });
const near = (places: Places, ...rows: Row[]) => [...readSpots("Visits", made(...rows), "city", AT, places).keys()];
const spots = (...rows: Row[]) => readSpots("Visits", made(...rows), "city", AT, usStates);
const homes = (...rows: Row[]) => Object.fromEntries([...spots(...rows)].map(([name, { home }]) => [name, home.name]));

test("each dot is in the place it's really in", () => {
  assert.deepEqual(homes(["Asheville", 35.6, -82.55], ["Kansas City, Kansas", 39.11, -94.68], ["Kansas City, Missouri", 39.1, -94.5], ["Anchorage", 61.22, -149.9], ["Honolulu", 21.31, -157.86], ["San Juan", 18.4, -66.06], ["Washington", 38.9, -77.02], ["Hagatna", 13.47, 144.75], ["Texarkana", 33.42, -94.1]),
    { Asheville: "North Carolina", "Kansas City, Kansas": "Kansas", "Kansas City, Missouri": "Missouri", Anchorage: "Alaska", Honolulu: "Hawaii", "San Juan": "Puerto Rico", Washington: "District of Columbia", Hagatna: "Guam", Texarkana: "Texas" });
});

test("a longitude past 180 is the same place, and a harbor just off a simple coast still counts", () => {
  assert.deepEqual(homes(["Attu", 52.9, 172.9], ["Attu again", 52.9, -187.1], ["Boston Harbor", 42.33, -70.95]), { Attu: "Alaska", "Attu again": "Alaska", "Boston Harbor": "Massachusetts" });
});

test("a dot just off the middle of a long straight side still counts, and goes to the closest place", () => {
  const square = placesFrom({ name: "name", source: "Test", what: "square", data: { features: [{ properties: { name: "A" }, geometry: { type: "Polygon", coordinates: [[[-101, 40], [-100, 40], [-100, 41], [-101, 41], [-101, 40]]] } }] } });
  assert.deepEqual(near(square, ["In", 40.5, -100.5], ["Just off", 39.999, -100.5], ["Far off", 39.8, -100.5]), ["In", "Just off"]);
  assert.deepEqual(homes(["El Paso", 31.76, -106.49]), { "El Paso": "Texas" });
});

test("dots that aren't in any place, or have no location, are left out for the chart to say", () => {
  assert.deepEqual(homes(["Toronto", 43.65, -79.38], ["Nowhere", 0, 0], ["Unknown", null, null], ["Half", 35, null], ["Boise", 43.62, -116.2]), { Boise: "Idaho" });
});

test("rows for one name can be a little apart, and not more", () => {
  assert.equal(spots(["Boise", 43.62, -116.2], ["Boise", null, null], ["Boise", 43.621, -116.201]).size, 1);
  for (const [a, b] of [[172.9, -187.1], [179.999, -179.999]] as const) assert.equal(spots(["Attu", 52.9, a], ["Attu", 52.9, b], ["Boise", 43.62, -116.2]).size, 2, "one place on both sides of the date line");
  assert.throws(() => spots(["Springfield", 39.8, -89.64], ["Springfield", 37.21, -93.29]), /"Springfield" in more than one place: 39.8, -89.64 and 37.21, -93.29/);
});

test("a shape with a stray point in it still finds its dots", () => {
  const square = [[-100, 35], [-90, 35], [-90, 45], [-100, 45], [-100, 35]], places = placesFrom({ data: { features: [{ properties: { name: "Box" }, geometry: { type: "Polygon", coordinates: [square, [[-95, 40]]] } }] }, name: "name", source: "Test", what: "box" });
  assert.equal(readSpots("Visits", made(["Omaha", 41.26, -95.94]), "city", AT, places).get("Omaha")!.home.name, "Box");
});

test("mistakes are refused with a reason", () => {
  assert.throws(() => spots(["Boise", -116.2, 43.62]), /isn't on a globe\. Check that "lat" and "lon" are in degrees/);
  assert.throws(() => spots(["Unknown", null, null], ["Half", 35, null]), /no row has both a "lat" and a "lon"/);
  assert.throws(() => spots(["Paris", 48.86, 2.35]), /has no dots on its map.*Paris/);
  assert.throws(() => spots(...Array.from({ length: 1001 }, (_, i): Row => [`City ${i}`, 40, -100])), /1,001 dots, and a map can have up to 1,000/);
  const check = (at: unknown) => () => checkAt("Visits", at, spec);
  assert.throws(check(true), /needs at: \{ latitude/); assert.throws(check({ latitude: "lat" }), /needs at/); assert.throws(check({ ...AT, zoom: 2 }), /needs at/); assert.throws(check(null), /needs at/);
  assert.throws(check({ latitude: "city", longitude: "lon" }), /"city" to say where its dots go, and it isn't a number column/);
  assert.throws(check({ latitude: "lat", longitude: "n" }), /"n" says where something is, so it can't be added up/);
  assert.throws(check({ latitude: "lat", longitude: "lat" }), /for both the latitude and the longitude/);
  assert.doesNotThrow(check(AT));
});
