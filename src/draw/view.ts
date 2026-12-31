// What a view can ask for, and a card with one chart in it.
import { columnsOf, EACH, inOrder, MOST_ACROSS, partsOf, specOf, type Each, type Answer, type AnswerSpec, type Question, type Item } from "../data/answer.ts";
import { fail, list, onlyThese } from "../data/error.ts";
import { format, readDate, type Format } from "../data/format.ts";
import { groupsIn } from "../data/filter.ts";
import { INSIDES } from "../look/theme.ts";
import { isUsable, type NumberSpec, type Table, type TableSpec } from "../data/table.ts";
import type { AskedScale, Scale } from "../data/shape.ts";
import { AVERAGE, HERE } from "../data/phases.ts";
import { bars } from "./bars.ts";
import { change } from "./change.ts";
import { Card, HEIGHTS, type Drawn, type Shell } from "./card.ts";
import { density } from "./density.ts";
import { distribution } from "./distribution.ts";
import type { Cell, Named } from "./export.ts";
import { askFor, type Extras, type ExtraSpec } from "./extras.ts";
import type { Notes } from "../data/notes.ts";
import { gauge } from "./gauge.ts";
import type { Ink } from "./inks.ts";
import { KINDS, kindsThat, listOf, refuse, SETTINGS, type Kind } from "./kinds.ts";
import { heat } from "./heat.ts";
import { hasLeaders } from "./leaders.ts";
import { splitApart } from "./globe.ts";
import { listed, MOST_TILES, TILES, type Tiles } from "./tiles.ts";
import { findPlaces, map } from "./map.ts";
import { insetFor, isPlaces, isRegions, regionsOf, whyNotRegions, type Box, type Places } from "../data/places.ts";
import { checkAt, readSpots, type LocationColumns, type Spots } from "../data/spots.ts";
import { dots, settle } from "./dots.ts";
import { level } from "./level.ts";
import type { Moves } from "./motion.ts";
import { number } from "./number.ts";
import { pill, type Names } from "./pill.ts";
import { process } from "./process.ts";
import { overlap } from "./overlap.ts";
import { Reading, type Filtered } from "./reading.ts";
import { sankey } from "./sankey.ts";
import { checkSentence } from "./sentence.ts";
import type { Pointed, Spot, Words } from "./tip.ts";
import { trailOf, type Where, type Zoom } from "./levels.ts";
import { button, html } from "./dom.ts";
import { MOST_ANSWERS, survey } from "./survey.ts";
import { trend } from "./trend.ts";

/** How much room a chart takes. Every kind has these. */
export type SizeSpec = {
  /** How much of a row it takes: a `third`, a `half` or all of it (`full`). Without this it's half, but upright bars take the whole row when their names need it. On a small screen, each chart gets a row of its own. */
  width?: typeof WIDTHS[number];
  /** `short`, `medium` or `tall`. It's medium without this. It can still take more, to fit its names or a reader's larger text. */
  height?: keyof typeof HEIGHTS;
};
const WIDTHS = ["third", "half", "full"] as const;

/** `value` is a number column or a rate, and `by` is the category or groups column to split it by. */
export type ViewSpec = { title: string } & SizeSpec & (
  /** Two to five numbers over time, on one scale. They're all in the same unit, such as dollars. */
  | { kind: "lines"; values: string[] } & Pick<WordSpec, "tooltip"> & SaidSpec & ZeroSpec
  /** Two numbers over time that need different scales. The first has the scale on the left, and the second has the one on the right. */
  | { kind: "dual"; values: [left: string, right: string] } & Pick<WordSpec, "tooltip"> & SaidSpec & ZeroSpec
  | { value: string } & (
  | { kind: "trend"; by?: string } & ExtraSpec & WordSpec & SaidSpec & ZeroSpec
  | { kind: "bars"; by: string; /** Bars that stand up. They lie down when there isn't room for their names. */ upright?: boolean } & Omit<ExtraSpec, "projection"> & WordSpec & SaidSpec
  /** Before and after: a dot for each name's number, a hollow one for where it was, and a line between them. It compares with the same dates a year earlier, unless `compare` names another column or rate. */
  | { kind: "change"; by: string } & Pick<ExtraSpec, "compare" | "earlier"> & WordSpec & SaidSpec & ZeroSpec
  /** `by` is a groups column with two or three groups. */
  | { kind: "overlap"; by: string; /** A list of every piece beside the donut, with those in none of the groups. */ list?: boolean } & WordSpec
  /** A curve that shows how a number is spread out, a row at a time. */
  | { kind: "distribution"; by?: string; /** The column that says how many each row stands for, such as employees. Without it, each row is one. */ count?: string; /** A category column, such as an application's number. The value is added up for each name in it, over the rows the filters leave, and each name counts once. One with a missing number has no total. */ per?: string; /** Where the scale starts and ends, and whether each step multiplies. Without it, all of the data decides. */ scale?: Scale; /** A box plot over the curve, for each name. */ boxplot?: boolean } & Pick<WordSpec, "tooltip"> & ZeroSpec
  /** How two numbers go together, a row at a time. `value` goes up, and `along` goes across. It's shaded where the crowd is, with dots for the ones farthest from it. */
  | { kind: "density"; along: string; by?: string; count?: string; scale?: Scale; /** The same as `scale`, for `along`. */ alongScale?: Scale; /** A line around about half of each name's rows, where they're closest together. `true` always shows it, and `false` never does. Without this, it shows when there's one name. High contrast always shows it. */ outline?: boolean; /** The same, for a line through the middle. High contrast doesn't change it. */ middle?: boolean } & Pick<WordSpec, "tooltip"> & ZeroSpec
  /** How a total goes from the names in one column to the names in the next. `stages` is two to four category or groups columns, in order. */
  | { kind: "sankey"; by?: undefined; stages: string[] } & Pick<WordSpec, "tooltip">
  /** What people answered, with a row for each name in `by`, such as each question. `value` is how many people each row of the table stands for. */
  | { kind: "survey"; by: string; /** Which names in `by` come first, in order. Without it, they're in order by name. */ questions?: string[] } & SurveySpec & Pick<WordSpec, "tooltip">
  /** A real table with shaded cells. It has a row for each name in `by`. */
  | { kind: "heat"; by: string; /** Where the shades start and end, and whether each step multiplies. Without it, the numbers decide. */ scale?: Scale } & HeatSpec & Pick<WordSpec, "tooltip">
  /** Places filled with a stronger shade for a larger number, in the color of their largest category with `across`, or a dot for each name with `at`. `by` is a category column with the names or codes of the places, or the names of the dots. */
  | { kind: "map"; by: string; /** Where the shades start and end, and whether each step multiplies. Without it, the numbers decide. A map without shades can't have one. */ scale?: Scale } & MapSpec & MapBase & MapLook & Pick<WordSpec, "tooltip">
  | ({ by?: undefined } & Omit<ExtraSpec, "projection"> & SaidSpec & (
    | { kind: "number" }
    /** Half a ring that fills up to the number. */
    | { kind: "gauge" } & Pick<OneSpec, "scale">
    /** A builder's level. Its bubble shows how far the number is from its target, or from what it's compared with. */
    | { kind: "level" } & Pick<OneSpec, "reach">)))
  /** A process, with a box for each phase in `by`, from left to right. `value` sets how tall a box is, and `wide` how wide. Without them, that's how many are in the phase now, and the average time in it, from the columns that `phasesFrom()` makes. */
  | { kind: "process"; by: string; value?: string; /** A number column or a rate, for how wide each box is. */ wide?: string; /** The phases in order. Without it, they're in order by name. Any that are left out go last. */ order?: string[] } & WordSpec
  /** A yes or no answer, such as pass or fail, in a pill with an icon and a word. `value` is a yesno column. Over several rows, it says how many are yes. */
  | { kind: "pill"; value: string; by?: undefined }
  /** A table with a row for each name, and a small chart, a number or a pill in every column. */
  | { kind: "table"; by: string; columns: SmallSpec[] } & ScalesSpec
  /** The same small chart, once for each name. */
  | { kind: "multiples"; by: string; chart: Exclude<SmallSpec, { kind: "number" | "pill" }> } & ScalesSpec);
