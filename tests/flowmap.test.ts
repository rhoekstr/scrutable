// What goes from place to place, before it's drawn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { STATUS, type Answer } from "../src/data/answer.ts";
import { pack } from "../src/data/counter.ts";
import { flowsFor } from "../src/data/flows.ts";
import { placesFrom } from "../src/data/places.ts";
import { checkFilter, groupsIn, keeps } from "../src/data/filter.ts";
import { table, type CodedColumn, type TableSpec } from "../src/data/table.ts";
import { arrowFor, tally } from "../src/draw/flows.ts";
import { usCounties } from "../src/places/us-counties.ts";
import { usStates } from "../src/places/us-states.ts";

const degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const, AT = { latitude: "lat", longitude: "lon" }, TO = { latitude: "lat2", longitude: "lon2" };
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: { month: { type: "date", label: "Month" }, from: { type: "category", label: "From" }, to: { type: "category", label: "To" }, lat: { ...degrees, label: "Lat" }, lon: { ...degrees, label: "Lon" }, lat2: { ...degrees, label: "Lat 2" }, lon2: { ...degrees, label: "Lon 2" } } };
const SITES: Record<string, [number, number]> = { Raleigh: [35.78, -78.64], Asheville: [35.6, -82.55], Dallas: [32.78, -96.8], Paris: [48.86, 2.35] };
const made = (pairs: [string, string][], sites = SITES) => table(spec, { month: pairs.map(() => "2026-12"), from: pairs.map(p => p[0]), to: pairs.map(p => p[1]), lat: pairs.map(p => sites[p[0]]?.[0] ?? 0), lon: pairs.map(p => sites[p[0]]?.[1] ?? 0), lat2: pairs.map(p => sites[p[1]]?.[0] ?? 0), lon2: pairs.map(p => sites[p[1]]?.[1] ?? 0) });
const rowsOf = ({ codes, names }: { codes: ArrayLike<number>; names: string[] }) => Array.from(codes, c => names[c]);

test("each row has a pair of places, on every layer", () => {
  const { layers, own } = flowsFor("Trips", made([["Raleigh", "Dallas"], ["Raleigh", "Asheville"], ["Dallas", "Raleigh"], ["Paris", "Dallas"]]), { by: "from", to: "to", at: AT, toAt: TO }, [usStates, usCounties]);
  assert.deepEqual(rowsOf(layers[0]!.coded), ["North Carolina → Texas", "North Carolina → North Carolina", "Texas → North Carolina", "Not in any state → Texas"]);
  assert.deepEqual(rowsOf(layers[1]!.coded)[1], "Wake County, North Carolina → Buncombe County, North Carolina");
  assert.deepEqual(rowsOf(own!.coded)[0], "Raleigh → Dallas");
  assert.deepEqual(layers[0]!.coded.members, [["North Carolina", "Texas"], ["North Carolina"], ["Texas", "North Carolina"], ["Not in any state", "Texas"]]);
  // Choosing a place keeps what starts there, ends there or stays there.
  assert.deepEqual(keeps(layers[0]!.coded, new Set(["North Carolina"])), [true, true, true, false]);
  assert.deepEqual(groupsIn(layers[0]!.coded), ["North Carolina", "Not in any state", "Texas"]);
});

test("places can be named in the data, with codes in one column and names in the other", () => {
  const { layers } = flowsFor("Trips", made([["NC", "Texas"], ["TX", "North Carolina"], ["TX", "Texas"], ["TX", "Atlantis"]]), { by: "from", to: "to" }, [usStates]);
  assert.deepEqual(rowsOf(layers[0]!.coded), ["North Carolina → Texas", "Texas → North Carolina", "Texas → Texas", "Texas → Atlantis"]);
  const two = flowsFor("Trips", made([["Wake County, North Carolina", "Dallas County, Texas"]]), { by: "from", to: "to" }, [usStates, usCounties]);
  assert.deepEqual(two.layers.map(l => rowsOf(l.coded)), [["North Carolina → Texas"], ["Wake County, North Carolina → Dallas County, Texas"]]);
  assert.throws(() => flowsFor("Trips", made([["Mars", "Venus"]]), { by: "from", to: "to" }, [usStates]), /"Trips" has no places in any state\. Its places have names like "Alabama".*the data has "Mars", "Venus"/);
});

test("two maps of the same places share a column, so choosing a place filters both", () => {
  const data = made([["Raleigh", "Dallas"]]), ends = { by: "from", to: "to", at: AT, toAt: TO }, first = flowsFor("A", data, ends, [usStates]), again = flowsFor("B", data, ends, [usStates]), more = flowsFor("C", data, ends, [usStates, usCounties]);
  assert.equal(first.layers[0], again.layers[0]); assert.equal(more.layers[0], first.layers[0]);
  assert.notEqual(flowsFor("D", made([["Raleigh", "Dallas"]]), ends, [usStates]).layers[0], first.layers[0], "new data is worked out again");
});

test("two sets of shapes with the same word for one keep their own answers", () => {
  const box = (name: string, west: number) => ({ properties: { name }, geometry: { type: "Polygon", coordinates: [[[west, 41], [west, 42], [west + 1, 42], [west + 1, 41], [west, 41]]] } });
  const zones = (nebraska: string, iowa: string) => placesFrom({ data: { features: [box(nebraska, -100), box(iowa, -94)] }, name: "name", source: "Test", what: "zone" });
  const data = made([["Z1", "Z2"]]), first = flowsFor("A", data, { by: "from", to: "to" }, [usStates, zones("Z1", "Z2")]), moved = flowsFor("B", data, { by: "from", to: "to" }, [usStates, zones("Z2", "Z1")]);
  assert.deepEqual([first, moved].map(f => f.layers[0]!.coded.names), [["Nebraska → Iowa"], ["Iowa → Nebraska"]]);
});

