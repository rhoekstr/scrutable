// A map with levels, such as states, then counties, then a dot for each location. Every level is a map of its own in the same card, and the filters say which one shows.
import { nameItem } from "./words.ts";
import { areasFor, noneOf, type Areas } from "../data/areas.ts";
import type { Answer } from "../data/answer.ts";
import type { Table } from "../data/table.ts";
import { questionFor, type AnyView } from "./view.ts";

/** What each level knows about the others. */
export type Zoom = {
  areas: Areas;
  /** Which level it is. The dots come after the last one. */
  at: number;
  /** How tall the first level is in this much room, so the card doesn't change its size. */
  frame: { high(wide: number, tall: number, rem: number): number };
};
/** The part of the map that shows. */
export type Where = {
  step: number;
  /** For each step so far, the areas it's a closer look at. The first one has none. */
  inside: (ReadonlySet<string> | undefined)[];
  /** The steps that another filter holds open, so there's no way back up from here. */
  held: Set<number>;
  /** The locations that aren't in any area at this level. */
  lost: string[];
};

/** Works out where every location is, and makes a view for each level. The table gets a column for each one, so choosing an area filters every chart. */
export function withLevels(views: AnyView[], table: Table): { views: AnyView[]; table: Table } {
  const columns = { ...table.spec.columns }, coded = { ...table.coded };
  const made = views.map((view): AnyView => {
    const { levels, by, at, ...rest } = view, { apart: _, regions: __, ...deeper } = rest;
    if (!levels) return view;
    questionFor(view, table); // Mistakes are refused before anything is worked out.
    if (table.spec.columns[by!]?.type !== "category") return view; // It's refused later, with the ones to choose from.
    const areas = areasFor(view.title, table, by!, at!, levels), frame: Zoom["frame"] = { high: () => 0 };
    const steps = areas.levels.map(({ places, column, coded: names }, i): AnyView => {
      columns[column] = { type: "category", label: places.what[0]!.toUpperCase() + places.what.slice(1) }; coded[column] = names;
      return { ...i ? deeper : rest, by: column, places, zoom: { areas, at: i, frame } };
    });
    const { places, homes } = areas.levels.at(-1)!;
    // The last level's areas are the land behind the dots.
    steps.push({ ...deeper, by: by!, at: at!, places, spots: new Map([...homes].map(([name, home]) => [name, { at: areas.points.get(name)!, home }])), zoom: { areas, at: levels.length, frame } });
    return { ...view, steps };
  });
  return { views: made, table: { ...table, spec: { ...table.spec, columns }, coded } };
}

/** Which level the filters lead to. Choosing an area goes into it, and so does any other filter that leaves one area with data. `canShow` says whether a level can be drawn for some areas. */
export function whereIn(steps: AnyView[], chosen: ReadonlyMap<string, ReadonlySet<string>>, locations: Answer, isMoment: boolean, canShow: (step: number, inside: ReadonlySet<string>) => boolean): Where {
  const { levels } = steps[0]!.zoom!.areas, own = new Set(levels.map(l => l.column)), names = locations.items.map(nameItem), isFiltered = !isMoment && [...chosen.keys()].some(column => !own.has(column));
  const inside: Where["inside"] = [undefined], held = new Set<number>();
  for (const { column, homes, places } of levels) {
    const picked = chosen.get(column), left = picked ?? (isFiltered ? new Set(names.map(name => homes.get(name)?.name ?? noneOf(places))) : undefined);
    if (!left || !picked && left.size !== 1 || left.has(noneOf(places)) || !canShow(inside.length, left)) break;
    if (!picked) held.add(inside.length);
    inside.push(left);
  }
  const step = inside.length - 1, above = levels[step - 1], level = levels[step], larger = inside[step];
  const lost = level ? names.filter(name => !level.homes.has(name) && (!larger || larger.has(above!.homes.get(name)?.name ?? ""))) : [];
  return { step, inside, held, lost };
}

/** For some areas at one level, the column of each level above it and the areas there that they're in. The dots have none, because any chart can choose a location. */
export function aboveOf(steps: AnyView[], at: number, names: string[]): [column: string, names: string[]][] {
  const { levels } = steps[0]!.zoom!.areas, inside = [...levels[at]?.homes ?? []].flatMap(([name, home]) => names.includes(home.name) ? [name] : []);
  return levels.slice(0, at).map(({ column, homes }) => [column, [...new Set(inside.flatMap(name => homes.get(name)?.name ?? []))]]);
}

/** More than one of something, such as "counties". */
const several = (what: string) => /[^aeiou]y$/.test(what) ? `${what.slice(0, -1)}ies` : /(s|x|z|ch|sh)$/.test(what) ? `${what}es` : `${what}s`;
/** The way back up: a name for each step, from the whole map to what's showing. */
export function trailOf(steps: AnyView[], { step, inside }: Where): string[] {
  const { levels } = steps[0]!.zoom!.areas;
  return Array.from({ length: step + 1 }, (_, i) => {
    if (!i) return `All ${several(levels[0]!.places.what)}`;
    const names = [...inside[i]!], above = i > 1 && inside[i - 1]!.size === 1 ? `, ${[...inside[i - 1]!][0]}` : "";
    // "Wake County, North Carolina" comes right after "North Carolina".
    return names.length > 1 ? `${names.length} ${several(levels[i - 1]!.places.what)}` : above && names[0]!.endsWith(above) ? names[0]!.slice(0, -above.length) : names[0]!;
  });
}
