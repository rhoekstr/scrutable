// The table switch, the Info button and the Menu on every chart.
import type { Result } from "../check/check508.ts";
import { checkTable } from "./checked.ts";
import { button, html, newId, svg } from "./dom.ts";
import { TooLarge } from "./picture.ts";
import { cornersOf } from "./place.ts";
import { Tip } from "./tip.ts";

const line = (x1: number, y1: number, x2 = x1, y2 = y1) => svg("line", { x1, y1, x2, y2 });
export const icon = (...parts: SVGElement[]) => svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, ...parts);
/** A funnel, a grid, arrows to two corners, an i in a circle, and three dots. */
const FUNNEL = () => icon(svg("path", { d: "M4 5h16l-6 7.25V19l-4-2.25v-4.5z" }));
const GRID = () => icon(svg("rect", { x: 3.5, y: 5, width: 17, height: 14, rx: 2 }), svg("path", { d: "M3.5 10h17M3.5 14.5h17M9.5 10v9" }));
export const FULL = () => icon(svg("path", { d: "M14 4.5h5.5V10M19.5 4.5L14 10M10 19.5H4.5V14M4.5 19.5L10 14" }));
const INFO = () => icon(svg("circle", { cx: 12, cy: 12, r: 9 }), line(12, 11, 12, 16.5), line(12, 7.75)), DOTS = () => icon(line(5, 12), line(12, 12), line(19, 12));

export type Needs = {
  /** What the chart is called now. */
  title(): string;
  /** What the Info panel says, as names and text. */
  info(): [string, string][];
  /** Menu choices. Each one returns what happened, in words. */
  actions: [name: string, act: () => string | Promise<string>, kind?: keyof Offers][];
  /** Shows the table in place of the chart, or the chart again. */
  showTable(on: boolean): void;
  /** Takes every filter off the dashboard. */
  clearFilters(): void;
  /** Shows the chart as large as the window, or puts it back. */
  toggleFull(): void;
  check(): Result[];
  /** Checks the whole dashboard, with what one chart can't: zoom, wider text and announcements. */
  checkAll(): void;
  /** The setup code for this chart, when the app lets people see it. */
  setup(): HTMLElement[];
  /** Says something in the dashboard's one status line. */
  say(text: string): void;
};

/** A filter that's on, such as "Department" and its names. */
export type FilterWords = { name: string; values: string[] };
/** The first few names, because someone can choose hundreds. The filters over the charts list them all. */
const few = (values: string[], most = 5) => values.length > most + 1 ? `${values.slice(0, most).join(", ")} and ${values.length - most} more` : values.join(", ");

/** What the Menu may offer. Copying is always there. */
export type Offers = { download: boolean; /** Pictures that move, where there's a chart that does. */ moving: boolean; check: boolean; setup: boolean };

export class Tools {
  /** Goes beside the title. */
  readonly bar: HTMLElement;
  /** Goes under the title. */
  readonly panels: HTMLElement;
  private needs: Needs;
  private info: HTMLElement;
  private menu: HTMLElement;
  private results: HTMLElement;
  private infoButton: HTMLButtonElement;
  private menuButton: HTMLButtonElement;
  private fullButton: HTMLButtonElement;
  private tableButton: HTMLButtonElement;
  /** Only there while a filter is on, so a chart far down the page still says so. */
  private filterButton: HTMLButtonElement;
  private filters: FilterWords[] = [];
  private filterTip: Tip;
  /** Where focus goes when the funnel leaves. */
  private next: HTMLElement;
  /** Whether the newest press was a finger's, and whether it's the first one, which only opens the list. A mouse opens it by pointing. */
  private touch = { isTouch: false, isFirst: false };
  /** The Menu's choices that an app or its page can leave out. */
  private optional: { item: HTMLElement; kind: keyof Offers }[] = [];
  private done = html("span", { class: "soft", "aria-hidden": "true" });

