// What a view can ask for, and a card with one chart in it.
import { columnsOf, isAtMoment, partsOf, specOf, type Answer, type AnswerSpec, type Item, type Question } from "../data/answer.ts";
import { endOf, startOf, type Each } from "../data/periods.ts";
import { fail, near, onlyThese } from "../data/error.ts";
import { format, readDate, type Format } from "../data/format.ts";
import type { Notes } from "../data/notes.ts";
import type { Box, Places } from "../data/places.ts";
import type { AskedScale, Scale } from "../data/shape.ts";
import type { LocationColumns, Spots } from "../data/spots.ts";
import { isDated, isUsable, type Table, type TableSpec } from "../data/table.ts";
import { INSIDES } from "../look/theme.ts";
import { bars } from "./bars.ts";
import { Card, HEIGHTS, type Drawn, type Shell } from "./card.ts";
import { button, html } from "./dom.ts";
import type { Cell, Named } from "./export.ts";
import { askFor, type Column, type Extras, type ExtraSpec } from "./extras.ts";
import type { Ink } from "./inks.ts";
import { hasLeaders, KINDS, kindsThat, listOf, refuse, SETTINGS, type Kind } from "./kinds.ts";
import type { Moves } from "./motion.ts";
import { number } from "./number.ts";
import { mapPart, partOf, sayMissing } from "./parts.ts";
import { pill, type Names } from "./pill.ts";
import { Reading, type Filtered } from "./reading.ts";
import { checkSentence } from "./sentence.ts";
import type { Where, Zoom } from "./stack.ts";
import type { Tiles } from "./tiles.ts";
import type { Pointed, Spot, Words } from "./tip.ts";
import { hasTags } from "./titles.ts";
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
export type ViewSpec = {
      /** Names in braces follow the filters. `{state} population` is "All states population", then "New Hampshire population". On a Map Stack or bars, `{level}` is what they show now, such as "States", then "Counties". */
      title: string } & SizeSpec & (
  /** Two to five numbers over time, on one scale. They're all in the same unit, such as dollars. */
  | { kind: "lines"; values: string[] } & Pick<WordSpec, "tooltip"> & SaidSpec & ZeroSpec
  /** Two numbers over time that need different scales. The first has the scale on the left, and the second has the one on the right. */
  | { kind: "dual"; values: [left: string, right: string] } & Pick<WordSpec, "tooltip"> & SaidSpec & ZeroSpec
  | {
    /** The number column or the rate to show. */
    value: string;
  } & (
  | {
      kind: "trend";
      /** The category or groups column to split it by, with a line for each name. */
      by?: string;
    } & ExtraSpec & WordSpec & SaidSpec & ZeroSpec
  | { kind: "bars";
      /** The category or groups column to split it by, with a bar for each name. With more than 12, it starts with the 11 largest and "Others", and a button shows more. When someone chooses a name further down, it shows the names around that one. */
      by: string;
      /** Bars that stand up. They lie down when there isn't room for their names. */
      upright?: boolean;
      /** Bars split by the same places as a layer of a Map Stack on the same dashboard go where it goes: every state, then one state with its counties under it. They do it without this. `false` keeps the places in `by`. `true` starts them at the map's first layer, for data that only has the smaller places, and it's refused when no map has their places. */
      follow?: boolean } & Omit<ExtraSpec, "projection"> & WordSpec & SaidSpec
  /** One bar for everything, split by category. Each piece is as long as its share of the total. */
  | { kind: "stacked";
      /** The category column to split it by. With more than 6 names, it has the 5 largest and "Others". */
      by: string;
      /** The names in an order of their own, such as age groups. Without it, the largest is first. Any that are left out go last. It takes a column with 6 names at most. */
      order?: string[];
      /** A bar that stands up, with the first name at the top. */
      upright?: boolean } & Pick<WordSpec, "tooltip">
  /** Before and after: a dot for each name's number, a hollow one for where it was, and a line between them. It compares with the same dates a year earlier, unless `compare` names another column or rate. */
  | { kind: "change"; by: string } & Pick<ExtraSpec, "compare" | "earlier"> & WordSpec & SaidSpec & ZeroSpec
  /** `by` is a groups column with two or three groups. */
  | { kind: "overlap"; by: string;
      /** A list of every piece beside the donut, with those in none of the groups. */
      list?: boolean } & WordSpec
  /** A curve that shows how a number is spread out, a row at a time. */
  | { kind: "distribution"; by?: string;
      /** The column that says how many each row stands for, such as employees. Without it, each row is one. */
      count?: string;
      /** A category column, such as an application's number. The value is added up for each name in it, over the rows the filters leave, and each name counts once. One with a missing number has no total. */
      per?: string;
      /** Where the scale starts and ends, and whether each step multiplies. Without it, all of the data decides. */
      scale?: Scale;
      /** A box plot over the curve, for each name. */
      boxplot?: boolean } & Pick<WordSpec, "tooltip"> & ZeroSpec
  /** How two numbers go together, a row at a time. `value` goes up, and `along` goes across. It's shaded where the crowd is, with dots for the ones farthest from it. */
  | { kind: "density"; along: string; by?: string; count?: string; scale?: Scale;
      /** The same as `scale`, for `along`. */
      alongScale?: Scale;
      /** A line around about half of each name's rows, where they're closest together. `true` always shows it, and `false` never does. Without this, it shows when there's one name. High contrast always shows it. */
      outline?: boolean;
      /** The same, for a line through the middle. High contrast doesn't change it. */
      middle?: boolean } & Pick<WordSpec, "tooltip"> & ZeroSpec
  /** Lines that go along a number, such as a score at each share of the data, in place of dates. `value` goes up, and `along` goes across. */
  | { kind: "curve";
      /** The number column that goes across. Give it `across: "none"`, because it isn't added up. */
      along: string;
      /** A column with five names at most, with a line for each. */
      by?: string;
      /** Where the scale for `along` starts and ends, and whether each step multiplies. Without it, the numbers decide. */
      alongScale?: Scale } & Pick<WordSpec, "tooltip"> & ZeroSpec
  /** How a total goes from the names in one column to the names in the next. `stages` is two to four category or groups columns, in order. */
  | { kind: "sankey"; by?: undefined; stages: string[] } & Pick<WordSpec, "tooltip">
  /** What people answered, with a row for each name in `by`, such as each question. `value` is how many people each row of the table stands for. */
  | { kind: "survey"; by: string;
      /** Which names in `by` come first, in order. Without it, they're in order by name. */
      questions?: string[] } & SurveySpec & Pick<WordSpec, "tooltip">
  /** A real table with shaded cells. It has a row for each name in `by`. */
  | { kind: "heat"; by: string;
      /** Where the shades start and end, and whether each step multiplies. Without it, the numbers decide. */
      scale?: Scale } & HeatSpec & Pick<WordSpec, "tooltip">
  /** Places filled with a stronger shade for a larger number, in the color of their largest category with `across`, or a dot for each name with `at`. `by` is a category column with the names or codes of the places, or the names of the dots. */
  | { kind: "map"; by: string;
      /** Where the shades start and end, and whether each step multiplies. Without it, the numbers decide. A map without shades can't have one. */
      scale?: Scale } & MapSpec & MapBase & MapLook & Pick<WordSpec, "tooltip">
  | ({ by?: undefined } & Omit<ExtraSpec, "projection"> & SaidSpec & (
    | { kind: "number" }
    /** Half a ring that fills up to the number. */
    | { kind: "gauge" } & Pick<OneSpec, "scale">
    /** A builder's level. Its bubble shows how far the number is from its target, or from what it's compared with. */
    | { kind: "level" } & Pick<OneSpec, "reach">)))
  /** A process, with a box for each phase in `by`, from left to right. `value` sets how tall a box is, and `wide` how wide. Without them, that's how many are in the phase now, and the average time in it, from the columns that `phasesFrom()` makes. With `dates: "moved"` there, it gets a play button, and bubbles go from box to box as they fill and empty. Then every box is one width, and the number from `wide` is only written. */
  | { kind: "process"; by: string; value?: string;
      /** A number column or a rate, for how wide each box is. In a process that plays, it's only written, and every box is one width. */
      wide?: string;
      /** The phases in order. Without it, they're in order by name. Any that are left out go last. */
      order?: string[] } & ProcessSpec & WordSpec
  /** A yes or no answer, such as pass or fail, in a pill with an icon and a word. `value` is a yesno column. Over several rows, it says how many are yes. */
  | { kind: "pill"; value: string; by?: undefined }
  /** A table with a row for each name, and a small chart, a number or a pill in every column. */
  | { kind: "table"; by: string; columns: SmallSpec[] } & ScalesSpec
  /** The same small chart, once for each name. */
  | { kind: "multiples"; by: string; chart: Exclude<SmallSpec, { kind: "number" | "pill" }> } & ScalesSpec
  | ExpandSpec);