/** A chart that's small enough for a cell. Clicking it opens the whole chart, apart from a `number` or a `pill`, which are only words and work only in a table. Without a title, it has its number's label. */
export type SmallSpec = { title?: string; value: string } & (
  | { kind: "trend" } & ExtraSpec & SaidSpec & ZeroSpec
  | { kind: "bars" } & Omit<ExtraSpec, "projection">
  | { kind: "change" } & Pick<ExtraSpec, "compare" | "earlier"> & ZeroSpec
  | { kind: "number" } & Omit<ExtraSpec, "projection"> & SaidSpec
  | { kind: "pill" }
  | { kind: "gauge" } & Omit<ExtraSpec, "projection"> & SaidSpec & Pick<OneSpec, "scale">
  | { kind: "level" } & Omit<ExtraSpec, "projection"> & SaidSpec & Pick<OneSpec, "reach">
  | { kind: "distribution"; count?: string; scale?: Scale; boxplot?: boolean } & ZeroSpec
  | { kind: "survey" } & SurveySpec);
type SurveySpec = {
  answers: AnswerSpec;
  /** Bars on both sides of a line, with a neutral answer across it. Without this, every answer has a bar of its own, and they all start from the same line. Each side is named for the words its answers share, such as "Agree". For other names, use a pair: the first half of the answers, then the second. */
  sides?: boolean | [first: string, second: string];
};
type HeatSpec = {
  /** A category or groups column, with a column in the table for each of its names. Without it, there's a column for each date. */
  across?: string;
  /** Which names go across, in order, 13 at most. Without it, all of them do, in order by name. */
  order?: string[];
  /** How dates are joined: `month`, `quarter` or `year`, or `date` to keep each one. More than 26 columns are joined further. Without it, they're joined only when there are more than 13. */
  each?: Each;
};
type MapSpec = {
  /** The shapes to fill, or the ones behind the dots: ones that come with Scrutable, such as `usStates`, or your own from `placesFrom()`. Only `tiles` work without them. */
  places?: Places;
  /** Draws every place as a tile of the same size, so a small one is as easy to see as a large one: `hexagons`, `circles` or `squares`. With `places`, each tile is about where its place is. Without them, the names in `by` go in order. There can be 200 at most, and they don't go with `at` or `regions`. */
  tiles?: Tiles;
  /** Draws a dot for each name in `by`, in place of filling shapes. It names the two number columns with where each one is, in degrees. A number that adds up sets how large a dot is, and a rate sets its shade. */
  at?: LocationColumns;
  /** A category column, with 13 names at most. Each place gets the color and pattern of the category with the largest number there. It's for filled places, and not for dots. */
  across?: string;
  /** A second number for dots, an amount or a rate, that sets their shade. `value` sets how large they are, so that has to add up. It goes with `at`. */
  shade?: string;
  /** Which places get a small map of their own, when they're far from the rest. Without it, the places say. An empty list puts them all on one map. With `tiles`, these places go at the lower left. */
  apart?: string[];
  /** Pulls the regions of a map a little apart, with a gap between them. `true` uses the ones that come with the places, such as the four Census regions of the US. Or name your own, with the places in each: `{ Pacific: ["CA", "OR", "WA"], "New England": ["CT", "ME", "MA", "NH", "RI", "VT"] }`. Places in none of them stay together, as a part of their own. Regions slide away from the middle of the map, so one with others all around it can cover part of a neighbor. It doesn't go with `tiles`. */
  regions?: boolean | Record<string, string[]>;
  /** Shapes to zoom through, the largest first, such as `[usStates, usCounties]`. The map starts filled with the first ones. Choosing a place goes into it and shows the next ones, and after the last ones, there's a dot for each name in `by`. The data only needs `at`, because Scrutable works out which places each location is in. It takes the place of `places`. */
  levels?: Places[];
};
/** What a map is made of: shapes, tiles about where places are, or tiles for names that aren't places. */
type MapBase = { levels?: undefined } & ({ places: Places; tiles?: undefined } | { places: Places; tiles: Tiles; at?: undefined; regions?: false } | { places?: undefined; tiles: Tiles; at?: undefined; apart?: undefined; regions?: false }) | { levels: Places[]; at: LocationColumns; places?: undefined; tiles?: undefined; shade?: undefined; scale?: undefined };
/** What goes together on a map: dots, places with shades, or places with the colors of categories. */
type MapLook = { at: LocationColumns; across?: undefined } | { at?: undefined; shade?: undefined; across?: undefined } | { at?: undefined; shade?: undefined; across: string; scale?: undefined };
type ScalesSpec = {
  /** `shared` puts every name on one scale, and `separate` gives each its own. Without this, they share one when all of them can still be read on it. */
  scales?: "shared" | "separate";
};
type OneSpec = {
  /** Where a gauge starts and ends. It starts at 0 and ends at a round number without this, or at 100% for a percent. It starts below 0 when a number is. It gets longer when a number wouldn't fit. */
  scale?: Omit<Scale, "log">;
  /** How far each end of a level is from its target. A tenth of the target without this, or a quarter of a target range if that's more. It gets longer when a number wouldn't fit. */
  reach?: number;
};
type ZeroSpec = {
  /** `true` always has zero on the scale, and `false` lets the scale go without it when the numbers are far from it. Without this, lines and before and after charts keep zero while people can still see the changes. Distributions and density fields follow their data, and `false` does the same there. */
  zero?: boolean;
};
type SaidSpec = {
  /** Your own words for the main points, such as "Riders go from {value.earliest} to {value.latest}." What's in braces is filled in from what's showing. Each kind has its own names to use, and a wrong one is refused with the list. It replaces everything Scrutable would say there, including targets, changes and projections. Without this, or when a number can't be said, Scrutable writes its own. */
  sentence?: string;
};
type WordSpec = {
  /** What opens when someone points at the chart. `one` is about one thing, and `all` has every name's number on that date, or in that range, every answer to that question, or a heat table's whole row. Without this, it's `one`. */
  tooltip?: "one" | "all" | "none";
  /** A text or category column with words to show beside each number. */
  description?: string;
};

