// What every chart has: a name, a summary, and the same numbers as a table.
import type { Result } from "../check/check508.ts";
import { columnsOf, isOthers, partsOf, specOf, STATUS, type Answer, type Question, type Item } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { fitted, format, readDate, type Format } from "../data/format.ts";
import { groupsIn } from "../data/filter.ts";
import { INSIDES } from "../look/theme.ts";
import { isUsable, type NumberSpec, type Table, type TableSpec } from "../data/table.ts";
import type { Scale } from "../data/shape.ts";
import { bars } from "./bars.ts";
import { density } from "./density.ts";
import { distribution } from "./distribution.ts";
import { button, html, newId, tableParts } from "./dom.ts";
import { copyMarkdown, copyPng, copyTable, download, toCsv, type Cell, type Named } from "./export.ts";
import { askFor, extraColumns, othersIn, readExtras, sayAhead, sayChange, sayCount, sayDates, sayNow, type Column, type Extras, type ExtraSpec } from "./extras.ts";
import type { Notes } from "../data/notes.ts";
import { gauge } from "./gauge.ts";
import { MAIN, type Ink } from "./inks.ts";
import { KINDS, kindsThat, listOf, refuse, SETTINGS, type Kind } from "./kinds.ts";
import { level } from "./level.ts";
import { settle, type Moves } from "./motion.ts";
import { number } from "./number.ts";
import { overlap } from "./overlap.ts";
import { sankey } from "./sankey.ts";
import { copyPicture, toMovingGif, toPng, toSvg } from "./picture.ts";
import { Tip, type MarkName, type Pointed, type Spot, type Words } from "./tip.ts";
import { Tools, type Offers } from "./tools.ts";
import { trend } from "./trend.ts";
import { full, isHidden, keyOf, listAll, lower, nameBefore, nameItem, readPeriod, readRange, readSource, readValue, sayHidden, someEmpty, someHidden, someMissing, whyEmpty } from "./words.ts";

/** How much room a chart takes. Every kind has these. */
export type SizeSpec = {
  /** How much of a row it takes: a `third`, a `half` or all of it (`full`). Without this it's half, but upright bars take the whole row when their names need it. On a small screen, each chart gets a row of its own. */
  width?: typeof WIDTHS[number];
  /** `short`, `medium` or `tall`. It's medium without this. It can still take more, to fit its names or a reader's larger text. */
  height?: keyof typeof HEIGHTS;
};
const WIDTHS = ["third", "half", "full"] as const;
/** How tall a chart is, next to its usual height. */
const HEIGHTS = { short: 0.7, medium: 1, tall: 1.5 };
/** A chart that fills the window grows up to this many times its usual height. */
const TALLEST = 6;

/** `value` is a number column or a rate, and `by` is the category or groups column to split it by. */
export type ViewSpec = { title: string } & SizeSpec & (
  /** Two to five numbers over time, on one scale. They're all in the same unit, such as dollars. */
  | { kind: "lines"; values: string[] } & Pick<WordSpec, "tooltip">
  /** Two numbers over time that need different scales. The first has the scale on the left, and the second has the one on the right. */
  | { kind: "dual"; values: [left: string, right: string] } & Pick<WordSpec, "tooltip">
  | { value: string } & (
  | { kind: "trend"; by?: string } & ExtraSpec & WordSpec
  | { kind: "bars"; by: string; /** Bars that stand up. They lie down when there isn't room for their names. */ upright?: boolean } & Omit<ExtraSpec, "projection"> & WordSpec
  /** `by` is a groups column with two or three groups. */
  | { kind: "overlap"; by: string; /** A list of every piece beside the donut, with those in none of the groups. */ list?: boolean } & WordSpec
  /** A curve that shows how a number is spread out, a row at a time. */
  | { kind: "distribution"; by?: string; /** The column that says how many each row stands for, such as employees. Without it, each row is one. */ count?: string; /** Where the scale starts and ends, and whether each step multiplies. Without it, all of the data decides. */ scale?: Scale; /** A box plot over the curve, for each name. */ boxplot?: boolean } & Pick<WordSpec, "tooltip">
  /** How two numbers go together, a row at a time. `value` goes up, and `along` goes across. It's shaded where the crowd is, with dots for the ones farthest from it. */
  | { kind: "density"; along: string; by?: string; count?: string; scale?: Scale; /** The same as `scale`, for `along`. */ alongScale?: Scale } & Pick<WordSpec, "tooltip">
  /** How a total goes from the names in one column to the names in the next. `stages` is two to four category or groups columns, in order. */
  | { kind: "sankey"; by?: undefined; stages: string[] } & Pick<WordSpec, "tooltip">
  | ({ by?: undefined } & Omit<ExtraSpec, "projection"> & (
    | { kind: "number" }
    /** Half a ring that fills up to the number. */
    | { kind: "gauge" } & Pick<OneSpec, "scale">
    /** A builder's level. Its bubble shows how far the number is from its target, or from what it's compared with. */
    | { kind: "level" } & Pick<OneSpec, "reach">))));
type OneSpec = {
  /** Where a gauge starts and ends. It starts at 0 and ends at a round number without this, or at 100% for a percent. It starts below 0 when a number is. It gets longer when a number wouldn't fit. */
  scale?: Omit<Scale, "log">;
  /** How far each end of a level is from its target. A tenth of the target without this, or a quarter of a target range if that's more. It gets longer when a number wouldn't fit. */
  reach?: number;
};
type WordSpec = {
  /** What opens when someone points at the chart. `one` is about one thing, and `all` has every name's number on that date, or in that range. Without this, it's `one`. */
  tooltip?: "one" | "all" | "none";
  /** A text or category column with words to show beside each number. */
  description?: string;
};

