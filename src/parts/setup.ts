// The Setup code choice in every Menu: what an app would write to get that chart, with its own columns. It's made from the chart's settings, and never from the app's code.
import { ARRIVED, AVERAGE, HERE, LEFT, NEXT } from "../data/own.ts";
import type { ColumnSpec, Table, TableSpec } from "../data/table.ts";
import { isDated } from "../data/table.ts";
import { button, html, linesOf } from "../draw/dom.ts";
import { KINDS } from "../draw/kinds.ts";
import { addSetup, partOf } from "../draw/parts.ts";
import { fillTitle, TAG, tagsFor } from "../draw/titles.ts";
import type { AnyView, ViewSpec } from "../draw/view.ts";

const STYLE = `
.panel > button + p { margin-top: 1rem; }
.code { margin: .375rem 0 0; max-height: 22rem; padding: .5rem .625rem; background: var(--background); border-radius: .375rem; white-space: pre-wrap; overflow: auto; font-size: .8125rem; line-height: 1.5; }
`;
/** As many letters as fit in a card that's half as wide as the dashboard. */
const WIDE = 56, FROM = "@awrylabs/scrutable";
/** The shapes that come with Scrutable, by what one of them is called. */
const PLACES: Record<string, string> = { "state": "usStates", "county": "usCounties", "metro area": "usMetroAreas", "congressional district": "usCongress" };
const PLACES_FROM = "US Census Bureau, 2025";
/** What an app calls its own shapes here. */
const OWN = "myPlaces";
/** Shapes are large, so only their name is written. */
const placeNames = new WeakMap<object, string>();
/** The settings that say which column or rate to use. */
const COLUMN_KEYS = new Set(["value", "values", "by", "along", "across", "count", "per", "stages", "column", "description", "min", "max", "compare", "low", "high", "latitude", "longitude", "to", "shade", "wide", "moves", "arrivals", "bars"]);

type Any = Record<string, unknown>;
const isAny = (value: unknown): value is Any => typeof value === "object" && value !== null;
/** Any column, once what only `table()` needs is gone. What's undefined isn't written. */
type Column = { type: ColumnSpec["type"]; label: string; [setting: string]: unknown };
type Rate = { divide: string[]; once?: string[] | undefined; [setting: string]: unknown };
type Data = {
  spec: { source: string; asOf: string; date: string | undefined; hide: TableSpec["hide"]; columns: Record<string, Column>; rates: Record<string, Rate> };
  /** The names from each column that the settings list. */
  names: Record<string, string[]>;
  /** The ones that aren't projected. */
  dates: string[];
  /** The first one that is. */
  next: string | undefined;
  each: string | undefined;
};

/** As JavaScript, on one line when it fits. */
function write(value: unknown, indent = "", before = 0): string {
  if (!isAny(value)) return JSON.stringify(value);
  if (placeNames.has(value)) return placeNames.get(value)!;
  const isList = Array.isArray(value), [open, close, space] = isList ? ["[", "]", ""] : ["{", "}", " "], all = Object.entries(value).filter(([, v]) => v !== undefined);
  if (!all.length) return open + close;
  const parts = (inner: string) => all.map(([k, v]) => {
    const name = isList ? "" : `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: `;
    return name + write(v, inner, name.length);
  });
  const short = `${open}${space}${parts("").join(", ")}${space}${close}`;
  if (!short.includes("\n") && indent.length + before + short.length <= WIDE) return short;
  const deeper = `${indent}  `;
  return `${open}\n${parts(deeper).map(part => `${deeper}${part},\n`).join("")}${indent}${close}`;
}
/** A comment, over as many lines as it needs. */
const note = (text: string, indent = "") => linesOf(text, WIDE - indent.length - 3, line => line.length).map(line => `${indent}// ${line}\n`).join("");

