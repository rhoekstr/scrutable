// A map stack: maps on top of each other, such as states, then counties as hexagons, then a dot for each location. Every layer is a map of its own in the same card, and the filters say which one shows.
import { namedIn, reach } from "./bars.ts";
import { keyOf, listAll, several, upper } from "./words.ts";
import { areasFor, noneOf, type Areas } from "../data/areas.ts";
import { isOthers, STATUS, type Answer, type Numbers } from "../data/answer.ts";
import { flowsFor } from "../data/flows.ts";
import { fail } from "../data/error.ts";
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
  /** The areas on a layer that still have locations, once every filter is on. */
  left?(layer: number): ReadonlySet<string>;
  /** For bars: the names to light up when people chose something smaller inside them. */
  lit?: ReadonlySet<string> | undefined;
};

/** Works out where every location is, and makes a view for each layer. The table gets a column for each one, so choosing an area filters every chart. */
export function withLayers(views: AnyView[], table: Table): { views: AnyView[]; table: Table } {
  const columns = { ...table.spec.columns }, coded = { ...table.coded };
  const made = views.map((view): AnyView => {
    const { layers, by, at, to, toAt, ...rest } = view;
    if (!layers) return view;
    questionFor(view, table); // Mistakes are refused before anything is worked out.
    if (table.spec.columns[by!]?.type !== "category") return view; // It's refused later, with the ones to choose from.
    const flow = to !== undefined && { to, toAt }, dots = layers.find(layer => layer.dots), list = layers.find(layer => layer.bars)?.bars, look: object = { ...dots, dots: undefined };
    const filled = layers.flatMap(layer => layer.dots || layer.bars !== undefined ? [] : [layer]), shapes = filled.length ? filled.map(layer => layer.places) : [dots!.places!];
    const flows = flow && flowsFor(view.title, table, { by: by!, to: flow.to, at, toAt }, shapes), areas = flows || areasFor(view.title, table, by!, at, shapes), frame: Zoom["frame"] = { high: () => 0 };
    const steps = filled.map((layer, i): AnyView => {
      const { places, column, coded: names } = areas.layers[i]!;
      columns[column] ??= { type: flow ? "groups" : "category", label: upper(places.what) }; coded[column] = names;
      return { ...rest, ...flow, ...layer, by: column, zoom: { areas, layer: i, frame } };
    });
    const { places, homes } = areas.layers.at(-1)!;
    // The last areas are the land behind the dots.
    if (flows && flows.own) { columns[flows.own.column] ??= { type: "groups", label: "Location" }; coded[flows.own.column] = flows.own.coded; }
    if (list && areas.layers.some(layer => layer.column === list)) fail(`"${view.title}" has a layer with bars: "${list}", and the map before it shows those already. Use a column with smaller places.`);
    if (list) steps.push({ ...rest, kind: "bars", by: list, beyond: [], zoom: { areas, layer: filled.length, frame } });
    if (at) steps.push({ ...rest, ...flow, ...look, by: flows ? flows.own!.column : by!, at, places, spots: new Map([...homes].map(([name, home]) => [name, { at: areas.points.get(name)!, home }])), zoom: { areas, layer: filled.length, isHidden: !dots, frame } });
    return { ...view, steps };
  });
  return { views: made.map(view => follow(view, made)), table: { ...table, spec: { ...table.spec, columns }, coded } };
}

/** The layers that lead to another one. The last one has the data's own names. */
const above = (steps: AnyView[]) => steps[0]!.zoom!.areas.layers.slice(0, steps.length - 1);
/** Which layer the filters lead to. Choosing an area goes into it, and so does any other filter that leaves one area with data. While one date is held, only a filter that already led somewhere, in `was`, still does. `canShow` says whether a layer can be drawn for some areas. */
function whereIn(steps: AnyView[], chosen: ReadonlyMap<string, ReadonlySet<string>>, locations: Answer, isMoment: boolean, was: Where | undefined, canShow: (step: number, inside: ReadonlySet<string>) => boolean): Where {
  const { layers } = steps[0]!.zoom!.areas, ways = above(steps), own = new Set(ways.map(l => l.column)), names = [...new Set(locations.items.flatMap(item => isOthers(item) ? [] : item.groups ?? [item.name]))], isFiltered = (!isMoment || !!was?.held.size) && [...chosen.keys()].some(column => !own.has(column));
  const inside: Where["inside"] = [undefined], held = new Set<number>();
  for (const { column, homes, places } of ways) {
    const picked = chosen.get(column), left = picked ?? (isFiltered ? new Set(names.map(name => homes.get(name)?.name ?? noneOf(places))) : undefined);
    if (!left || !picked && left.size !== 1 || left.has(noneOf(places)) || !canShow(inside.length, left)) break;
    if (!picked && steps[inside.length]!.kind === "bars" && chosen.has(steps[inside.length]!.by!)) break; // Its bars keep every name, so they would be from everywhere.
    if (!picked) held.add(inside.length);
    inside.push(left);
  }
  const step = inside.length - 1, layer = layers[step], larger = inside[step];
  const lost = layer ? names.filter(name => !layer.homes.has(name) && (!larger || larger.has(layers[step - 1]!.homes.get(name)?.name ?? ""))) : [];
  return { step, inside, held, lost, left: i => new Set(names.flatMap(name => layers[i]?.homes.get(name)?.name ?? [])) };
}

