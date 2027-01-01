// What each kind of chart can do. A new kind has to answer all of this, so it can't quietly accept something it doesn't show.
import type { AnyView, SizeSpec, SmallSpec, ViewSpec } from "./view.ts";
import { INSIDES } from "../look/theme.ts";

type Setting = Exclude<keyof AnyView, "kind" | "title" | "value" | "by" | "spots" | "steps" | "zoom" | "beyond" | "follows" | keyof SizeSpec>;
export type Kind = {
  /** Its name, for messages. The guide and the playground use the same ones, and say which way bars go or what a map's tiles are. */
  name: string;
  /** Shows one number, which is announced after a filter. */
  isOne: boolean;
  /** Has a place for every date. The others add the dates up, or use the latest. A heat table does only sometimes, so ask `hasDates` too. */
  eachDate: boolean;
  /** The most names it shows, counting "Others". */
  most: number | undefined;
  /** Has a button for more names than that. */
  grows?: true;
  /** Shows what share each one is, and not its number. */
  shares?: true;
  /** Keeps every name when one of them is chosen, to compare it with the rest. */
  keeps?: true;
  by: "never" | "maybe" | "always";
  /** Color tells its names apart. The other charts then use the same colors for those names. */
  tellsApart: boolean;
  /** Moves when it loads, so there are moving pictures of it. */
  moves: boolean;
  /** Its summary says how far the number is from its target, and not only which side it's on. */
  saysDistance: boolean;
  /** Still reads well when it's small, in a table or beside others like it. */
  isSmall: boolean;
  takes: Setting[];
};
/** Each kind can take only what its own type in `ViewSpec` has. */
type Kinds = { [K in ViewSpec["kind"]]: Kind & { takes: (Setting & keyof Extract<ViewSpec, { kind: K }>)[]; isSmall: K extends SmallSpec["kind"] ? true : false } };

const ONE = { isSmall: true, isOne: true, eachDate: false, most: undefined, by: "never", tellsApart: false, saysDistance: false } as const, SPLIT = { isSmall: false, isOne: false, eachDate: false, by: "always", tellsApart: false, moves: true, saysDistance: false } as const, POINTED = ["tooltip", "description"] as const;
const MANY_NUMBERS = { isSmall: false, isOne: false, eachDate: true, most: undefined, by: "never", tellsApart: true, moves: true, saysDistance: false, takes: ["values", "tooltip", "sentence", "zero"] } satisfies Omit<Kind, "name">;
export const KINDS: Kinds = {
  // Past this many lines there are no more marks to tell them apart.
  trend: { name: "a Trend", isSmall: true, isOne: false, eachDate: true, most: INSIDES.length, by: "maybe", tellsApart: true, moves: true, saysDistance: false, takes: ["target", "compare", "earlier", "projection", "sentence", "zero", ...POINTED] },
  // The lines are different things, so there's no "Others" to add the rest up in. Too many are refused.
  lines: { ...MANY_NUMBERS, name: "a Multi-Line" },
  dual: { ...MANY_NUMBERS, name: "a Dual Axis" },
  bars: { ...SPLIT, name: "a Bar", isSmall: true, most: 12, grows: true, keeps: true, takes: ["target", "compare", "earlier", "upright", "follow", "sentence", ...POINTED] },
  // "Others" is gray, so there's room for one more than there are colors.
  stacked: { ...SPLIT, name: "a Stacked Bar", most: INSIDES.length + 1, shares: true, keeps: true, tellsApart: true, takes: ["order", "upright", "tooltip"] },
  change: { ...SPLIT, name: "a Before/After", isSmall: true, most: 12, takes: ["compare", "earlier", "sentence", "zero", ...POINTED] },
  overlap: { ...SPLIT, name: "an Overlap", most: undefined, tellsApart: true, takes: ["list", ...POINTED] },
  distribution: { ...SPLIT, name: "a Distribution", isSmall: true, most: INSIDES.length, by: "maybe", tellsApart: true, takes: ["count", "per", "scale", "boxplot", "tooltip", "zero"] },
  density: { ...SPLIT, name: "a Density", most: 3, by: "maybe", tellsApart: true, takes: ["along", "count", "scale", "alongScale", "outline", "middle", "tooltip", "zero"] },
  curve: { ...SPLIT, name: "a Curve", most: undefined, by: "maybe", tellsApart: true, takes: ["along", "alongScale", "tooltip", "zero"] },
  sankey: { ...SPLIT, name: "a Sankey", most: INSIDES.length + 1, by: "never", tellsApart: true, takes: ["stages", "tooltip"] },
  survey: { ...SPLIT, name: "a Survey", isSmall: true, most: undefined, shares: true, takes: ["answers", "sides", "questions", "tooltip"] },
  heat: { ...SPLIT, name: "a Heat Table", moves: false, most: undefined, takes: ["across", "order", "each", "scale", "tooltip"] },
  map: { ...SPLIT, name: "a Map", moves: false, most: undefined, takes: ["places", "layers", "levels", "tiles", "at", "to", "toAt", "apart", "regions", "across", "shade", "scale", "tooltip"] },
  process: { ...SPLIT, name: "a Process Map", most: undefined, keeps: true, takes: ["wide", "order", "valueAs", "wideAs", "to", "moves", "arrivals", ...POINTED] },
  number: { ...ONE, name: "a Card", moves: false, takes: ["target", "compare", "earlier", "sentence"] },
  pill: { ...ONE, name: "a Pill", moves: false, takes: [] },
  gauge: { ...ONE, name: "a Gauge", moves: true, takes: ["target", "compare", "earlier", "scale", "sentence"] },
  level: { ...ONE, name: "a Level", moves: true, saysDistance: true, takes: ["target", "compare", "earlier", "reach", "sentence"] },
  table: { ...SPLIT, name: "a Chart Table", most: undefined, takes: ["columns", "scales"] },
  multiples: { ...SPLIT, name: "Small Multiples", most: undefined, takes: ["chart", "scales"] },
  expand: { ...SPLIT, name: "an Expanding Card", moves: false, most: undefined, by: "maybe", takes: ["text", "columns", "scales", "views", "opens"] },
};
/** The kinds that can do something, for a message. */
export const kindsThat = (can: (kind: Kind) => boolean) => listOf(Object.entries(KINDS).filter(([, kind]) => can(kind)).map(([name]) => name));