/** A view with every setting any kind can have, to check or read one without knowing its kind. */
export type AnyView = SizeSpec & { kind: ViewSpec["kind"]; title: string; value: string; values?: string[]; by?: string; stages?: string[]; upright?: boolean; list?: boolean; boxplot?: boolean } & ExtraSpec & WordSpec & Omit<OneSpec, "scale"> & { scale?: Scale; count?: string; along?: string; alongScale?: Scale };

/** A column a chart is split by: which of its names the filters keep, how each looks, and what choosing one does. `isColored` is only about Sankey charts. */
export type Split = { label: string; kept: ReadonlySet<string>; isColored(): boolean; ink(item: Item): Ink; pick?(name: string): void };
export type Shown = {
  answer: Answer;
  /** For a chart over time, the place of the date the other charts show, when they show only one. */
  at?: number | undefined;
  label: string;
  format: Format;
  /** One for each line, when the lines are different numbers. Their names are the numbers' labels. */
  formats?: Format[];
  /** The smallest difference in the numbers themselves, however short they are on the chart. */
  step: number;
  /** A rate's change is a difference, and not a percent. */
  isRate: boolean;
  /** The names in this chart that its own filter keeps. Empty when that filter is off. */
  kept: ReadonlySet<string>;
  /** Targets and the like. */
  extras: Extras;
  /** How a name looks, the same in every chart. */
  ink(item: Item): Ink;
  /** How tall to draw it, next to its usual height. 2 is twice as tall. */
  tall: number;
  /** Every column it's split by. `kept`, `ink` and `pick` are about the first one. */
  splits: Split[];
  /** What a question about shape counts. Without a column of its own, it has no name to use in a sentence. */
  counted?: { label: string; format: Format; isNamed: boolean };
  /** The number that goes across, in a density field. */
  along?: { label: string; format: Format };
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
  /** What would mislead people if the chart didn't say it, such as numbers it can't draw. */
  caveat?(shown: Settled): string;
  /** True when it has to be drawn again at a new width. */
  fitsWidth?: true;
  /** How people point at its parts. */
  pointed?: Pointed;
  /** Its own words and tables, for a chart that shows something other than a number for each name or date. */
  own?: {
    /** How to read the chart, for the Info panel. */
    about(shown: Settled): string;
    /** How the numbers were made, for the Info panel. */
    made(shown: Settled): string;
    /** How many rows its table has, without the names of the columns. */
    many(shown: Settled): number;
    rows(shown: Settled, isFile: boolean, most?: number): Cell[][];
    /** A short table to read before that one. In files and copies, it comes after it. */
    first?(shown: Settled, isFile: boolean): Named;
    read(shown: Settled, spot: Spot): Words;
  };
};

const MAKE: Record<ViewSpec["kind"], (spec: AnyView & { groups: string[] }) => Chart> = { trend, bars, overlap, number, gauge, level, distribution, density, sankey, lines: trend, dual: trend };