/** A chart that's small enough for a cell. Clicking it opens the whole chart, apart from a `number` or a `pill`, which are only words, and work only in a table or an Expanding Card. Without a title, it has its number's label. */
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
/** A row with a button that opens a set of whole charts. They follow the same filters as every other chart. It's always as wide as the dashboard. */
type ExpandSpec = { kind: "expand"; width?: undefined; height?: undefined;
      /** A line of words under the title. It can have tags, as a title can. */
      text?: string;
      /** The charts it opens to, with the same settings as anywhere else. They can't be headings or other Expanding Cards. With `by`, they're about the row that's open. */
      views: Exclude<ViewSpec, { kind: "expand" }>[];
      /** `down` opens under the row and pushes the rest of the page down. `popup` opens over the page. It's `down` without this. */
      opens?: "down" | "popup" } & ({ by?: undefined; scales?: undefined;
      /** Small charts and numbers in the row, six at most. Each is about everything the filters keep. Two that show the same number each need a title. Without any, the row has only words. */
      columns?: Exclude<SmallSpec, { kind: "bars" | "change" | "survey" }>[];
    } | {
      /** A row for each name in this category, such as every department. One is open at a time. */
      by: string;
      /** The small charts and numbers in each row, one to six, as in a Chart Table. */
      columns: SmallSpec[];
      /** As in a Chart Table. */
      scales?: "shared" | "separate" });