/** A view with every setting any kind can have, to check or read one without knowing its kind. */
export type AnyView = SizeSpec & { kind: ViewSpec["kind"]; title: string; value: string; values?: string[]; by?: string; stages?: string[]; answers?: AnswerSpec; sides?: SurveySpec["sides"]; questions?: string[]; upright?: boolean; list?: boolean; boxplot?: boolean; per?: string; wide?: string; outline?: boolean; middle?: boolean; columns?: AnyView[]; chart?: AnyView; scales?: ScalesSpec["scales"]; /** Where the dots of a map are, once they have been found. */ spots?: Spots; /** A view for each level of a map that zooms, and what each one knows of the others. */ steps?: AnyView[]; zoom?: Zoom } & HeatSpec & Partial<MapSpec> & ExtraSpec & WordSpec & SaidSpec & ZeroSpec & Omit<OneSpec, "scale"> & { scale?: Scale; count?: string; along?: string; alongScale?: Scale };

/** A column a chart is split by: which of its names the filters keep, how each looks, and what choosing one does. `isColored` is only about Sankey charts, surveys, and before and after charts. */
export type Split = { label: string; kept: ReadonlySet<string>; isColored(): boolean; ink(item: Item): Ink; pick?(name: string): void };
export type Shown = {
  answer: Answer;
  /** For a chart over time, the place of the date the other charts show, when they show only one. */
  at?: number | undefined;
  /** The one date that's showing, when people go from date to date. */
  moment?: string | undefined;
  /** The filters it follows, in words. */
  within: string;
  label: string;
  format: Format;
  /** One for each line, when the lines are different numbers. Their names are the numbers' labels. */
  formats?: Format[];
  /** The smallest difference in the numbers themselves, however short they are on the chart. */
  step: number;
  /** A rate's change is a difference, and not a percent. */
  isRate: boolean;
  /** What true and false are called, for a yes or no column. */
  yesNo?: Names;
  /** The names in this chart that its own filter keeps. Empty when that filter is off. */
  kept: ReadonlySet<string>;
  /** Targets and the like. */
  extras: Extras;
  /** How a name looks, the same in every chart. */
  ink(item: Item): Ink;
  /** The most rows to show, for a chart that has pages of them. */
  most?: number;
  /** How tall to draw it, next to its usual height. 2 is twice as tall. */
  tall: number;
  /** Every column it's split by. `kept`, `ink` and `pick` are about the first one. */
  splits: Split[];
  /** What a question about shape counts. Without a column of its own, it has no name to use in a sentence. */
  counted?: { label: string; format: Format; isNamed: boolean; /** What each one is, when a number is added up for it first, such as an application. */ per?: string };
  /** The number that goes across, in a density field. */
  along?: { label: string; format: Format };
  /** The number that shades a map's dots, when another one sets their size. */
  shade?: { label: string; format: Format };
  /** The part of a map with levels that shows. */
  where?: Where | undefined;
  /** Called when someone clicks a name. Missing when there's nothing to filter by. */
  pick?: (name: string) => void;
};
/** What words and tables need, whatever size the chart is. */
export type Settled = Omit<Shown, "tall" | "at">;
/** A kind of chart: builds its page parts once, then updates them. */
export type Chart = {
  element: Element;
  /** Says what its marks are. It goes in the same place in every chart, at the bottom left. */
  key?: HTMLElement;
  /** `moves` collects what should move. Without it, everything is simply where it belongs. It gives back the format it used, if it had to shorten numbers more. */
  draw(shown: Shown, moves?: Moves): Format | void;
  /** For a chart over time: marks the date the other charts show, or takes the mark away. */
  follow?(at: number | undefined, moves?: Moves): void;
  /** Missing when the chart speaks for itself, as a single number does. */
  summary?(shown: Settled): string;
  /** Whether its scale can go without zero. It decides once. */
  floats?(shown: Settled): boolean;
  /** What would mislead people if the chart didn't say it, such as numbers it can't draw. `drawn` is the same, with the chart's own short numbers, which decide where a scale ends. */
  caveat?(shown: Settled, drawn: Settled): string;
  /** The regions of a map that are pulled apart, when it shows more than one. */
  regions?: string[];
  /** The region a name is in, on a map that pulls them apart. The table and the tooltip then say it too, because the gaps have no names. */
  regionOf?(name: string): string | undefined;
  /** For a map: moves the picture so that these names, or everything in view, starts from where another box was. */
  zoom?: MapZoom;
  /** How to read it, for the Info panel, when it has no words and tables of its own. */
  about?(shown: Settled): string;
  /** True when it has to be drawn again at a new width. */
  fitsWidth?: true;
  /** True when it shows only as many rows as it's told, so a long one gets a button for more. */
  hasPages?: true;
  /** How people point at its parts. */
  pointed?: Pointed;
  /** Its own words and tables, for a chart that shows something other than a number for each name or date. */
  own?: {
    /** How to read the chart, for the Info panel. */
    about(shown: Settled): string;
    /** How the numbers were made, for the Info panel. */
    made?(shown: Settled): string;
    /** How many rows its table has, without the names of the columns. */
    many(shown: Settled): number;
    rows(shown: Settled, isFile: boolean, most?: number): Cell[][];
    /** A short table to read before that one. In files and copies, it comes after it. */
    first?(shown: Settled, isFile: boolean): Named;
    read(shown: Settled, spot: Spot): Words;
  };
};

export type MapZoom = {
  /** The box around some of its names, or around the part that shows. */
  boxOf(names?: ReadonlySet<string>): Box | undefined;
  move(moves: Moves, was: Box, now: Box): void;
  /** Gives focus to a name, or to the one that Tab goes to. */
  focus(name?: string): void;
  /** Whether it can show a closer look at these areas. */
  canShow(inside: ReadonlySet<string>): boolean;
};

const MAKE: Record<Exclude<ViewSpec["kind"], "table" | "multiples">, (spec: AnyView & { groups: string[]; names: string[]; isEach: boolean }) => Chart> = { trend, bars, change, overlap, number, pill, gauge, level, distribution, density, sankey, survey, heat, process, map: spec => spec.spots ? dots(spec, spec.spots) : map(spec), lines: trend, dual: trend };

