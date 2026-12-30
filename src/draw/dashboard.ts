// Puts the charts on the page and keeps their filters in step.
import { startCounter, type Counter } from "../data/counter.ts";
import type { Filter } from "../data/answer.ts";
import { readDate } from "../data/format.ts";
import { TableError, type Table } from "../data/table.ts";
import { check508, type Result } from "../check/check508.ts";
import { makeTheme, type Fix, type Look } from "../look/theme.ts";
import { STYLE } from "../look/style.ts";
import { html } from "./dom.ts";
import { questionFor, View, type ViewSpec } from "./view.ts";

export type DashboardSpec = {
  title: string;
  table: Table;
  views: ViewSpec[];
  /** Category columns that get their own menu. */
  filters?: string[];
  look?: Look;
  /** The address of scrutable-worker.js. Without it, the counting runs in the page. */
  worker?: string;
  /** The heading level for the title, from 1 to 5. */
  level?: number;
};
export type Dashboard = {
  /** Keeps only these names. An empty list shows everything again. */
  filter(column: string, names: string[]): Promise<void>;
  dates(from: string, to: string): Promise<void>;
  clear(): Promise<void>;
  /** Runs the 508 checker on what is showing now. */
  check(): Result[];
  /** Rows sent, and rows left after adding up the ones that match. */
  rows: { sent: number; kept: number };
  /** False when the counting runs in the page, because no worker was given or it couldn't start. */
  background: boolean;
  remove(): void;
};

export async function dashboard(element: HTMLElement, spec: DashboardSpec): Promise<Dashboard> {
  if (!spec.title?.trim()) throw new TableError("The dashboard needs a title.");
  if (!spec.views?.length) throw new TableError("The dashboard needs at least one view.");
  const menus = spec.filters ?? [], questions = spec.views.map(questionFor);
  const counter = await startCounter(spec.table, questions, menus, spec.worker);
  try { return new Board(element, spec, counter, menus).api; } catch (error) { counter.stop(); throw error; }
}

class Board {
  readonly api: Dashboard;
  private root: ShadowRoot;
  private board: HTMLElement;
  private status = html("p", { role: "status", class: "soft" });
  private active = html("div", { class: "active" });
  private menus = new Map<string, HTMLSelectElement>();
  private from: HTMLSelectElement;
  private to: HTMLSelectElement;
  private views: View[];
  private chosen = new Map<string, Set<string>>();
  private waiting = new Map<string, Filter>();
  private working: Promise<void> | undefined;
  private fixes: Fix[] = [];
  private spec: DashboardSpec;
  private counter: Counter;

  constructor(element: HTMLElement, spec: DashboardSpec, counter: Counter, menus: string[]) {
    this.spec = spec; this.counter = counter;
    const { columns, source, asOf } = spec.table.spec, level = Math.min(5, Math.max(1, spec.level ?? 2)), { dates } = counter;

    const menu = (label: string, options: [string, string][], change: () => void) => {
      const select = html("select", {}, ...options.map(([value, text]) => html("option", { value }, text)));
      select.addEventListener("change", change);
      return { select, label: html("label", {}, label, select) };
    };
    const months = dates.map(d => [d, readDate(d)] as [string, string]);
    const from = menu("From", months, () => this.pickDates("from")), to = menu("To", months, () => this.pickDates("to"));
    this.from = from.select; this.to = to.select; this.to.value = dates.at(-1)!;
    const others = menus.map(column => {
      const coded = spec.table.coded[column]!, names = coded.members ? [...new Set(coded.members.flat())].sort() : coded.names;
      const made = menu(columns[column]!.label, [["", "All"], ...names.map(n => [n, n] as [string, string])], () => void this.keep(column, made.select.value ? [made.select.value] : []));
      this.menus.set(column, made.select);
      return made.label;
    });

    this.views = spec.views.map(v => new View(v, spec.table.spec, level + 1, v.by ? name => this.toggle(v.by!, name) : undefined));
    this.board = html("div", { class: "board" },
      html(`h${level}` as "h2", { class: "title" }, spec.title),
      html("div", { class: "filters", role: "group", "aria-label": "Filters" }, from.label, to.label, ...others, this.active),
      html("div", { class: "views" }, ...this.views.map(v => v.element)),
      html("p", { class: "soft foot" }, `Source: ${source}. Data as of ${readDate(asOf)}.`), this.status);

    this.root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    const style = new CSSStyleSheet();
    style.replaceSync(STYLE);
    this.root.adoptedStyleSheets = [style];
    this.root.replaceChildren(this.board);

    const dark = matchMedia("(prefers-color-scheme: dark)"), recolor = () => { this.color(dark.matches); check508(this.root); };
    this.color(dark.matches);
    this.views.forEach((v, i) => v.show(counter.first[i]!, this.chosenIn(i), this.from.value));
    this.showActive();
    check508(this.root);
    dark.addEventListener("change", recolor);
    const resize = new ResizeObserver(() => this.views.forEach(v => v.resize()));
    resize.observe(this.board);

    this.api = {
      filter: (column, names) => this.keep(column, names),
      dates: (a, b) => { this.from.value = a; this.to.value = b; return this.pickDates("from"); },
      clear: () => this.clear(),
      check: () => { this.views.forEach(v => v.fillTable()); return check508(this.root, { fixes: this.fixes }); },
      rows: { sent: spec.table.rows, kept: counter.rows }, background: counter.background,
      remove: () => { resize.disconnect(); dark.removeEventListener("change", recolor); counter.stop(); this.root.replaceChildren(); },
    };
  }

