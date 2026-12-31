// Makes the files in src/places from the US Census Bureau's boundary files, which are public domain.
// Run it only to change them: node proof/make-places.mjs <folder with the zips>
// The zips are at https://www2.census.gov/geo/tiger/GENZ2025/shp/, and FILES has their names.
import { readFile, writeFile } from "node:fs/promises";
import { readShapefile } from "../src/data/shapefile.ts";

const YEAR = 2025, STATE_CODES = new Map(), short = name => name.replace("Commonwealth of the ", "").replace("United States Virgin", "US Virgin");
/** `keep` is how much detail stays: corners that matter less than this share of the smallest place beside them go, and never more than `most` square degrees. `round` is steps in a degree. */
const FILES = [
  { zip: "state_5m", file: "us-states", constant: "usStates", what: "state", about: "The states, the District of Columbia and the territories of the United States.", keep: 1 / 4000, most: 0.0008, round: 200,
    read: p => ({ name: short(p.NAME), code: p.STUSPS, also: [p.GEOID, ...(short(p.NAME) === p.NAME ? [] : [p.NAME])] }) },
  { zip: "county_5m", file: "us-counties", constant: "usCounties", what: "county", about: "The counties of the United States, and what other states have in their place, such as parishes.", keep: 1 / 3000, most: 0.0004, round: 500,
    read: p => ({ name: `${p.NAMELSAD}, ${short(p.STATE_NAME)}`, code: p.NAME, also: [p.GEOID, `${p.NAMELSAD}, ${p.STUSPS}`], state: p.STUSPS }) },
  { zip: "cbsa_5m", file: "us-metro-areas", constant: "usMetroAreas", what: "metro area", about: "The metropolitan and micropolitan areas of the United States, which are counties around a city.", keep: 1 / 400, most: 0.002, round: 200,
    read: p => ({ name: p.NAME, code: p.NAME.split(/[-,/]/)[0], also: [p.GEOID, p.NAMELSAD], state: p.NAME.split(", ")[1] }) },
  { zip: "cd119_5m", file: "us-congress", constant: "usCongress", what: "congressional district", about: "The districts of the 119th US Congress.", keep: 1 / 400, most: 0.002, round: 200,
    read: p => { const state = STATE_CODES.get(p.STATEFP), number = p.CD119FP, isWhole = number === "00" || number === "98"; return { name: isWhole ? `${state.name}, at large` : `${state.name}, district ${Number(number)}`, code: `${state.code}-${isWhole ? "AL" : number}`, also: [p.GEOID], state: state.code }; } },
];
const APART = { AK: "Alaska", HI: "Hawaii", PR: "Puerto Rico", VI: "US Virgin Islands", GU: "Guam", MP: "Northern Mariana Islands", AS: "American Samoa" };
const STATES = `
  apart: [${Object.values(APART).map(name => `"${name}"`).join(", ")}],
  // The four regions of the US Census Bureau. The territories aren't in any of them.
  regions: {
    Northeast: ["CT", "ME", "MA", "NH", "RI", "VT", "NJ", "NY", "PA"],
    Midwest: ["IL", "IN", "MI", "OH", "WI", "IA", "KS", "MN", "MO", "NE", "ND", "SD"],
    South: ["DE", "DC", "FL", "GA", "MD", "NC", "SC", "VA", "WV", "AL", "KY", "MS", "TN", "AR", "LA", "OK", "TX"],
    West: ["AZ", "CO", "ID", "MT", "NV", "NM", "UT", "WY", "AK", "CA", "HI", "OR", "WA"],
  },`;

/** Every place in a far state goes in one small map. */
function groupsOf(all) {
  const groups = Object.entries(APART).map(([state, name]) => [name, all.filter(p => p.state === state).map(p => p.also[0])]).filter(([, own]) => own.length);
  return `\n  apart: ${JSON.stringify(groups.map(([name]) => name))},\n  groups: ${JSON.stringify(Object.fromEntries(groups))},`;
}