/** For some areas on one layer, the column of each layer above it and the areas there that they're in. Areas that don't nest, such as metro areas, can share one, and then the one people are already in stays. The last layer has none, because any chart can choose the data's own names. */
export function aboveOf(steps: AnyView[], at: number, names: string[], chosen: ReadonlyMap<string, ReadonlySet<string>>): [column: string, names: string[]][] {
  const layers = above(steps), inside = new Map<string, string[]>(names.map(name => [name, []]));
  for (const [place, { name }] of layers[at]?.homes ?? []) inside.get(name)?.push(place);
  return layers.slice(0, at).map(({ column, homes }) => [column, [...new Set(names.flatMap(name => {
    const all = inside.get(name)!.flatMap(place => homes.get(place)?.name ?? []), here = all.filter(larger => chosen.get(column)?.has(larger));
    return here.length ? here : all;
  }))]]);
}

/** The way back up: a name for each step, from the whole map to what's showing. `kept` is what people chose on the layer that shows. There's nothing to go into after the last one, so it gets a name of its own there. */
export function trailOf(steps: AnyView[], { step, inside, held }: Where, kept: ReadonlySet<string>): string[] {
  const { layers } = steps[0]!.zoom!.areas, next = steps[step + 1], ofPlaces = (i: number) => several(steps[0]!.spots ? "location" : layers[i]?.places.what ?? (steps[i]?.kind === "bars" ? "place" : "location")), larger = inside[step], homes = layers[step - 1]?.homes;
  // Find a name can choose a place that's somewhere else, and it isn't a step from here.
  const isIn = (name: string) => !larger || steps[step]!.kind === "bars" || (steps[step]!.by === steps.at(-1)!.by ? [name] : [...layers[step]!.homes].flatMap(([n, home]) => home.name === name ? [n] : [])).some(n => larger.has(homes!.get(n)?.name ?? ""));
  const here = next && !next.zoom!.isHidden || held.size ? [] : [...kept].filter(isIn), all: Iterable<string>[] = [[], ...inside.slice(1).map(i => i!), ...here.length ? [here] : []];
  return all.map((chosen, i) => {
    if (!i) return `All ${ofPlaces(0)}`;
    const names = [...chosen], above = i > 1 && inside[i - 1]!.size === 1 ? `, ${[...inside[i - 1]!][0]}` : "";
    // "Wake County, North Carolina" comes right after "North Carolina".
    return names.length > 1 ? `${names.length} ${ofPlaces(i - 1)}` : above && names[0]!.endsWith(above) ? names[0]!.slice(0, -above.length) : names[0]!;
  });
}