/** A heading of its own among the charts, for the ones after it. */
export type TitleSpec = { kind: "title";
      /** It can have tags, as a chart's title can. */
      title: string };
type ProcessSpec = {
  /** Another way to read `value`, when that's a running number, such as how many are there. `most` is the most there were at once, on any date showing. While dates play, it's the most so far. `change` is how much it went up or down over the dates showing, so a box is taller than half when its phase is filling and shorter when it's emptying. */
  valueAs?: RunningAs;
  /** The same for `wide`. */
  wideAs?: RunningAs;
  /** A category column with the phase each row went to next, for the bubbles. The columns from `phasesFrom()` are used without asking. */
  to?: string;
  /** The number column that says how many left and went there. It goes with `to`. */
  moves?: string;
  /** The number column that says how many arrived in each phase. With it, there are bubbles for new arrivals too. */
  arrivals?: string;
};
export type RunningAs = "most" | "change";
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
  /** How dates are joined: `day`, `week`, `month`, `quarter` or `year`, or `date` for the same as the dashboard. It can't be shorter than the dashboard's `each`. More than 26 columns are joined further. Without it, they're joined only when there are more than 13, and never into weeks. */
  each?: Each | "day";
};
type MapSpec = {
  /** The shapes to fill, or the ones behind the dots: ones that come with Scrutable, such as `usStates`, or your own from `placesFrom()`. Only `tiles` work without them. */
  places?: Places;
  /** Draws every place as a tile of the same size, so a small one is as easy to see as a large one: `hexagons`, `circles` or `squares`. With `places`, each tile is about where its place is. Without them, the names in `by` go in order. There can be 300 at most. They don't go with `regions`, or with dots in the same layer. */
  tiles?: Tiles;
  /** Draws a dot for each name in `by`, in place of filling shapes. In a stack, it says where each one is, so they can be added up for larger places. It names the two number columns with where each one is, in degrees. A number that adds up sets how large a dot is, and a rate sets its shade. */
  at?: LocationColumns;
  /** A category column with where each row ends. It turns a map into one of flows, with `by` as where each row starts. The largest flows are arrows, and each place is shaded by its net: what came in, minus what went out. In a stack, it's for every layer. `value` has to add up. */
  to?: string;
  /** Where the places in `to` are, when `at` says where the ones in `by` are. */
  toAt?: LocationColumns;
  /** A category column, with 13 names at most. Each place gets the color and pattern of the category with the largest number there. It's for filled places, and not for dots. */
  across?: string;
  /** A second number for dots, an amount or a rate, that sets their shade. `value` sets how large they are, so that has to add up. It goes with `at`. */
  shade?: string;
  /** Which places get a small map of their own, when they're far from the rest. Without it, the places say. An empty list puts them all on one map. With `tiles`, these places go at the lower left. */
  apart?: string[];
  /** Pulls the regions of a map a little apart, with a gap between them. `true` uses the ones that come with the places, such as the four Census regions of the US. Or name your own, with the places in each: `{ Pacific: ["CA", "OR", "WA"], "New England": ["CT", "ME", "MA", "NH", "RI", "VT"] }`. Places in none of them stay together, as a part of their own. Regions slide away from the middle of the map, so one with others all around it can cover part of a neighbor. It doesn't go with `tiles`. */
  regions?: boolean | Record<string, string[]>;
  /** Maps on top of each other, the one with the largest places first, such as `[{ places: usStates }, { places: usCounties, tiles: "hexagons" }, { dots: true }]`. It starts with the first one, and choosing a place goes into it and shows the next. The data only needs `at`, or the places of the last layer with shapes in `by`, because Scrutable works out which larger places each one is in. The last layer can be bars for a column of names, such as `{ bars: "city" }`. The settings of each map go in its layer. */
  layers?: MapLayer[];
  /** A short way to write layers of filled places with dots after them: `[usStates, usCounties]`. */
  levels?: Places[];
};
/** One map in a stack. `apart` and `regions` are for the first one, because the others only ever show a part. */
export type MapLayer =
  | { places: Places; dots?: undefined; bars?: undefined; shade?: undefined } & Pick<MapSpec, "apart"> & ({ tiles?: undefined; regions?: MapSpec["regions"] } | { tiles: Tiles; regions?: false }) & ({ across?: undefined; scale?: Scale } | { across: string; scale?: undefined })
  /** A dot for each name in `by`, over the places of the layer before it. It goes last. Only a map with no other layers needs `places`. */
  | { dots: true; bars?: undefined; places?: Places; tiles?: undefined; across?: undefined } & Pick<MapSpec, "shade" | "apart" | "regions"> & { scale?: Scale }
  /** Bars for the names in this category column, such as each city, in the place someone chose on the layer before it. It goes last, and it needs no shapes. */
  | { bars: string; dots?: undefined; places?: undefined; tiles?: undefined; across?: undefined; shade?: undefined; apart?: undefined; regions?: undefined; scale?: undefined };
