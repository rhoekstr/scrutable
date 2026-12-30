// What every chart has: a name, a summary, and the same numbers as a table.
import type { Result } from "../check/check508.ts";
import { isOthers, partsOf, STATUS, type Answer, type Question, type Item } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { format, readDate, type Format } from "../data/format.ts";
import { groupsIn } from "../data/filter.ts";
import { isUsable, type NumberSpec, type Table, type TableSpec } from "../data/table.ts";
import { bars } from "./bars.ts";
import { button, html, newId, tableParts } from "./dom.ts";
import { copyMarkdown, copyPng, copyTable, download, toCsv, type Cell } from "./export.ts";
import { askFor, extraColumns, readExtras, sayAhead, sayChange, sayCount, sayDates, sayNow, type Column, type Extras, type ExtraSpec } from "./extras.ts";
import type { Notes } from "../data/notes.ts";
import { gauge } from "./gauge.ts";
import type { Ink } from "./inks.ts";
import { KINDS, kindsThat, refuse, SETTINGS, type Kind } from "./kinds.ts";
import { level } from "./level.ts";
import { settle, type Moves } from "./motion.ts";
import { number } from "./number.ts";
import { overlap } from "./overlap.ts";
import { copyPicture, toMovingGif, toPng, toSvg } from "./picture.ts";
import { Tip, type Pointed, type Spot, type Words } from "./tip.ts";
import { Tools, type Offers } from "./tools.ts";
import { trend } from "./trend.ts";
import { isHidden, keyOf, lower, nameItem, readPeriod, readRange, readSource, readValue, sayHidden, someEmpty, someHidden, someMissing, whyEmpty } from "./words.ts";

/** `value` is a number column or a rate, and `by` is the category or groups column to split it by. */
export type ViewSpec = { title: string; value: string } & (
  | { kind: "trend"; by?: string } & ExtraSpec & WordSpec
  | { kind: "bars"; by: string; /** Bars that stand up. They lie down when there isn't room for their names. */ upright?: boolean } & Omit<ExtraSpec, "projection"> & WordSpec
  /** `by` is a groups column with two or three groups. */
  | { kind: "overlap"; by: string } & WordSpec
  | ({ by?: undefined } & Omit<ExtraSpec, "projection"> & (
    | { kind: "number" }
    /** Half a ring that fills up to the number. */
    | { kind: "gauge" } & Pick<OneSpec, "scale">
    /** A builder's level. Its bubble shows how far the number is from its target, or from what it's compared with. */
    | { kind: "level" } & Pick<OneSpec, "reach">)));
type OneSpec = {
  /** Where a gauge starts and ends. It starts at 0 and ends at a round number without this, or at 100% for a percent. It starts below 0 when a number is. It gets longer when a number wouldn't fit. */
  scale?: Scale;
  /** How far each end of a level is from its target. A tenth of the target without this, or a quarter of a target range if that's more. It gets longer when a number wouldn't fit. */
  reach?: number;
};
export type Scale = { from?: number; to?: number };
type WordSpec = {
  /** What opens when someone points at the chart. `one` is about one thing, and `all` has every line's number on that date. Without this, it's `one`. */
  tooltip?: "one" | "all" | "none";
  /** A text or category column with words to show beside each number. */
  description?: string;
};

/** A view with every setting any kind can have, to check or read one without knowing its kind. */
export type AnyView = { kind: ViewSpec["kind"]; title: string; value: string; by?: string; upright?: boolean } & ExtraSpec & WordSpec & OneSpec;

export type Shown = {
  answer: Answer;
  label: string;
  format: Format;
  /** A rate's change is a difference, and not a percent. */
  isRate: boolean;
  /** The names in this chart that its own filter keeps. Empty when that filter is off. */
  kept: ReadonlySet<string>;
  /** Targets and the like. */
  extras: Extras;
  /** How a name looks, the same in every chart. */
  ink(item: Item): Ink;
  /** Called when someone clicks a name. Missing when there's nothing to filter by. */
  pick?: (name: string) => void;
};
/** A kind of chart: builds its page parts once, then updates them. */
export type Chart = {
  element: Element;
  /** `moves` collects what should move. Without it, everything is simply where it belongs. */
  draw(shown: Shown, moves?: Moves): void;
  /** Missing when the chart speaks for itself, as a single number does. */
  summary?(shown: Shown): string;
  /** True when it has to be drawn again at a new width. */
  fitsWidth?: true;
  /** How people point at its parts. */
  pointed?: Pointed;
};