/** Bars that are split by a layer of a map on the same page get a list for each of its layers. */
function follow(view: AnyView, all: AnyView[]): AnyView {
  if (view.kind !== "bars" || view.follow === false) return view;
  const from = (steps: AnyView[]) => view.follow ? 0 : steps.findIndex(s => s.by === view.by && !s.zoom!.isHidden);
  const map = all.findIndex(({ steps, to }) => to === undefined && steps?.some(s => s.by === view.by) && from(steps) >= 0), { steps } = all[map] ?? {};
  return steps ? { ...view, follows: { map, from: from(steps) }, steps: steps.filter(s => !s.zoom!.isHidden).map((s, i): AnyView => ({ ...view, by: s.by!, beyond: steps.slice(i + 1).map(s => s.by!) })) } : view;
}
/** The list that goes with what the map shows. Bars of counties never go up to the states. They go into an area that people chose, or the only one that's left. A county chosen somewhere else doesn't leave only its state, because these keep every name to compare. */
function whereBars(steps: AnyView[], from: number, where: Where, chosen: ReadonlyMap<string, ReadonlySet<string>>, answers: Answer[]): Where {
  const open = [...where.held].find(at => answers[at - 1]!.items.length > 1), last = open ? open - 1 : where.step, step = Math.max(from, last);
  return { ...where, step, inside: where.inside.slice(0, last + 1), lit: steps[step]!.beyond!.some(column => chosen.has(column)) ? where.left!(step) : undefined };
}
/** Where every map on a dashboard is, and every chart of bars that follows one. */
export function wheresIn(views: AnyView[], chosen: ReadonlyMap<string, ReadonlySet<string>>, answers: Answer[][], isMoment: boolean, was: (Where | undefined)[], canShow: (view: number, step: number, inside: ReadonlySet<string>) => boolean): (Where | undefined)[] {
  const maps = views.map(({ steps, follows, by }, i) => steps && !follows ? whereIn(steps, chosen, answers[i]![steps.findLastIndex(s => s.by === by)] ?? answers[i]!.at(-1)!, isMoment, was[i], (step, inside) => canShow(i, step, inside)) : undefined);
  return views.map(({ steps, follows }, i) => follows ? whereBars(steps!, follows.from, maps[follows.map]!, chosen, answers[i]!) : maps[i]);
}
/** The areas to choose along with some names: a map's own bars can be in one that another filter left alone, and then the list stays. */
export function heldWith(views: AnyView[], wheres: (Where | undefined)[], answers: Answer[][], column: string, names: string[]): [column: string, names: string[]][] {
  return views.flatMap(({ steps, follows }, i) => {
    const where = follows ? undefined : wheres[i], list = where && steps![where.step]!;
    if (!names.length || list?.kind !== "bars" || list.by !== column || !names.every(name => answers[i]![where!.step]!.items.some(item => !isOthers(item) && item.name === name))) return [];
    return [...where!.held].map((at): [string, string[]] => [steps![at - 1]!.by!, [...where!.inside[at]!]]);
  });
}
/** A larger place whose bar would be this many times as long as all the others is cut short, so those can still be compared. */
const CUT = 2;
/** The answer for the layer that shows. Bars that follow a map have the larger places first, and then the list of smaller ones in them. */
export function answerIn({ steps = [], follows }: AnyView, { step, inside, held }: Where, answers: Answer[]): Answer {
  const list = answers[step]!, over = !follows ? [] : inside.slice(1, step + 1).flatMap((names, i) => {
    const from = answers[i]!, k = names!.size > 1 ? -1 : from.items.findIndex(item => !isOthers(item) && names!.has(item.name));
    return k < 0 ? [] : [{ from, k, column: steps[i]!.by!, isHeld: held.has(i + 1) }];
  });
  if (!over.length) return list;
  const join = (numbersIn: (answer: Answer) => Numbers | null | undefined): Numbers => {
    const all = [...over.map(({ from, k }) => { const n = numbersIn(from); return n ? [n.values[k]!, n.status[k]!] as const : [NaN, STATUS.noRows] as const; })], { values, status } = numbersIn(list)!;
    return { values: Float64Array.from([...all.map(([value]) => value), ...values]), status: Uint8Array.from([...all.map(([, status]) => status), ...status]) };
  };
  const numbers = join(a => a), named = namedIn(list), most = reach(named), isLong = most > 0 && named.every(v => v >= 0) && over.some((_, k) => numbers.values[k]! > (list.extent ? 1 : CUT) * most); // While dates play, a longer bar is cut on every date, so the scale stays still.
  // All of them are cut, or the longest one would look shorter than the next.
  const larger = over.map(({ from, k, column, isHeld }, i) => ({ ...from.items[k]!, over: column, isHeld, isCut: isLong && numbers.values[i]! > most })), cut = larger.filter(item => item.isCut).map(keyOf);
  // "Wake County, North Carolina" comes right under "North Carolina".
  const items = [...larger, ...list.items].map(item => { const name = keyOf(item), end = larger.map(o => `, ${keyOf(o)}`).find(end => name.endsWith(end)); return end ? { ...item, short: name.slice(0, -end.length) } : item; });
  return { ...list, ...numbers, items, ...(cut.length && { caveat: `The ${cut.length > 1 ? "bars" : "bar"} for ${listAll(cut, true)} ${cut.length > 1 ? "are" : "is"} cut short, to leave room for the rest.` }), also: list.also.map((_, i) => join(a => a.also[i])), ...(list.earlier && { earlier: { ...list.earlier, ...join(a => a.earlier) } }) };
}
