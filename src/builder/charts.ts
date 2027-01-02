// The charts people can add: the question each one answers, what it needs, how it starts, and what it asks for.
import type { Places } from "../data/places.ts";
import { asCategory, isSecond, readPeriods, type ColumnSpec, type Input, type RateSpec } from "../data/table.ts";
import { AVERAGE, HERE, LEFT, NEXT } from "../data/own.ts";
import { partOf } from "../draw/parts.ts";
import { CORE, type ViewSpec } from "../draw/view.ts";
import { lower } from "../draw/words.ts";
import { valuesIn, type Row } from "./read.ts";
import { chartsIn, type Draft } from "./saved.ts";

/** Whether a page has imported a kind of chart. */
export const hasKind = (kind: string) => kind === "title" || Object.hasOwn(CORE, kind) || !!partOf(kind as ViewSpec["kind"]);
/** What a Process Map shows for a log of steps when nothing else is chosen: how many are there, and for how long on average. */
export const USUAL = { value: HERE, wide: AVERAGE };

/** What's known about the data. */
export type Known = {
  columns: Record<string, ColumnSpec>; rates: Record<string, RateSpec>; date: string | undefined; count: string | undefined;
  /** Every name in each category and groups column. */
  names: Record<string, string[]>;
  /** The dates are at least a year apart, so there's a year before to compare with. */
  hasYear: boolean;
  /** The shapes that can be used, in order from the largest places to the smallest. */
  shapes: string[];
  /** The ones with few enough places for a tile each. */
  fewShapes: string[];
  /** The shapes that a column's names are in. */
  placesIn: Record<string, string>;
  at: { latitude: string; longitude: string } | undefined;
  /** The names in each category that has few, in the order that the file has them. */
  listed: Record<string, string[]>;
  /** In a log of steps, the ones that things wait in, in order. */
  waiting?: string[] | undefined;
};

/** As many tiles as a map has room for, and as many boxes as a Process Map has. */
const MOST_TILES = 300, MOST_BOXES = 12;
const letters = (name: string) => name.trim().normalize().toLowerCase();
export function know(columns: Record<string, ColumnSpec>, rates: Record<string, RateSpec>, data: Row[] | Input, shapes: Record<string, Places>, count: string | undefined, waiting?: string[], /** From the same rows, before this change. */ was?: Known): Known {
  const values = (name: string) => valuesIn(data, name);
  const names: Known["names"] = Object.create(null), listed: Known["listed"] = Object.create(null), placesIn: Known["placesIn"] = Object.create(null); columns = { ...columns };
  const isSame = was?.shapes.join() === Object.keys(shapes).join();
  /** What a column's names are doesn't change with its label. */
  const again = (name: string, { type, each }: { type: string; each?: string }) => {
    const old = was?.columns[name] as { type: string; each?: string } | undefined; if (!isSame || !was!.names[name] || old?.type !== type || old.each !== each) return false;
    names[name] = was!.names[name]; if (was!.listed[name]) listed[name] = was!.listed[name]; if (was!.placesIn[name]) placesIn[name] = was!.placesIn[name]; return true;
  };
  // Charts use a second date like a category.
  for (const [name, c] of Object.entries(columns)) if (c.type === "date" && c.each) { const now = columns[name] = asCategory(c); if (again(name, now as { type: string; each?: string })) continue; const all = names[name] = readPeriods(name, values(name), c.each).names; if (all.length <= MOST_BOXES) listed[name] = [...all]; }
  const all = Object.entries(columns), date = all.find(([, { type }]) => type === "date")?.[0];
  // A short name that several places have, such as Dallas, doesn't say which one it is.
  const known = Object.entries(shapes).map(([name, { places }]) => { const codes = new Map<string | undefined, number>(); for (const { code } of places) codes.set(code, (codes.get(code) ?? 0) + 1); return [name, new Set(places.flatMap(p => [p.name, ...(p.code && codes.get(p.code) === 1 ? [p.code] : []), ...p.also ?? []].map(letters)))] as const; });
  for (const [name, { type }] of all) if ((type === "category" || type === "groups") && !names[name] && !again(name, { type })) {
    const all = [...new Set(values(name).flat() as string[])];
    if (type === "category" && all.length <= MOST_BOXES) listed[name] = [...all];
    names[name] = all.sort();
    const found = type === "category" && known.find(([, places]) => names[name]!.length && names[name]!.filter(n => places.has(letters(n))).length >= 0.8 * names[name]!.length);
    if (found) placesIn[name] = found[0];
  }
  let first = "9", last = "";
  if (date) for (const day of values(date)) { const at = String(day); if (at < first) first = at; if (at > last) last = at; }
  const months = (at: string) => Number(at.slice(0, 4)) * 12 + Number(at.slice(5, 7));
  // "Long" can also be how long something took.
  const degrees = (pattern: RegExp, most: number) => all.find(([name, { type, label }]) => type === "number" && (pattern.test(name.replace(/_/g, " ")) || pattern.test(label)) && values(name).every(value => Math.abs(Number(value)) <= most))?.[0], latitude = degrees(/\b(lat|latitude)\b/i, 90), longitude = degrees(/\b(lon|lng|long|longitude)\b/i, 180);
  return { columns, rates, date, count, names, listed, waiting, hasYear: !!last && months(last) - months(first) >= 12, shapes: Object.keys(shapes), fewShapes: Object.keys(shapes).filter(name => shapes[name]!.places.length <= MOST_TILES), placesIn, at: latitude && longitude ? { latitude, longitude } : undefined };
}