const WORDS: Record<Setting, string> = {
  text: "text", views: "views", opens: "a way to open", values: "several numbers", stages: "stages", answers: "answers", sides: "two sides", questions: "a list of questions", across: "a second category", order: "an order of its own", each: "dates joined together", places: "places", layers: "layers", levels: "levels", tiles: "tiles", at: "a latitude and longitude", to: "a place where each one ends", toAt: "a second latitude and longitude", apart: "small maps for some places", regions: "regions pulled apart", shade: "a number for its shade", target: "a target", compare: "a comparison", earlier: "an earlier period", projection: "projections", upright: "upright bars", follow: "a map to follow", tooltip: "a tooltip", description: "a description", sentence: "a sentence of its own", scale: "a scale", reach: "a reach", count: "a count", per: "a total for each name", wide: "a number for its width", valueAs: "another way to read a running number", wideAs: "another way to read its width", moves: "a number that goes from phase to phase", arrivals: "how many arrived", boxplot: "a box plot", along: "a number to go along", alongScale: "a second scale", outline: "an outline", middle: "a line through the middle", list: "a list", columns: "columns", chart: "a chart for each name", scales: "a choice of scales", zero: "a choice about zero",
};
export const SETTINGS = Object.keys(WORDS) as Setting[];
export const listOf = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
/** Such as: is an Overlap, which can't have a target. Use trend, bars, number, gauge or level. */
export const refuse = (kind: ViewSpec["kind"], setting: Setting) =>
  setting === "each" ? `is ${KINDS[kind].name}, which uses the dashboard's each. Put each there, beside views.` : `is ${KINDS[kind].name}, which can't have ${WORDS[setting]}. Use ${kindsThat(kind => kind.takes.includes(setting))}.`;
/** Whether a map is colored by category. */
export const hasLeaders = ({ kind, across }: Pick<AnyView, "kind" | "across">) => kind === "map" && across !== undefined;