const isShapes = (value: unknown, key: string): value is Any => (key === "places" || key === "levels") && isAny(value) && !Array.isArray(value);
/** Goes through everything in some settings, except shapes. What's in a list has the list's name. */
function visit(value: unknown, see: (value: unknown, key: string) => void, key = "") {
  see(value, key);
  if (isAny(value) && !isShapes(value, key)) for (const [k, v] of Object.entries(value)) visit(v, see, Array.isArray(value) ? key : k);
}
/** Every word in the lists of some settings, such as the answers in order. */
function listedIn(settings: unknown) {
  const found = new Set<unknown>();
  visit(settings, value => { if (Array.isArray(value)) value.forEach(word => found.add(word)); });
  return found;
}

addSetup({ style: STYLE, make({ table: { spec, coded }, views, inside, each }) {
  // Only the names that a setting lists, so the rest of the table can go. Every other name in the code is made up, or a place on the map.
  const listed = listedIn(views), names: Data["names"] = {}, { asOf } = spec, all = coded[spec.date]!.names, past = all.filter(date => date.slice(0, asOf.length) <= asOf);
  for (const [column, { names: all }] of Object.entries(coded)) if (column !== spec.date) names[column] = all.filter(name => listed.has(name));
  const data: Data = { spec: plain(spec), names, dates: past, next: all[past.length], each };
  return (i, say, small) => {
    const { settings, all } = codeFor(views[i] as AnyView, views[inside[i]!], data, small);
    // Without https, a browser has no clipboard at all.
    const copy = async (code: string) => { try { await navigator.clipboard.writeText(code); say("Code copied"); } catch { say("The browser doesn't allow copying here. Select the code to copy it"); } };
    return ([["This chart's settings, to add to your list of views", settings, "Copy the settings"], ["All of the code, with example data", all, "Copy all of the code"]] as const).flatMap(([name, code, action]) => [
      html("p", {}, name),
      // Safari doesn't let the keyboard into something that scrolls unless it has a place in the Tab order.
      html("pre", { class: "code", dir: "ltr", role: "group", "aria-label": name, tabindex: 0 }, html("code", {}, code)),
      button(() => void copy(code), { class: "small" }, action),
    ]);
  };
} });

/** The settings as the app wrote them. `table()` turns a yes or no column into a rate, and fills in what was left out. */
function plain(made: Table["spec"]): Data["spec"] {
  const { source, asOf, hide } = made, date = isDated(made) ? made.date : undefined, columns: Record<string, Column> = {}, rates: Record<string, Rate> = {};
  for (const [name, column] of Object.entries(made.columns)) {
    if (name.startsWith("\0")) continue;
    if (column.type !== "number") { columns[name] = column; continue; }
    const { across, overTime, ...rest } = column;
    columns[name] = { ...rest, across: across === "none" ? across : undefined, overTime: date && overTime };
  }
  for (const [name, { answer, divide: [top, bottom], ...rate }] of Object.entries(made.rates ?? {})) {
    if (answer) {
      const { yes, no } = answer, { overTime } = made.columns[top] as { overTime?: string };
      columns[name] = { type: "yesno", label: rate.label, yes: yes === "Yes" ? undefined : yes, no: no === "No" ? undefined : no, overTime: overTime === "last" ? undefined : overTime };
    } else {
      const { once, of = bottom } = made.columns[bottom] as { once?: string[]; of?: string };
      rates[name] = { ...rate, divide: [top, of], once };
    }
  }
  return { source, asOf, date, hide, columns, rates };
}

/** The code for one chart can't follow a map in another, so that tag is filled in, such as "All states". */
function withoutTags<T extends ViewSpec | AnyView>(view: T, known: (tag: string) => boolean, level?: string): T {
  const fill = (text: string) => text.replace(TAG, tag => { const name = tag.slice(1, -1).split(":")[0]!; return known(name) ? tag : fillTitle(tag, tagsFor(name === "level" ? [] : [[name, name]]), new Map(), "", level); });
  return { ...view, title: fill(view.title), ...("text" in view && view.text && { text: fill(view.text) }) };
}
/** In a page, the first would end the script that the code is in. The second are letters no one can see, which can make a line look like something else. */
const safe = (code: string) => code.replace(/<(?=\/?script|!--)/gi, "\\x3c").replace(/[\u2028-\u202e\u2066-\u2069]/g, letter => `\\u${letter.charCodeAt(0).toString(16)}`);

