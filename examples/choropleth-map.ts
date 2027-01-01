// A choropleth map of states that opens into a dot for each place, and bars that follow it, from places with a latitude and longitude.
import "@awrylabs/scrutable/map";
import { usStates } from "@awrylabs/scrutable/us-states";
import { dashboard, table } from "@awrylabs/scrutable";

const clinics = [
  { clinic: "Asheville", state: "NC", lat: 35.595, lon: -82.551, visits: 5120, seen: 4890 },
  { clinic: "Sylva", state: "NC", lat: 35.374, lon: -83.226, visits: 1310, seen: 1275 },
  { clinic: "Greenville", state: "SC", lat: 34.852, lon: -82.394, visits: 4025, seen: 3610 },
  { clinic: "Knoxville", state: "TN", lat: 35.961, lon: -83.921, visits: 6240, seen: 5702 },
  { clinic: "Johnson City", state: "TN", lat: 36.313, lon: -82.353, visits: 1985, seen: 1900 },
];

const degrees = { type: "number", format: ".2f", across: "none", overTime: "all" } as const; // "none" is for a number that means nothing when it's added up.

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Clinic visits",
  table: table({
    source: "Clinic network", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      clinic: { type: "category", label: "Clinic" },
      state: { type: "category", label: "State" },
      lat: { ...degrees, label: "Latitude" },
      lon: { ...degrees, label: "Longitude" },
      visits: { type: "number", label: "Visits", format: ",.0f", overTime: "sum" },
      seen: { type: "number", label: "Seen the same day", format: ",.0f", overTime: "sum" },
    },
    rates: { sameDay: { label: "Seen the same day", format: ".0%", divide: ["seen", "visits"] } },
  }, clinics.map(clinic => ({ ...clinic, month: "2026-12" }))),
  views: [
    // Each clinic is in the state its location is in. Choose a state, and the map goes into it.
    { kind: "map", title: "Visits", value: "visits", by: "clinic", at: { latitude: "lat", longitude: "lon" }, layers: [{ places: usStates }, { dots: true }], width: "full" },
    { kind: "bars", title: "Visits by state", value: "visits", by: "state" },
    { kind: "bars", title: "Seen the same day", value: "sameDay", by: "clinic", target: { min: 0.9 } },
  ],
});
