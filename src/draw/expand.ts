// A row that opens to a set of whole charts, under it or over the page. With `by`, there's a row for each name.
import type { Answer } from "../data/answer.ts";
import type { TableSpec } from "../data/table.ts";
import { button, html, newId, svg, write } from "./dom.ts";
import type { Card } from "./card.ts";
import { Grid, type AroundGrid, type Row } from "./grid.ts";
import { MAIN } from "./inks.ts";
import type { Moves } from "./motion.ts";
import type { Filtered } from "./reading.ts";
import { FULL, icon, type FilterWords } from "./tools.ts";
import type { AnyView } from "./view.ts";

/** One row is a grid with no names, and without any small charts, it's only words. A row for each name is a table of small charts, and its one set of charts moves to the row that's open. */
export class Expand extends Grid {
  private charts: Card[] = [];
  private inside = html("div", { class: "views" });
  /** Opens a row, by its name. Without `by`, there's only the one called "". */
  private toggles = new Map<string, HTMLButtonElement>();
  /** What opens: a part of the card, or a page of its own for the window. */
  private panel: HTMLElement;
  /** With `by`, the table's row that holds it. A pop-up has none. */
  private place?: HTMLElement;
  private popup?: { title: HTMLElement; close: HTMLButtonElement };
  private words = html("p", { class: "soft" });
  private isOpen: string | undefined;
  /** The name of the row that's open. Without `by`, that's "". */
  get opened() { return this.isOpen; }

  constructor(spec: AnyView, table: TableSpec, around: AroundGrid) {
    super(spec, table, spec.by ? around : { ...around, split: { isColored: () => false, ink: () => MAIN } }); // One row isn't split by anything.
    if (spec.opens === "popup") {
      this.popup = { title: html(this.heading.localName as "h3", { class: "name" }, spec.title), close: button(() => around.row.full.close(), { class: "small", "aria-label": `Close: ${spec.title}` }, "Close") };
      this.panel = html("div", { class: "opened" }, html("div", { class: "head" }, this.popup.title, this.popup.close), this.inside);
    } else this.panel = html("div", { class: "opened", id: newId(), role: "group", ...(spec.by ? {} : { "aria-labelledby": this.heading.id, hidden: true }) }, this.inside);
    this.element.classList.add("whole", "expand"); this.element.toggleAttribute("data-closed", true);
    if (spec.by) {
      this.drawn.querySelector("thead tr")!.append(html("th", { scope: "col", role: "columnheader", class: "to-open", "data-aside": true }, html("span", { class: "said" }, "Charts")));
      if (!this.popup) this.place = html("tr", { role: "row", "data-aside": true }, html("td", { role: "cell", colspan: spec.columns!.length + 2 }, this.panel));
      if (spec.text) this.element.querySelector(".head")!.after(this.words);
      return;
    }
    this.element.removeAttribute("data-view"); // It isn't a chart, so the 508 check looks for tables in the ones it opens.
    const toggle = this.toggleFor("");
    this.tools.shorten(toggle);
    this.element.replaceChildren(html("div", { class: "face" }, html("div", { class: "about" }, this.heading, this.words, this.momentWords), ...(spec.columns!.length ? [this.drawn] : []), this.tools.bar), this.notesBox, ...(this.tip ? [this.tip.element] : []), ...(this.popup ? [] : [this.panel]));
  }

  private toggleFor(name: string) {
    const { popup } = this, toggle = button(() => this.flip(name), { class: "icon opens", title: "Show the charts", "aria-label": `Charts: ${name || this.spec.title}`, ...(popup ? { "aria-haspopup": "dialog" } : { "aria-expanded": "false", ...(!name && { "aria-controls": this.panel.id }) }) }, popup ? FULL() : icon(svg("path", { d: "M6 9.5l6 6 6-6" })));
    this.toggles.set(name, toggle);
    return toggle;
  }
  protected override build(name: string): Row {
    const row = super.build(name);
    if (name) row.element.append(html("td", { role: "cell", class: "to-open", "data-aside": true }, this.toggleFor(name)));
    return row;
  }
  protected override get alsoInfo(): [string, string][] { return [["More charts", `The button at the end of a row opens its charts${this.popup ? "" : " under it. One row is open at a time"}.`]]; }
  /** What opened stays under its row, wherever that goes. */
  protected override inBody(rows: HTMLElement[]) {
    const at = this.shownNames.indexOf(this.opened!);
    return this.place && at >= 0 ? rows.toSpliced(at + 1, 0, this.place) : rows;
  }