test("one name can't be in two places, and there's a limit on how many pairs", () => {
  const moved = table(spec, { month: ["2026-12"], from: ["A"], to: ["A"], lat: [35], lon: [-80], lat2: [40], lon2: [-90] });
  assert.throws(() => flowsFor("Trips", moved, { by: "from", to: "to", at: AT, toAt: TO }, [usStates]), /"Trips" has "A" in one place where things start and in another where they end/);
  const many = Array.from({ length: 50_001 }, (_, i): [string, string] => [`S${i % 250}`, `S${Math.floor(i / 250)}`]);
  assert.throws(() => flowsFor("Trips", made(many, Object.fromEntries(many.flat().map(n => [n, [40, -100] as [number, number]]))), { by: "from", to: "to", at: AT, toAt: TO }, [usStates]), /"Trips" has 50,001 pairs of places, and a map can have up to 50,000/);
});

test("a place's net is what came in minus what went out, without what stayed", () => {
  const answer = (rows: [string[], number, number?][]) => ({ items: rows.map(([groups]) => ({ name: groups.join(" → "), groups })), values: Float64Array.from(rows, r => r[1]), status: Uint8Array.from(rows, r => r[2] ?? 0) }) as Pick<Answer, "items" | "values" | "status">;
  const { places } = tally(answer([[["A", "B"], 10], [["B", "A"], 4], [["A"], 7], [["C", "A"], NaN, STATUS.hidden]])), by = new Map(places.map(p => [p.name, p]));
  assert.deepEqual(places.map(p => p.name), ["B", "A", "C"]);
  const { in: into, out, stay, net } = by.get("A")!, c = by.get("C")!;
  assert.deepEqual([into.sum, out.sum, stay.sum, net.sum], [4, 10, 7, -6]); assert.deepEqual([into.isPart, out.isPart, stay.isPart, net.isPart], [true, false, false, true], "only what a missing number is part of");
  assert.equal(by.get("B")!.net.isPart, false); assert.ok(c.out.isHidden && !c.out.many && c.net.isHidden && !c.in.isPart);
});

test("the arrow back bends the other way, and both stay clear of the names at their ends", () => {
  const there = arrowFor([0, 0], [100, 0], 10, 10, 4), back = arrowFor([100, 0], [0, 0], 10, 10, 4), middle = (a: typeof there) => a.points[16]![1];
  assert.ok(middle(there) * middle(back) < 0 && Math.abs(middle(there)) > 10);
  for (const [x] of there.points) assert.ok(x > 8 && x < 92, String(x));
  const near = arrowFor([0, 0], [6, 0], 10, 10, 4);
  assert.ok(near.points.every(p => p.every(Number.isFinite)) && !/NaN/.test(near.line + near.head), "two places that nearly touch");
  assert.ok(!/NaN/.test(arrowFor([5, 5], [5, 5], 10, 10, 4).line));
});

test("a worker sends the codes of pairs, and not their names", () => {
  const items = [{ name: "A → B", groups: ["A", "B"], code: 4 }, { name: "C → A", groups: ["C", "A"], code: 0 }, { others: 2 }], [sent, plain, same] = pack([{ items } as unknown as Answer, { items: [{ name: "Ohio" }] } as unknown as Answer, null]);
  assert.deepEqual([sent!.items, sent!.pairs], [[{ others: 2 }], Uint32Array.from([4, 0])]); assert.deepEqual(plain!.items, [{ name: "Ohio" }]); assert.equal(same, null);
});

test("a place named like a pair is only itself", () => {
  const pairs = { names: ["A → B → C", "A → B"], members: [["A → B", "C"], ["A", "B"]], codes: new Uint8Array(2), isFlow: true } as unknown as CodedColumn, check = (name: string) => checkFilter({ kind: "keep", column: "way", names: [name] }, { dates: ["2026-12"], coded: { way: pairs } });
  assert.deepEqual(keeps(pairs, new Set(["A → B"])), [true, false]);
  assert.doesNotThrow(() => check("A → B")); assert.throws(() => check("A → B → C"), /has no "A → B → C"/);
});

test("a map that works out the states and one whose data names them share one filter", () => {
  const trips = [["Wake County, North Carolina", "Dallas County, Texas"], ["Dallas County, Texas", "Harris County, Texas"], ["Wake County, North Carolina", "Harris County, Texas"]], state = (county: string) => county.slice(county.lastIndexOf(", ") + 2), category = (label: string) => ({ type: "category", label }) as const;
  const both = (last: string) => table({ source: "Test", asOf: "2026-12-31", date: "day", columns: { day: { type: "date", label: "Day" }, from: category("From"), to: category("To"), left: category("Left"), arrived: category("Arrived") } },
    { day: trips.map(() => "2026-12-01"), from: trips.map(t => t[0]!), to: trips.map(t => t[1]!), left: trips.map(t => state(t[0]!)), arrived: [...trips.slice(1).map(t => state(t[1]!)), last] });
  const columnIn = (all: ReturnType<typeof both>) => [flowsFor("One", all, { by: "from", to: "to" }, [usStates, usCounties]), flowsFor("Two", all, { by: "left", to: "arrived" }, [usStates])].map(f => f.layers[0]!.column);
  const [one, two] = columnIn(both("Texas")), [three, four] = columnIn(both("Ohio"));
  assert.equal(one, two); assert.notEqual(three, four);
});