/** A view as the rest of Scrutable reads it. With several numbers, the first is its value. */
export function readView(view: ViewSpec, table: TableSpec): AnyView {
  const any = view as AnyView, small = any?.kind === "multiples" ? any.chart && [any.chart] : any?.kind === "table" ? any.columns : undefined;
  if (small && any.zero !== undefined) fail(`"${any.title}" has zero: ${any.zero}. Put it in ${any.columns ? "the column" : "chart"} instead, because the small charts are what have scales.`);
  if (any?.kind === "multiples" && any.columns !== undefined) fail(`"${any.title}" ${refuse("multiples", "columns")}`);
  if (Array.isArray(small)) return { ...any, columns: small.map(column => ({ ...withEarlier(column), title: column?.title ?? (partsOf(table, column?.value) ? specOf(table, column.value).label : column?.value) })), value: small[0]?.value ?? "" };
  return Array.isArray(any?.values) ? { ...any, value: any.value ?? any.values[0]! } : withPhases(withEarlier(any));
}
/** A process map uses the columns from `phasesFrom()`, unless it's told which. */
const withPhases = (view: AnyView): AnyView => view?.kind === "process" ? { ...view, value: view.value ?? HERE, wide: view.wide ?? AVERAGE } : view;
/** A before and after chart always has something to compare with. */
const withEarlier = (view: AnyView): AnyView => view?.kind === "change" && view.compare === undefined && view.earlier === undefined ? { ...view, earlier: true } : view;

/** These are only words, so they go in a table and not beside others like them. */
const isWords = (kind: string) => kind === "number" || kind === "pill";
/** The most small charts across a table. */
const MOST_COLUMNS = 6;
function checkSmall({ kind, title, columns, chart, scales }: AnyView) {
  const isTable = kind === "table";
  if (isTable ? !Array.isArray(columns) || !columns.length || columns.length > MOST_COLUMNS : !chart) fail(`"${title}" needs ${isTable ? `columns: [{ kind: "trend", value: "..." }], with one to ${MOST_COLUMNS} of them` : 'chart: { kind: "trend", value: "..." }, the chart to repeat'}.`);
  if (scales !== undefined && !["shared", "separate"].includes(scales)) fail(`"${title}" has scales: "${scales}". Use shared or separate.`);
  const one: AnyView[] = isTable ? columns! : [chart!];
  for (const column of one) {
    if (typeof column !== "object" || !column || typeof column.kind !== "string" || !Object.hasOwn(KINDS, column.kind)) fail(`"${title}" has a small chart of the kind "${column?.kind}". Use ${kindsThat(k => k.isSmall)}.`);
    if (!KINDS[column.kind].isSmall || !isTable && isWords(column.kind)) fail(`"${title}" can't use ${KINDS[column.kind].name} as a small chart, because it ${isWords(column.kind) ? "has nothing to draw" : "can't be read at that size"}. Use ${listOf(Object.entries(KINDS).filter(([name, k]) => k.isSmall && (isTable || !isWords(name))).map(([name]) => name))}.`);
    if (column.title !== undefined && (typeof column.title !== "string" || !column.title.trim())) fail(`A small chart in "${title}" has the title "${column.title}". Use words, or leave it out.`);
  }
  const titles = one.map(c => c.title), twice = titles.find((t, i) => titles.indexOf(t) < i);
  if (twice !== undefined) fail(`"${title}" has two columns called "${twice}". Give each one its own title.`);
}

function checkValues({ kind, title, value, values = [] }: AnyView, spec: TableSpec) {
  const isDual = kind === "dual", most = isDual ? 2 : INSIDES.length;
  if (Array.isArray(values) && values.length && value !== values[0]) fail(`"${title}" has both value and values. Leave out value: "${value}".`);
  if (!Array.isArray(values) || values.length < 2 || values.some(v => typeof v !== "string") || isDual && values.length > most)
    fail(`"${title}" needs values: ["...", "..."], ${isDual ? "two numbers. The first has the scale on the left, and the second has the one on the right" : `two to ${most} numbers to draw as lines`}.`);
  if (values.length > most) fail(`"${title}" has ${values.length} numbers, and people can follow up to ${most} lines. Different numbers can't be added up as "Others", so choose ${most} or make more charts.`);
  if (new Set(values).size < values.length) fail(`"${title}" has the same number twice. Use each one once.`);
  if (values.some(v => !partsOf(spec, v))) return; // It's refused later, with the ones to choose from.
  const all = values.map(v => specOf(spec, v)), twice = all.find(({ label }, i) => all.findIndex(a => a.label === label) < i);
  if (twice) fail(`"${title}" has two numbers labeled "${twice.label}". Give each one its own label.`);
  const unit = (code: string) => format(code).isPercent ? "%" : code.startsWith("$") ? "$" : "", other = all.findIndex(a => unit(a.format) !== unit(all[0]!.format));
  if (!isDual && other > 0) fail(`"${title}" can't show "${values[other]}" on the same scale as "${values[0]}", because they're in different units. Use dual for two numbers, or a chart for each.`);
}

/** The most levels a map can zoom through. */
const MOST_LEVELS = 4;
/** The most answers on a scale, and apart from it. */
const MOST_NONE = 2;
/** Whether it's a list of different names, with this many of them. */
const isList = (names: unknown, least = 1, most = Infinity) => Array.isArray(names) && names.length >= least && names.length <= most && names.every(n => typeof n === "string" && n.trim()) && new Set(names).size === names.length;
/** The names in a category column. Columns that aren't there are refused later, with the ones to choose from. */
const namesIn = ({ coded }: Table, column: string) => Object.hasOwn(coded, column) ? coded[column]!.names : undefined;
function checkAnswers({ title, by, answers, sides, questions }: AnyView, table: Table) {
  if (typeof answers !== "object" || !answers || typeof answers.column !== "string") return fail(`"${title}" needs answers: { column: "...", order: ["...", "..."] }, the column with the answers, and every answer in order.`);
  const { column, order, none = [] } = answers;
  onlyThese(answers, ["column", "order", "none"], `The answers of "${title}"`);
  if (!isList(order, 2, MOST_ANSWERS)) fail(`The answers of "${title}" need order: ["...", "..."], two to ${MOST_ANSWERS} different answers from one end to the other.`);
  if (!isList(none, 0, MOST_NONE) || none.some(n => order.includes(n))) fail(`The answers of "${title}" can have none: ["..."], one or two answers that aren't in order.`);
  if (column === by) fail(`"${title}" uses "${column}" for the questions and the answers. Use two different columns.`);
  if (sides !== undefined && typeof sides !== "boolean" && !(isList(sides, 2, 2))) fail(`"${title}" has sides: ${JSON.stringify(sides)}. Use true or false, or two different names, such as ["Disagree", "Agree"].`);
  if (Object.hasOwn(table.spec.columns, column) && table.spec.columns[column]!.type !== "category") fail(`"${title}" can't use "${column}" for its answers, because it isn't a category column.`);
  const extra = namesIn(table, column)?.filter(name => !order.includes(name) && !none.includes(name)) ?? [];
  if (extra.length) fail(`"${title}" doesn't say where these answers go: ${list(extra)}. Add them to order, or to none if they aren't on the scale.`);
  if (questions === undefined) return;
  if (!isList(questions)) fail(`"${title}" has questions that aren't a list of different names. Use questions: ["...", "..."].`);
  const asked = namesIn(table, by!), lost = asked ? questions.filter(q => !asked.includes(q)) : [];
  if (lost.length) fail(`"${title}" lists questions that aren't in "${by}": ${list(lost)}. Check how they're written.`);
}

