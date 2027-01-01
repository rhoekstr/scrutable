// A row that opens to a set of whole charts, under it or over the page.
import type { Answer } from "../data/answer.ts";
import type { TableSpec } from "../data/table.ts";
import { button, html, newId, svg, write } from "./dom.ts";
import type { Card } from "./card.ts";
import { Grid, type AroundGrid } from "./grid.ts";
import { MAIN } from "./inks.ts";
import type { Moves } from "./motion.ts";
import type { Filtered } from "./reading.ts";
import { FULL, icon, type FilterWords } from "./tools.ts";
import type { AnyView } from "./view.ts";

/** Its small charts are a grid with one row and no names. Without any, it's only words. */
export class Expand extends Grid {
  private charts: Card[] = [];
  private inside = html("div", { class: "views" });
  /** Everything that shows while it's closed. */
  private face: HTMLElement;
  private toggle: HTMLButtonElement;
  /** What opens: a part of the card, or a page of its own for the window. */
  private panel: HTMLElement;
  private popup?: { title: HTMLElement; close: HTMLButtonElement };
  private words = html("p", { class: "soft" });

  constructor(spec: AnyView, table: TableSpec, around: AroundGrid) {
    super(spec, table, { ...around, split: { isColored: () => false, ink: () => MAIN } }); // It isn't split by anything.
    const isPopup = spec.opens === "popup", id = newId(), act = () => this.flip();
    this.toggle = button(act, { class: "icon opens", title: "Show the charts", "aria-label": `Charts: ${spec.title}`, ...(isPopup ? { "aria-haspopup": "dialog" } : { "aria-expanded": "false", "aria-controls": id }) }, isPopup ? FULL() : icon(svg("path", { d: "M6 9.5l6 6 6-6" })));
    this.tools.shorten(this.toggle);
    this.face = html("div", { class: "face" }, html("div", { class: "about" }, this.heading, this.words, this.momentWords), ...(spec.columns!.length ? [this.drawn] : []), this.tools.bar);
    if (isPopup) {
      this.popup = { title: html(this.heading.localName as "h3", { class: "name" }, spec.title), close: button(act, { class: "small", "aria-label": `Close: ${spec.title}` }, "Close") };
      this.panel = html("div", { class: "opened" }, html("div", { class: "head" }, this.popup.title, this.popup.close), this.inside);
    } else this.panel = html("div", { class: "opened", id, role: "group", "aria-labelledby": this.heading.id, hidden: true }, this.inside);
    this.element.classList.add("whole", "expand");
    this.element.removeAttribute("data-view"); // It isn't a chart, so the 508 check looks for tables in the ones it opens.
    this.element.toggleAttribute("data-closed", true);
    this.element.replaceChildren(this.face, this.notesBox, ...(this.tip ? [this.tip.element] : []), ...(isPopup ? [] : [this.panel]));
  }

  /** Puts a chart in it. */
  add(chart: Card) { this.charts.push(chart); this.inside.append(chart.element); }

  private isOpen = false;
  /** Whether one of its charts can be seen. Another one at full size takes the rest of a pop-up's off the page. */
  override shows(chart: Card) { return this.isOpen && chart.element.getRootNode() === this.element.getRootNode(); }
  /** Opens or closes it. */
  private flip() {
    const { isOpen, popup, panel, toggle, around: { row: { full, draw } } } = this, card = this;
    if (!popup) {
      panel.hidden = isOpen;
      this.setOpen(!isOpen);
      toggle.setAttribute("aria-expanded", String(!isOpen));
      toggle.title = isOpen ? "Show the charts" : "Hide the charts";
      if (!isOpen) draw(false);
      return;
    }
    if (isOpen) { full.close(); return; }
    this.setOpen(true);
    let isStill = false; // They only move into place the first time.
    full.visit({
      element: panel, scrolls: true, get title() { return card.title; }, fit() { draw(isStill); isStill = true; }, setFull() { popup.close.focus({ preventScroll: true }); },
    }, () => { this.setOpen(false); toggle.focus({ preventScroll: true }); });
  }
  private setOpen(on: boolean) {
    for (const card of [this, ...this.charts]) card.leave();
    this.isOpen = on;
    this.element.toggleAttribute("data-closed", !on);
    this.around.row.changed();
  }

  override show(answers: Answer[], kept: ReadonlySet<string>[], filtered: Filtered, moves?: Moves) { return answers.length ? super.show(answers, kept, filtered, moves) : { sized: this.drawn, draw() {} }; }
  override redraw() { if (this.spec.columns!.length) super.redraw(); }
  override setFilters(filters: FilterWords[]) { super.setFilters(this.spec.columns!.length ? filters : []); }
  override retitle(title: string) { super.retitle(title); if (this.popup) this.popup.title.textContent = title; }
  /** Its words can follow the filters, as its title does. */
  override reword(text: string) { write(this.words, text); }
  /** Without its charts, which have titles of their own. */
  protected override get roots() { return [this.toggle, ...(this.popup ? [this.popup.close] : [])]; }
  /** It has no table of its own. Each small chart opens as a whole one, which does. */
  override fillTable() {}
}
