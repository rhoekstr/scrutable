// A map of your own districts, from GeoJSON with their shapes and a number for each.
import { placesFrom } from "@awrylabs/scrutable/map";
import { dashboard, table } from "@awrylabs/scrutable";

const square = (name: string, code: string, west: number, south: number) => ({ type: "Feature", properties: { DISTRICT: name, CODE: code }, geometry: { type: "Polygon", coordinates: [[[west, south], [west, south + 0.1], [west + 0.1, south + 0.1], [west + 0.1, south], [west, south]]] } });
const shapes = { type: "FeatureCollection", features: [square("Hillside", "HS", -83.3, 35.4), square("Riverbend", "RB", -83.2, 35.4), square("Old Town", "OT", -83.3, 35.3), square("Mill Creek", "MC", -83.2, 35.3)] }; // await (await fetch("districts.json")).json();

// For a shapefile, use data: await readShapefile(await (await fetch("districts.zip")).arrayBuffer()). It's in the same import.
const districts = placesFrom({ data: shapes, name: "DISTRICT", code: "CODE", source: "City of Example, 2026", what: "district" });

const permits = [{ district: "Hillside", permits: 84 }, { district: "Riverbend", permits: 131 }, { district: "Old Town", permits: 57 }, { district: "Mill Creek", permits: 23 }]; // A code, such as "HS", works too, and then people read that.

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Building permits",
  table: table({
    source: "Permit office", asOf: "2026-12-31", date: "month",
    columns: { month: { type: "date", label: "Month" }, district: { type: "category", label: "District" }, permits: { type: "number", label: "Permits", format: ",.0f", overTime: "sum" } },
  }, permits.map(row => ({ ...row, month: "2026-12" }))),
  views: [
    { kind: "map", title: "Permits in each district", value: "permits", by: "district", places: districts },
    { kind: "bars", title: "Largest first", value: "permits", by: "district" },
  ],
});