/** `card` is the Expanding Card that the chart is in, and `small` the chart in a cell that someone opened. */
function codeFor(own: AnyView, card: ViewSpec | undefined, { spec: { columns, rates, ...table }, names, dates, next, each }: Data, small: string | undefined) {
  const { date, hide } = table, layers = new Set<unknown>();
  visit(own, (value, key) => { if (isShapes(value, key)) layers.add(value.what); });
  // Without its map, a bar chart has nothing to follow.
  const hasLevel = own.title.includes("{level}") && !Object.hasOwn(columns, "level"), follows = own.kind === "bars" && (own.follow || hasLevel);
  if (follows) own = { ...own, follow: undefined };
  const isKnown = (tag: string) => tag === "dates" || tag === "level" && own.kind === "map" || layers.has(tag) || Object.hasOwn(columns, tag);
  own = withoutTags(own, isKnown, hasLevel ? columns[own.by!]?.label : undefined);
  const view = card ? { ...withoutTags(card, isKnown), views: [own] } as AnyView : own;
  const used = new Set<string>(), kinds = new Set<string>(), tags = new Set<string>(), shapes = new Set<string>(), spots = new Map<string, "latitude" | "longitude">();
  /** Each column and rate, with the columns that it needs. */
  const needs = new Map<string, string[]>([...Object.keys(columns).map(name => [name, []] as [string, string[]]), ...Object.entries(rates).map(([name, { divide, once = [] }]) => [name, [...divide, ...once]] as [string, string[]])]);
  const use = (name: string) => {
    if (used.has(name) || !needs.has(name)) return;
    used.add(name);
    needs.get(name)!.forEach(use);
  };
  let isCompared = false;
  visit(view, (value, key) => {
    if (isShapes(value, key)) {
      const given = value.source === PLACES_FROM && Object.hasOwn(PLACES, String(value.what)) && PLACES[String(value.what)], mine = [...shapes].filter(name => name.startsWith(OWN)).length;
      if (!shapes.has(placeNames.get(value)!)) placeNames.set(value, given || `${OWN}${mine ? mine + 1 : ""}`);
      shapes.add(placeNames.get(value)!);
    } else if (key === "earlier" || isAny(value) && value.kind === "change" && value.compare === undefined) isCompared ||= !!value;
    else if (typeof value !== "string") return;
    else if (key === "kind") kinds.add(value);
    else if (key === "title" || key === "text") for (const [, tag] of value.matchAll(TAG)) tags.add(tag!);
    else if (COLUMN_KEYS.has(key)) { use(value); if (key === "latitude" || key === "longitude") spots.set(value, key); }
  });
  // A process map finds the columns that phasesFrom() makes without being told.
  const moves = own.kind === "process" && (own.moves ?? own.to) === undefined && (own.value ?? HERE) === HERE && [NEXT, LEFT].every(name => Object.hasOwn(columns, name));
  if (own.kind === "process") [own.value ?? HERE, own.wide ?? AVERAGE, ...(moves ? [ARRIVED, LEFT, NEXT] : [])].forEach(use);
  if (date) use(date);
  if (hide?.count) use(hide.count);
  // A title can only follow what people can filter by.
  const filters = Object.entries(columns).filter(([name, { type }]) => (type === "category" || type === "groups") && tags.has(name)).map(([name]) => name);
  filters.forEach(use);

  const keep = <T>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([name]) => used.has(name))), kept = keep(columns), divided = keep(rates);
  const shown = date ? datesFor(dates, isCompared) : [""], last = write(shown.at(-1));
  const rows = examples({ own: moves ? { ...own, to: NEXT } : own, columns: kept, rates: divided, names, spots, rounds: kinds.has("curve") ? 3 : 1, least: hide?.below ?? 0, dates: shown, next });

  const unused = [...(KINDS[own.kind].by === "maybe" ? ["by"] : []), ...KINDS[own.kind].takes, "width", "height"].filter(name => (own as Any)[name] === undefined && !(moves && ["to", "moves", "arrivals"].includes(name)));
  const settings = (indent: string) => [
    `${indent}${write(view, indent)},\n`,
    card ? note(`"${card.title}" can open to more charts. This is only the one you picked.`, indent) : "",
    follows ? note("On a dashboard with a Map Stack of the same places, it goes from layer to layer with the map.", indent) : "",
    small ? note(`"${small}" is one of the small charts in it.`, indent) : "",
    unused.length ? note(`${card ? `"${own.title}"` : "It"} doesn't use these settings: ${unused.join(", ")}. GUIDE.md, in the package, explains each one.`, indent) : "",
  ].join("");
  const isMine = (name: string) => name.startsWith(OWN);
  const imports = [
    ...[...kinds].filter(kind => partOf(kind as ViewSpec["kind"])).map(kind => `import "${FROM}/${kind}";\n`),
    ...[...shapes].filter(name => !isMine(name)).map(name => `import { ${name} } from "${FROM}/${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}";\n`),
  ].join("");
  const ownShapes = [...shapes].filter(isMine).map(name => note(`${name} is this chart's own set of shapes. To make one, see "Your own places" in GUIDE.md, in the package.`)).join("");
  const all = [
    note('This needs a build tool such as Vite, an empty <div id="charts"></div> on the page, and the package:'), note(`npm install ${FROM}`), "\n",
    `import { dashboard, table } from "${FROM}";\n`, imports, ownShapes && `\n${ownShapes}`,
    "\n", note("Made-up names and numbers, to show what the data looks like. Put your own rows here."),
    moves ? note("phasesFrom() makes these columns from a list of what moved where, and when.") : "",
    hide && !hide.count ? note(`Numbers from fewer than ${hide.below} rows are hidden, so they show once your data is here.`) : "",
    `const rows = [\n${rows.map(row => `  ${write(row, "", -Infinity)},\n`).join("")}];\n\n`,
    `${isCompared ? "const board = " : ""}await dashboard(document.querySelector("#charts"), {\n  title: "My dashboard",\n`,
    `  table: table(${write({ ...table, columns: kept, rates: Object.keys(divided).length ? divided : undefined }, "  ", 13)}, rows),\n`,
    filters.length ? `  filters: ${write(filters)},\n` : "", each ? `  each: ${write(each)},\n` : "",
    `  views: [\n${settings("    ")}  ],\n});`,
    isCompared ? `\n${note("It starts with every date, and this leaves a year before to compare with.")}await board.dates(${last}, ${last});` : "",
  ].join("");
  return { all: safe(all), settings: safe(`${imports}${ownShapes}${imports || ownShapes ? "\n" : ""}${settings("")}`.trimEnd()) };
}