const MAKE: Record<ViewSpec["kind"], (spec: AnyView & { groups: string[] }) => Chart> = { trend, bars, overlap, number, gauge, level };

/** Checks a view, and says what it needs to know. */
export function questionFor(view: AnyView, { spec, coded }: Table): Question {
  if (!Object.hasOwn(KINDS, view?.kind)) fail(`"${view?.kind}" isn't a kind of chart. Use ${kindsThat(() => true)}.`);
  const { eachDate, most, by, takes }: Kind = KINDS[view.kind];
  if (typeof view.title !== "string" || !view.title.trim()) fail(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  if (by === "never" && view.by) fail(`"${view.title}" is ${KINDS[view.kind].name}, so it can't be split by "${view.by}". Use bars instead.`);
  for (const setting of SETTINGS) if ((view[setting] ?? false) !== false && !takes.includes(setting)) fail(`"${view.title}" ${refuse(view.kind, setting)}`);
  // One that's there but off, such as upright: false, does no harm on any kind.
  onlyThese(view, ["kind", "title", "value", "by", ...SETTINGS.filter(setting => takes.includes(setting) || setting in view)], `"${view.title}"`);
  checkSettings(view);
  if (by === "always" && !view.by) fail(`"${view.title}" needs by: "...", the category to compare.`);
  if (view.kind === "overlap") {
    const column = coded[view.by ?? ""], groups = column ? groupsIn(column).length : 0;
    if (!groups) fail(`"${view.title}" needs by: "...", a groups column.`);
    if (groups < 2 || groups > 3) fail(`"${view.title}" can show how 2 or 3 groups overlap, and "${view.by}" has ${groups}. Use bars instead.`);
    if (partsOf(spec, view.value)?.length === 2) fail(`"${view.title}" can't show "${view.value}", because a rate can't be split into pieces that add up. Use bars instead.`);
  }
  // Names that aren't there are refused later, with the ones to choose from.
  const inUse = (name: string) => partsOf(spec, name)?.map(part => spec.columns[part] as NumberSpec), main = inUse(view.value);
  for (const name of [view.target?.min, view.target?.max, view.compare, view.projection?.value]) {
    const other = typeof name === "string" && inUse(name);
    if (!main || !other) continue;
    if (main.length !== other.length) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one is a rate and the other is an amount.`);
    if (!eachDate && main.some((part, i) => part.overTime !== other[i]!.overTime)) fail(`"${view.title}" can't use "${name}" with "${view.value}", because one uses only the latest date and the other adds up every date. Give them the same overTime, or use a trend.`);
  }
  return { value: view.value, by: view.by, eachDate, most: view.by ? most : undefined, ...askFor(view) };
}

function checkSettings({ kind, title, upright, tooltip, scale, reach, target, compare, earlier }: AnyView) {
  if (upright !== undefined && typeof upright !== "boolean") fail(`"${title}" has upright: "${upright}". Use true or false.`);
  if (tooltip !== undefined && !["one", "all", "none"].includes(tooltip)) fail(`"${title}" has the tooltip "${tooltip}". Use one, all or none.`);
  if (scale !== undefined) {
    onlyThese(scale, ["from", "to"], `The scale of "${title}"`);
    for (const end of [scale.from, scale.to]) if (end !== undefined && !isUsable(end)) fail(`The scale of "${title}" has "${end}". Use numbers.`);
    if ((scale.from ?? 0) >= (scale.to ?? Infinity)) fail(`The scale of "${title}" has to end above where it starts, which is ${scale.from ?? 0}.`);
  }
  if (reach !== undefined && !(isUsable(reach) && reach > 0)) fail(`"${title}" has the reach "${reach}". Use a number above zero.`);
  if (kind === "level" && !target && compare === undefined && !earlier) fail(`"${title}" is a level, so it needs something to be level with. Add a target, compare or earlier.`);
}

/** How many rows of a table show at first, and how many more each press adds. */
const FIRST = 10, MORE = 50;

/** A number for a file, without the noise from adding up decimals. */
const full = (value: number) => Number.isNaN(value) ? "" : Number(value.toPrecision(15));

/** A column or a rate, by its name. */
const specOf = ({ columns, rates = {} }: TableSpec, name: string) => Object.hasOwn(rates, name) ? rates[name]! : columns[name]!;

/** What a chart gets from the dashboard it's in. */
export type Around = {
  /** The words that go with its numbers. */
  notes?: Notes;
  /** Every group in the column it's split by. */
  groups: string[];
  ink(item: Item): Ink;
  level: number;
  /** The last date with real numbers. Projections come after it. */
  lastReal: string;
  /** Called when someone clicks a name. */
  pick?: (name: string) => void;
  check(view: View): Result[];
  say(text: string): void;
  /** Called when the chart and its table trade places. */
  changed(): void;
};

export class View {
  readonly element: HTMLElement;
  readonly spec: AnyView;
  private chart: Chart;
  private about = html("p", { class: "soft" });
  private summary = html("p", { "data-summary": true });
  private table = html("table");
  /** Takes the place of the chart when people ask for it. */
  private tableBox: HTMLElement;
  private tableIsOld = true;
  private showing = FIRST;
  private more: HTMLButtonElement;
  private shown!: Shown;
  private source: TableSpec;
  private around: Around;
  private meaning: { label: string; format: Format; isRate: boolean };
  private tools: Tools;
  private tip?: Tip;
  private allowed?: Offers;
  private title: HTMLElement;
  /** The filters that are on, in words. */
  private filters: string[] = [];

  constructor(spec: AnyView, table: TableSpec, around: Around) {
    this.spec = spec; this.source = table; this.around = around;
    const { level, groups, check, say, changed } = around, { label, format: code } = specOf(table, spec.value) as NumberSpec;
    this.meaning = { label, format: format(code), isRate: Object.hasOwn(table.rates ?? {}, spec.value) };
    this.chart = MAKE[spec.kind]({ ...spec, groups });
    const { element: drawn, pointed } = this.chart;
    if (pointed && spec.tooltip !== "none") this.tip = new Tip(drawn, pointed, spec.tooltip === "all", spot => this.describe(spot));
    else pointed?.slider?.remove();

    const id = newId();
    this.tableBox = html("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": `Table: ${spec.title}`, hidden: true }, this.table);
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
    this.title = html(`h${level}` as "h3", { class: "name", id }, spec.title);
    const save = (file: Blob, ending: string, extra = "") => { download(file, spec.title + extra, table.asOf, ending); return `The ${ending.toUpperCase()} file is ready`; };
    this.tools = new Tools({
      title: spec.title, say, info: () => this.info(), check: () => { this.fillTable(); return check(this); }, showTable: on => { this.showTable(on); changed(); },
      actions: [
        ["Copy picture", async () => { await copyPng(toPng(this.picture())); return "Picture copied"; }],
        ["Copy table", async () => { await copyTable(this.rows(), this.notes()); return "Table copied"; }],
        ["Copy as Markdown", async () => { await copyMarkdown(this.rows(), this.notes()); return "Markdown copied"; }],
        ["Download picture (PNG)", async () => save(await toPng(this.picture()), "png"), "download"],
        ["Download picture (SVG)", () => save(toSvg(this.picture()), "svg"), "download"],
        ["Download moving picture (GIF)", async () => save(await toMovingGif(this.picture()), "gif"), "moving"],
        ["Download moving picture (SVG)", () => save(toSvg(this.picture(), true), "svg", " moving"), "moving"],
        ["Download numbers (CSV)", () => save(toCsv(this.layOut(true), this.notes()), "csv"), "download"],
      ],
    });
    this.table.classList.toggle("dated", KINDS[spec.kind].eachDate);
    this.element = html("section", { class: "view", "data-view": spec.kind, "aria-labelledby": id },
      html("div", { class: "head" }, this.title, this.tools.bar), this.tools.panels, this.about, drawn, this.tableBox, this.more, this.summary, this.tip?.element);
    this.more.hidden = true;
  }

  /** `filters` lists what's on, in words. `narrowed` says whether other columns or the dates are filtered. */
  show(answer: Answer, kept: ReadonlySet<string>, filters: string[], narrowed: { names: boolean; dates: boolean }, moves?: Moves) {
    const { label, format, isRate } = this.meaning, { spec, source } = this, column = source.columns[spec.value], { eachDate } = this.kind;
    // A target of 100,000 people is wrong for one department. A rate's target is right for everyone.
    const isPaused = column?.type === "number" && (narrowed.names || narrowed.dates && !eachDate && column.overTime === "sum");
    const extras = readExtras(spec, answer, name => this.labelOf(name), isPaused);
    this.shown = { answer, label, format, isRate, kept, pick: this.around.pick, extras, ink: this.around.ink };
    this.filters = filters;
    this.about.textContent = `${label}${format.unit && `, in ${format.unit}`}. ${this.period}${this.explain()}`;
    this.chart.draw(this.shown, this.tableBox.hidden ? moves : undefined);
    const empty = whyEmpty(answer, filters.length > 0);
    this.summary.dataset.summary = empty && "empty";
    this.summary.textContent = empty ? [empty, someHidden(answer) && sayHidden(source)].filter(Boolean).join(" ") : [this.chart.summary?.(this.shown), ...this.sayExtras(), someMissing(answer) && "Some of the numbers behind this are missing.", this.hasBreaks && "Some dates have no data.", someHidden(answer) && sayHidden(source)].filter(Boolean).join(" ");
    this.summary.hidden = !this.summary.textContent;
    this.tableIsOld = true;
    if (!this.tableBox.hidden) this.fillTable();
    this.tools.update();
    this.tip?.update();
  }

  /** What the tooltip says. It reads like the table, so the two always agree. */
  private describe({ d, k }: Spot): Words {
    const { answer, label } = this.shown, { items, dates, projected } = answer, width = items.length, isAll = k === undefined;
    const when = this.kind.eachDate ? `${readDate(dates[d]!)}${d >= projected ? " (projected)" : ""}` : "", name = isAll ? "" : nameItem(items[k]!), at = d * width + (k ?? 0);
    const lines = (isAll ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: isAll && nameItem(items[i]!) || label, value: this.readCell(d * width + i), note: this.noteAt(d * width + i) }));
    const more = !isAll && isOthers(items[k]!) ? [] : this.columns(isAll && width > 1).map((c): [string, string] => [c.label, String(this.readColumn(c, at, false))]).filter(([, value]) => value);
    return { title: name || when || label, ...(name && when && { about: when }), lines, more };
  }
  private noteAt(at: number) {
    const { answer } = this.shown, { items, dates, status } = answer, width = items.length;
    return status[at] === STATUS.hidden ? "" : this.around.notes?.at(keyOf(items[at % width]!), dates[Math.floor(at / width)]!) ?? "";
  }
  private readCell(at: number) { const { answer, format } = this.shown; return readValue(answer, at, format) + (answer.status[at] === STATUS.partial ? " (some missing)" : ""); }
  /** What goes beside each number. With many lines, there's no room for whether each one meets the target. */
  private columns(isShared: boolean) {
    const { answer: { values, items, projected }, extras, format, isRate } = this.shown;
    return extraColumns(at => values[at]!, extras, format, at => at >= projected * items.length, isRate).filter(c => !isShared || c.label !== "Target");
  }
  private readColumn({ cell, from, write = this.shown.format.short }: Column, at: number, isFile: boolean): Cell {
    const { answer, extras } = this.shown, value = cell(at);
    return typeof value === "string" ? value : Number.isNaN(value) && isHidden(answer, at) ? "Hidden" : isFile ? full(value) : write(value) + (from && extras.isPartial(from, at) ? " (some missing)" : "");
  }

  /** What the marks on the bars are, and where projections end. */
  private explain() {
    const { answer: { projected, dates }, extras: { min, max, compare, before } } = this.shown, isBars = this.spec.kind === "bars";
    if (isBars && (min || max)) return `. The ${min && max ? "marks on each bar are its minimum and maximum" : `mark on each bar is its ${min ? "minimum" : "maximum"}`}.`;
    const against = before && !this.kind.isOne ? `. Compared with ${readRange(before.from, before.to)}` : "";
    if (isBars && compare) return `${against}. The mark on each bar is ${before ? lower(compare.label) : compare.label}.`;
    return against || (projected < dates.length ? `. Projected to ${readDate(dates.at(-1)!)}` : "");
  }
  private sayExtras() {
    const { answer, extras, format, isRate } = this.shown, { items, values, projected, dates, also } = answer, last = projected - 1, { eachDate: isTrend, isOne, saysDistance } = this.kind;
    return [
      ...(!isTrend && !isOne || items.length > 1 ? [sayCount(answer, extras, isTrend ? "line" : "bar", format)]
        : [(!extras.before || extras.min || extras.max) && sayNow(values[last]!, last, extras, format, isTrend ? ` in ${readDate(dates[last]!)}` : "", saysDistance), sayChange(values[last]!, last, isTrend && extras.before ? { ...extras, before: { ...extras.before, from: extras.before.to } } : extras, format, isRate), last > 0 && sayDates(answer, extras)]),
      extras.isTooEarly && "The data doesn't go back far enough to compare with an earlier period. Choose later or fewer dates.",
      extras.before && this.isUnfinished && `${readDate(dates.at(-1)!)} isn't over in this data, so it's compared with a full month.`,
      sayAhead(answer, extras, format),
      extras.isCrossed && "Where a minimum is above its maximum, there's no target to meet.",
      extras.isPaused && "The target is for the total without these filters, so it's hidden.",
      extras.hasGaps && `Some of the numbers behind the ${extras.compare ? `comparison with ${lower(extras.compare.label)}` : "target"} are missing.`,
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
  private get period() { return readPeriod(this.shown.answer, c => this.labelOf(c)); }

  /** True when the last month showing adds up only the days so far. */
  private get isUnfinished() {
    const { asOf, columns } = this.source, last = this.shown.answer.covers.filter(({ column }) => (columns[column] as NumberSpec).overTime === "sum").map(c => c.to).at(-1);
    return last?.length === 7 && asOf.startsWith(last) && new Date(Date.parse(asOf) + 864e5).toISOString().startsWith(last);
  }

  private get hasBreaks() { return this.kind.eachDate && someEmpty(this.shown.answer); }

  /** Where the number comes from, for the Info panel. */
  private info(): [string, string][] {
    const { answer, label, kept } = this.shown, { spec, source } = this, by = spec.by && this.labelOf(spec.by);
    const parts = partsOf(source, spec.value)!, isLast = parts.some(p => (source.columns[p] as NumberSpec).overTime === "last");
    const others = answer.items.find(isOthers), shown = answer.items.length - (others ? 1 : 0);
    const made = parts.length > 1 ? `${this.labelOf(parts[0]!)} divided by ${this.labelOf(parts[1]!)}. Each is added up first.` : `${label}, added up from the rows that match.`;
    const when = KINDS[spec.kind].eachDate ? " There's one for each date." : isLast ? " Things counted at a moment use only the latest date." : " Every date showing is included.";
    return [
      ["Source", readSource(source)],
      ["How it's made", made + when],
      ["Dates", `${this.period}.`],
      ...(spec.projection ? [["Projections", `Dates after ${readDate(this.around.lastReal)} are projected. They come with the data, from "${this.labelOf(spec.projection.value)}". Scrutable doesn't work them out.`] as [string, string]] : []),
      ...(this.shown.extras.before ? [["Compared with", `The same dates ${answer.earlier!.years === 1 ? "a year" : `${answer.earlier!.years} years`} earlier: ${readRange(answer.earlier!.from, answer.earlier!.to)}.`] as [string, string]] : []),
      ["Filters in use", (this.filters.join("; ") || "None") + (kept.size ? `. This chart ignores its own ${by} filter, so you can compare your choices with the rest.` : ".")],
      ...(others ? [["Not shown", `${kept.size ? `Your choices and the next largest are shown, ${shown} in all` : `The ${shown} largest are shown`}. The other ${others.others} are added up as "All others".`] as [string, string]] : []),
      ...(source.hide ? [["Small counts", `${sayHidden(source)} When only one is small, the next smallest is hidden too, so nobody can work it out from the total.`] as [string, string]] : []),
      ["Missing numbers", [someMissing(answer) && "Some are missing. They're left out, and never counted as zero.", this.hasBreaks && "Some dates have no rows in the data, so the line breaks there."].filter(Boolean).join(" ") || "None."],
    ];
  }

  /** What every file and copy carries with it. */
  private notes(): [string, string][] {
    return [["Title", this.spec.title], ["Shows", this.about.textContent!], ["Filters", this.filters.join("; ") || "None"],
      ...(this.summary.textContent ? [["Summary", this.summary.textContent] as [string, string]] : []),
      ["Source", readSource(this.source)]];
  }

  private picture() {
    this.tip?.close(); // Its mark is drawn on the chart.
    settle(this.element.getRootNode() as ShadowRoot);
    const notes = this.notes(), text = (name: string) => `${name}: ${notes.find(([n]) => n === name)![1]}`;
    const foot = html("p", { class: "soft" }, `${text("Filters")}. ${text("Source")}`);
    const showing = this.tableBox.hidden ? [this.chart.element] : [this.table], rows = this.rowCount;
    if (!this.tableBox.hidden && this.showing < rows) foot.prepend(`First ${this.showing} of ${rows} rows. `);
    this.element.append(foot); // Laid out with the chart for an instant, and never seen.
    try {
      return copyPicture([this.title, this.about, ...showing, this.summary, foot], getComputedStyle(this.element).backgroundColor, this.spec.title, notes.slice(1).map(([name]) => text(name)).join(" "));
    } finally { foot.remove(); }
  }

  /** For the page and copies, the same numbers as the chart, written the same way. */
  private rows(most?: number) { return this.layOut(false, most) as string[][]; }
  private get rowCount() { const { dates, items } = this.shown.answer; return this.kind.eachDate ? dates.length : items.length; }

  /** The first row holds the column names, and `most` stops it early. A file gets numbers in full, and dates as they are in the data. */
  private layOut(isFile: boolean, most?: number): Cell[][] {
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
    this.chart.element.toggleAttribute("hidden", on);
    // A hidden chart has no width, so it's drawn again when it comes back.
    if (on) { this.tableIsOld = true; this.fillTable(); } else { this.more.hidden = true; this.redraw(); }
  }

  /** The table is only built when it's showing, because it can be long. */
  fillTable() {
    if (!this.tableIsOld) return;
    this.tableIsOld = false;
    const all = this.rowCount, rows = this.rows(this.showing);
    this.more.hidden = this.tableBox.hidden || all <= FIRST;
    this.more.textContent = rows.length <= all ? `Show more rows (${rows.length - 1} of ${all})` : "Show fewer rows";
    const caption = `${this.spec.title}. ${this.about.textContent}${rows.length <= all ? ` First ${rows.length - 1} of ${all} rows.` : ""}`, old = [...this.table.rows];
    if (old.length !== rows.length || old.some((row, i) => row.cells.length !== rows[i]!.length)) { this.table.replaceChildren(...tableParts(caption, rows)); return; }
    // The same shape, so only the words that changed are written.
    this.table.caption!.textContent = caption;
    old.forEach((row, i) => [...row.cells].forEach((cell, k) => { if (cell.textContent !== rows[i]![k]) cell.textContent = rows[i]![k]!; }));
  }
  /** An open tooltip listens to the whole page, so it closes before the chart goes away. */
  leave() { this.tip?.close(); }
  resize() { if (this.chart.fitsWidth) this.redraw(); else this.tip?.update(); }
  /** For a change that text sizes depend on, such as the font. */
  redraw() { this.chart.draw(this.shown); this.tip?.update(); }
}
