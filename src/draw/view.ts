// What every chart has: a name, a summary, and the same numbers as a table.
import type { Answer, Question } from "../data/answer.ts";
import { format, readDate, type Format } from "../data/format.ts";
import { TableError, type TableSpec } from "../data/table.ts";
import { bars } from "./bars.ts";
import { html, newId } from "./dom.ts";
import { number } from "./number.ts";
import { trend } from "./trend.ts";

export type ViewSpec = { kind: "trend" | "bars" | "number"; title: string; value: string; by?: string };

export type Shown = {
  answer: Answer;
  label: string;
  format: Format;
  /** What people picked in this chart. */
  chosen: Set<string>;
  /** Called when someone clicks a name. Missing when there's nothing to filter by. */
  pick?: (name: string) => void;
};
/** A kind of chart: builds its page parts once, then updates them. */
export type Chart = { element: Element; draw(shown: Shown): void; summary(shown: Shown): string; order?(shown: Shown): number[] };

const KINDS = { trend, bars, number };
const MOST = { trend: 5, bars: 12 };

export function questionFor(view: ViewSpec): Question {
  if (!KINDS[view.kind]) throw new TableError(`"${view.kind}" isn't a kind of chart. Use trend, bars or number.`);
  if (!view.title?.trim()) throw new TableError(`Every chart needs a title. Add one to the ${view.kind} of "${view.value}".`);
  if (view.kind === "bars" && !view.by) throw new TableError(`"${view.title}" needs by: "...", the category to compare.`);
  if (view.kind === "number") {
    if (view.by) throw new TableError(`"${view.title}" is one number, so it can't be split by "${view.by}". Use bars instead.`);
    return { value: view.value };
  }
  return { value: view.value, by: view.by, eachDate: view.kind === "trend", most: view.by ? MOST[view.kind] : undefined };
}

export class View {
  readonly element: HTMLElement;
  private chart: Chart;
  private about = html("p", { class: "soft" });
  private summary = html("p", { "data-summary": true });
  private table = html("table");
  private details: HTMLDetailsElement | undefined;
  private tableIsOld = true;
  private shown!: Shown;
  private spec: ViewSpec;
  private meaning: { label: string; format: Format; splitBy: string; overTime: string };

  constructor(spec: ViewSpec, table: TableSpec, level: number, pick?: (name: string) => void) {
    this.spec = spec;
    const rate = table.rates?.[spec.value], column = table.columns[rate ? rate.divide[0] : spec.value]!;
    const { label, format: code } = rate ?? column as { label: string; format: string };
    this.meaning = { label, format: format(code), splitBy: spec.by ? table.columns[spec.by]!.label : "", overTime: column.type === "number" ? column.overTime : "last" };
    this.pick = pick;
    this.chart = KINDS[spec.kind]();

    const id = newId();
    this.element = html("section", { class: "view", "data-view": spec.kind, "aria-labelledby": id },
      html(`h${level}` as "h3", { class: "name", id }, spec.title), this.about, this.chart.element, this.summary);
    this.details = html("details", {}, html("summary", {}, "Show as a table"),
      html("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": `Table: ${spec.title}` }, this.table));
    this.details.addEventListener("toggle", () => this.fillTable());
    this.element.append(this.details);
  }
  private pick?: (name: string) => void;

  show(answer: Answer, chosen: Set<string>, from: string) {
    const { label, format, overTime } = this.meaning, to = answer.dates.at(-1)!;
    this.shown = { answer, label, format, chosen, pick: this.pick };
    const oneMoment = from === to || overTime === "last" && this.spec.kind !== "trend";
    this.about.textContent = `${label}${format.unit && `, in ${format.unit}`}. ${oneMoment ? readDate(to) : `${readDate(from)} to ${readDate(to)}`}`;
    this.chart.draw(this.shown);
    this.summary.textContent = [this.chart.summary(this.shown), answer.partial.includes(1) && "Some of the numbers behind this are missing."].filter(Boolean).join(" ");
    this.summary.hidden = !this.summary.textContent;
    this.tableIsOld = true;
    if (this.details?.open) this.fillTable();
  }

  /** The one number this view shows, in words. Only for number views. */
  get spoken() { return this.spec.kind === "number" ? `${this.meaning.label}: ${this.meaning.format.spoken(this.shown.answer.values[0]!)}` : ""; }

  /** The table is only built when it's opened, because it can be long. */
  fillTable() {
    if (!this.tableIsOld) return;
    this.tableIsOld = false;
    const { answer: { dates, names, values, partial }, format } = this.shown, width = names.length, byDate = this.spec.kind === "trend";
    const head = (text: string, scope: "col" | "row") => html("th", { scope }, text);
    const cell = (at: number) => html("td", {}, format.short(values[at]!) + (partial[at] ? " (some missing)" : ""));
    const order = this.chart.order?.(this.shown) ?? names.map((_, i) => i), one = this.meaning.label;
    const columns = byDate ? ["Date", ...order.map(k => names[k] || one)] : [this.meaning.splitBy || "Date", one];
    const rows = byDate
      ? dates.map((date, d) => html("tr", {}, head(readDate(date), "row"), ...order.map(k => cell(d * width + k))))
      : order.map(k => html("tr", {}, head(names[k] || readDate(dates[0]!), "row"), cell(k)));
    this.table.replaceChildren(html("caption", {}, `${this.spec.title}. ${this.about.textContent}`),
      html("thead", {}, html("tr", {}, ...columns.map(c => head(c, "col")))), html("tbody", {}, ...rows));
  }
  resize() { if (this.shown && this.spec.kind === "trend") this.chart.draw(this.shown); }
}