  constructor(needs: Needs) {
    this.needs = needs;
    const { actions } = needs, title = needs.title(), ids = [newId(), newId()] as const;
    // Clicking a panel's text puts focus in it, so Escape still closes it.
    this.info = html("div", { class: "panel", id: ids[0], role: "region", tabindex: -1, "aria-label": `Info: ${title}`, hidden: true });
    this.results = html("div", { class: "panel", role: "region", tabindex: -1, hidden: true });
    const choice = (name: string, act: () => void, kind?: keyof Offers) => {
      const item = html("li", {}, button(act, {}, name));
      if (kind) this.optional.push({ item, kind });
      return item;
    };
    this.menu = html("ul", { class: "menu", id: ids[1], "aria-label": `Menu: ${title}`, hidden: true }, ...actions.map(([name, act, kind]) => choice(name, () => void this.run(act), kind)),
      choice("Check 508", () => this.showResult("508 check", () => [...checkTable(needs.check(), `508 check of ${needs.title()}`), button(() => { this.open(); needs.checkAll(); }, { class: "small" }, "Check every chart, and zoom")]), "check"),
      choice("Setup code", () => this.showResult("Setup code", needs.setup), "setup"));
    const opens = (word: string, picture: Element, id: string, act: () => void) => button(act, { class: "icon", title: word, "aria-label": `${word}: ${title}`, "aria-expanded": "false", "aria-controls": id }, picture);
    this.infoButton = opens("Info", INFO(), ids[0], () => this.open(this.info.hidden ? this.info : undefined));
    this.menuButton = opens("Menu", DOTS(), ids[1], () => this.open(this.menu.hidden ? this.menu : undefined));
    this.tableButton = button(() => {
      const { tableButton: table } = this, on = table.getAttribute("aria-pressed") !== "true";
      table.setAttribute("aria-pressed", String(on));
      table.title = on ? "Show as a chart" : "Show as a table";
      needs.showTable(on);
    }, { class: "icon", title: "Show as a table", "aria-label": `Table: ${title}`, "aria-pressed": "false" }, GRID());
    this.fullButton = button(() => needs.toggleFull(), { class: "icon", title: "Full size", "aria-label": `Full size: ${title}`, "aria-pressed": "false" }, FULL());
    this.filterButton = button(event => {
      const { isFirst } = this.touch;
      this.touch.isFirst = false;
      // A key's click has no count, so it always clears.
      if (isFirst && event.detail) needs.say(`${this.filterWords}. Tap again to clear`); else needs.clearFilters();
    }, { class: "icon filtered", hidden: true }, FUNNEL());
    // This has to come before the tooltip's own, which opens the list.
    this.filterButton.addEventListener("pointerdown", event => { const isTouch = event.pointerType === "touch"; this.touch = { isTouch, isFirst: isTouch && !!this.filterTip.element.hidden }; });
    this.filterButton.addEventListener("pointermove", event => { this.touch.isTouch = event.pointerType === "touch"; });
    this.filterTip = new Tip(this.filterButton, { find: (_, at) => ({ d: 0, shape: cornersOf(this.filterButton.getBoundingClientRect()), at, kind: "row" }) }, true,
      () => ({ title: "Filtered to", lines: this.filters.map((f, k, all) => ({ name: f.name, value: few(f.values), k, ...(k === all.length - 1 && { note: `${this.touch.isTouch ? "Tap again" : "Click"} to clear ${all.length > 1 ? "them all" : "it"}.` }) })), more: [] }));
    this.bar = html("div", { class: "tools" }, this.done, this.filterButton, this.filterTip.element, this.tableButton, this.fullButton, this.infoButton, this.menuButton, this.menu);
    this.panels = html("div", { class: "panels" }, this.info, this.results);
    this.next = this.tableButton;

    for (const part of [this.bar, this.panels]) part.addEventListener("keydown", event => {
      if (event.key !== "Escape" || [this.info, this.menu, this.results].every(p => p.hidden)) return;
      event.stopPropagation(); event.preventDefault(); // At full size, Escape would put the chart back too.
      this.open();
    });
    // The menu lies over the chart, so it closes once people move on. Waiting a moment lets a click inside it land first.
    this.bar.addEventListener("focusout", () => setTimeout(() => {
      if (!this.menu.hidden && !this.bar.contains((this.bar.getRootNode() as ShadowRoot).activeElement)) this.open();
    }));
  }