/** Which columns a setting can take. */
export type Takes = "total" | "sum" | "number" | "split" | "category" | "groups" | "yesno" | "words" | "boxes";
/** The columns and rates for a setting, best first: the row count is last, and a column with a few names comes before one with one or hundreds, and before a second date. */
export function choicesFor(takes: Takes, { columns, rates, names, count, at, listed, waiting }: Known): string[] {
  const all = Object.entries(columns), numbers = all.filter(([name, c]) => c.type === "number" && name !== at?.latitude && name !== at?.longitude && name !== count), of = (...types: string[]) => all.filter(([, { type }]) => types.includes(type)).map(([name]) => name);
  const last = count && columns[count] ? [count] : [], sums = [...numbers.filter(([, c]) => c.type === "number" && c.across !== "none").map(([name]) => name), ...last];
  const few = (found: string[]) => { const rank = (name: string) => { const many = names[name]?.length ?? 0; return waiting && name === NEXT ? 4 : isSecond(columns[name]) ? 3 : many < 2 ? 2 : many <= 12 ? 0 : 1; }; return found.toSorted((a, b) => rank(a) - rank(b)); };
  switch (takes) {
    case "total": return [...sums.slice(0, sums.length - last.length), ...Object.keys(rates), ...of("yesno"), ...last];
    case "sum": return sums;
    case "number": return [...numbers.map(([name]) => name), ...Object.keys(rates), ...last];
    case "split": return few(of("category", "groups"));
    case "category": return few(of("category"));
    case "groups": return of("groups");
    case "yesno": return of("yesno");
    case "words": return of("text", "category");
    case "boxes": return few(of("category").filter(name => listed[name]));
  }
}
export const labelOf = (name: unknown, { columns, rates }: Pick<Known, "columns" | "rates">) => columns[String(name)]?.label ?? rates[String(name)]?.label ?? String(name);

/** One thing to ask for. `key` can go inside a setting, such as "target.min". */
export type Field = {
  key: string; label: string; help?: string;
  /** Rarely needed, so it's under "More settings". */
  more?: true;
} & (
  | { ask: "column"; takes: Takes; /** What the empty choice says. Without it, there has to be a column. */ none?: string }
  | { ask: "columns"; takes: Takes; least: number; most: number }
  | { ask: "choice"; choices: [value: string, label: string][] }
  /** Yes, no, or whatever fits the data. */
  | { ask: "maybe"; auto: string }
  | { ask: "check" } | { ask: "number" } | { ask: "words" } | { ask: "names"; from: string } | { ask: "shapes" } | { ask: "layers" } | { ask: "small"; most: number });

