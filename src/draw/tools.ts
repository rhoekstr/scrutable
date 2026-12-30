// The table switch, the Info button and the Menu on every chart.
import type { Result } from "../check/check508.ts";
import { button, html, newId, svg } from "./dom.ts";

const line = (x1: number, y1: number, x2 = x1, y2 = y1) => svg("line", { x1, y1, x2, y2 });
export const icon = (...parts: SVGElement[]) => svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, ...parts);
/** A grid, an i in a circle, arrows to two corners, and three dots. */
const GRID = () => icon(svg("rect", { x: 3.5, y: 5, width: 17, height: 14, rx: 2 }), svg("path", { d: "M3.5 10h17M3.5 14.5h17M9.5 10v9" }));
const FULL = () => icon(svg("path", { d: "M14 4.5h5.5V10M19.5 4.5L14 10M10 19.5H4.5V14M4.5 19.5L10 14" }));
const INFO = () => icon(svg("circle", { cx: 12, cy: 12, r: 9 }), line(12, 11, 12, 16.5), line(12, 7.75)), DOTS = () => icon(line(5, 12), line(12, 12), line(19, 12));

export type Needs = {
  title: string;
  /** What the Info panel says, as names and text. */
  info(): [string, string][];
  /** Menu choices. Each one returns what happened, in words. */
  actions: [name: string, act: () => string | Promise<string>, kind?: "download" | "moving"][];
  /** Shows the table in place of the chart, or the chart again. */
  showTable(on: boolean): void;
  /** Shows the chart as large as the window, or puts it back. */
  toggleFull(): void;
  check(): Result[];
  /** Says something in the dashboard's one status line. */
  say(text: string): void;
};

/** What the Menu may offer. Copying is always there. */
export type Offers = { downloads: boolean; /** Pictures that move, where there's a chart that does. */ moving: boolean; check: boolean };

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
  private downloads: { item: HTMLElement; kind: "download" | "moving" }[] = [];
  private checkItem: HTMLElement;
  private done = html("span", { class: "soft", "aria-hidden": "true" });

  constructor(needs: Needs) {
    this.needs = needs;
    const { title, actions } = needs, ids = [newId(), newId()] as const;
    // Clicking a panel's text puts focus in it, so Escape still closes it.
    this.info = html("div", { class: "panel", id: ids[0], role: "region", tabindex: -1, "aria-label": `Info: ${title}`, hidden: true });
    this.results = html("div", { class: "panel", role: "region", tabindex: -1, "aria-label": `508 check: ${title}`, hidden: true });
    const items = actions.map(([name, act, kind]) => {
      const item = html("li", {}, button(() => void this.run(act), {}, name));
      if (kind) this.downloads.push({ item, kind });
      return item;
    });
    this.checkItem = html("li", {}, button(() => this.showCheck(), {}, "Check 508"));
    this.menu = html("ul", { class: "menu", id: ids[1], "aria-label": `Menu: ${title}`, hidden: true }, ...items, this.checkItem);
    const opens = (word: string, picture: Element, id: string, act: () => void) => button(act, { class: "icon", title: word, "aria-label": `${word}: ${title}`, "aria-expanded": "false", "aria-controls": id }, picture);
    this.infoButton = opens("Info", INFO(), ids[0], () => this.open(this.info.hidden ? this.info : undefined));
    this.menuButton = opens("Menu", DOTS(), ids[1], () => this.open(this.menu.hidden ? this.menu : undefined));
    const table: HTMLButtonElement = button(() => {
      const on = table.getAttribute("aria-pressed") !== "true";
      table.setAttribute("aria-pressed", String(on));
      table.title = on ? "Show as a chart" : "Show as a table";
      needs.showTable(on);
    }, { class: "icon", title: "Show as a table", "aria-label": `Table: ${title}`, "aria-pressed": "false" }, GRID());
    this.fullButton = button(() => needs.toggleFull(), { class: "icon", title: "Full size", "aria-label": `Full size: ${title}`, "aria-pressed": "false" }, FULL());
    this.bar = html("div", { class: "tools" }, this.done, table, this.infoButton, this.fullButton, this.menuButton, this.menu);
    this.panels = html("div", { class: "panels" }, this.info, this.results);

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

  /** Shows only the choices the app and its page allow. */
  offer({ downloads, moving, check }: Offers) {
    const items = [{ item: this.checkItem, on: check }, ...this.downloads.map(({ item, kind }) => ({ item, on: downloads && (kind === "download" || moving) }))];
    if (items.every(({ item, on }) => item.hidden === !on)) return;
    this.open(); // Focus can't stay on a choice that's going away.
    for (const { item, on } of items) item.hidden = !on;
  }

  /** The button moves with the chart, so focus follows it. */
  setFull(on: boolean) {
    this.fullButton.setAttribute("aria-pressed", String(on));
    this.fullButton.title = on ? "Back to its place" : "Full size";
    this.fullButton.focus({ preventScroll: true });
  }

  /** Keeps the Info panel in step with the chart. An old 508 check goes away, because the chart has changed. */
  update() {
    this.done.textContent = "";
    if (!this.results.hidden) this.open();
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
    try { said = await act(); } catch (error) { console.error(error); said = "That didn't work. The browser may not allow it here"; }
    this.needs.say(said);
    this.done.textContent = said;
  }

  private showCheck() {
    this.open();
    const found = this.needs.check(), words = { failed: "Failed", person: "For a person to test", fixed: "Fixed", passed: "Passed" } as const;
    const kinds = (Object.keys(words) as Result["result"][]).map(kind => ({ kind, all: found.filter(r => r.result === kind) })).filter(k => k.all.length);
    const list = (all: Result[]) => html("ul", {}, ...all.map(r => html("li", {}, html("strong", {}, r.rule), `. ${r.detail} `, html("span", { class: "soft" }, `${r.standard}${r.in508 ? "" : ", beyond Section 508"}`))));
    this.results.replaceChildren(
      html("p", {}, html("strong", {}, "508 check: "), kinds.map(({ kind, all }) => `${all.length} ${words[kind].toLowerCase()}`).join(", "), "."),
      html("p", { class: "soft" }, "This checks one chart. It leaves out zoom, narrow screens, wider text and announcements, which take the whole dashboard. Passing doesn't prove that a chart meets Section 508. People still have to test it."),
      ...kinds.map(({ kind, all }) => html("details", { open: kind !== "passed" }, html("summary", {}, `${words[kind]} (${all.length})`), list(all))),
      this.closeButton());
    this.open(this.results);
    this.results.focus({ preventScroll: true });
    this.results.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
}