/** The second category of a heat table, or of a map. `without` says what leaving it out does. */
function checkAcross(title: string, by: string, across: unknown, { spec }: Table, without = "") {
  if (typeof across !== "string" || !across) fail(`"${title}" has an across that isn't the name of a column. Name a category column, or leave it out${without}.`);
  if (across === spec.date) fail(`"${title}" has across: "${across}", which is the dates. Leave it out${without}.`);
  if (across === by) fail(`"${title}" uses "${by}" both ways. Use two different columns.`);
}
function checkHeat({ title, by, across, order, each }: AnyView, table: Table) {
  if (each !== undefined && (across !== undefined || !EACH.includes(each))) fail(`"${title}" has each: "${each}". ${across !== undefined ? "That's for dates, and its columns are names, so leave it out" : `Use ${listOf([...EACH])}`}.`);
  if (across === undefined) { if (order !== undefined) fail(`"${title}" has an order, and its columns are dates, which are always in order. Leave it out, or name a column with across.`); return; }
  checkAcross(title, by!, across, table, ", and there's a column for each date");
  if (order !== undefined && !isList(order)) fail(`"${title}" has an order that isn't a list of different names. Use order: ["...", "..."].`);
  const names = namesIn(table, across);
  if (!names) return;
  const lost = order?.filter(name => !names.includes(name)) ?? [], many = (order ?? names).length;
  if (lost.length) fail(`"${title}" lists names that aren't in "${across}": ${list(lost)}. Check how they're written.`);
  if (many > MOST_ACROSS) fail(`"${title}" would have ${many} columns, and there's room for ${MOST_ACROSS}. ${order ? "List fewer" : `Use order to say which ones${(namesIn(table, by!)?.length ?? 0) > MOST_ACROSS ? "" : `, or split it by "${across}" and put "${by}" across`}`}.`);
}

/** The most phases that a process map has. */
const MOST_PHASES = 12;
/** Every phase, in the order they go. */
function checkPhases({ title, by, value, wide, order }: AnyView, table: Table) {
  const { spec } = table, names = namesIn(table, by!);
  // Any other name that isn't there is refused later, with the ones to choose from.
  for (const [setting, name, what, usual] of [["value", value, "how tall", HERE], ["wide", wide, "how wide", AVERAGE]] as const) if (typeof name !== "string" || name === usual && !partsOf(spec, name)) fail(`"${title}" needs ${setting}: "...", a number column or a rate that says ${what} each box is. Without it, that's "${usual}", which phasesFrom() makes.`);
  if (value === wide) fail(`"${title}" uses "${value}" both ways. Use two different numbers.`);
  if (order !== undefined && !isList(order)) fail(`"${title}" has an order that isn't a list of different names. Use order: ["...", "..."].`);
  const type = Object.hasOwn(spec.columns, by!) ? spec.columns[by!]!.type : undefined;
  if (type === "groups") fail(`"${title}" is split by "${by}", a groups column, and a row can be in only one phase. Use a category column.`);
  if (!names || type !== "category") return; // It's refused later, with the ones to choose from.
  const lost = order?.filter(name => !names.includes(name)) ?? [];
  if (lost.length) fail(`"${title}" lists phases that aren't in "${by}": ${list(lost)}. Check how they're written.`);
  if (names.length > MOST_PHASES) fail(`"${title}" would have ${names.length} phases, and there's room for ${MOST_PHASES}. Join some of them in the data.`);
  return [...order ?? [], ...names.filter(name => !order?.includes(name)).sort(inOrder)];
}

