// A map stack: maps on top of each other, such as states, then counties as hexagons, then a dot for each location. Every layer is a map of its own in the same card, and the filters say which one shows.
import { several, upper } from "./words.ts";
import { areasFor, noneOf, type Areas } from "../data/areas.ts";
import { isOthers, type Answer } from "../data/answer.ts";
import { flowsFor } from "../data/flows.ts";
import type { Table } from "../data/table.ts";
import { questionFor, type AnyView } from "./view.ts";

/** What each layer knows about the others. */
export type Zoom = {
  areas: Areas;
  /** Which layer it is. The dots come after the last one with areas. */
  layer: number;
  /** True for the locations of a stack without a layer of dots. They're counted, to know which areas have any, and never drawn. */
  isHidden?: boolean;
  /** How tall the first layer is in this much room, so the card doesn't change its size. */
  frame: { high(wide: number, tall: number, rem: number): number };
};
/** The part of the map that shows. */
export type Where = {
  step: number;
  /** For each step so far, the areas it's a closer look at. The first one has none. */
  inside: (ReadonlySet<string> | undefined)[];
  /** The steps that another filter holds open, so there's no way back up from here. */
  held: Set<number>;
  /** The locations that aren't in any area on this layer. */
  lost: string[];
};

/** Works out where every location is, and makes a view for each layer. The table gets a column for each one, so choosing an area filters every chart. */
export function withLayers(views: AnyView[], table: Table): { views: AnyView[]; table: Table } {
  const columns = { ...table.spec.columns }, coded = { ...table.coded };
  const made = views.map((view): AnyView => {
    const { layers, by, at, to, toAt, ...rest } = view;
    if (!layers) return view;
    questionFor(view, table); // Mistakes are refused before anything is worked out.
    if (table.spec.columns[by!]?.type !== "category") return view; // It's refused later, with the ones to choose from.
    const flow = to !== undefined && { to, toAt }, dots = layers.find(layer => layer.dots), look: object = { ...dots, dots: undefined };
    const filled = layers.flatMap(layer => layer.dots ? [] : [layer]), shapes = filled.length ? filled.map(layer => layer.places) : [dots!.places!];
    const flows = flow && flowsFor(view.title, table, { by: by!, to: flow.to, at, toAt }, shapes), areas = flows || areasFor(view.title, table, by!, at, shapes), frame: Zoom["frame"] = { high: () => 0 };
    const steps = filled.map((layer, i): AnyView => {
      const { places, column, coded: names } = areas.layers[i]!;
      columns[column] ??= { type: flow ? "groups" : "category", label: upper(places.what) }; coded[column] = names;
      return { ...rest, ...flow, ...layer, by: column, zoom: { areas, layer: i, frame } };
    });
    const { places, homes } = areas.layers.at(-1)!;
    // The last areas are the land behind the dots.
    if (flows && flows.own) { columns[flows.own.column] ??= { type: "groups", label: "Location" }; coded[flows.own.column] = flows.own.coded; }
    if (at) steps.push({ ...rest, ...flow, ...look, by: flows ? flows.own!.column : by!, at, places, spots: new Map([...homes].map(([name, home]) => [name, { at: areas.points.get(name)!, home }])), zoom: { areas, layer: filled.length, isHidden: !dots, frame } });
    return { ...view, steps };
  });
  return { views: made, table: { ...table, spec: { ...table.spec, columns }, coded } };
}

/** The layers that lead to another one. The last one has the data's own names. */
const above = (steps: AnyView[]) => steps[0]!.zoom!.areas.layers.slice(0, steps.length - 1);
/** Which layer the filters lead to. Choosing an area goes into it, and so does any other filter that leaves one area with data. While one date is held, only a filter that already led somewhere, in `was`, still does. `canShow` says whether a layer can be drawn for some areas. */
export function whereIn(steps: AnyView[], chosen: ReadonlyMap<string, ReadonlySet<string>>, locations: Answer, isMoment: boolean, was: Where | undefined, canShow: (step: number, inside: ReadonlySet<string>) => boolean): Where {
  const { layers } = steps[0]!.zoom!.areas, ways = above(steps), own = new Set(ways.map(l => l.column)), names = [...new Set(locations.items.flatMap(item => isOthers(item) ? [] : item.groups ?? [item.name]))], isFiltered = (!isMoment || !!was?.held.size) && [...chosen.keys()].some(column => !own.has(column));
  const inside: Where["inside"] = [undefined], held = new Set<number>();
  for (const { column, homes, places } of ways) {
    const picked = chosen.get(column), left = picked ?? (isFiltered ? new Set(names.map(name => homes.get(name)?.name ?? noneOf(places))) : undefined);
    if (!left || !picked && left.size !== 1 || left.has(noneOf(places)) || !canShow(inside.length, left)) break;
    if (!picked) held.add(inside.length);
    inside.push(left);
  }
  const step = inside.length - 1, layer = layers[step], larger = inside[step];
  const lost = layer ? names.filter(name => !layer.homes.has(name) && (!larger || larger.has(layers[step - 1]!.homes.get(name)?.name ?? ""))) : [];
  return { step, inside, held, lost };
}

/** For some areas on one layer, the column of each layer above it and the areas there that they're in. The last one has none, because any chart can choose the data's own names. */
export function aboveOf(steps: AnyView[], at: number, names: string[]): [column: string, names: string[]][] {
  const layers = above(steps), inside = [...layers[at]?.homes ?? []].flatMap(([name, home]) => names.includes(home.name) ? [name] : []);
  return layers.slice(0, at).map(({ column, homes }) => [column, [...new Set(inside.flatMap(name => homes.get(name)?.name ?? []))]]);
}

/** The way back up: a name for each step, from the whole map to what's showing. `kept` is what people chose on the layer that shows. There's nothing to go into after the last one, so it gets a name of its own there. */
export function trailOf(steps: AnyView[], { step, inside, held }: Where, kept: ReadonlySet<string>): string[] {
  const { layers } = steps[0]!.zoom!.areas, next = steps[step + 1], ofPlaces = (i: number) => several(steps[0]!.spots ? "location" : layers[i]?.places.what ?? "location"), larger = inside[step], homes = layers[step - 1]?.homes;
  // Find a name can choose a place that's somewhere else, and it isn't a step from here.
  const isIn = (name: string) => !larger || (steps[step]!.by === steps.at(-1)!.by ? [name] : [...layers[step]!.homes].flatMap(([n, home]) => home.name === name ? [n] : [])).some(n => larger.has(homes!.get(n)?.name ?? ""));
  const here = next && !next.zoom!.isHidden || held.size ? [] : [...kept].filter(isIn), all: Iterable<string>[] = [[], ...inside.slice(1).map(i => i!), ...here.length ? [here] : []];
  return all.map((chosen, i) => {
    if (!i) return `All ${ofPlaces(0)}`;
    const names = [...chosen], above = i > 1 && inside[i - 1]!.size === 1 ? `, ${[...inside[i - 1]!][0]}` : "";
    // "Wake County, North Carolina" comes right after "North Carolina".
    return names.length > 1 ? `${names.length} ${ofPlaces(i - 1)}` : above && names[0]!.endsWith(above) ? names[0]!.slice(0, -above.length) : names[0]!;
  });
}