  /** Puts a chart in it. */
  add(chart: Card) { this.charts.push(chart); this.inside.append(chart.element); }
  /** Whether one of its charts can be seen. Another one at full size takes the rest of a pop-up's off the page, and so does a pop-up with its card. */
  override shows(chart: Card) { return this.opened !== undefined && chart.element.getRootNode() instanceof ShadowRoot; }

  /** Opens or closes a row. The charts for a name have to be counted first. */
  private flip(name: string) {
    const { row } = this.around;
    if (this.opened === name && !this.popup) { this.close(); row.changed(); } else if (name) row.count(name); else this.open(name);
  }
  /** Shows the charts of a row, which have its numbers by now. Any other one closes. */
  open(name: string) {
    const { popup, panel, toggles, spec, around: { row: { full, draw, changed } } } = this, toggle = toggles.get(name);
    if (!toggle?.isConnected) { this.close(); return; } // A filter can take the row away while its charts are counted. They have its numbers by then, so they can't stay under another name.
    // What closes over it would move it, and people would lose their place.
    const top = () => toggle.getBoundingClientRect().top, was = top();
    this.close();
    this.setOpen(name);
    if (popup) {
      const card = this;
      this.entitle();
      let isStill = false; // They only move into place the first time.
      full.visit({
        element: panel, scrolls: true, get title() { return card.popupTitle; }, fit() { draw(isStill); isStill = true; }, setFull() { popup.close.focus({ preventScroll: true }); },
      }, () => { card.setOpen(undefined); toggle.focus({ preventScroll: true }); changed(); });
    } else {
      if (spec.by) { panel.setAttribute("aria-label", `Charts: ${name}`); toggle.setAttribute("aria-controls", panel.id); (toggle.closest("tr") as HTMLElement).after(this.place!); } else panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true"); toggle.title = "Hide the charts";
      draw(false);
      if (spec.by) scroll(toggle, top() - was);
    }
    changed();
  }
  /** Closes the row that's under another one's button. A pop-up closes by itself. */
  private close() {
    if (this.opened === undefined || this.popup) return;
    const toggle = this.toggles.get(this.opened)!;
    if (this.place) { this.place.remove(); toggle.removeAttribute("aria-controls"); } else this.panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false"); toggle.title = "Show the charts";
    this.setOpen(undefined);
  }
  private setOpen(name: string | undefined) {
    for (const card of [this, ...this.charts]) card.leave();
    this.isOpen = name;
    this.element.toggleAttribute("data-closed", name === undefined);
  }

  override show(answers: Answer[], kept: ReadonlySet<string>[], filtered: Filtered, moves?: Moves) {
    return answers.length ? super.show(answers, kept, filtered, moves) : { sized: this.drawn, draw() {} };
  }
  /** A row that a filter or the button for more rows takes away closes, with any of its charts that's at full size. Closing draws those again, so every chart needs its new numbers first. */
  closeLost() {
    if (!this.spec.by || this.opened === undefined || this.shownNames.includes(this.opened)) return;
    const wasOver = this.around.row.full.closeFrom([this.panel, ...this.charts.map(chart => chart.element)]);
    this.close();
    if (wasOver) this.element.querySelector<HTMLElement>("button")!.focus({ preventScroll: true }); // The button that opened it went with its row.
  }
  override redraw() { if (this.spec.columns!.length) { this.closeLost(); super.redraw(); } }
  /** A table of the numbers takes the place of the rows, and there's nothing to open in it. */
  protected override showTable(on: boolean) { if (on) this.close(); super.showTable(on); }
  override setFilters(filters: FilterWords[]) { super.setFilters(this.spec.columns!.length ? filters : []); }
  override retitle(title: string) { super.retitle(title); this.entitle(); }
  private get popupTitle() { return this.opened ? `${this.opened}: ${this.title}` : this.title; }
  private entitle() { if (this.popup) { write(this.popup.title, this.popupTitle); this.popup.close.setAttribute("aria-label", `Close: ${this.popupTitle}`); } }
  /** Its words can follow the filters, as its title does. */
  override reword(text: string) { write(this.words, text); }
  /** Without its charts, which have titles of their own. */
  protected override get roots() { return this.spec.by ? super.roots : [...this.toggles.values()]; }
  /** One row has no table of its own. Each small chart opens as a whole one, which does. */
  override fillTable() { if (this.spec.by) super.fillTable(); }
}

/** Scrolls whatever is around something, so that it's back where it was. */
function scroll(around: Element, by: number) {
  for (let e: Element | null = around; e && Math.abs(by) >= 1; e = e.parentElement ?? (e.getRootNode() as ShadowRoot).host ?? null)
    if (e.scrollHeight > e.clientHeight && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY))) { e.scrollBy({ top: by, behavior: "instant" }); return; }
}