function checkMap(view: AnyView, table: Table) {
  const { title, by, value, at, apart, regions, scale, across, shade, tiles, levels } = view;
  const { spec } = table, parts = partsOf(spec, value)?.length;
  if (levels !== undefined) {
    if (!Array.isArray(levels) || !levels.length || levels.length > MOST_LEVELS || !levels.every(isPlaces)) fail(`"${title}" needs levels: [usStates, usCounties], one to ${MOST_LEVELS} sets of places with the largest first.`);
    const twice = levels.find((l, i) => levels.findIndex(o => o.what === l.what) < i);
    if (twice) fail(`"${title}" has two levels called "${twice.what}". Use each kind of place once.`);
    if (at === undefined) fail(`"${title}" has levels, so it needs at: { latitude: "...", longitude: "..." }, the two number columns that say where each location is.`);
    for (const [setting, given] of Object.entries({ places: view.places, tiles, across, shade, scale })) if (given !== undefined) fail(`"${title}" has levels and ${setting}. ${setting === "places" ? "The levels are its places" : "A map with levels can't have that"}, so leave out ${setting}.`);
    view = { ...view, places: levels[0]! };
  }
  if (tiles !== undefined) {
    if (!TILES.includes(tiles)) fail(`"${title}" has tiles: "${tiles}". Use ${listOf([...TILES])}.`);
    if (at !== undefined) fail(`"${title}" has dots, and tiles take the place of shapes. Leave out tiles, or leave out at.`);
    if (regions) fail(`"${title}" has regions pulled apart, and tiles don't move apart. Leave out regions, or leave out tiles.`);
    if (!view.places && apart !== undefined) fail(`"${title}" has an apart, and its tiles go in order by name. Leave out apart, or add places.`);
  }
  const isNames = tiles !== undefined && view.places === undefined, places = (isNames ? listed(namesIn(table, by!) ?? [], "name") : view.places) as Places; // Checked right here, because specs can come from anywhere.
  if (!isNames && !isPlaces(places)) fail(`"${title}" needs places, the shapes to ${at === undefined ? "fill" : "go behind its dots"}. Use usStates, which comes with Scrutable, or make your own with placesFrom().${at === undefined ? ` For names that aren't on a map, use tiles: "squares" and leave out places.` : ""}`);
  const names = namesIn(table, by!);
  if (!names) return; // It's refused later, with the ones to choose from.
  if (spec.columns[by!]!.type === "groups") fail(`"${title}" is split by "${by}", a groups column, and a row can be in only one ${isNames ? "tile" : at === undefined ? places.what : "place"}. Use a category column.`);
  if (apart !== undefined && !isList(apart, 0)) fail(`"${title}" has an apart that isn't a list of different names. Use apart: ["...", "..."].`);
  const lost = apart?.filter(name => !insetFor(places, name).length) ?? [];
  if (lost.length) fail(`"${title}" puts places apart that aren't on its map: ${list(lost)}. Check how they're written.`);
  if (regions !== undefined && typeof regions !== "boolean" && !isRegions(regions)) fail(`"${title}" has regions that aren't names with a list of places in each. Use regions: true for the ones that come with the map, or regions: { North: ["...", "..."], South: ["...", "..."] }.`);
  if (regions === true && !places.regions) fail(`"${title}" asks for regions, and its places don't come with any. Say which places are in each one: regions: { North: ["...", "..."], South: ["...", "..."] }.`);
  // The ones that come with places are checked too, because a file can have any names.
  const wrong = whyNotRegions(regionsOf(places, regions), places);
  if (wrong) fail(`"${title}" has regions with ${wrong}`);
  if (across !== undefined) {
    if (at !== undefined) fail(`"${title}" has dots, and color by category is for filled places. Leave out across, or leave out at.`);
    if (scale !== undefined) fail(`"${title}" has a scale, and its colors are categories. Leave out scale or across.`);
    checkAcross(title, by!, across, table);
    if (Object.hasOwn(spec.columns, across) && spec.columns[across]!.type === "groups") fail(`"${title}" compares the names in "${across}", a groups column, and a row can be in several of them. Use a category column.`);
    const many = namesIn(table, across)?.length ?? 0;
    if (many > MOST_ACROSS) fail(`"${title}" would compare ${many} names from "${across}" in each place, and there's room for ${MOST_ACROSS}. Join the smallest ones in the data.`);
  }
  if (shade !== undefined) {
    if (typeof shade !== "string" || !shade) fail(`"${title}" has a shade that isn't the name of a number. Name a number column or a rate.`);
    if (at === undefined) fail(`"${title}" has shade: "${shade}", which is for dots. A filled map already shades each place by its value, so leave it out.`);
    if (shade === value) fail(`"${title}" uses "${value}" for the size of its dots and their shade. Use two different numbers, or leave out shade.`);
    if (parts === 2) fail(`"${title}" can't size its dots by "${value}", because it's a rate. Use a number that adds up as the value, and the rate as the shade.`);
  }
  if (isNames && names.length > MOST_TILES) fail(`"${title}" would have ${names.length} tiles, and there's room for ${MOST_TILES}. Join the smallest ones in the data.`);
  if (isNames) return;
  if (at === undefined) { // Splitting them refuses places that are too far apart.
    const { shown, alone } = splitApart(view, [...findPlaces(title, by!, names, places, tiles !== undefined).keys()]), many = shown.length + alone.flatMap(a => a.places).length;
    if (tiles !== undefined && many > MOST_TILES) fail(`"${title}" would have ${many} tiles, and there's room for ${MOST_TILES}. Use larger places, or fewer.`);
    return;
  }
  checkAt(title, at, spec);
  if (scale !== undefined && shade === undefined && parts === 1) fail(`"${title}" has a scale, and the size of its dots always starts at zero and ends at the largest number. Leave out scale, or add a shade.`);
}

/** Finds what a map needs from the whole table, before it gives up the columns that nothing counts: where dots go, or the names that get tiles when there are no places. */
export function withSpots(view: AnyView, table: Table): AnyView {
  const { title, by, at, places, tiles } = view;
  if (tiles && !places) return { ...view, places: listed(namesIn(table, by!)!, "name") };
  if (!at || view.levels) return view;
  const spots = readSpots(title, table, by!, at, places!);
  settle(view, spots); // It refuses dots that can't be shown together, while the last dashboard is still there.
  return { ...view, spots };
}

/** Every question a view asks. Small charts ask one for each column. */
export function questionsFor(view: AnyView, table: Table): Question[] {
  const { columns, title, kind, by } = view, { steps, ...asked } = view, question = questionFor(kind === "multiples" ? { ...view, columns: undefined } : asked, table);
  // Every level asks the same thing, split by its own places.
  if (steps) return steps.map(step => ({ ...question, by: step.by! }));
  if (!columns) return [question];
  return columns.map(column => {
    const name = column.title, small = { ...column, title: `${title}: ${name}`, by: KINDS[column.kind].by === "always" ? by : undefined };
    for (const setting of ["by", "width", "height", "tooltip", "description", "upright", "questions"] as const) if (column[setting] !== undefined) fail(`"${title}" has ${setting} for "${name}". ${setting === "by" ? `Every small chart is split by the ${kind}'s own by, so leave it out` : "Small charts can't have that, so leave it out"}.`);
    if (["bars", "change", "distribution"].includes(column.kind) && (column.sentence ?? false) !== false) fail(`"${title}" has a sentence for "${name}", and ${KINDS[column.kind].name} can't have one when it's small. Leave it out, or use trend, gauge${kind === "table" ? ", level or number" : " or level"}.`);
    return { ...questionFor(small, table), by, isCompared: false, most: undefined };
  });
}

/** Whether a view has a place for every date. */
export const hasDates = ({ kind, across }: Pick<AnyView, "kind" | "across">) => KINDS[kind].eachDate || kind === "heat" && across === undefined;

/** Checks a view, and says what it needs to know. */
export function questionFor(view: AnyView, table: Table): Question {
  const { spec, coded } = table;
  if (typeof view?.kind !== "string" || !Object.hasOwn(KINDS, view.kind)) fail(`"${view?.kind}" isn't a kind of chart. Use ${kindsThat(() => true)}.`);
  const { eachDate, most, by, takes }: Kind = KINDS[view.kind];
  if (typeof view.title !== "string" || !view.title.trim()) fail(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  if (by === "never" && view.by) fail(`"${view.title}" is ${KINDS[view.kind].name}, so it can't be split by "${view.by}". Use bars instead.`);
  // People read these by their size, so without zero, a small difference would look like a large one.
  if (view.zero !== undefined && ["bars", "overlap", "sankey", "survey"].includes(view.kind)) fail(`"${view.title}" is ${KINDS[view.kind].name}, which always starts at zero, because people read its size. Leave out zero.`);
  // Leaving zero out is a choice, too, so zero: false counts. For the others, false is the same as not asking.
  const isSet = (setting: typeof SETTINGS[number]) => setting === "zero" ? view.zero !== undefined : (view[setting] ?? false) !== false;
  for (const setting of SETTINGS) if (isSet(setting) && !takes.includes(setting)) fail(`"${view.title}" ${refuse(view.kind, setting)}`);
  // One that's there but off, such as upright: false, does no harm on any kind.
  onlyThese(view, ["kind", "title", "value", "by", "width", "height", ...SETTINGS.filter(setting => takes.includes(setting) || setting in view)], `"${view.title}"`);
  for (const [name, sizes] of [["width", WIDTHS], ["height", Object.keys(HEIGHTS)]] as const) if (view[name] !== undefined && !sizes.includes(view[name] as never)) fail(`"${view.title}" has the ${name} "${view[name]}". Use ${listOf([...sizes])}.`);
  checkSettings(view);
  checkSentence(view);
  if (takes.includes("values")) checkValues(view, spec);
  if (takes.includes("scales")) checkSmall(view);
  if (by === "always" && !view.by) fail(`"${view.title}" needs by: "...", the category to compare.`);
  if (view.kind === "overlap") {
    const column = coded[view.by ?? ""], groups = column ? groupsIn(column).length : 0;
    if (!groups) fail(`"${view.title}" needs by: "...", a groups column.`);
    if (groups < 2 || groups > 3) fail(`"${view.title}" can show how 2 or 3 groups overlap, and "${view.by}" has ${groups}. Use bars instead.`);
  }
  if (view.kind === "sankey") {
    const { stages } = view as { stages?: unknown };
    if (!Array.isArray(stages) || stages.length < 2 || stages.length > 4 || stages.some(s => typeof s !== "string")) fail(`"${view.title}" needs stages: ["...", "..."], two to four category columns in order.`);
    if (new Set(stages as string[]).size < (stages as string[]).length) fail(`"${view.title}" has the same column twice in its stages. Use each one once.`);
  }
  if (view.kind === "survey") checkAnswers(view, table);
  const rate = Object.hasOwn(spec.rates ?? {}, view.value) ? spec.rates![view.value] : undefined;
  if (view.kind === "pill" && !rate?.answer) fail(`"${view.title}" is a pill, which needs a yesno column, and "${view.value}" isn't one.`);
  if (view.kind === "heat") checkHeat(view, table);
  if (view.kind === "map") checkMap(view, table);
  const order = view.kind === "process" ? checkPhases(view, table) : undefined;
  const pieces = { overlap: "pieces", sankey: "flows", survey: "answers" }[view.kind as string];
  if (pieces && partsOf(spec, view.value)?.length === 2) fail(`"${view.title}" can't show "${view.value}", because a rate can't be split into ${pieces} that add up. Use bars instead.`);
  // Names that aren't there are refused later, with the ones to choose from.
  const inUse = (name: string) => partsOf(spec, name)?.map(part => spec.columns[part] as NumberSpec), main = inUse(view.value);
  for (const name of [view.target?.min, view.target?.max, view.compare, view.projection?.value]) {
    const other = typeof name === "string" && inUse(name);
    if (!main || !other) continue;
    if (main.length !== other.length) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one is a rate and the other is an amount.`);
    if (!eachDate && main.some((part, i) => part.overTime !== other[i]!.overTime)) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one uses only the latest date and the other adds up every date. Give them the same overTime, or use a trend.`);
  }
  const asked = (scale?: Scale): AskedScale | undefined => view.zero ? { ...scale, zero: true } : scale;
  return { value: view.value, by: view.by, isCompared: view.kind === "bars" || view.kind === "process", ...(order && { order }), ...(view.stages && { stages: view.stages }), ...(view.answers && { answers: { ...view.answers, rows: view.questions } }), ...((view.kind === "heat" || hasLeaders(view)) && { across: view.across, grid: { order: view.order, each: view.each, ...(hasLeaders(view) && { isWhole: true }) } }), eachDate: hasDates(view), most: columnsOf(view).length ? most : undefined, ...askFor(view), ...(view.kind === "pill" && { also: [...rate!.divide, rate!.answer!.unknown].map(value => ({ value })) }), ...(view.values && { also: view.values.slice(1).map(value => ({ value, isDrawn: true })) }), ...((view.shade ?? view.wide) && { also: [{ value: (view.shade ?? view.wide)! }] }), ...(takes.includes("count") && { shape: { count: view.count, ...(view.per !== undefined && { per: view.per }), scale: asked(view.scale), ...(view.along !== undefined && { along: { value: view.along, scale: asked(view.alongScale) } }) } }) };
}

function checkSettings({ kind, title, value, along, upright, list, boxplot, outline, middle, tooltip, count, per, scale: anyScale, alongScale, reach, target, compare, earlier, zero }: AnyView) {
  for (const [name, setting] of Object.entries({ upright, list, boxplot, outline, middle, zero })) if (setting !== undefined && typeof setting !== "boolean") fail(`"${title}" has ${name}: "${setting}". Use true or false.`);
  if (tooltip !== undefined && !["one", "all", "none"].includes(tooltip)) fail(`"${title}" has the tooltip "${tooltip}". Use one, all or none.`);
  for (const [scale, what] of [[anyScale, "scale"], [alongScale, "alongScale"]] as const) if (scale !== undefined) {
    onlyThese(scale, ["from", "to", ...(kind === "gauge" ? [] : ["log"])], `The ${what} of "${title}"`);
    for (const end of [scale.from, scale.to]) if (end !== undefined && !isUsable(end)) fail(`The ${what} of "${title}" has "${end}". Use numbers.`);
    // A gauge starts at 0 when it isn't told where to.
    const from = scale.from ?? (kind === "gauge" ? 0 : -Infinity);
    if (from >= (scale.to ?? Infinity)) fail(`The ${what} of "${title}" has to end above where it starts, which is ${from}.`);
    if (scale.log !== undefined && typeof scale.log !== "boolean") fail(`The ${what} of "${title}" has log: "${scale.log}". Use true or false.`);
    if (scale.log && from !== -Infinity && from <= 0) fail(`The ${what} of "${title}" can't be logarithmic and start at ${from}. Start above zero.`);
    if (zero && (scale.log || scale.from! > 0 || scale.to! < 0)) fail(`"${title}" has zero: true, and its ${what} ${scale.log ? "is logarithmic, which can't show zero" : "leaves zero out"}. Leave out one of them.`);
    if (scale.log && scale.to! <= 0) fail(`The ${what} of "${title}" can't be logarithmic and end at ${scale.to}. End above zero.`);
  }
  if (kind === "density" && (typeof along !== "string" || !along)) fail(`"${title}" needs along: "...", the number to go across.`);
  if (along !== undefined && along === value) fail(`"${title}" has "${value}" both ways. Use two different numbers, or a distribution for one.`);
  if (count !== undefined && typeof count !== "string") fail(`"${title}" has count: "${count}". Name the column that says how many each row stands for.`);
  if (per !== undefined && typeof per !== "string") fail(`"${title}" has per: "${per}". Name the category column to add up by.`);
  if (per !== undefined && count !== undefined) fail(`"${title}" has per and count. With per, each name counts once, so leave out count.`);
  if (reach !== undefined && !(isUsable(reach) && reach > 0)) fail(`"${title}" has the reach "${reach}". Use a number above zero.`);
  if (kind === "change" && compare === undefined && !earlier) fail(`"${title}" is a before and after chart, so it needs something to compare with. Leave out earlier: false, or use compare.`);
  if (kind === "level" && !target && compare === undefined && !earlier) fail(`"${title}" is a level, so it needs something to be level with. Add a target, compare or earlier.`);
}

/** What a chart gets from the dashboard it's in. */
export type Around = Shell & {
  /** The words that go with its numbers. */
  notes?: Notes | undefined;
  /** The name it's about, when it was opened from a small chart. */
  about?: string | undefined;
  /** The columns it's split by, with every group in each. */
  splits: (Omit<Split, "kept" | "label"> & { groups: string[]; names: string[] })[];
  /** For a map with levels: goes back up to one of them. */
  goTo?(step: number): void;
  /** How anything that isn't a name looks, such as each of several numbers. */
  ink(item: Item): Ink;
};

/** Makes a chart, before it's drawn. `isEach` is for the words of small charts, with one for each name. */
export const makeChart = (spec: AnyView, groups: string[], names: string[] = [], isEach = false) => MAKE[spec.kind as keyof typeof MAKE]({ ...spec, groups, names, isEach });

type Step = { spec: AnyView; chart: Chart; contents: Reading; drawn: Drawn };
/** A card with one chart. */
export class View extends Card {
  protected contents: Reading;
  private chart: Chart;
  private around: Around;
  /** The date that the other charts show, when there's only one. */
  private moment: string | undefined;

  /** Its chart, or for a map with levels, one for each, and which one shows. */
  private steps: Step[];
  private where: Where | undefined;
  /** The way back up from a closer look. */
  private trail = html("nav", { class: "trail" });
  private trailed = "";

  constructor(spec: AnyView, table: TableSpec, around: Around) {
    const steps = (spec.steps ?? [spec]).map((spec, i): Step => {
      const split = around.splits[spec.zoom ? i : 0], chart = makeChart(spec, split?.groups ?? [], split?.names), contents = new Reading(spec, table, chart, around.notes, around.lastReal, around.about);
      return { spec, chart, contents, drawn: { ...chart, read: spot => contents.describe(spot), hasFirst: !!chart.own?.first } };
    }), [{ chart, contents, drawn }] = steps as [Step];
    super(spec, table, around, drawn);
    this.chart = chart; this.contents = contents; this.around = around;
    this.steps = steps;
    if (!spec.steps) return;
    this.trail.ariaLabel = `Zoom: ${spec.title}`;
    drawn.element.before(this.trail);
  }

  /** `kept` is what each of its own columns' filters keep, or for a map with levels, what the one that shows has. */
  show([answer]: [Answer], kept: ReadonlySet<string>[], filtered: Filtered, moves?: Moves, where?: Where) {
    const { splits, ink } = this.around, own = where ? [splits[where.step]!] : splits, { spec } = this.steps[where?.step ?? 0]!;
    const all = own.map(({ isColored, ink, pick }, i): Split => ({ label: specOf(this.source, columnsOf(spec)[i]!).label, kept: kept[i]!, isColored, ink, pick }));
    const after = where && this.goTo(where);
    this.contents.take(answer, filtered, { splits: all, ink: all[0]?.ink ?? ink, where });
    this.update(moves);
    after?.(this.showsTable ? undefined : moves);
  }
  canShow(step: number, inside: ReadonlySet<string>) { return !!this.steps[step]?.chart.zoom?.canShow(inside); }
  /** Puts the chart of another level in the card. What it gives back moves the new one from where the old one was, once it's drawn. */
  private goTo(where: Where) {
    const was = this.where, { step } = where, from = was?.step ?? 0, old = this.chart.zoom!, next = this.steps[step]!, names = trailOf(this.steps.map(s => s.spec), where), { activeElement } = this.element.getRootNode() as ShadowRoot;
    this.where = where;
    const hadFocus = !!activeElement && this.trail.contains(activeElement), wasOnMap = this.drawn.contains(activeElement);
    const trailed = JSON.stringify([names, [...where.held]]);
    if (trailed !== this.trailed) {
      this.trailed = trailed;
      this.trail.replaceChildren(html("ol", {}, ...names.map((name, i) => html("li", {}, i === step || where.held.has(i + 1) ? html("span", i === step ? { "aria-current": "true" } : {}, name) : button(() => this.around.goTo!(i), { class: "plain" }, name)))));
    }
    if (from === step) return () => { if (hadFocus) this.chart.zoom!.focus(); };
    // The names in the way are the same place in both: a state that fills the picture, or its shape on the map of states.
    const isDeeper = step > from, way = isDeeper ? where.inside[from + 1] : was!.inside[step + 1], before = old.boxOf(isDeeper ? way : undefined);
    this.chart = next.chart; this.contents = next.contents;
    this.swap(next.drawn);
    return (moves?: Moves) => {
      const now = this.chart.zoom!, box = now.boxOf(isDeeper ? undefined : way);
      if (moves && before && box) now.move(moves, before, box);
      if (hadFocus || wasOnMap) now.focus(isDeeper ? undefined : [...way!][0]);
    };
  }

  /** For a chart over time. The other charts show this date, so it's marked here. */
  follow(moment: string | undefined, moves?: Moves) {
    const isNew = moment !== this.moment;
    this.moment = moment;
    const { momentPlace: at, contents: { shown: { answer: { items, grid } } } } = this;
    this.marked = at === undefined ? "" : readDate(moment!);
    this.momentWords.textContent = this.marked && this.marked + (items.length === 1 && !grid ? `: ${this.contents.readCell(at!)}` : "");
    if (!isNew) return;
    this.chart.follow?.(at, this.showsTable ? undefined : moves);
    this.tip?.update();
  }
  private get momentPlace() { const { moment, contents: { shown: { answer: { dates, grid } } } } = this, at = !moment ? -1 : grid ? grid.columns.findIndex(c => c.from! <= moment && moment <= c.to!) : dates.indexOf(moment); return at < 0 ? undefined : at; }

  /** Only the chart shortens long numbers. The table, the tooltip, the files and the sentences have them as they were asked for. */
  protected draw(moves?: Moves) {
    const { drawn, short } = this.contents;
    this.contents.short = this.chart.draw({ ...drawn, tall: this.tall, most: this.showing, at: this.momentPlace }, moves) ?? short;
  }

  override get spoken() { return this.contents.spoken; }
  protected override get pages() { return super.pages || !!this.chart.hasPages; }
  override resize() { if (this.chart.fitsWidth) this.redraw(); else this.tip?.update(); }
}