  private color(systemIsDark: boolean) {
    const look = this.spec.look ?? {}, mode = look.mode === "light" || look.mode === "dark" ? look.mode : systemIsDark ? "dark" : "light";
    const { colors, fixes, font } = makeTheme(look, mode);
    for (const [name, value] of Object.entries(colors)) this.board.style.setProperty(`--${name}`, value);
    this.board.style.setProperty("--font", font);
    this.board.style.colorScheme = mode;
    this.fixes = fixes;
  }

  private chosenIn(view: number) { return this.chosen.get(this.spec.views[view]!.by ?? "") ?? new Set<string>(); }

  private toggle(column: string, name: string) {
    const next = new Set(this.chosen.get(column));
    if (!next.delete(name)) next.add(name);
    void this.keep(column, [...next]);
  }

  private keep(column: string, names: string[]) {
    if (names.length) this.chosen.set(column, new Set(names)); else this.chosen.delete(column);
    const menu = this.menus.get(column);
    if (menu) menu.value = names.length === 1 ? names[0]! : "";
    this.waiting.set(column, { kind: "keep", column, names });
    return this.update();
  }

  private pickDates(changed: "from" | "to") {
    // Dates that cross move together, so there's always at least one date showing.
    if (this.from.value > this.to.value) { if (changed === "from") this.to.value = this.from.value; else this.from.value = this.to.value; }
    this.waiting.set("", { kind: "dates", from: this.from.value, to: this.to.value });
    return this.update();
  }

  private clear() {
    const { dates } = this.counter;
    for (const column of [...this.chosen.keys()]) void this.keep(column, []);
    this.from.value = dates[0]!; this.to.value = dates.at(-1)!;
    return this.pickDates("from");
  }

  /** One change is counted at a time. Changes made meanwhile wait, and only the newest of each kind is used. */
  private update(): Promise<void> {
    this.showActive();
    return this.working ??= this.work().finally(() => { this.working = undefined; });
  }
  private async work() {
    await null;
    while (this.waiting.size) {
      const changes = [...this.waiting.values()];
      this.waiting.clear();
      const answers = await this.counter.filter(changes);
      if (this.waiting.size) this.missed(answers); else this.draw(answers);
    }
    this.say();
  }
  private held: Parameters<Board["draw"]>[0] = [];
  /** Keeps answers that arrived while a newer change was waiting, so no view falls behind. */
  private missed(answers: Parameters<Board["draw"]>[0]) { answers.forEach((a, i) => { if (a) this.held[i] = a; }); }
  private draw(answers: Awaited<ReturnType<Counter["filter"]>>) {
    this.views.forEach((view, i) => {
      const answer = answers[i] ?? this.held[i];
      if (answer) view.show(answer, this.chosenIn(i), this.from.value);
    });
    this.held = [];
  }

  /** Lists every filter that's on, each with its own way to turn it off. */
  private showActive() {
    const { columns } = this.spec.table.spec, { dates } = this.counter, hadFocus = this.active.contains(this.root.activeElement);
    const off = (text: string, act: () => void) => {
      const button = html("button", { type: "button", "aria-label": `Remove filter: ${text}` }, `${text} ✕`);
      button.addEventListener("click", act);
      return button;
    };
    const buttons = [...this.chosen].map(([column, names]) => off(`${columns[column]!.label}: ${[...names].join(", ")}`, () => void this.keep(column, [])));
    if (this.from.value !== dates[0] || this.to.value !== dates.at(-1))
      buttons.push(off(this.range(), () => { this.from.value = dates[0]!; this.to.value = dates.at(-1)!; void this.pickDates("from"); }));
    if (buttons.length > 1) { const all = html("button", { type: "button" }, "Clear all"); all.addEventListener("click", () => void this.clear()); buttons.push(all); }
    this.active.replaceChildren(...(buttons.length ? buttons : [html("span", { class: "soft" }, "Showing everything. Choose a name in a chart to filter by it.")]));
    if (hadFocus) (buttons[0] ?? this.from).focus();
  }
  private range() { return this.from.value === this.to.value ? readDate(this.from.value) : `${readDate(this.from.value)} to ${readDate(this.to.value)}`; }

  /** Says once what the filters did. */
  private say() {
    const { dates } = this.counter, names = [...this.chosen.values()].map(s => [...s].join(", "));
    if (this.from.value !== dates[0] || this.to.value !== dates.at(-1)) names.push(this.range());
    const numbers = this.views.map(v => v.spoken).filter(Boolean).slice(0, 2);
    this.status.textContent = `${names.length ? `Filtered to ${names.join("; ")}` : "Showing everything"}. ${numbers.length ? `${numbers.join(". ")}.` : `${this.views.length} charts updated.`}`;
  }
}