const value = (takes: Takes, label = "Number"): Field => ({ key: "value", label, ask: "column", takes }), by = (label: string, takes: Takes = "split", none?: string): Field => ({ key: "by", label, ask: "column", takes, ...(none && { none }) });
const TARGET: Field[] = [{ key: "target.min", label: "Target: at least", ask: "number" }, { key: "target.max", label: "Target: at most", ask: "number" }], COMPARE: Field = { key: "compare", label: "Compare with", ask: "column", takes: "total", none: "Nothing" }, EARLIER: Field = { key: "earlier", label: "Compare with the year before", help: "A number that adds up over dates shows this once people choose later dates.", ask: "check" };
const sentence = (names: string): Field => ({ key: "sentence", label: "Your own sentence", help: `It replaces the one that's written for you. ${names} are filled in.`, ask: "words", more: true }), SAID = sentence("{value} and {name}"), SAID_OVER = sentence("{value.earliest} and {value.latest}"), SAID_EACH = sentence("{name.highest} and {value.highest}"), ZERO: Field = { key: "zero", label: "Zero on the scale", ask: "maybe", auto: "When it helps", more: true }, ABOUT: Field = { key: "description", label: "Words to show with each number", ask: "column", takes: "words", none: "None", more: true };
const ALONG: Field = { key: "along", label: "Number that goes across", ask: "column", takes: "number" };
const TIP: Field = { key: "tooltip", label: "When someone points at it", ask: "choice", choices: [["", "Show one number"], ["all", "Show every number there"], ["none", "Show nothing"]], more: true }, scale = (key: string, label: string, hasLog = true): Field[] => [{ key: `${key}.from`, label: `${label} starts at`, ask: "number", more: true }, { key: `${key}.to`, label: `${label} ends at`, ask: "number", more: true }, ...(hasLog ? [{ key: `${key}.log`, label: `${label} multiplies at each step`, ask: "check", more: true } as const] : [])];
const SCALES: Field = { key: "scales", label: "Scales", ask: "choice", choices: [["", "Whichever reads best"], ["shared", "One for all of them"], ["separate", "One for each"]], more: true }, UPRIGHT: Field = { key: "upright", label: "Stand up", ask: "check" }, EACH_ROW: Field = { key: "count", label: "How many each row stands for", ask: "column", takes: "sum", none: "One", more: true };
const order = (key: string, label: string, from: string): Field => ({ key, label, help: "One name on each line. The ones you leave out go last.", ask: "names", from, more: true });
const TILES: Field = { key: "tiles", label: "Each place is", ask: "choice", choices: [["", "Its own shape"], ["hexagons", "A hexagon"], ["circles", "A circle"], ["squares", "A square"]] };