  /** Has only this button, after the funnel. */
  shorten(only: HTMLElement) { this.next = only; this.bar.replaceChildren(this.done, this.filterButton, this.filterTip.element, only); }

  /** Shows only the choices the app and its page allow. */
  offer(offers: Offers) {
    if (this.optional.every(({ item, kind }) => item.hidden !== offers[kind])) return;
    this.open(); // Focus can't stay on a choice that's going away.
    for (const { item, kind } of this.optional) item.hidden = !offers[kind];
  }

  private get filterWords() { return `Filtered to ${this.filters.map(f => `${f.name}: ${few(f.values)}`).join("; ")}`; }
  /** Its tooltip listens to the whole page while it's open. */
  leave() { this.filterTip.close(); }
  /** Shows what every chart is filtered to, or that nothing is. */
  setFilters(filters: FilterWords[]) {
    this.filters = filters;
    if (!filters.length) {
      this.filterTip.close();
      if ((this.bar.getRootNode() as ShadowRoot).activeElement === this.filterButton) this.next.focus({ preventScroll: true }); // It's about to go away.
    }
    this.filterButton.hidden = !filters.length;
    this.rename();
    this.filterTip.update();
  }
  rename() { this.filterButton.setAttribute("aria-label", `Clear filters: ${this.needs.title()}. ${this.filterWords}`); }

  /** The button moves with the chart, so focus follows it. */
  setFull(on: boolean) {
    this.fullButton.setAttribute("aria-pressed", String(on));
    this.fullButton.title = on ? "Back to its place" : "Full size";
    this.fullButton.focus({ preventScroll: true });
  }

  /** Keeps the Info panel in step with the chart. An old 508 check goes away, because the chart has changed. Setup code is still right. */
  update() {
    this.done.textContent = "";
    if (!this.results.hidden && !this.results.querySelector(".code")) this.open();
    if (!this.info.hidden) this.fillInfo();
  }

  /** Shows one panel and hides the others. With none, it hides them all. */
  private open(panel?: HTMLElement) {
    const { activeElement } = this.bar.getRootNode() as ShadowRoot, leaving = [this.info, this.menu, this.results].find(p => p !== panel && p.contains(activeElement));
    if (panel === this.info) this.fillInfo();
    this.done.textContent = "";
    for (const p of [this.info, this.menu, this.results]) p.hidden = p !== panel;
    this.infoButton.setAttribute("aria-expanded", String(panel === this.info));
    this.menuButton.setAttribute("aria-expanded", String(panel === this.menu));
    if (leaving) (leaving === this.info ? this.infoButton : this.menuButton).focus({ preventScroll: true });
  }

  private closeButton() { return button(() => this.open(), { class: "small" }, "Close"); }

  private fillInfo() {
    this.info.replaceChildren(html("dl", {}, ...this.needs.info().map(([name, text]) => html("div", {}, html("dt", {}, name), html("dd", {}, text)))), this.closeButton());
  }

  private async run(act: () => string | Promise<string>) {
    this.open();
    let said: string;
    try { said = await act(); } catch (error) { console.error(error); said = error instanceof TooLarge ? error.message : "That didn't work. The browser may not allow it here"; }
    this.needs.say(said);
    this.done.textContent = said;
  }

  /** Closes what's open first, because the 508 check looks at the whole card. */
  private showResult(what: string, make: () => HTMLElement[]) {
    this.open();
    this.results.setAttribute("aria-label", `${what}: ${this.needs.title()}`);
    this.results.replaceChildren(...make(), this.closeButton());
    this.open(this.results);
    this.results.focus({ preventScroll: true });
    this.results.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
}
