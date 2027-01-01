// Makes playground/samples/settings.ts: whether each county is in a metro area, a smaller city's area, or neither.
// Run it again when the shapes in src/places change: node proof/make-settings.ts
import { writeFile } from "node:fs/promises";
import { atlasOf, onGlobe, type Place } from "../src/data/places.ts";
import { isInPlace } from "../src/data/spots.ts";
import { usCounties } from "../src/places/us-counties.ts";
import { usMetroAreas } from "../src/places/us-metro-areas.ts";

const STEPS = 15, areas = atlasOf(usMetroAreas).places.map((place, i) => ({ place, code: usMetroAreas.places[i]!.also!.some(name => name.endsWith(" Metro Area")) ? 0 : 1, counties: 0 }));
/** Points spread over the inside of a county. */
function inside(county: Place) {
  const ring = county.rings[county.main]!, lons = ring.map(([x, y]) => Math.atan2(y, x) * 180 / Math.PI), lats = ring.map(([, , z]) => Math.asin(z) * 180 / Math.PI);
  const along = (all: number[]) => { const least = Math.min(...all), most = Math.max(...all); return Array.from({ length: STEPS }, (_, i) => least + (most - least) * (i + 0.5) / STEPS); };
  return along(lons).flatMap(lon => along(lats).map(lat => onGlobe([lon, lat]))).filter(at => isInPlace(at, county));
}
let least = 1, most = 0;
/** An area is made of whole counties, so nearly all of a county is in one, or nearly none of it. */
const codes = atlasOf(usCounties).places.map(county => {
  const points = inside(county), found = areas.map(area => ({ area, share: points.filter(at => isInPlace(at, area.place)).length / points.length })).reduce((a, b) => b.share > a.share ? b : a);
  if (!points.length) throw new Error(`No point is inside ${county.name}.`);
  if (found.share <= 0.5) { most = Math.max(most, found.share); return 2; }
  least = Math.min(least, found.share); found.area.counties++;
  return found.area.code;
});
const empty = areas.filter(a => !a.counties).map(a => a.place.name);
if (least < 0.7 || most > 0.3 || empty.length) throw new Error(`It isn't clear enough: ${least}, ${most}, and no county for ${empty.join("; ") || "none"}.`);
await writeFile(new URL("../playground/samples/settings.ts", import.meta.url), `// Made by proof/make-settings.ts from the US Census Bureau's shapes for 2025. To change it, change that and run it again.
/** For each county, in the order of \`usCounties\`: 0 around an urban area of 50,000 people or more, 1 around one of 10,000 to 50,000, and 2 in neither. */
export const COUNTY_SETTINGS = "${codes.join("")}";
`);
console.log(`In a metro area, a smaller city's area and neither: ${[0, 1, 2].map(code => codes.filter(c => c === code).length).join(", ")}. At least ${Math.round(least * 100)}% of a county is in its area, and at most ${Math.round(most * 100)}% of any other.`);