/** What each kind asks for, after its title and before its size. */
export const FIELDS: Record<string, Field[]> = {
  title: [],
  number: [value("total"), EARLIER, ...TARGET, COMPARE, SAID],
  gauge: [value("total"), ...TARGET, EARLIER, COMPARE, ...scale("scale", "The ring", false), SAID],
  level: [value("total"), ...TARGET, COMPARE, EARLIER, { key: "reach", label: "How far each end is from the target", ask: "number", more: true }, SAID],
  pill: [value("yesno", "Yes or no")],
  bars: [value("total"), by("A bar for each"), UPRIGHT, EARLIER, ...TARGET, COMPARE, { key: "follow", label: "Go where a Map Stack goes", ask: "maybe", auto: "When they have the same places", more: true }, ABOUT, TIP, SAID_EACH],
  stacked: [value("sum"), by("A piece for each", "category"), UPRIGHT, order("order", "Names in order", "by"), TIP],
  trend: [value("total"), by("A line for each", "split", "Everything together"), EARLIER, ...TARGET, COMPARE, ZERO, ABOUT, TIP, SAID_OVER],
  lines: [{ key: "values", label: "Numbers", help: "Two to five, in the same unit.", ask: "columns", takes: "total", least: 2, most: 5 }, ZERO, TIP, SAID_OVER],
  dual: [{ key: "values", label: "Numbers", help: "The first has its scale on the left, and the second on the right.", ask: "columns", takes: "total", least: 2, most: 2 }, ZERO, TIP, SAID_OVER],
  change: [value("total"), by("A row for each"), { ...COMPARE, label: "Before", none: "The year before" } as Field, ZERO, ABOUT, TIP, SAID_EACH],
  distribution: [value("number"), by("A curve for each", "split", "Everything together"), { key: "boxplot", label: "Box plot over it", ask: "check" }, EACH_ROW, { key: "per", label: "Add it up for each", ask: "column", takes: "category", none: "Don't add it up", more: true }, ...scale("scale", "The scale"), ZERO, TIP],
  density: [value("number", "Number that goes up"), ALONG, by("A color for each", "split", "Everything together"), EACH_ROW, { key: "outline", label: "Line around half of the rows", ask: "maybe", auto: "With one name", more: true }, { key: "middle", label: "Line through the middle", ask: "maybe", auto: "With one name", more: true }, ...scale("scale", "The scale going up"), ...scale("alongScale", "The scale going across"), ZERO, TIP],
  curve: [value("number", "Number that goes up"), ALONG, by("A line for each", "category", "One line"), ...scale("alongScale", "The scale going across"), ZERO, TIP],
  overlap: [value("sum"), by("Groups", "groups"), { key: "list", label: "A list of every part beside it", ask: "check" }, ABOUT, TIP],
  sankey: [value("sum"), { key: "stages", label: "From one column to the next", help: "Two to four, in order.", ask: "columns", takes: "split", least: 2, most: 4 }, TIP],
  survey: [value("sum", "How many people each row is"), by("A row for each", "category"), { key: "answers.column", label: "Answers", ask: "column", takes: "category" }, { key: "answers.order", label: "Answers in order", help: "From one end to the other, one on each line.", ask: "names", from: "answers.column" }, { key: "answers.none", label: "Answers that aren't on the scale", help: "Such as Not applicable, one on each line.", ask: "names", from: "", more: true }, { key: "sides", label: "Bars on both sides of a line", ask: "check" }, order("questions", "Questions in order", "by"), TIP],
  heat: [value("total"), by("A row for each"), { key: "across", label: "A column for each", ask: "column", takes: "split", none: "Date" }, order("order", "Columns in order", "across"), { key: "each", label: "Each date is", ask: "choice", choices: [["", "Whatever fits"], ["day", "A day"], ["week", "A week"], ["month", "A month"], ["quarter", "A quarter"], ["year", "A year"]], more: true }, ...scale("scale", "The shades"), TIP],
  map: [value("total"), by("Places", "category"), { key: "places", label: "Shapes", ask: "shapes" }, TILES, { key: "across", label: "Color each place by its largest", ask: "column", takes: "category", none: "Don't" }, { key: "layers", label: "Maps in the stack", help: "From the largest places to the smallest.", ask: "layers" }, { key: "to", label: "Where each one goes", ask: "column", takes: "category", none: "Nowhere", more: true }, { key: "shade", label: "Shade each dot by", ask: "column", takes: "total", none: "Nothing", more: true }, { key: "regions", label: "Pull the regions apart", ask: "check", more: true }, ...scale("scale", "The shades"), TIP],
  process: [by("A box for each", "boxes"), { key: "value", label: "Height", ask: "column", takes: "total", none: "How many are there" }, { key: "valueAs", label: "When that is", ask: "choice", choices: [["", "Now"], ["most", "The most at once"], ["change", "How much it went up or down"]] }, { key: "wide", label: "Number under each box", ask: "column", takes: "total", none: "The average time" }, { key: "order", label: "Steps in order", help: "One on each line, from first to last.", ask: "names", from: "by" }, ABOUT, TIP],
  expand: [{ key: "text", label: "Words in the row", ask: "words" }, by("A row for each", "category", "One row for everything"), { key: "columns", label: "Small charts in the row", ask: "small", most: 6 }, { key: "opens", label: "Its charts open", help: "While you edit, they always open under the row.", ask: "choice", choices: [["", "Under the row"], ["popup", "Over the page"]] }, SCALES],
  table: [by("A row for each", "category"), { key: "columns", label: "Columns", ask: "small", most: 6 }, SCALES],
  multiples: [by("A chart for each", "category"), { key: "chart", label: "The chart", ask: "small", most: 1 }, SCALES],
};
/** Settings that the builder leaves to code, by their chart, each with why. */
export const LEFT_TO_CODE: Record<string, Record<string, string>> = {
  trend: { projection: "It needs columns made for it." }, change: { earlier: "It's what it does without a column for Before." },
  map: { at: "A Point Map and a Map Stack find the latitude and longitude by themselves.", toAt: "It's for a flow map without shapes.", levels: "It's a shorter way to write layers.", apart: "The shapes already say which places go in a box of their own." },
  process: { wideAs: "The width is only written in a log of steps.", to: "A log of steps has it.", moves: "A log of steps has it.", arrivals: "A log of steps has it." },
  expand: { views: "They're charts of their own, with a list of them in the panel." },
};