type NoLayers = { layers?: undefined; levels?: undefined };
/** What a map is made of: shapes, tiles about where places are, tiles for names that aren't places, or layers of those. */
type MapBase = NoLayers & ({ places: Places; tiles?: undefined } | { places: Places; tiles: Tiles; at?: undefined; regions?: false } | { places?: undefined; tiles: Tiles; at?: undefined; apart?: undefined; regions?: false }) | { layers: MapLayer[]; levels?: undefined; places?: undefined; tiles?: undefined; apart?: undefined; regions?: undefined; shade?: undefined; across?: undefined; scale?: undefined } | { levels: Places[]; layers?: undefined; at: LocationColumns; places?: undefined; tiles?: undefined; shade?: undefined; scale?: undefined };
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
export type AnyView = SizeSpec & { kind: ViewSpec["kind"]; title: string; text?: string; views?: ViewSpec[]; opens?: "down" | "popup"; value: string; values?: string[]; by?: string; stages?: string[]; answers?: AnswerSpec; sides?: SurveySpec["sides"]; questions?: string[]; upright?: boolean; follow?: boolean; list?: boolean; boxplot?: boolean; per?: string; wide?: string; valueAs?: RunningAs; wideAs?: RunningAs; moves?: string; arrivals?: string; outline?: boolean; middle?: boolean; columns?: AnyView[]; chart?: AnyView; scales?: ScalesSpec["scales"]; /** Where the dots of a map are, once they have been found. */ spots?: Spots; /** A view for each layer of a map stack, and what each one knows of the others. */ steps?: AnyView[]; zoom?: Zoom; /** For bars that follow a map: which view it is, and the first layer they show. */ follows?: { map: number; from: number }; /** For a list of places: the columns of the smaller ones, whose filters it leaves out. */ beyond?: string[] } & HeatSpec & Partial<MapSpec> & ExtraSpec & WordSpec & SaidSpec & ZeroSpec & Omit<OneSpec, "scale"> & { scale?: Scale; count?: string; along?: string; alongScale?: Scale };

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
  counted?: { label: string; format: Format; isNamed: boolean; /** What each one is, when a number is added up for it first, such as an application. */ per?: string; /** Then it's left out when this is 0 for it. */ only?: string };
  /** The number that goes across, in a density field or a curve. */
  along?: { label: string; format: Format };
  /** The number that shades a map's dots, when another one sets their size. */
  shade?: { label: string; format: Format };
  /** The part of a map stack that shows. */
  where?: Where | undefined;
  /** Called when someone clicks a name. Missing when there's nothing to filter by. */
  pick?: (name: string) => void;
  /** How each larger place that the rest of the list is in looks, and what choosing it does, by its column. */
  splitOf?(column: string): Omit<Split, "kept">;
};
/** What words and tables need, whatever size the chart is. */
export type Settled = Omit<Shown, "tall" | "at">;
/** A kind of chart: builds its page parts once, then updates them. */
export type Chart = {
  element: Element;
  /** Says what its marks are. It goes in the same place in every chart, at the bottom left. */
  key?: HTMLElement;
  /** Writes the names beside the picture, which decide how wide it is, and gives back the picture. It comes before `draw`. */
  names?(shown: Shown): Element;
  /** `moves` collects what should move. Without it, everything is simply where it belongs. It gives back the format it used, if it had to shorten numbers more. */
  draw(shown: Shown, moves?: Moves): Format | void;
  /** For a chart over time: marks the date the other charts show, or takes the mark away. */
  follow?(at: number | undefined, moves?: Moves): void;
  /** Missing when the chart speaks for itself, as a single number does. */
  summary?(shown: Settled): string;
  /** Whether its scale can go without zero. It decides once. */
  floats?(shown: Settled): boolean;
  /** More columns for its table and lines for its tooltip, after its second number. `read` gives a column's label and format. */
  columns?(shown: Settled, read: (name: string) => { label: string; format: Format }): Column[];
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

/** What a map of flows adds to a map of places. */
export type Over = { /** The arrows. */ arrows: SVGElement; /** What each place's number is called. */ name: string };
/** A map that arrows can go over. */
export type Placed = Chart & { /** The middle of a place, and how far from it an arrow stops, so its label can still be read. */ spotOf(name: string): { at: [x: number, y: number]; r: number } | undefined };
export type MapZoom = {
  /** The box around some of its names, or around the part that shows. */
  boxOf(names?: ReadonlySet<string>): Box | undefined;
  move(moves: Moves, was: Box, now: Box): void;
  /** Gives focus to a name, or to the one that Tab goes to. */
  focus(name?: string): void;
  /** Whether it can show a closer look at these areas. */
  canShow(inside: ReadonlySet<string>): boolean;
};

/** A view, and the names it's split by. `isEach` is for the words of small charts, with one for each name. */
export type Made = AnyView & { groups: string[]; names: string[]; isEach: boolean };
/** The charts that are always here. The others are in `parts.ts`. */
export const CORE: { [K in ViewSpec["kind"]]?: (spec: Made) => Chart } = { trend, lines: trend, dual: trend, bars, number, pill };
/** Adds what a view can leave out. */
const fill = (view: AnyView): AnyView => partOf(view?.kind)?.fill?.(view) ?? view;

/** A view as the rest of Scrutable reads it. With several numbers, the first is its value. */
export function readView(view: ViewSpec, table: TableSpec): AnyView {
  const any = view as AnyView, small = any?.kind === "multiples" ? any.chart && [any.chart] : any?.kind === "table" ? any.columns : any?.kind === "expand" ? any.columns ?? [] : undefined;
  // A part makes columns with names like that, and only it can use them.
  if ([any, ...(Array.isArray(small) ? small : [])].some(v => v && Object.values(v).flat().some(name => typeof name === "string" && /^\0./.test(name)))) fail(`"${any.title}" uses a column that isn't in the table.`);
  if (any?.steps !== undefined) fail(`"${any.title}" has "steps", which isn't a setting.`); // A map stack gets its own later.
  if (small && any.zero !== undefined) fail(`"${any.title}" has zero: ${any.zero}. Put it in ${any.kind === "multiples" ? "chart" : "the column"} instead, because the small charts are what have scales.`);
  if (any?.kind === "multiples" && any.columns !== undefined) fail(`"${any.title}" ${refuse("multiples", "columns")}`);
  if (Array.isArray(small)) return { ...any, columns: small.map(column => ({ ...fill(column), title: column?.title ?? (partsOf(table, column?.value) ? specOf(table, column.value).label : column?.value) })), value: small[0]?.value ?? "" };
  return Array.isArray(any?.values) ? { ...any, value: any.value ?? any.values[0]! } : fill(any);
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

/** Whether it's a list of different names, with this many of them. */
export const isList = (names: unknown, least = 1, most = Infinity) => Array.isArray(names) && names.length >= least && names.length <= most && [...names].every(n => typeof n === "string" && n.trim()) && new Set(names).size === names.length;
/** @internal The names in a category column. Columns that aren't there are refused later, with the ones to choose from. */
export const namesIn = ({ coded }: Table, column: string) => Object.hasOwn(coded, column) ? coded[column]!.names : undefined;

/** What bars ask for, so they keep every name and show the ones around a chosen one. */
const LISTED = { isCompared: true, most: KINDS.bars.most!, around: KINDS.bars.most! - 1 };
/** What a map asks for besides the usual, when its places are colored by category. */
export const askLeaders = (view: AnyView) => hasLeaders(view) ? { across: view.across, grid: { order: view.order, isWhole: true } } : undefined;
/** Every question a view asks. Small charts ask one for each column. */
export function questionsFor(view: AnyView, table: Table): Question[] {
  const { columns, title, kind, by } = view, { steps, follows, ...asked } = view, question = questionFor(kind === "multiples" ? { ...view, columns: undefined } : asked, table);
  // Every layer asks the same thing, split by its own places.
  if (steps) return steps.map(step => ({ ...question, by: step.by!, ...(step.beyond && { ...LISTED, beyond: step.beyond }), ...askLeaders(step), ...(step.shade !== undefined && { also: [{ value: step.shade }] }) }));
  if (!columns) return [question, ...moreOf(view)];
  return columns.map(column => {
    if (hasTags(column.title)) fail(`"${title}" has a small chart titled "${column.title}", and only a whole chart's title can follow the filters. Leave out the braces.`);
    const name = column.title, small = { ...column, title: `${title}: ${name}`, by: KINDS[column.kind].by === "always" ? by : undefined };
    for (const setting of ["by", "width", "height", "tooltip", "description", "upright", "follow", "questions"] as const) if (column[setting] !== undefined) fail(`"${title}" has ${setting} for "${name}". ${setting === "by" ? by ? `Every small chart is split by the ${kind === "expand" ? "card" : kind}'s own by, so leave it out` : "A row has no names to split by, so leave it out" : "Small charts can't have that, so leave it out"}.`);
    if (["bars", "change", "distribution"].includes(column.kind) && (column.sentence ?? false) !== false) fail(`"${title}" has a sentence for "${name}", and ${KINDS[column.kind].name} can't have one when it's small. Leave it out, or use trend, gauge${kind === "table" ? ", level or number" : " or level"}.`);
    return { ...questionFor(small, table), by, isCompared: false, most: undefined };
  });
}

/** Whether a view has a place for every date. */
export const hasDates = ({ kind, across }: Pick<AnyView, "kind" | "across">) => KINDS[kind].eachDate || kind === "heat" && across === undefined;

/** What its part asks besides the usual. */
const moreOf = (view: AnyView) => partOf(view.kind)?.asks?.(view) ?? [];
/** How many questions a view asks. */
export const countQuestions = (view: AnyView) => (view.columns ?? view.steps)?.length ?? 1 + moreOf(view).length;
/** Whether it has a play button, because it shows how things change from date to date. */
export const canPlay = (view: AnyView) => hasDates(view) || moreOf(view).length > 0;

/** Checks a view, and says what it needs to know. */
export function questionFor(view: AnyView, table: Table): Question {
  const { spec } = table;
  if (typeof view?.kind !== "string" || !Object.hasOwn(KINDS, view.kind)) fail(`"${view?.kind}" isn't a kind of chart.${near({ card: "number", line: "trend", column: "bars", dumbbell: "change", donut: "overlap", histogram: "distribution", sparkline: "table", pie: "stacked", treemap: "stacked", stack: "stacked", heatmap: "heat", scatter: "density", accordion: "expand" }[String(view?.kind).toLowerCase()] ?? view?.kind, Object.keys(KINDS))} Use ${kindsThat(() => true)}.`);
  if (typeof view.title !== "string" || !view.title.trim()) fail(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  const { eachDate, most, by, takes }: Kind = KINDS[view.kind], part = partOf(view.kind);
  if (!part && !CORE[view.kind]) fail(`"${view.title}" ${sayMissing(view.kind)}`);
  if (by === "never" && view.by) fail(`"${view.title}" is ${KINDS[view.kind].name}, so it can't be split by "${view.by}". Use bars instead.`);
  // People read these by their size, so without zero, a small difference would look like a large one.
  if (view.zero !== undefined && ["bars", "stacked", "overlap", "sankey", "survey"].includes(view.kind)) fail(`"${view.title}" is ${KINDS[view.kind].name}, which always starts at zero, because people read its size. Leave out zero.`);
  // Leaving zero out is a choice, too, so zero: false counts. For the others, false is the same as not asking.
  const isSet = (setting: typeof SETTINGS[number]) => setting === "zero" ? view.zero !== undefined : (view[setting] ?? false) !== false;
  for (const setting of SETTINGS) if (isSet(setting) && !takes.includes(setting)) fail(`"${view.title}" ${refuse(view.kind, setting)}`);
  // One that's there but off, such as upright: false, does no harm on any kind.
  onlyThese(view, ["kind", "title", "value", "by", "width", "height", ...SETTINGS.filter(setting => takes.includes(setting) || setting in view)], `"${view.title}"`);
  for (const [name, sizes] of [["width", WIDTHS], ["height", Object.keys(HEIGHTS)]] as const) if (view[name] !== undefined && !sizes.includes(view[name] as never)) fail(`"${view.title}" has the ${name} "${view[name]}". Use ${listOf([...sizes])}.`);
  if (!["lines", "dual", "process", "table", "multiples", "expand"].includes(view.kind) && typeof view.value !== "string") fail(`"${view.title}" needs value: "...", the number column or rate to show.`);
  if (!isDated(spec)) checkDateless(view);
  checkSettings(view);
  checkSentence(view, isDated(spec));
  if (takes.includes("values")) checkValues(view, spec);
  if (by === "always" && !view.by) {
    if (part?.grid) part.check?.(view, table); // Without its small charts either, those come first.
    fail(`"${view.title}" needs by: "...", the category to compare.`);
  }
  const own = part?.check?.(view, table);
  const rate = Object.hasOwn(spec.rates ?? {}, view.value) ? spec.rates![view.value] : undefined;
  if (view.kind === "pill" && !rate?.answer) fail(`"${view.title}" is a pill, which needs a yesno column, and "${view.value}" isn't one.`);
  const pieces = { stacked: "shares", overlap: "pieces", sankey: "flows", survey: "answers" }[view.kind as string];
  if (pieces && partsOf(spec, view.value)?.length === 2) fail(`"${view.title}" can't show "${view.value}", because a rate can't be split into ${pieces} that add up. Use bars instead.`);
  // Names that aren't there are refused later, with the ones to choose from.
  const inUse = (name: string) => partsOf(spec, name)?.map(part => isAtMoment(spec, part)), main = inUse(view.value);
  for (const name of [view.target?.min, view.target?.max, view.compare, view.projection?.value]) {
    const other = typeof name === "string" && inUse(name);
    if (!main || !other) continue;
    if (main.length !== other.length) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one is a rate and the other is an amount.`);
    if (!eachDate && main.some((isIt, i) => isIt !== other[i])) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one uses only the latest date and the other adds up every date. Give them the same overTime, or use a trend.`);
  }
  const asked = (scale?: Scale): AskedScale | undefined => view.zero ? { ...scale, zero: true } : scale;
  return { value: view.value, by: view.by, isCompared: !!KINDS[view.kind].keeps, eachDate: hasDates(view), most: columnsOf(view).length ? most : undefined, ...(KINDS[view.kind].grows && LISTED), ...askFor(view), ...own, ...(view.kind === "pill" && { also: [...rate!.divide, rate!.answer!.unknown].map(value => ({ value })) }), ...(view.values && { also: view.values.slice(1).map(value => ({ value, isDrawn: true })) }), ...(view.shade && { also: [{ value: view.shade }] }), ...(takes.includes("count") && { shape: { ...(view.per === undefined ? { count: view.count } : { per: view.per, only: view.count }), scale: asked(view.scale), ...(view.along !== undefined && { along: { value: view.along, scale: asked(view.alongScale) } }) } }) };
}

/** Refuses what's only about dates, when the table has none. */
function checkDateless(view: AnyView) {
  const { title, kind, sentence } = view, none = "and the table has no dates", add = `If the data has dates, name their column: date: "...".`;
  if (KINDS[kind].eachDate) fail(`"${title}" is ${KINDS[kind].name}, which goes from date to date, ${none}. ${add} Otherwise, use bars.`);
  if (hasDates(view)) fail(`"${title}" would have a column for each date, ${none}. Add across: "...", a second category.`);
  // A Before/After asks for an earlier period by itself.
  if (kind === "change" && view.compare === undefined) fail(`"${title}" compares with an earlier period, ${none}. Add compare: "...", the number to compare with.`);
  for (const setting of ["earlier", "projection"] as const) if (view[setting]) fail(`"${title}" has ${setting}, which is about dates, ${none}. ${add}`);
  if (typeof sentence === "string" && sentence.includes("{dates}")) fail(`The sentence of "${title}" has {dates}, ${none}. Leave it out.`);
}

/** Checks the settings that need nothing from the data. */
export function checkSettings({ kind, title, upright, follow, list, boxplot, outline, middle, tooltip, count, per, scale: anyScale, alongScale, zero }: AnyView) {
  for (const [name, setting] of Object.entries({ upright, follow, list, boxplot, outline, middle, zero })) if (setting !== undefined && typeof setting !== "boolean") fail(`"${title}" has ${name}: "${setting}". Use true or false.`);
  if (tooltip !== undefined && !["one", "all", "none"].includes(tooltip)) fail(`"${title}" has the tooltip "${tooltip}". Use one, all or none.`);
  for (const [scale, what] of [[anyScale, "scale"], [alongScale, "alongScale"]] as const) if (scale !== undefined) {
    onlyThese(scale, ["from", "to", ...(kind === "gauge" ? [] : ["log"])], `The ${what} of "${title}"`);
    for (const end of [scale.from, scale.to]) if (end !== undefined && !isUsable(end)) fail(`The ${what} of "${title}" has "${end}". Use numbers.`);
    // A gauge starts at 0 when it isn't told where to.
    const from = scale.from ?? (kind === "gauge" ? 0 : -Infinity);
    if (from >= (scale.to ?? Infinity)) fail(`The ${what} of "${title}" has to end above where it starts, which is ${from}.`);
    if (scale.log !== undefined && typeof scale.log !== "boolean") fail(`The ${what} of "${title}" has log: "${scale.log}". Use true or false.`);
    if (scale.log && from !== -Infinity && from <= 0) fail(`The ${what} of "${title}" can't be logarithmic and start at ${from}. Start above zero.`);
    // On a curve, zero is about the numbers that go up.
    if (zero && kind !== "curve" && (scale.log || scale.from! > 0 || scale.to! < 0)) fail(`"${title}" has zero: true, and its ${what} ${scale.log ? "is logarithmic, which can't show zero" : "leaves zero out"}. Leave out one of them.`);
    if (scale.log && scale.to! <= 0) fail(`The ${what} of "${title}" can't be logarithmic and end at ${scale.to}. End above zero.`);
  }
  if (count !== undefined && typeof count !== "string") fail(`"${title}" has count: "${count}". Name the column that says how many each row stands for.`);
  if (per !== undefined && typeof per !== "string") fail(`"${title}" has per: "${per}". Name the category column to add up by.`);
}

/** What a chart gets from the dashboard it's in. */
export type Around = Shell & {
  /** The words that go with its numbers. */
  notes?: Notes | undefined;
  /** The name it's about, when it was opened from a small chart. */
  about?: string | undefined;
  /** The columns it's split by, with every group in each. */
  splits: (Omit<Split, "kept" | "label"> & { groups: string[]; names: string[] })[];
  /** For a map stack: goes back up to one of its layers. */
  goTo?(step: number): void;
  /** How anything that isn't a name looks, such as each of several numbers. */
  ink(item: Item): Ink;
};

/** Makes a chart, before it's drawn. `isEach` is for the words of small charts, with one for each name. */
export const makeChart = (spec: AnyView, groups: string[], names: string[] = [], isEach = false) => (CORE[spec.kind] ?? partOf(spec.kind)!.make!)({ ...spec, groups, names, isEach });

type Step = { spec: AnyView; splits: Around["splits"]; chart: Chart; contents: Reading; drawn: Drawn };
/** A card with one chart. */
export class View extends Card {
  protected contents: Reading;
  private chart: Chart;
  private around: Around;
  /** The date that the other charts show, when there's only one. */
  private moment: string | undefined;

  /** Its chart, or for a map stack, one for each layer, and which one shows. */
  private steps: Step[];
  private where: Where | undefined;
  /** The way back up from a closer look. */
  private trail = html("nav", { class: "trail" });
  private trailed = "";

  constructor(spec: AnyView, table: TableSpec, around: Around) {
    let from = 0;
    const only = spec.follows && makeChart(spec, [], []); // Bars that follow a map are one chart, so they can move from one list to the next.
    const steps = (spec.steps ?? [spec]).map((spec): Step => {
      const splits = around.splits.slice(from, from += columnsOf(spec).length), [split] = splits, chart = only ?? makeChart(spec, split?.groups ?? [], split?.names), contents = new Reading(spec, table, chart, around.notes, around.lastReal, around.about);
      return { spec, splits, chart, contents, drawn: { ...chart, read: spot => this.contents.describe(spot), hasFirst: !!chart.own?.first } };
    }), [{ chart, contents, drawn }] = steps as [Step];
    super(spec, table, around, drawn);
    this.chart = chart; this.contents = contents; this.around = around;
    this.steps = steps;
    if (!spec.steps || only) return;
    this.trail.ariaLabel = `Zoom: ${spec.title}`;
    drawn.element.before(this.trail);
  }

  /** Takes new numbers, and gives back how to draw them. `kept` is what each of its own columns' filters keep, or for a map stack, what the layer that shows has. */
  show([answer]: [Answer], kept: ReadonlySet<string>[], filtered: Filtered, moves?: Moves, where?: Where) {
    const { ink } = this.around, splitIn = ({ spec, splits }: Step, i = 0): Split => ({ ...splits[i]!, label: specOf(this.source, columnsOf(spec)[i]!).label, kept: kept[i]! });
    const step = this.steps[where?.step ?? 0]!, all = step.splits.map((_, i) => splitIn(step, i)), after = where && this.goTo(where, kept[0]!);
    this.contents.take(answer, filtered, { splits: all, ink: all[0]?.ink ?? ink, where, splitOf: column => splitIn(this.steps.find(s => s.spec.by === column)!) });
    const sized = this.name();
    return { sized, draw: () => { this.isNamed = true; this.update(moves); after?.(this.showsTable ? undefined : moves); } };
  }
  canShow(step: number, inside: ReadonlySet<string>) { const { spec, chart } = this.steps[step]!; return !spec.zoom!.isHidden && chart.zoom?.canShow(inside) !== false; }
  /** Puts the chart of another layer in the card. What it gives back moves the new one from where the old one was, once it's drawn. */
  private goTo(where: Where, kept: ReadonlySet<string>) {
    const was = this.where, { step } = where, from = was?.step ?? 0, next = this.steps[step]!;
    this.where = where; this.turnPage(from, step);
    // Bars that follow a map take the next list, in the same chart.
    if (this.spec.follows) { this.contents = next.contents; return; }
    const old = this.chart.zoom, names = mapPart().trailOf(this.steps.map(s => s.spec), where, kept), { activeElement } = this.element.getRootNode() as ShadowRoot;
    const hadFocus = !!activeElement && this.trail.contains(activeElement), wasOnMap = this.drawn.contains(activeElement) || !!this.chart.key?.contains(activeElement), focus = (name?: string) => this.chart.zoom ? this.chart.zoom.focus(name) : this.drawn.querySelector("button")?.focus();
    const trailed = JSON.stringify([names, [...where.held]]);
    if (trailed !== this.trailed) {
      this.trailed = trailed;
      this.trail.replaceChildren(html("ol", {}, ...names.map((name, i) => html("li", {}, i === names.length - 1 || where.held.has(i + 1) ? html("span", i === names.length - 1 ? { "aria-current": "true" } : {}, name) : button(() => this.around.goTo!(i), { class: "plain" }, name)))));
    }
    if (from === step) return () => { if (hadFocus) focus(); };
    // The names in the way are the same place in both: a state that fills the picture, or its shape on the map of states.
    const isDeeper = step > from, way = isDeeper ? where.inside[from + 1] : was!.inside[step + 1], before = old?.boxOf(isDeeper ? way : undefined);
    this.chart = next.chart; this.contents = next.contents;
    this.swap(next.drawn);
    return (moves?: Moves) => {
      const now = this.chart.zoom, box = now?.boxOf(isDeeper ? undefined : way);
      if (moves && before && box) now!.move(moves, before, box);
      // The table can be showing in place of the map.
      if (hadFocus && this.showsTable) (this.trail.querySelector("button") ?? this.element.querySelector<HTMLElement>(".tools [aria-pressed]"))?.focus();
      else if (hadFocus || wasOnMap) focus(isDeeper ? undefined : [...way!][0]);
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
  private get momentPlace() { const { moment, contents: { shown: { answer: { dates, grid } } } } = this, at = !moment ? -1 : grid ? grid.columns.findLastIndex(c => startOf(c.from!) <= endOf(moment) && startOf(moment) <= endOf(c.to!)) : dates.indexOf(moment); return at < 0 ? undefined : at; }

  /** Only the chart shortens long numbers. The table, the tooltip, the files and the sentences have them as they were asked for. */
  protected draw(moves?: Moves) {
    if (!this.isNamed) this.name();
    this.isNamed = false;
    this.contents.short = this.chart.draw(this.toDraw, moves) ?? this.contents.short;
  }
  private isNamed = false;
  private name() { return this.chart.names ? this.chart.names(this.toDraw) : this.chart.element; }
  private get toDraw(): Shown { return { ...this.contents.drawn, tall: this.tall, most: this.showing, at: this.momentPlace }; }

  protected override get kind() { return KINDS[this.steps?.[this.where?.step ?? 0]?.spec.kind ?? this.spec.kind]; }
  protected override get roots() { return [this.element, ...this.steps.slice(1).map(s => s.chart.element)]; }
  override get spoken() { return this.contents.spoken; }
  protected override get pages() { return super.pages || !!this.chart.hasPages; }
  override resize() { if (this.chart.fitsWidth) this.redraw(); else this.tip?.update(); }
}