/** The latest two dates, or the last one and the same day a year before when the chart compares them. */
function datesFor(dates: string[], isCompared: boolean) {
  const last = dates.at(-1)!;
  return isCompared ? [`${Number(last.slice(0, 4)) - 1}${last.slice(4).replace("-02-29", "-02-28")}`, last] : dates.slice(-2);
}

/** In a state, a county, a metro area and a congressional district. */
const SPOTS = [{ latitude: 41.88, longitude: -87.63 }, { latitude: 33.75, longitude: -84.39 }];
type Examples = {
  own: AnyView; columns: Record<string, Column>; rates: Record<string, Rate>; names: Data["names"]; spots: Map<string, "latitude" | "longitude">; dates: string[]; next: string | undefined;
  /** How many rows each name has on a date. A line along a number needs a few. */
  rounds: number;
  /** Numbers under this are hidden. */
  least: number;
};
/** Made-up rows for these columns. The names that the chart lists have to be in them, and the ones on a map have to be places. */
function examples({ own, columns, rates, names, spots, dates, next, rounds, least }: Examples) {
  const order = Object.keys(columns), { to, toAt, projection } = own, ends = Object.values<string>(toAt ?? {});
  const map = own.kind === "map" && !own.at ? own.places ?? own.levels?.at(-1) ?? own.layers?.findLast(layer => layer.places)?.places : undefined;
  /** At least two names for a column. Where a row goes has the same ones as where it starts. */
  const namesOf = (name: string) => {
    if (map && (name === own.by || name === to)) return map.places.filter(place => !map.apart?.includes(place.name)).slice(0, 2).map(place => place.name);
    const real = names[name] ?? [];
    return [...real, ...Array.from({ length: Math.max(0, 2 - real.length) }, (_, n) => `${columns[name]!.label} ${real.length + n + 1}`)];
  };
  const pools = new Map(order.filter(name => ["category", "groups"].includes(columns[name]!.type)).map(name => [name, namesOf(name === to ? own.by! : name)]));
  const each = Math.max(2, ...[...pools].map(([name, { length }]) => columns[name]!.type === "groups" ? length + 1 : length)), many = each * rounds;
  const isPercent = (format: unknown) => String(format).endsWith("%"), tops = new Map(Object.values(rates).filter(({ divide: [top, bottom] }) => top !== bottom).map(({ divide: [top, bottom], format }) => [top!, { bottom: bottom!, times: isPercent(format) ? 0.8 : 25 }]));
  /** Where some numbers have to be, such as on a scale that the chart sets. */
  const scales = new Map([[own.value, own.scale], [own.along, own.alongScale]]), total = (dates.length + 1) * many;
  const amount = (name: string, row: number, seen: string[] = []): number => {
    const { bottom, times } = tops.get(name) ?? {}, { format } = columns[name]!, scale = scales.get(name);
    if (bottom && !seen.includes(bottom)) return Math.round(times! * amount(bottom, row, [...seen, name]));
    if (!scale && !isPercent(format)) return 100 + least + row + 10 * order.indexOf(name);
    const from = scale?.from ?? (scale?.log ? 1 : 0), end = scale?.to ?? from + (isPercent(format) ? 1 : 100);
    return Number((from + (end - from) * (row % total + 1) / (total + 1)).toPrecision(3));
  };
  // What's projected has numbers only on the last date, and everything else only before it.
  const isAhead = projection && next !== undefined, ahead = new Map<string, number>();
  if (isAhead) {
    for (const name of rates[projection.value]?.divide ?? [projection.value]) ahead.set(name, 0);
    for (const { level, low, high } of projection.ranges ?? []) { ahead.set(low, -level); ahead.set(high, level); }
  }
  const number = (name: string, d: number, row: number) => {
    if (!isAhead) return amount(name, row);
    const shift = ahead.get(name);
    if (shift === undefined !== d < dates.length) return null;
    return shift ? Number((amount(projection.value, row) * (1 + shift / 1000)).toPrecision(3)) : amount(name, row);
  };
  const cell = (name: string, d: number, k: number) => {
    const spot = spots.get(name), pool = pools.get(name), goes = name === to || ends.includes(name) ? k + 1 : k;
    if (spot) return SPOTS[goes % 2]![spot];
    if (pool && columns[name]!.type === "groups") return k % each < pool.length ? [pool[k % each]] : pool.slice(0, 2);
    // The last phase has nowhere to go but out.
    if (pool) return name === to && own.kind === "process" && goes % each === 0 ? "Done" : pool[goes % pool.length];
    switch (columns[name]!.type) {
      case "date": return [...dates, next][d];
      case "yesno": return k % 2 === 0;
      case "text": return "A note";
      // Lines along a number have points at the same places.
      default: return number(name, d, own.kind === "curve" && name === own.along ? 10 * Math.floor(k / each) : d * many + 50 * (k % each) + Math.floor(k / each));
    }
  };
  return [...dates, ...(isAhead ? [next] : [])].flatMap((_, d) => Array.from({ length: many }, (_, k) => Object.fromEntries(order.map(name => [name, cell(name, d, k)]))));
}