/** Scales that people answer on, from one end to the other. */
const ANSWERS = [
  ["strongly disagree", "disagree", "somewhat disagree", "neutral", "neither agree nor disagree", "neither", "somewhat agree", "agree", "strongly agree"],
  ["very dissatisfied", "dissatisfied", "neutral", "neither satisfied nor dissatisfied", "satisfied", "very satisfied"],
  ["very unlikely", "unlikely", "neutral", "likely", "very likely"],
  ["never", "rarely", "sometimes", "often", "always"], ["very poor", "poor", "fair", "average", "good", "very good", "excellent"],
];
const ASKED = /question|statement|item|prompt|asked/i;
/** The column with answers, and what they are in order. */
function answersIn(k: Known) {
  for (const column of choicesFor("category", k)) for (const scale of ANSWERS) {
    const names = k.names[column]!, order = scale.flatMap(answer => names.find(name => letters(name) === answer) ?? []), none = names.filter(name => !order.includes(name));
    if (order.length > 2 && none.length <= 2) return { column, order, ...(none.length && { none }) };
  }
  return undefined;
}
const smallest = (k: Known) => choicesFor("category", k).toSorted((a, b) => k.names[b]!.length - k.names[a]!.length)[0];
/** A column of places, with the smallest ones it can have. */
const placed = (k: Known, few = false) => Object.entries(k.placesIn).filter(([, shapes]) => !few || k.fewShapes.includes(shapes)).toSorted(([, a], [, b]) => k.shapes.indexOf(b) - k.shapes.indexOf(a))[0];
const pair = (k: Known) => { const all = Object.entries(k.placesIn); return all.flatMap(([a, shapes], i) => all.slice(i + 1).flatMap(([b, other]) => shapes === other ? [[a, b, shapes] as const] : []))[0]; };

export type Chart = {
  id: string; kind: string; name: string;
  /** The question it answers. */
  asks: string;
  /** How it starts with this data, or what's missing. */
  start(k: Known): Omit<Draft, "title"> | string;
};
const A_NUMBER = "a number", A_CATEGORY = "a category, such as a department";
type Need<T = string> = [found: T | undefined, missing: string];
/** Starts a chart when everything it needs is there. Each need is what was found, and what to say when nothing was. */
const needs = <T extends Record<string, Need<unknown>>>(all: T, make: (found: { [K in keyof T]: NonNullable<T[K][0]> }) => Omit<Draft, "title">) => {
  const missing = Object.values(all).filter(([found]) => !found).map(([, missing]) => missing);
  return missing.length ? missing.join(", and ") : make(Object.fromEntries(Object.entries(all).map(([name, [found]]) => [name, found])) as never);
};
const total = (k: Known): Need => [choicesFor("total", k)[0], A_NUMBER], sum = (k: Known): Need => [choicesFor("sum", k)[0], "a number that adds up"], split = (k: Known): Need => [choicesFor("split", k)[0], A_CATEGORY], category = (k: Known): Need => [choicesFor("category", k)[0], A_CATEGORY], dated = (k: Known): Need => [k.date, "a date"];
/** The number columns, without the rates and the row count. */
const measured = (k: Known) => k.waiting ? ["time"] : choicesFor("number", k).filter(name => k.columns[name] && name !== k.count);
/** How a number reads. Two that read the same way can be compared. */
const formatOf = (k: Known, name: string) => { const c = k.columns[name]; return c?.type === "number" ? c.format : k.rates[name]?.format ?? ".0%"; };
const sameUnit = (k: Known) => { const all = choicesFor("total", k), same = all.find(a => all.some(b => a !== b && formatOf(k, a) === formatOf(k, b))); return same && all.filter(name => formatOf(k, name) === formatOf(k, same)).slice(0, 5); };
/** Whether a number has an earlier one while every date shows. One that adds up over all of them doesn't. */
const hasEarlier = (k: Known, value: string) => { const c = k.columns[value]; return k.hasYear && c?.type === "number" && c.overTime === "last"; };
/** Whether a number is how many there are at a moment. One that adds up over dates can't be set against it. */
const isMoment = (k: Known, name: string) => { const c = k.columns[name]; return c?.type === "number" && (c.overTime === "last" || c.overTime === "running"); };
/** Something to set a number against: last year, or another number. */
const against = (k: Known, value: string) => hasEarlier(k, value) ? { earlier: true } : (other => other ? { compare: other } : undefined)(choicesFor("total", k).find(name => name !== value && name !== k.count && formatOf(k, name) === formatOf(k, value) && isMoment(k, name) === isMoment(k, value)));
const second = (k: Known): Need<ReturnType<typeof against>> => [against(k, choicesFor("total", k)[0] ?? ""), "a second number in the same unit, or one that's counted at a moment, with dates more than a year apart"];
const boxes = (k: Known) => choicesFor("boxes", k).find(name => k.names[name]!.length > 1), two = (k: Known) => choicesFor("total", k).filter(name => name !== k.count && k.columns[name]?.type !== "yesno");
const places = (k: Known, few = false): Need<[by: string, places: string]> => [placed(k, few), "a column of places, such as states"];

