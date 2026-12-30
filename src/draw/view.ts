// What every chart has: a name, a summary, and the same numbers as a table.
import { STATUS, type Answer, type Question } from "../data/answer.ts";
import { fail, onlyThese } from "../data/error.ts";
import { format, readDate, type Format } from "../data/format.ts";
import type { NumberSpec, TableSpec } from "../data/table.ts";
import { DASHES } from "../look/theme.ts";
import { bars } from "./bars.ts";
import { html, newId } from "./dom.ts";
import { number } from "./number.ts";
import { trend } from "./trend.ts";
import { nameItem, readPeriod, readValue, whyEmpty } from "./words.ts";

/** `value` is a number column or a rate, and `by` is the category or groups column to split it by. */
export type ViewSpec = { title: string; value: string } & (
  | { kind: "trend"; by?: string }
  | { kind: "bars"; by: string }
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
export type Chart = { element: Element; draw(shown: Shown): void; summary(shown: Shown): string };

const KINDS = {
  // Past this many lines there are no more dashes to tell them apart.
  trend: { make: trend, eachDate: true, most: DASHES.length },
  bars: { make: bars, eachDate: false, most: 12 },
  number: { make: number, eachDate: false, most: undefined },
};

/** Checks a view, and says what it needs to know. */
export function questionFor(view: { kind: ViewSpec["kind"]; title: string; value: string; by?: string }): Question {
  if (!Object.hasOwn(KINDS, view?.kind)) fail(`"${view?.kind}" isn't a kind of chart. Use trend, bars or number.`);
  if (typeof view.title !== "string" || !view.title.trim()) fail(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  if (view.kind === "number" && view.by) fail(`"${view.title}" is one number, so it can't be split by "${view.by}". Use bars instead.`);
  onlyThese(view, ["kind", "title", "value", "by"], `"${view.title}"`);
  if (view.kind === "bars" && !view.by) fail(`"${view.title}" needs by: "...", the category to compare.`);
  const { eachDate, most } = KINDS[view.kind];
  return { value: view.value, by: view.by, eachDate, most: view.by ? most : undefined };
}

export class View {
  readonly element: HTMLElement;
  readonly spec: ViewSpec;
  private chart: Chart;
  private about = html("p", { class: "soft" });
  private summary = html("p", { "data-summary": true });
  private table = html("table");
  private details: HTMLDetailsElement;
  private tableIsOld = true;
  private shown!: Shown;
  private source: TableSpec;
  private meaning: { label: string; format: Format };
  private pick?: (name: string) => void;

  constructor(spec: ViewSpec, table: TableSpec, level: number, pick?: (name: string) => void) {
    this.spec = spec; this.source = table; this.pick = pick;
    const { label, format: code } = table.rates?.[spec.value] ?? table.columns[spec.value] as NumberSpec;
    this.meaning = { label, format: format(code) };
    this.chart = KINDS[spec.kind].make();

    const id = newId();
    this.details = html("details", {}, html("summary", {}, "Show as a table"),
      html("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": `Table: ${spec.title}` }, this.table));
    this.details.addEventListener("toggle", () => this.fillTable());
    this.element = html("section", { class: "view", "data-view": spec.kind, "aria-labelledby": id },
      html(`h${level}` as "h3", { class: "name", id }, spec.title), this.about, this.chart.element, this.summary, this.details);
  }

  show(answer: Answer, kept: ReadonlySet<string>, filtered: boolean) {
    const { label, format } = this.meaning;
    this.shown = { answer, label, format, kept, pick: this.pick };
    this.about.textContent = `${label}${format.unit && `, in ${format.unit}`}. ${readPeriod(answer, c => this.source.columns[c]!.label)}`;
    this.chart.draw(this.shown);
    const partial = answer.status.includes(STATUS.partial) && "Some of the numbers behind this are missing.";
    this.summary.textContent = [whyEmpty(answer, filtered) || this.chart.summary(this.shown), partial].filter(Boolean).join(" ");
    this.summary.hidden = !this.summary.textContent;
    this.tableIsOld = true;
    if (this.details.open) this.fillTable();
  }

  /** The one number this view shows, in words. Only for number views. */
  get spoken() { return this.spec.kind === "number" ? `${this.meaning.label}: ${this.meaning.format.spoken(this.shown.answer.values[0]!)}` : ""; }

  /** The same numbers as the chart, in rows. The first row holds the column names. */
  rows(): string[][] {
    const { answer, format, label } = this.shown, { dates, items, status } = answer, width = items.length;
    const cell = (at: number) => readValue(answer, at, format) + (status[at] === STATUS.partial ? " (some missing)" : "");
    if (this.spec.kind === "trend") return [["Date", ...items.map(i => nameItem(i) || label)],
      ...dates.map((date, d) => [readDate(date), ...items.map((_, k) => cell(d * width + k))])];
    return [[this.spec.by ? this.source.columns[this.spec.by]!.label : "Date", label],
      ...items.map((item, k) => [nameItem(item) || readDate(dates[0]!), cell(k)])];
  }

  /** The table is only built when it's opened, because it can be long. */
  fillTable() {
    if (!this.tableIsOld) return;
    this.tableIsOld = false;
    const [head, ...body] = this.rows(), row = ([first, ...rest]: string[]) => html("tr", {}, html("th", { scope: "row" }, first), ...rest.map(c => html("td", {}, c)));
    this.table.replaceChildren(html("caption", {}, `${this.spec.title}. ${this.about.textContent}`),
      html("thead", {}, html("tr", {}, ...head!.map(c => html("th", { scope: "col" }, c)))), html("tbody", {}, ...body.map(row)));
  }
  resize() { if (this.spec.kind === "trend") this.chart.draw(this.shown); }
}
