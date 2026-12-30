// What every chart has: a name, a summary, and the same numbers as a table.
import type { Result } from "../check/check508.ts";
import { isOthers, partsOf, STATUS, type Answer, type Question } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { format, readDate, type Format } from "../data/format.ts";
import { groupsIn } from "../data/filter.ts";
import type { NumberSpec, Table, TableSpec } from "../data/table.ts";
import { DASHES } from "../look/theme.ts";
import { bars } from "./bars.ts";
import { button, html, newId, tableParts } from "./dom.ts";
import { copyMarkdown, copyPng, copyTable, download, toCsv, type Cell } from "./export.ts";
import { number } from "./number.ts";
import { overlap } from "./overlap.ts";
import { copyPicture, toPng, toSvg } from "./picture.ts";
import { Tools } from "./tools.ts";
import { trend } from "./trend.ts";
import { nameItem, readPeriod, readSource, readValue, someEmpty, someMissing, whyEmpty } from "./words.ts";

/** `value` is a number column or a rate, and `by` is the category or groups column to split it by. */
export type ViewSpec = { title: string; value: string } & (
  | { kind: "trend"; by?: string }
  | { kind: "bars"; by: string }
  /** `by` is a groups column with two or three groups. */
  | { kind: "overlap"; by: string }
  | { kind: "number"; by?: undefined });

export type Shown = {
  answer: Answer;
  label: string;
  format: Format;
  /** The names in this chart that its own filter keeps. Empty when that filter is off. */
  kept: ReadonlySet<string>;
  /** Called when someone clicks a name. Missing when there's nothing to filter by. */
  pick?: (name: string) => void;
};
/** A kind of chart: builds its page parts once, then updates them. */
export type Chart = {
  element: Element;
  draw(shown: Shown): void;
  summary(shown: Shown): string;
  /** For charts that are drawn to fit their width. */
  resize?(shown: Shown): void;
};

const KINDS = {
  // Past this many lines there are no more dashes to tell them apart.
  trend: { make: trend, eachDate: true, most: DASHES.length },
  bars: { make: bars, eachDate: false, most: 12 },
  number: { make: number, eachDate: false, most: undefined },
  overlap: { make: overlap, eachDate: false, most: undefined },
};