const sizeOf = ring => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0)) / 2;
/** Takes away the corner that makes the smallest triangle, again and again (Visvalingam's way). */
function simpler(line, keep) {
  const isRing = line[0].join() === line.at(-1).join(), least = isRing ? 4 : 2, points = line.map(([x, y]) => ({ x, y })), scale = Math.cos(line[0][1] * Math.PI / 180);
  const area = i => { const [a, b, c] = [points[i - 1], points[i], points[i + 1]]; return Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2 * scale; };
  points.forEach((p, i) => { p.area = i && i < points.length - 1 ? area(i) : Infinity; });
  while (points.length > least) {
    let at = 0;
    for (let i = 1; i < points.length - 1; i++) if (points[i].area < points[at].area) at = i;
    if (!(points[at].area < keep)) break;
    const { area: gone } = points[at];
    points.splice(at, 1);
    // One beside it never counts for less than the one that went, or a slow curve would go a corner at a time.
    for (const i of [at - 1, at]) if (i > 0 && i < points.length - 1) points[i].area = Math.max(gone, area(i));
  }
  return points.map(({ x, y }) => [x, y]);
}

for (const { zip, file, constant, what, about, keep, most, round, read } of FILES) {
  const { features } = await readShapefile(await readFile(`${process.argv[2]}/cb_${YEAR}_us_${zip}.zip`));
  const all = features.filter(f => f.geometry && !/ZZ$/.test(f.properties.GEOID)).map(({ properties, geometry }) => {
    const sized = geometry.coordinates.map(polygon => ({ polygon, size: sizeOf(polygon[0]) })).sort((a, b) => b.size - a.size);
    // Very small islands go, unless the place has nothing larger.
    return { ...read(properties), size: sized[0].size, polygons: sized.filter(({ size }, i) => !i || size > Math.min(0.02, sized[0].size * 0.02)).map(p => p.polygon) };
  }).sort((a, b) => a.name.localeCompare(b.name, "en"));
  if (file === "us-states") for (const { name, code, also: [id] } of all) STATE_CODES.set(id, { name, code });

  // Neighbors have the same corners along their border. A line starts wherever a corner has other corners beside it in another ring, so every border is one line that both share.
  const beside = new Map(), key = p => p.join(), rings = all.flatMap(p => p.polygons.flat());
  for (const ring of rings) for (let i = 0; i < ring.length - 1; i++) {
    const at = key(ring[i]), pair = [key(ring[(i || ring.length - 1) - 1]), key(ring[i + 1])].sort().join(" "), was = beside.get(at);
    beside.set(at, was === undefined || was === pair ? pair : "");
  }
  const lines = [], known = new Map(), cut = (ring, size) => {
    const open = ring.slice(0, -1), corner = open.findIndex(p => beside.get(key(p)) === "");
    // A ring that shares all of itself with another, such as a city inside a county, starts from the same corner in both.
    const first = corner < 0 ? open.reduce((a, p, i) => key(p) < key(open[a]) ? i : a, 0) : corner, turned = [...open.slice(first), ...open.slice(0, first)], parts = [];
    let line = [turned[0]];
    for (const p of [...turned.slice(1), turned[0]]) { line.push(p); if (p === turned[0] || beside.get(key(p)) === "") { parts.push(line); line = [p]; } }
    return parts.map(part => {
      const words = part.map(key), forward = words.join(" "), back = words.toReversed().join(" "), at = known.get(forward) ?? known.get(back);
      if (at !== undefined) { lines[at].size = Math.min(lines[at].size, size); return known.has(forward) ? at : ~at; }
      known.set(forward, lines.length); lines.push({ part, size });
      return lines.length - 1;
    });
  };
  const places = all.map(({ name, code, also, size, polygons }) => ({ name, code, also, shapes: polygons.map(p => p.map(ring => cut(ring, size))) }));
  let points = 0;
  const packed = lines.map(({ part, size }) => {
    let x = 0, y = 0;
    const steps = simpler(part, Math.min(most, size * keep)).map(([lon, lat]) => [Math.round(lon * round), Math.round(lat * round)]).filter(([lon, lat], i, all) => !i || i === all.length - 1 || lon !== all[i - 1][0] || lat !== all[i - 1][1]);
    points += steps.length;
    return steps.flatMap(([lon, lat]) => { const step = [lon - x, lat - y]; x = lon; y = lat; return step; }).join(" ");
  });
  await writeFile(new URL(`../src/places/${file}.ts`, import.meta.url), `// Made by proof/make-places.mjs. To change it, change that and run it again.
import type { Places } from "../data/places.ts";

/** ${about} */
export const ${constant}: Places = {
  source: "US Census Bureau, ${YEAR}", what: "${what}",${file === "us-states" ? STATES : groupsOf(all)}
  each: ${round},
  lines: ${JSON.stringify(packed.join("|"))},
  places: [
${places.map(p => `    ${JSON.stringify(p)},`).join("\n")}
  ],
};
`);
  console.log(file, places.length, "places,", lines.length, "lines,", points, "points");
}