/** A view as the rest of Scrutable reads it. With several numbers, the first is its value. */
export function readView(view: ViewSpec): AnyView {
  const any = view as AnyView;
  return Array.isArray(any?.values) ? { ...any, value: any.value ?? any.values[0]! } : any;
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

/** Several numbers for each date, laid out as if each were a name. Then the chart, its table and its tooltip treat every one as a line. */
function asLines(answer: Answer, labels: string[]): Answer {
  const all = [answer, ...answer.also], many = all.length, values = new Float64Array(many * answer.dates.length), status = new Uint8Array(values.length);
  all.forEach((numbers, k) => { for (let d = 0; d < answer.dates.length; d++) { values[d * many + k] = numbers.values[d]!; status[d * many + k] = numbers.status[d]!; } });
  return { ...answer, items: labels.map(name => ({ name })), values, status, also: [] };
}

/** Checks a view, and says what it needs to know. */
export function questionFor(view: AnyView, { spec, coded }: Table): Question {
  if (!Object.hasOwn(KINDS, view?.kind)) fail(`"${view?.kind}" isn't a kind of chart. Use ${kindsThat(() => true)}.`);
  const { eachDate, most, by, takes }: Kind = KINDS[view.kind];
  if (typeof view.title !== "string" || !view.title.trim()) fail(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  if (by === "never" && view.by) fail(`"${view.title}" is ${KINDS[view.kind].name}, so it can't be split by "${view.by}". Use bars instead.`);
  for (const setting of SETTINGS) if ((view[setting] ?? false) !== false && !takes.includes(setting)) fail(`"${view.title}" ${refuse(view.kind, setting)}`);
  // One that's there but off, such as upright: false, does no harm on any kind.
  onlyThese(view, ["kind", "title", "value", "by", "width", "height", ...SETTINGS.filter(setting => takes.includes(setting) || setting in view)], `"${view.title}"`);
  for (const [name, sizes] of [["width", WIDTHS], ["height", Object.keys(HEIGHTS)]] as const) if (view[name] !== undefined && !sizes.includes(view[name] as never)) fail(`"${view.title}" has the ${name} "${view[name]}". Use ${listOf([...sizes])}.`);
  checkSettings(view);
  if (takes.includes("values")) checkValues(view, spec);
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
  if (["overlap", "sankey"].includes(view.kind) && partsOf(spec, view.value)?.length === 2) fail(`"${view.title}" can't show "${view.value}", because a rate can't be split into ${view.kind === "sankey" ? "flows" : "pieces"} that add up. Use bars instead.`);
  // Names that aren't there are refused later, with the ones to choose from.
  const inUse = (name: string) => partsOf(spec, name)?.map(part => spec.columns[part] as NumberSpec), main = inUse(view.value);
  for (const name of [view.target?.min, view.target?.max, view.compare, view.projection?.value]) {
    const other = typeof name === "string" && inUse(name);
    if (!main || !other) continue;
    if (main.length !== other.length) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one is a rate and the other is an amount.`);
    if (!eachDate && main.some((part, i) => part.overTime !== other[i]!.overTime)) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one uses only the latest date and the other adds up every date. Give them the same overTime, or use a trend.`);
  }
  return { value: view.value, by: view.by, ...(view.stages && { stages: view.stages }), eachDate, most: columnsOf(view).length ? most : undefined, ...askFor(view), ...(view.values && { also: view.values.slice(1).map(value => ({ value, isDrawn: true })) }), ...(takes.includes("count") && { shape: { count: view.count, scale: view.scale, ...(view.along !== undefined && { along: { value: view.along, scale: view.alongScale } }) } }) };
}

function checkSettings({ kind, title, value, along, upright, list, boxplot, tooltip, count, scale: anyScale, alongScale, reach, target, compare, earlier }: AnyView) {
  for (const [name, setting] of Object.entries({ upright, list, boxplot })) if (setting !== undefined && typeof setting !== "boolean") fail(`"${title}" has ${name}: "${setting}". Use true or false.`);
  if (tooltip !== undefined && !["one", "all", "none"].includes(tooltip)) fail(`"${title}" has the tooltip "${tooltip}". Use one, all or none.`);
  for (const [scale, what] of [[anyScale, "scale"], [alongScale, "alongScale"]] as const) if (scale !== undefined) {
    onlyThese(scale, ["from", "to", ...(kind === "gauge" ? [] : ["log"])], `The ${what} of "${title}"`);
    for (const end of [scale.from, scale.to]) if (end !== undefined && !isUsable(end)) fail(`The ${what} of "${title}" has "${end}". Use numbers.`);
    // A gauge starts at 0 when it isn't told where to.
    const from = scale.from ?? (kind === "gauge" ? 0 : -Infinity);
    if (from >= (scale.to ?? Infinity)) fail(`The ${what} of "${title}" has to end above where it starts, which is ${from}.`);
    if (scale.log !== undefined && typeof scale.log !== "boolean") fail(`The ${what} of "${title}" has log: "${scale.log}". Use true or false.`);
    if (scale.log && from !== -Infinity && from <= 0) fail(`The ${what} of "${title}" can't be logarithmic and start at ${from}. Start above zero.`);
    if (scale.log && scale.to! <= 0) fail(`The ${what} of "${title}" can't be logarithmic and end at ${scale.to}. End above zero.`);
  }
  if (kind === "density" && (typeof along !== "string" || !along)) fail(`"${title}" needs along: "...", the number to go across.`);
  if (along !== undefined && along === value) fail(`"${title}" has "${value}" both ways. Use two different numbers, or a distribution for one.`);
  if (count !== undefined && typeof count !== "string") fail(`"${title}" has count: "${count}". Name the column that says how many each row stands for.`);
  if (reach !== undefined && !(isUsable(reach) && reach > 0)) fail(`"${title}" has the reach "${reach}". Use a number above zero.`);
  if (kind === "level" && !target && compare === undefined && !earlier) fail(`"${title}" is a level, so it needs something to be level with. Add a target, compare or earlier.`);
}

/** How many rows of a table show at first, and how many more each press adds. */
const FIRST = 10, MORE = 50;

/** What a chart gets from the dashboard it's in. */
export type Around = {
  /** The words that go with its numbers. */
  notes?: Notes;
  /** The columns it's split by, with every group in each. */
  splits: (Omit<Split, "kept" | "label"> & { groups: string[] })[];
  level: number;
  /** How each of several numbers looks. */
  ink(item: Item): Ink;
  /** The last date with real numbers. Projections come after it. */
  lastReal: string;
  /** The play button, for a chart over time. `words` goes beside it. */
  player?: ((words: HTMLElement) => HTMLElement) | undefined;
  check(view: View): Result[];
  say(text: string): void;
  /** Called when the chart and its table trade places, or the table gets longer or shorter. */
  changed(): void;
  /** Shows the chart as large as the window, or puts it back. */
  toggleFull(view: View): void;
};

export class View {
  readonly element: HTMLElement;
  readonly spec: AnyView;
  private chart: Chart;
  private about = html("p", { class: "soft" });
  /** The main points are only for screen readers here, and Info shows them to everyone. The caveats are always in sight. */
  private points = html("span", { class: "said" });
  private caveats = html("span");
  private summary = html("p", { "data-summary": true, class: "caveats" }, this.points, this.caveats);
  private table = html("table");
  /** A short table before the main one, for a chart that has one. */
  private firstTable = html("table", { class: "first" });
  /** Takes the place of the chart when people ask for it. */
  private tableBox: HTMLElement;
  private tableIsOld = true;
  private showing = FIRST;
  private more: HTMLButtonElement;
  private shown!: Settled;
  private source: TableSpec;
  private around: Around;
  /** The date that the other charts show, when there's only one. */
  private moment: string | undefined;
  private momentWords = html("span", { class: "soft" });
  /** The labels of several numbers. */
  private labels?: string[];
  /** With several numbers, the format each one has on the chart. */
  private shorts?: Format[];
  private meaning: Pick<Shown, "label" | "format" | "formats" | "step" | "isRate" | "counted" | "along">;
  private tools: Tools;
  private tip?: Tip;
  private allowed?: Offers;
  private heading: HTMLElement;
  private tall: number;
  /** How the chart writes numbers, which can be shorter than it was asked. */
  private short!: Format;
  /** The filters that are on, in words. */
  private filters: string[] = [];

  constructor(spec: AnyView, table: TableSpec, around: Around) {
    this.spec = spec; this.source = table; this.around = around; this.tall = HEIGHTS[spec.height ?? "medium"];
    const { level, splits, check, say, changed, toggleFull } = around, { label, format: code } = specOf(table, spec.value);
    const usual = format(code);
    this.meaning = { label, format: usual, step: usual.step, isRate: Object.hasOwn(table.rates ?? {}, spec.value) };
    if (spec.values) {
      const all = spec.values.map(v => specOf(table, v));
      this.labels = all.map(a => a.label);
      this.meaning.label = listAll(this.labels); this.meaning.formats = all.map(a => format(a.format));
    }
    if (KINDS[spec.kind].takes.includes("count")) { const { label, format: code } = spec.count ? specOf(table, spec.count) : { label: "How many", format: ",.0f" }; this.meaning.counted = { label, format: format(code), isNamed: !!spec.count }; }
    if (spec.along !== undefined) { const { label, format: code } = specOf(table, spec.along); this.meaning.along = { label, format: format(code) }; }
    this.chart = MAKE[spec.kind]({ ...spec, groups: splits[0]?.groups ?? [] });
    const { element: drawn, pointed } = this.chart;
    if (pointed && spec.tooltip !== "none") this.tip = new Tip(drawn, pointed, spec.tooltip === "all", spot => this.describe(spot));
    else pointed?.slider?.remove();

    drawn.classList.add("chart");
    const id = newId();
    this.tableBox = html("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": `Table: ${spec.title}`, hidden: true }, ...(this.chart.own?.first ? [this.firstTable] : []), this.table);
    this.more = button(() => {
      const all = this.rowCount, isAll = this.showing >= all;
      this.showing = isAll ? FIRST : this.showing + MORE;
      this.tableIsOld = true;
      this.fillTable();
      // The button moves when rows come or go, so people keep it in sight.
      if (isAll) this.more.scrollIntoView({ block: "nearest", behavior: "instant" });
      say(`Showing ${Math.min(this.showing, all)} of ${all} rows`);
      changed();
    }, { class: "small more" });
    this.heading = html(`h${level}` as "h3", { class: "name", id }, spec.title);
    const save = (file: Blob, ending: string, extra = "") => { download(file, spec.title + extra, table.asOf, ending); return `The ${ending.toUpperCase()} file is ready`; };
    this.tools = new Tools({
      title: spec.title, say, info: () => this.info(), check: () => { this.fillTable(); return check(this); }, showTable: on => { this.showTable(on); changed(); }, toggleFull: () => toggleFull(this),
      actions: [
        ["Copy picture", async () => { await copyPng(toPng(this.picture())); return "Picture copied"; }],
        ["Copy table", async () => { await copyTable(this.rows(), this.notes(), this.first()); return "Table copied"; }],
        ["Copy as Markdown", async () => { await copyMarkdown(this.rows(), this.notes(), this.first()); return "Markdown copied"; }],
        ["Download picture (PNG)", async () => save(await toPng(this.picture()), "png"), "download"],
        ["Download picture (SVG)", () => save(toSvg(this.picture()), "svg"), "download"],
        ["Download moving picture (GIF)", async () => save(await toMovingGif(this.picture()), "gif"), "moving"],
        ["Download moving picture (SVG)", () => save(toSvg(this.picture(), true), "svg", " moving"), "moving"],
        ["Download numbers (CSV)", () => save(toCsv(this.layOut(true), this.notes(), this.first(true)), "csv"), "download"],
      ],
    });
    this.table.classList.toggle("dated", KINDS[spec.kind].eachDate);
    this.element = html("section", { class: "view", "data-view": spec.kind, "data-width": spec.width, "aria-labelledby": id },
      html("div", { class: "head" }, this.heading, this.tools.bar), this.tools.panels, this.about, drawn, this.tableBox, this.more, html("div", { class: "notes" }, this.chart.key, this.summary, around.player?.(this.momentWords)), this.tip?.element);
    this.more.hidden = true;
    this.setTall(this.tall);
  }

  /** `filters` lists what's on, in words. `narrowed` says whether other columns or the dates are filtered. */
  show(answer: Answer, kept: ReadonlySet<string>[], filters: string[], narrowed: { names: boolean; dates: boolean }, moves?: Moves) {
    if (this.labels) answer = asLines(answer, this.labels);
    const { spec, source } = this, column = source.columns[spec.value], { eachDate } = this.kind;
    // A target of 100,000 people is wrong for one department. A rate's target is right for everyone.
    const isPaused = column?.type === "number" && (narrowed.names || narrowed.dates && !eachDate && column.overTime === "sum");
    const extras = readExtras(spec, answer, name => this.labelOf(name), isPaused, this.isMoment(answer));
    const splits = this.around.splits.map(({ isColored, ink, pick }, i): Split => ({ label: this.labelOf(columnsOf(spec)[i]!), kept: kept[i]!, isColored, ink, pick }));
    this.shown = { answer, ...this.meaning, kept: splits[0]?.kept ?? new Set(), pick: splits[0]?.pick, extras, ink: splits[0]?.ink ?? (this.labels ? this.around.ink : () => MAIN), splits };
    this.filters = filters;
    this.shorten();
    this.draw(this.tableBox.hidden ? moves : undefined);
    const empty = whyEmpty(answer, filters.length > 0);
    this.summary.dataset.summary = empty && "empty";
    const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");
    const points = empty ? "" : join(this.chart.summary?.(this.shown), ...this.sayExtras());
    const caveats = empty ? join(empty, someHidden(answer) && sayHidden(source)) : join(this.chart.caveat?.(this.shown), ...this.sayCaveats(), someMissing(answer) && "Some numbers are missing.", this.hasBreaks && "Some dates have no data.", someHidden(answer) && sayHidden(source));
    this.points.textContent = points + (points && caveats && " ");
    this.caveats.textContent = caveats;
    this.summary.classList.toggle("said", !caveats);
    this.summary.hidden = !points && !caveats;
    this.tableIsOld = true;
    if (!this.tableBox.hidden) this.fillTable();
    this.tools.update();
    this.tip?.update();
  }

  /** For a chart over time. The other charts show this date, so it's marked here. */
  follow(moment: string | undefined, moves?: Moves) {
    const isNew = moment !== this.moment;
    this.moment = moment;
    const { momentPlace: at, shown: { answer: { items } } } = this;
    this.momentWords.textContent = at === undefined ? "" : readDate(moment!) + (items.length === 1 ? `: ${this.readCell(at)}` : "");
    if (!isNew) return;
    this.chart.follow?.(at, this.tableBox.hidden ? moves : undefined);
    this.tip?.update();
  }
  private get momentPlace() { const at = this.shown.answer.dates.indexOf(this.moment!); return at < 0 ? undefined : at; }

  /** The usual format, or a shorter one when the chart's numbers are long. A chart about shape shortens its own, because its values are counts. */
  private shorten() {
    const { format, formats } = this.meaning, { answer: { values, spread, field } } = this.shown;
    // Lines on one scale all have to fit it. With two scales, each has its own.
    this.shorts = formats?.map((f, k) => fitted(f, this.spec.kind === "dual" ? values.filter((_, at) => at % formats.length === k) : values));
    if (this.shorts || spread || field) { this.short = this.shorts?.[0] ?? format; return; }
    const short = fitted(format, this.drawnNumbers()), main = Math.abs(values[0]!);
    // One large target can't leave a chart's only number with nothing to say.
    this.short = this.kind.isOne && main && main < 10 * short.step ? format : short;
  }
  /** Every number the chart has room for, so they can all be written the same way. */
  private *drawnNumbers() {
    const { answer: { values, flow, extent }, extras: { min, max, compare, before, ranges } } = this.shown, besides = [min, max, compare?.at, before?.at, ...ranges.flatMap(r => [r.low, r.high])].filter(at => at !== undefined);
    yield* values;
    if (extent) yield* [extent.low, extent.high];
    for (const stage of flow?.stages ?? []) yield* stage.values;
    for (const at of besides) for (let i = 0; i < values.length; i++) { yield at(i); if (this.kind.isOne) yield values[i]! - at(i); }
  }
  /** Only the chart shortens long numbers. The table, the tooltip, the files and the sentences have them as they were asked for. */
  private draw(moves?: Moves) {
    this.short = this.chart.draw({ ...this.shown, tall: this.tall, at: this.momentPlace, format: this.short, ...(this.shorts && { formats: this.shorts }) }, moves) ?? this.short;
    this.about.textContent = this.shows();
  }
  /** What the chart or its table shows, and in what unit. */
  private shows(isExact = !this.tableBox.hidden) {
    const { unit } = isExact ? this.meaning.format : this.short;
    const { label, along, formats } = this.meaning, units = formats && (isExact ? formats : this.shorts!).map(f => f.unit);
    // Each number says its own unit, unless they share one.
    if (units && new Set(units).size > 1) return `${listAll(this.labels!.map((name, k) => name + (units[k] && ` in ${units[k]}`)))}. ${this.period}`;
    return `${label}${unit && `, in ${unit}`}${along ? `${unit && ","} by ${lower(along.label)}${along.format.unit && `, in ${along.format.unit}`}` : ""}. ${this.period}${this.explain()}`;
  }

  /** What the tooltip says. It reads like the table, so the two always agree. */
  private describe(spot: Spot): Words {
    if (this.chart.own) return this.chart.own.read(this.shown, spot);
    const { d, k } = spot;
    const { answer, label } = this.shown, { items, dates, projected } = answer, width = items.length, isAll = k === undefined;
    const when = this.kind.eachDate ? `${readDate(dates[d]!)}${d >= projected ? " (projected)" : ""}` : "", name = isAll ? "" : nameItem(items[k]!), at = d * width + (k ?? 0);
    const lines = (isAll ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: isAll && nameItem(items[i]!) || label, value: this.readCell(d * width + i), note: this.noteAt(d * width + i) }));
    if (this.labels) return { title: when, lines: lines.map(line => ({ ...line, name: this.labels![line.k]! })), more: [] };
    if (spot.mark) return this.describeMark(spot.mark, at, name);
    const more = !isAll && isOthers(items[k]!) ? [] : this.columns(isAll && width > 1).map((c): [string, string] => [c.label, String(this.readColumn(c, at, false))]).filter(([, value]) => value);
    return { title: name || when || label, ...(name && when && { about: when }), lines, more };
  }
  /** A target or a comparison, how this number sits beside it, and the number itself. */
  private describeMark(mark: MarkName, at: number, name: string): Words {
    const { extras, label } = this.shown, other = othersIn(extras).find(o => o.from === mark), columns = this.columns(false), column = columns.find(c => c.from === mark)!;
    const beside = columns.filter(c => !other ? c.label === "Target" : c.label === (mark === "before" ? "Change" : "Difference") || other.isBefore && c.label === "Change (%)");
    return { title: name || label, lines: [{ k: 0, name: other ? nameBefore(other.isBefore ? extras.before! : other, extras.before) : column.label, value: String(this.readColumn(column, at, false)) }],
      more: [[label, this.readCell(at)], ...beside.map((c): [string, string] => [c.label, String(this.readColumn(c, at, false))]).filter(([, value]) => value)] };
  }
  private noteAt(at: number) {
    const { answer } = this.shown, { items, dates, status } = answer, width = items.length;
    return status[at] === STATUS.hidden ? "" : this.around.notes?.at(keyOf(items[at % width]!), dates[Math.floor(at / width)]!) ?? "";
  }
  private readCell(at: number) { const { answer, format, formats } = this.shown; return readValue(answer, at, formats?.[at % formats.length] ?? format) + (answer.status[at] === STATUS.partial ? " (some missing)" : ""); }
  /** What goes beside each number. With many lines, there's no room for whether each one meets the target. */
  private columns(isShared: boolean) {
    const { answer: { values, items, projected }, extras, format, isRate } = this.shown;
    return extraColumns(at => values[at]!, extras, format, at => at >= projected * items.length, isRate).filter(c => !isShared || c.label !== "Target");
  }
  private readColumn({ cell, from, write = this.shown.format.short }: Column, at: number, isFile: boolean): Cell {
    const { answer, extras } = this.shown, value = cell(at);
    return typeof value === "string" ? value : Number.isNaN(value) && isHidden(answer, at) ? "Hidden" : isFile ? full(value) : write(value) + (from && extras.isPartial(from, at) ? " (some missing)" : "");
  }

  /** What a line is compared with, and where projections end. Marks on bars have a key. */
  private explain() {
    const { answer: { projected, dates }, extras: { before } } = this.shown;
    if (!this.kind.eachDate) return "";
    return before ? `. Compared with ${readRange(before.from, before.to)}` : projected < dates.length ? `. Projected to ${readDate(dates.at(-1)!)}` : "";
  }
  private sayExtras() {
    const { answer, extras, format, isRate } = this.shown, { items, values, projected, dates } = answer, last = projected - 1, { eachDate: isTrend, isOne, saysDistance } = this.kind;
    return [
      ...(!isTrend && !isOne || items.length > 1 ? [sayCount(answer, extras, isTrend ? "line" : "bar", format)]
        : [(!extras.before || extras.compare !== extras.before) && sayNow(values[last]!, last, extras, format, isTrend ? ` in ${readDate(dates[last]!)}` : "", saysDistance), sayChange(values[last]!, last, isTrend && extras.before ? { ...extras, before: { ...extras.before, from: extras.before.to } } : extras, format, isRate), last > 0 && sayDates(answer, extras)]),
      sayAhead(answer, extras, format),
    ];
  }
  private sayCaveats() {
    const { answer: { dates, also }, extras } = this.shown;
    return [
      extras.isTooEarly && "The data has no prior period to compare with. Choose later or fewer dates.",
      extras.before && this.isUnfinished && `${readDate(dates.at(-1)!)} isn't complete, but it's compared with a full month.`,
      extras.isCrossed && "Where a minimum is above its maximum, there's no target to meet.",
      extras.isPaused && "The target is for the unfiltered total, so it's hidden.",
      extras.gaps.length > 0 && `Some numbers behind the ${extras.gaps.join(" and the ")} are missing.`,
      also.some(a => a.status.includes(STATUS.mixed)) && "Ranges can't be added up, so they're hidden where several rows are combined.",
    ];
  }

  /** `moving` is true when motion is on. What doesn't move, such as a table, has no moving picture. */
  offer(offers: Offers) {
    this.allowed = offers;
    this.tools.offer({ ...offers, moving: offers.moving && this.kind.moves && this.tableBox.hidden === true });
  }

  private get kind(): Kind { return KINDS[this.spec.kind]; }
  /** The one number this view shows, in words. Empty when it shows more. */
  get spoken() { return this.kind.isOne ? `${this.meaning.label}: ${readValue(this.shown.answer, 0, this.meaning.format, true)}` : ""; }

  private labelOf(name: string) { return specOf(this.source, name).label; }
  private get period() { const said = readPeriod(this.shown.answer, c => this.labelOf(c)); return this.isMoment(this.shown.answer) ? `As of ${said}` : said; }
  /** True for a number at one moment, such as how many people there are, however many dates are chosen. */
  private isMoment({ covers }: Answer) { return covers.every(({ from, to }) => from === to) && (this.spec.values ?? covers.map(c => c.column)).every(name => partsOf(this.source, name)!.every(p => (this.source.columns[p] as NumberSpec).overTime === "last")); }

  /** True when the last month showing adds up only the days so far. */
  private get isUnfinished() {
    const { asOf, columns } = this.source, last = this.shown.answer.covers.filter(({ column }) => (columns[column] as NumberSpec | undefined)?.overTime === "sum").map(c => c.to).at(-1);
    return last?.length === 7 && asOf.startsWith(last) && new Date(Date.parse(asOf) + 864e5).toISOString().startsWith(last);
  }

  private get hasBreaks() { return this.kind.eachDate && someEmpty(this.shown.answer); }

  /** Where the number comes from, for the Info panel. */
  private info(): [string, string][] {
    const { answer, label, kept, splits } = this.shown, { spec, source } = this;
    const parts = partsOf(source, spec.value)!, counted = [...parts, ...(spec.along ? partsOf(source, spec.along)! : []), ...(spec.count ? [spec.count] : [])], isLast = counted.some(p => (source.columns[p] as NumberSpec).overTime === "last");
    const others = answer.items.find(isOthers), shown = answer.items.length - (others ? 1 : 0);
    const making = (parts: string[], label: string) => parts.length > 1 ? `${this.labelOf(parts[0]!)} divided by ${this.labelOf(parts[1]!)}. Each is added up first.` : `${label}, added up from the rows that match.`;
    const made = spec.values?.map(v => { const parts = partsOf(source, v)!; return parts.length > 1 ? `${this.labelOf(v)} is ${lower(making(parts, ""))}` : making(parts, this.labelOf(v)); }).join(" ") ?? making(parts, label);
    const when = KINDS[spec.kind].eachDate ? " There's one for each date." : isLast ? " Things counted at a moment use only the latest date." : " Every date showing is included.";
    const points = this.points.textContent!.trim();
    return [
      ...(points ? [["In short", points] as [string, string]] : []),
      ...(this.chart.own ? [["How to read it", this.chart.own.about(this.shown)] as [string, string]] : []),
      ["Source", readSource(source)],
      ["How it's made", (this.chart.own?.made(this.shown) ?? made) + when],
      ...(this.shorts?.some((s, k) => s !== this.meaning.formats![k]) ? [["Rounding", "The chart shortens its numbers so they fit. The table has them in full."] as [string, string]] : !this.shorts && this.short !== this.meaning.format ? [["Rounding", `The chart ${this.short.unit === this.meaning.format.unit ? "leaves out some decimals" : `counts in ${this.short.unit}`}, so its numbers fit. The table has them in full.`] as [string, string]] : []),
      ["Dates", `${this.period}.`],
      ...(spec.projection ? [["Projections", `Dates after ${readDate(this.around.lastReal)} are projected. They come with the data, from "${this.labelOf(spec.projection.value)}". Scrutable doesn't work them out.`] as [string, string]] : []),
      ...(this.shown.extras.before ? [["Compared with", `The same dates ${answer.earlier!.years === 1 ? "a year" : `${answer.earlier!.years} years`} earlier: ${readRange(answer.earlier!.from, answer.earlier!.to)}.`] as [string, string]] : []),
      ["Filters in use", (this.filters.join("; ") || "None") + (!splits.some(s => s.kept.size) ? "." : answer.flow ? ". This chart shows everything the filters on its own columns leave out, too, so you can compare your choices with the rest." : `. This chart ignores its own ${splits[0]!.label} filter, so you can compare your choices with the rest.`)],
      ...(others ? [["Not shown", `${kept.size ? `Your choices and the next largest are shown, ${shown} in all` : `The ${shown} largest are shown`}. The other ${others.others} are added up as "Others".`] as [string, string]] : []),
      ...(source.hide ? [["Small counts", `${sayHidden(source)} When only one is small, the next smallest is hidden too. This is for presentation, and it doesn't protect the data.`] as [string, string]] : []),
      ["Missing numbers", [someMissing(answer) && "Some are missing. They're left out, and never counted as zero.", this.hasBreaks && "Some dates have no rows in the data, so the line breaks there."].filter(Boolean).join(" ") || "None."],
    ];
  }

  /** What every file and copy carries with it. */
  private notes(isExact = true): [string, string][] {
    return [["Title", this.spec.title], ["Shows", this.shows(isExact)], ["Filters", this.filters.join("; ") || "None"],
      ...(this.summary.textContent ? [["Summary", this.summary.textContent] as [string, string]] : []),
      ...(this.momentPlace === undefined ? [] : [["Date marked", readDate(this.moment!)] as [string, string]]),
      ["Source", readSource(this.source)]];
  }

  private picture() {
    this.tip?.close(); // Its mark is drawn on the chart.
    settle(this.element.getRootNode() as ShadowRoot);
    const notes = this.notes(!this.tableBox.hidden), text = (name: string) => `${name}: ${notes.find(([n]) => n === name)![1]}`;
    const foot = html("p", { class: "soft" }, `${this.momentPlace === undefined ? "" : `${text("Date marked")}. `}${text("Filters")}. ${text("Source")}`);
    const showing = this.tableBox.hidden ? [this.chart.element, ...this.chart.key ? [this.chart.key] : []] : [...(this.firstTable.isConnected ? [this.firstTable] : []), this.table], rows = this.rowCount;
    if (!this.tableBox.hidden && this.showing < rows) foot.prepend(`First ${this.showing} of ${rows} rows. `);
    this.element.append(foot); // Laid out with the chart for an instant, and never seen.
    try {
      return copyPicture([this.heading, this.about, ...showing, this.summary, foot], getComputedStyle(this.element).backgroundColor, this.spec.title, notes.slice(1).map(([name]) => text(name)).join(" "));
    } finally { foot.remove(); }
  }

  /** For the page and copies, the same numbers as the chart, written the same way. */
  private rows(most?: number) { return this.layOut(false, most) as string[][]; }
  private first(isFile = false) { return this.chart.own?.first?.(this.shown, isFile); }
  private get rowCount() { const { dates, items } = this.shown.answer; return this.chart.own?.many(this.shown) ?? (this.kind.eachDate ? dates.length : items.length); }

  /** The first row holds the column names, and `most` stops it early. A file gets numbers in full, and dates as they are in the data. */
  private layOut(isFile: boolean, most?: number): Cell[][] {
    if (this.chart.own) return this.chart.own.rows(this.shown, isFile, most);
    const { answer, label } = this.shown, { dates, items, projected, values, status } = answer, { by } = this.spec, width = items.length, { eachDate } = this.kind;
    const day = isFile ? (date: string) => date : readDate;
    const cell = (at: number) => isFile && status[at] !== STATUS.hidden ? full(values[at]!) : this.readCell(at), extra = (c: Column, at: number) => this.readColumn(c, at, isFile);
    const more = this.columns(eachDate && width > 1);
    if (isFile && projected < dates.length) more.push({ label: "Projected", cell: at => at >= projected * width ? "Yes" : "No" });
    // Each line that has words gets a column for them.
    const { notes } = this.around;
    if (notes) items.forEach((item, k) => {
      if (eachDate ? dates.some((_, d) => this.noteAt(d * width + k)) : !k) more.push({ label: eachDate && width > 1 ? `${nameItem(item)}: ${notes.label}` : notes.label, cell: at => this.noteAt(at + (eachDate ? k : 0)) });
    });
    if (eachDate) return [["Date", ...items.map(i => nameItem(i) || label), ...more.map(c => c.label)],
      ...dates.slice(0, most).map((date, d) => [day(date) + (d >= projected && !isFile ? " (projected)" : ""), ...items.map((_, k) => cell(d * width + k)), ...more.map(c => extra(c, d * width))])];
    // A number can include many dates, so its row says all of them.
    return [[by ? this.labelOf(by) : "Dates", label, ...more.map(c => c.label)],
      ...items.slice(0, most).map((item, k) => [nameItem(item) || readPeriod(answer, c => this.labelOf(c), day), cell(k), ...more.map(c => isOthers(item) ? "" : extra(c, k))])];
  }

  private showTable(on: boolean) {
    this.tableBox.hidden = !on;
    if (this.allowed) this.offer(this.allowed);
    this.about.textContent = this.shows();
    this.chart.element.toggleAttribute("hidden", on);
    // A hidden chart has no width, so it's drawn again when it comes back.
    if (on) { this.tableIsOld = true; this.fillTable(); } else { this.more.hidden = true; this.redraw(); }
  }

  /** The table is only built when it's showing, because it can be long. */
  fillTable() {
    if (!this.tableIsOld) return;
    this.tableIsOld = false;
    const first = this.first();
    if (first) this.firstTable.replaceChildren(...tableParts(`${first.name}: ${this.spec.title}`, first.rows as string[][]));
    const all = this.rowCount, rows = this.rows(this.showing);
    this.more.hidden = this.tableBox.hidden || all <= FIRST;
    this.more.textContent = rows.length <= all ? `Show more rows (${rows.length - 1} of ${all})` : "Show fewer rows";
    const caption = `${this.spec.title}. ${this.shows(true)}${rows.length <= all ? ` First ${rows.length - 1} of ${all} rows.` : ""}`, old = [...this.table.rows];
    if (old.length !== rows.length || old.some((row, i) => row.cells.length !== rows[i]!.length)) { this.table.replaceChildren(...tableParts(caption, rows)); return; }
    // The same shape, so only the words that changed are written.
    this.table.caption!.textContent = caption;
    old.forEach((row, i) => [...row.cells].forEach((cell, k) => { if (cell.textContent !== rows[i]![k]) cell.textContent = rows[i]![k]!; }));
  }
  /** An open tooltip listens to the whole page, so it closes before the chart goes away. */
  leave() { this.tip?.close(); }
  resize() { if (this.chart.fitsWidth) this.redraw(); else this.tip?.update(); }
  get title() { return this.spec.title; }
  setFull(on: boolean) { this.tools.setFull(on); }
  private setTall(tall: number) { this.tall = tall; this.element.style.setProperty("--tall", String(tall)); }
  /** Draws it as tall as it can be while `hasRoom` says yes, or at its usual height without it. */
  fit(hasRoom?: () => boolean) {
    const usual = HEIGHTS[this.spec.height ?? "medium"], draw = (tall: number) => { this.setTall(tall); this.redraw(); };
    draw(usual);
    // A table is as long as it is, and a chart that's too tall already can't grow.
    if (!hasRoom || !this.tableBox.hidden || !hasRoom()) return;
    let low = usual, high = TALLEST;
    while (high - low > 0.05) { const tall = (low + high) / 2; draw(tall); if (hasRoom()) low = tall; else high = tall; }
    if (this.tall !== low) draw(low);
  }
  /** For a change that text sizes depend on, such as the font. */
  redraw() { this.shorten(); this.draw(); this.tip?.update(); }
}