/** Checks a view, and says what it needs to know. */
export function questionFor(view: { kind: ViewSpec["kind"]; title: string; value: string; by?: string }, { spec, coded }: Table): Question {
  if (!Object.hasOwn(KINDS, view?.kind)) fail(`"${view?.kind}" isn't a kind of chart. Use trend, bars, number or overlap.`);
  if (typeof view.title !== "string" || !view.title.trim()) fail(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  if (view.kind === "number" && view.by) fail(`"${view.title}" is one number, so it can't be split by "${view.by}". Use bars instead.`);
  onlyThese(view, ["kind", "title", "value", "by"], `"${view.title}"`);
  if (view.kind === "bars" && !view.by) fail(`"${view.title}" needs by: "...", the category to compare.`);
  if (view.kind === "overlap") {
    const column = coded[view.by ?? ""], groups = column ? groupsIn(column).length : 0;
    if (!groups) fail(`"${view.title}" needs by: "...", a groups column.`);
    if (groups < 2 || groups > 3) fail(`"${view.title}" can show how 2 or 3 groups overlap, and "${view.by}" has ${groups}. Use bars instead.`);
    if (partsOf(spec, view.value)?.length === 2) fail(`"${view.title}" can't show "${view.value}", because a rate can't be split into pieces that add up. Use bars instead.`);
  }
  const { eachDate, most } = KINDS[view.kind];
  return { value: view.value, by: view.by, eachDate, most: view.by ? most : undefined };
}

/** How many rows of a table show at first, and how many more each press adds. */
const FIRST = 10, MORE = 50;

/** What a chart gets from the dashboard it's in. */
export type Around = {
  /** Every group in the column it's split by. */
  groups: string[];
  level: number;
  /** Called when someone clicks a name. */
  pick?: (name: string) => void;
  check(view: View): Result[];
  say(text: string): void;
  /** Called when the chart and its table trade places. */
  changed(): void;
};

export class View {
  readonly element: HTMLElement;
  readonly spec: ViewSpec;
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
  private meaning: { label: string; format: Format };
  private pick?: (name: string) => void;
  private tools: Tools;
  private title: HTMLElement;
  /** The filters that are on, in words. */
  private filters: string[] = [];

  constructor(spec: ViewSpec, table: TableSpec, { level, groups, pick, check, say, changed }: Around) {
    this.spec = spec; this.source = table; this.pick = pick;
    const { label, format: code } = Object.hasOwn(table.rates ?? {}, spec.value) ? table.rates![spec.value]! : table.columns[spec.value] as NumberSpec;
    this.meaning = { label, format: format(code) };
    this.chart = KINDS[spec.kind].make(groups);

    const id = newId();
    this.tableBox = html("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": `Table: ${spec.title}`, hidden: true }, this.table);
    this.more = button(() => {
      const all = this.rows().length - 1, isAll = this.showing >= all;
      this.showing = isAll ? FIRST : this.showing + MORE;
      this.tableIsOld = true;
      this.fillTable();
      // The button moves when rows come or go, so people keep it in sight.
      if (isAll) this.more.scrollIntoView({ block: "nearest", behavior: "instant" });
      say(`Showing ${Math.min(this.showing, all)} of ${all} rows`);
      changed();
    }, { class: "small more" });
    this.title = html(`h${level}` as "h3", { class: "name", id }, spec.title);
    const save = (file: Blob, ending: string) => { download(file, spec.title, table.asOf, ending); return `The ${ending.toUpperCase()} file is ready`; };
    this.tools = new Tools({
      title: spec.title, say, info: () => this.info(), check: () => { this.fillTable(); return check(this); }, showTable: on => { this.showTable(on); changed(); },
      actions: [
        ["Copy picture", async () => { await copyPng(toPng(this.picture())); return "Picture copied"; }],
        ["Copy table", async () => { await copyTable(this.rows(), this.notes()); return "Table copied"; }],
        ["Copy as Markdown", async () => { await copyMarkdown(this.rows(), this.notes()); return "Markdown copied"; }],
        ["Download picture (PNG)", async () => save(await toPng(this.picture()), "png")],
        ["Download picture (SVG)", () => save(toSvg(this.picture()), "svg")],
        ["Download numbers (CSV)", () => save(toCsv(this.numbers(), this.notes()), "csv")],
      ],
    });
    this.element = html("section", { class: "view", "data-view": spec.kind, "aria-labelledby": id },
      html("div", { class: "head" }, this.title, this.tools.bar), this.tools.panels, this.about, this.chart.element, this.tableBox, this.more, this.summary);
    this.more.hidden = true;
  }

  /** `filters` lists what's on, in words. */
  show(answer: Answer, kept: ReadonlySet<string>, filters: string[]) {
    const { label, format } = this.meaning;
    this.shown = { answer, label, format, kept, pick: this.pick };
    this.filters = filters;
    this.about.textContent = `${label}${format.unit && `, in ${format.unit}`}. ${this.period}`;
    this.chart.draw(this.shown);
    const empty = whyEmpty(answer, filters.length > 0);
    this.summary.dataset.summary = empty && "empty";
    this.summary.textContent = empty || [this.chart.summary(this.shown), someMissing(answer) && "Some of the numbers behind this are missing.", this.hasBreaks && "Some dates have no data."].filter(Boolean).join(" ");
    this.summary.hidden = !this.summary.textContent;
    this.tableIsOld = true;
    if (!this.tableBox.hidden) this.fillTable();
    this.tools.update();
  }

  /** The one number this view shows, in words. Only for number views. */
  get spoken() { return this.spec.kind === "number" ? `${this.meaning.label}: ${this.meaning.format.spoken(this.shown.answer.values[0]!)}` : ""; }

  private labelOf(column: string) { return this.source.columns[column]!.label; }
  private get period() { return readPeriod(this.shown.answer, c => this.labelOf(c)); }

  private get hasBreaks() { return KINDS[this.spec.kind].eachDate && someEmpty(this.shown.answer); }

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
      ["Filters in use", (this.filters.join("; ") || "None") + (kept.size ? `. This chart ignores its own ${by} filter, so you can compare your choices with the rest.` : ".")],
      ...(others ? [["Not shown", `${kept.size ? `Your choices and the next largest are shown, ${shown} in all` : `The ${shown} largest are shown`}. The other ${others.others} are added up as "All others".`] as [string, string]] : []),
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
    const notes = this.notes(), text = (name: string) => `${name}: ${notes.find(([n]) => n === name)![1]}`;
    const foot = html("p", { class: "soft" }, `${text("Filters")}. ${text("Source")}`);
    const showing = this.tableBox.hidden ? [this.chart.element] : [this.table], rows = this.rows().length - 1;
    if (!this.tableBox.hidden && this.showing < rows) foot.prepend(`First ${this.showing} of ${rows} rows. `);
    this.element.append(foot); // Laid out with the chart for an instant, and never seen.
    try {
      return copyPicture([this.title, this.about, ...showing, this.summary, foot], getComputedStyle(this.element).backgroundColor, this.spec.title, notes.slice(1).map(([name]) => text(name)).join(" "));
    } finally { foot.remove(); }
  }

  /** The numbers in full, and dates as they are in the data. Missing ones are empty. */
  private numbers(): Cell[][] {
    const { values } = this.shown.answer;
    return this.layOut<Cell>(date => date, at => Number.isNaN(values[at]!) ? "" : Number(values[at]!.toPrecision(15)));
  }

  /** The same numbers as the chart, written the same way. */
  private rows(): string[][] {
    const { answer, format } = this.shown;
    return this.layOut(readDate, at => readValue(answer, at, format) + (answer.status[at] === STATUS.partial ? " (some missing)" : ""));
  }

  /** The first row holds the column names. */
  private layOut<T>(day: (date: string) => string, cell: (at: number) => T): (string | T)[][] {
    const { answer, label } = this.shown, { dates, items } = answer, { kind, by } = this.spec;
    if (KINDS[kind].eachDate) return [["Date", ...items.map(i => nameItem(i) || label)],
      ...dates.map((date, d) => [day(date), ...items.map((_, k) => cell(d * items.length + k))])];
    // A number can include many dates, so its row says all of them.
    return [[by ? this.labelOf(by) : "Dates", label], ...items.map((item, k) => [nameItem(item) || readPeriod(answer, c => this.labelOf(c), day), cell(k)])];
  }

  private showTable(on: boolean) {
    this.tableBox.hidden = !on;
    this.chart.element.toggleAttribute("hidden", on);
    // A hidden chart has no width, so it's drawn again when it comes back.
    if (on) { this.tableIsOld = true; this.fillTable(); } else { this.more.hidden = true; this.redraw(); }
  }

  /** The table is only built when it's showing, because it can be long. */
  fillTable() {
    if (!this.tableIsOld) return;
    this.tableIsOld = false;
    const every = this.rows(), all = every.length - 1, rows = every.slice(0, this.showing + 1);
    this.more.hidden = this.tableBox.hidden || all <= FIRST;
    this.more.textContent = rows.length <= all ? `Show more rows (${rows.length - 1} of ${all})` : "Show fewer rows";
    const caption = `${this.spec.title}. ${this.about.textContent}${rows.length <= all ? ` First ${rows.length - 1} of ${all} rows.` : ""}`, old = [...this.table.rows];
    if (old.length !== rows.length || old.some((row, i) => row.cells.length !== rows[i]!.length)) { this.table.replaceChildren(...tableParts(caption, rows)); return; }
    // The same shape, so only the words that changed are written.
    this.table.caption!.textContent = caption;
    old.forEach((row, i) => [...row.cells].forEach((cell, k) => { if (cell.textContent !== rows[i]![k]) cell.textContent = rows[i]![k]!; }));
  }
  resize() { this.chart.resize?.(this.shown); }
  /** For a change that text sizes depend on, such as the font. */
  redraw() { this.chart.draw(this.shown); }
}
