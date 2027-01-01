// A map that goes from states to counties to a bar for each city, from the names of places, with bars beside it that go where it goes.
import "@awrylabs/scrutable/map";
import { usCounties } from "@awrylabs/scrutable/us-counties";
import { usStates } from "@awrylabs/scrutable/us-states";
import { dashboard, table } from "@awrylabs/scrutable";

// A county needs its state in its name, because two states can have counties with the same name.
const libraries = [
  { state: "North Carolina", county: "Buncombe County, North Carolina", city: "Asheville", kind: "In person", visits: 41200 },
  { state: "North Carolina", county: "Buncombe County, North Carolina", city: "Asheville", kind: "Online", visits: 18800 },
  { state: "North Carolina", county: "Buncombe County, North Carolina", city: "Black Mountain", kind: "In person", visits: 6100 },
  { state: "North Carolina", county: "Buncombe County, North Carolina", city: "Weaverville", kind: "In person", visits: 4700 },
  { state: "North Carolina", county: "Wake County, North Carolina", city: "Raleigh", kind: "In person", visits: 88300 },
  { state: "North Carolina", county: "Wake County, North Carolina", city: "Raleigh", kind: "Online", visits: 61500 },
  { state: "North Carolina", county: "Wake County, North Carolina", city: "Garner", kind: "In person", visits: 12900 },
  { state: "South Carolina", county: "Greenville County, South Carolina", city: "Greenville", kind: "In person", visits: 52600 },
  { state: "South Carolina", county: "Greenville County, South Carolina", city: "Mauldin", kind: "Online", visits: 9400 },
  { state: "Tennessee", county: "Knox County, Tennessee", city: "Knoxville", kind: "In person", visits: 57700 },
  { state: "Tennessee", county: "Knox County, Tennessee", city: "Farragut", kind: "Online", visits: 8300 },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Library visits",
  table: table({
    source: "State libraries", asOf: "2026-12-31",
    columns: {
      state: { type: "category", label: "State" },
      county: { type: "category", label: "County" },
      city: { type: "category", label: "City" },
      kind: { type: "category", label: "Kind of visit" },
      visits: { type: "number", label: "Visits", format: ",.0f" },
    },
  }, libraries),
  views: [
    // `by` has the places of the last layer with shapes. Cities have no shapes, so the last layer is bars.
    { kind: "map", title: "Visits, from states to cities", value: "visits", by: "county", layers: [{ places: usStates }, { places: usCounties }, { bars: "city" }], width: "full" },
    // These are split by one of the map's layers, so they go from states to counties to cities with it. {level} says which.
    { kind: "bars", title: "{level} with the most visits", value: "visits", by: "state" },
    { kind: "bars", title: "Kinds of visit", value: "visits", by: "kind" },
  ],
});