export const CHARTS: Chart[] = [
  { id: "title", kind: "title", name: "Heading", asks: "What are the next charts about?", start: () => ({ kind: "title" }) },
  { id: "number", kind: "number", name: "Card", asks: "What's the number?", start: k => needs({ value: total(k) }, ({ value }) => ({ kind: "number", value, ...(hasEarlier(k, value) && { earlier: true }) })) },
  { id: "gauge", kind: "gauge", name: "Gauge", asks: "How close is it to full?", start: k => needs({ value: [Object.keys(k.rates)[0] ?? choicesFor("yesno", k)[0] ?? choicesFor("total", k)[0], A_NUMBER] }, ({ value }) => ({ kind: "gauge", value })) },
  { id: "level", kind: "level", name: "Level", asks: "How far is it from its target?", start: k => needs({ value: total(k), other: second(k) }, ({ value, other }) => ({ kind: "level", value, ...other })) },
  { id: "pill", kind: "pill", name: "Pill", asks: "Did it pass?", start: k => needs({ value: [choicesFor("yesno", k)[0], "a yes or no column"] }, ({ value }) => ({ kind: "pill", value })) },
  { id: "bars", kind: "bars", name: "Horizontal Bar", asks: "Which is largest?", start: k => needs({ value: total(k), by: split(k) }, found => ({ kind: "bars", ...found })) },
  { id: "upright", kind: "bars", name: "Vertical Bar", asks: "Which is largest, with a few short names?", start: k => needs({ value: total(k), by: split(k) }, found => ({ kind: "bars", ...found, upright: true })) },
  { id: "stacked", kind: "stacked", name: "Stacked Bar", asks: "What share is each one?", start: k => needs({ value: sum(k), by: category(k) }, found => ({ kind: "stacked", ...found })) },
  { id: "overlap", kind: "overlap", name: "Overlap", asks: "How many are in more than one group?", start: k => needs({ value: sum(k), by: [choicesFor("groups", k).find(name => k.names[name]!.length > 1 && k.names[name]!.length < 4), "a column with two or three groups in each cell, such as Safety; First aid"] }, found => ({ kind: "overlap", ...found })) },
  { id: "trend", kind: "trend", name: "Trend", asks: "How did it change?", start: k => needs({ date: dated(k), value: total(k) }, ({ value }) => ({ kind: "trend", value })) },
  { id: "lines", kind: "lines", name: "Multi-Line", asks: "How did these numbers change together?", start: k => needs({ date: dated(k), values: [sameUnit(k), "two numbers in the same unit"] }, ({ values }) => ({ kind: "lines", values })) },
  { id: "dual", kind: "dual", name: "Dual Axis", asks: "Did two different numbers move together?", start: k => needs({ date: dated(k), values: [choicesFor("total", k).length > 1 && choicesFor("total", k).slice(0, 2), "two numbers"] }, ({ values }) => ({ kind: "dual", values })) },
  { id: "change", kind: "change", name: "Before/After", asks: "Who went up, and who went down?", start: k => needs({ value: total(k), by: split(k), other: second(k) }, ({ value, by, other }) => ({ kind: "change", value, by, ...("compare" in other && other) })) },
  { id: "distribution", kind: "distribution", name: "Distribution", asks: "Where are most of them?", start: k => needs({ value: [measured(k)[0], A_NUMBER] }, ({ value }) => ({ kind: "distribution", value, ...(k.waiting && { per: "item", count: LEFT }) })) },
  { id: "density", kind: "density", name: "Density", asks: "Do two numbers go together?", start: k => { const all = measured(k); return needs({ two: [all[1], "two numbers in each row"] }, () => ({ kind: "density", value: all[0], along: all[1] })); } },
  { id: "curve", kind: "curve", name: "Curve", asks: "What is it at each step along a number?", start: k => needs({ along: [choicesFor("number", k).find(name => { const c = k.columns[name]; return c?.type === "number" && c.across === "none"; }), "a number that doesn't add up, such as a distance"], value: [choicesFor("sum", k).find(name => name !== k.count), "another number"] }, found => ({ kind: "curve", ...found })) },
  { id: "sankey", kind: "sankey", name: "Sankey", asks: "Where does it go?", start: k => k.waiting ? { kind: "sankey", value: LEFT, stages: ["phase", NEXT] } : needs({ value: sum(k), stages: [choicesFor("split", k).length > 1 && choicesFor("split", k).slice(0, 2), "two categories"] }, found => ({ kind: "sankey", ...found })) },
  { id: "heat", kind: "heat", name: "Heat Table", asks: "What's the number for each pair?", start: k => needs({ value: total(k), by: split(k), other: [k.date ?? choicesFor("split", k)[1], "a date, or a second category"] }, ({ value, by, other }) => ({ kind: "heat", value, by, ...(other !== k.date && { across: other }), width: "full" })) },
  { id: "survey", kind: "survey", name: "Survey", asks: "What did people answer?", start: k => { const answers = answersIn(k); return needs({ value: sum(k), answers: [answers, "answers on a scale, such as Agree and Disagree"], by: [choicesFor("category", k).filter(name => name !== answers?.column).toSorted((a, b) => Number(ASKED.test(b)) - Number(ASKED.test(a)))[0], "a category for its rows, such as each question"] }, ({ value, by, answers }) => ({ kind: "survey", value: k.count ?? value, by, answers, sides: true, width: "full" })); } },
  { id: "filled", kind: "map", name: "Filled Map", asks: "Where is it high, and where is it low?", start: k => needs({ value: total(k), places: places(k) }, ({ value, places: [by, places] }) => ({ kind: "map", value, by, places })) },
  { id: "tiles", kind: "map", name: "Tile Map", asks: "Where is it, when small places matter as much?", start: k => needs({ value: total(k), places: places(k, true) }, ({ value, places: [by, places] }) => ({ kind: "map", value, by, places, tiles: "hexagons" })) },
  { id: "points", kind: "map", name: "Point Map", asks: "Where is each one?", start: k => needs({ value: sum(k), at: [k.at, "a latitude and a longitude"], by: [smallest(k), "a name for each place"], places: [k.shapes[0], "shapes to put them on"] }, ({ value, by, at, places }) => ({ kind: "map", value, by, at, places })) },
  { id: "stack", kind: "map", name: "Map Stack", asks: "Where is it, from the whole map down to one place?", start: k => { const [by, shape] = placed(k) ?? [], from = k.shapes.indexOf(shape ?? ""); return needs({ value: sum(k), layers: [k.at && smallest(k) ? [...k.shapes.map(places => ({ places })), { dots: true }] : from > 0 && k.shapes.slice(0, from + 1).map(places => ({ places })), "a latitude and a longitude, or a column of small places such as counties"] }, ({ value, layers }) => ({ kind: "map", value, by: k.at ? smallest(k) : by, ...(k.at && { at: k.at }), layers })); } },
  { id: "flows", kind: "map", name: "Flow Map", asks: "Who moves from place to place?", start: k => needs({ value: sum(k), pair: [pair(k), "two columns of places, for where each one starts and ends"] }, ({ value, pair: [by, to, places] }) => ({ kind: "map", value, by, to, places })) },
  { id: "process", kind: "process", name: "Process Map", asks: "Where does it wait?", start: k => k.waiting ? k.waiting.length <= MOST_BOXES ? { kind: "process", by: "phase", order: k.waiting, width: "full" } : `${MOST_BOXES} steps or fewer` : needs({ by: [boxes(k), "up to 12 steps"], two: [two(k)[1], "a row for each time something reached a step, or two numbers for each step"] }, ({ by, two: wide }) => ({ kind: "process", by, value: two(k)[0], wide, order: k.listed[by]!, width: "full" })) },
  { id: "expand", kind: "expand", name: "Expanding Card", asks: "What's behind this number?", start: k => {
    const views = ["trend", "bars", ...(hasKind("distribution") ? ["distribution"] : [])].flatMap(id => { const made = CHARTS.find(chart => chart.id === id)!.start(k); return typeof made === "string" ? [] : [{ ...made, title: titleFor(made, k) }]; }).slice(0, 2);
    return needs({ value: total(k), views: [views.length && views, A_CATEGORY] }, ({ value, views }) => ({ kind: "expand", columns: [{ kind: "number", value }, ...(k.date ? [{ kind: "trend", value, title: `${labelOf(value, k)} over time` }] : [])], views }));
  } },
  { id: "table", kind: "table", name: "Chart Table", asks: "How is each one doing, on several things?", start: k => needs({ value: total(k), by: category(k) }, ({ value, by }) => ({ kind: "table", by, columns: [k.date ? { kind: "trend", value, title: `${labelOf(value, k)} over time` } : { kind: "bars", value }, ...choicesFor("total", k).filter(name => name !== k.count && (k.date || name !== value)).slice(0, 2).map(value => ({ kind: "number", value }))], width: "full" })) },
  { id: "multiples", kind: "multiples", name: "Small Multiples", asks: "Does each one look the same?", start: k => needs({ value: total(k), by: category(k), date: dated(k) }, ({ value, by }) => ({ kind: "multiples", by, chart: { kind: "trend", value }, width: "full" })) },
];
/** The chart in the list that some settings are. */
export const chartOf = (view: Omit<Draft, "title">) => CHARTS.find(({ id, kind }) => kind === view.kind && (kind !== "map" && kind !== "bars" || id === (kind === "bars" ? view.upright ? "upright" : "bars" : view.layers ? "stack" : view.to ? "flows" : view.at ? "points" : view.tiles ? "tiles" : "filled")))!;

/** Every chart, with the ones inside Expanding Cards. */
export const everyOne = (views: Draft[]): Draft[] => views.flatMap(view => [view, ...chartsIn(view)]);
/** A chart with a title that no other one here has, because people find charts by them. */
export function unlike(view: Draft, views: Draft[]): Draft { let { title } = view; for (let n = 2; views.some(other => other.title === title); n++) title = `${view.title} (${n})`; return { ...view, title }; }
/** The same for a new chart, with any that are inside it. */
export function allUnlike(view: Draft, views: Draft[]): Draft {
  const all = [...views, unlike(view, views)], made = all.at(-1)!;
  return made.kind === "expand" ? { ...made, views: chartsIn(made).map(inside => { const other = unlike(inside, all); all.push(other); return other; }) } : made;
}
/** A title from a chart's columns, until someone writes their own. */
export function titleFor(view: Omit<Draft, "title">, k: Known): string {
  const label = (name: unknown) => k.waiting && name === HERE ? "How many are waiting" : labelOf(name, k), low = (name: unknown) => lower(label(name)), { kind, value, by } = view, list = (names: unknown, between: string) => (names as string[]).map((name, i) => i ? low(name) : label(name)).join(between);
  switch (kind) {
    case "title": return "A heading";
    case "number": case "pill": return label(value);
    case "gauge": return `${label(value)} on a scale`;
    case "level": return `${label(value)} against ${view.compare ? low(view.compare) : view.earlier ? "the year before" : "its target"}`;
    case "trend": return `${label(value)} over time${by ? `, by ${low(by)}` : ""}`;
    case "lines": case "dual": return `${list(view.values, " and ")} over time`;
    case "change": return view.compare ? `${label(view.compare)} and ${low(value)}` : `${label(value)}, before and after`;
    case "distribution": return view.per ? `${label(value)} for each ${low(view.per)}` : `${label(value)}, from low to high`;
    case "process": return value && value !== HERE ? `${label(value)} in each ${low(by)}` : `How many are in each ${low(by)}`;
    case "expand": return by ? `Each ${low(by)}` : `More about ${low((view.columns as Draft[] | undefined)?.[0]?.value ?? chartsIn(view as Draft)[0]!.value)}`;
    case "density": case "curve": return `${label(value)} and ${low(view.along)}`;
    case "sankey": return list(view.stages, " to ");
    case "survey": return `Answers, by ${low(by)}`;
    case "heat": return `${label(value)}, by ${low(by)} and ${view.across ? low(view.across) : "date"}`;
    case "table": return `Every ${low(by)}`;
    case "multiples": return `${label((view.chart as Draft).value)}, for each ${low(by)}`;
    case "bars": return `${label(value)} ${view.upright ? "for each" : "by"} ${low(by)}`;
    case "map": return view.to ? `${label(value)}, from place to place` : view.layers ? `${label(value)} on the map` : `${label(value)}, by ${low(by)}`;
    case "stacked": return `Share of ${low(value)} by ${low(by)}`;
    default: return `${label(value)} by ${low(by)}`;
  }
}
/** A title that the builder wrote, written again for a chart that changed. One that someone wrote stays. A number at the end, which keeps it apart from another, stays too. */
export function retitled(before: Draft, was: Known, now: Draft, known: Known): Draft {
  const [, title, number = ""] = /^(.*?)( \(\d+\))?$/s.exec(before.title)!;
  return title === titleFor(before, was) ? { ...now, title: titleFor(now, known) + number } : now;
}
