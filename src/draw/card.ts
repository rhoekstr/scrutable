// What every card on a dashboard has: a title, its buttons, a table in place of the chart, and what it copies and downloads.
import type { Result } from "../check/check508.ts";
import type { TableSpec } from "../data/table.ts";
import { button, html, newId, tableParts, scrollBack } from "./dom.ts";
import { copyMarkdown, copyPng, copyTable, download, toCsv, type Cell, type Named } from "./export.ts";
import { KINDS } from "./kinds.ts";
import { settle, type Moves } from "./motion.ts";
import { copyPicture, toMovingGif, toPng, toSvg } from "./picture.ts";
import { Tip, type Pointed, type Spot, type Words } from "./tip.ts";
import { labelsWith } from "./titles.ts";
import { Tools, type FilterWords, type Offers } from "./tools.ts";
import type { AnyView } from "./view.ts";
import { readSource } from "./words.ts";
/** How tall a chart is, next to its usual height. */
export const HEIGHTS = { short: 0.7, medium: 1, tall: 1.5 };
/** How many rows show at first, and how many more each press adds. */
const FIRST = 10, MORE = 50;

/** A chart that fills the window grows up to this many times its usual height. */
const TALLEST = 6;

/** What a card's words, table and files say. */
export type Contents = {
  /** The first row holds the column names, and `most` stops it early. A file gets numbers in full. */
  rows(isFile: boolean, most?: number): Cell[][];
  /** How many rows there are, without the names of the columns. */
  readonly rowCount: number;
  /** How many names show, and how many there are, with the ones in "Others". */
  readonly names?: { shown: number; all: number; /** How many of them come before the first that shows. */ before: number; /** When a larger place comes first: the first name after it. */ first: string };
  /** A short table to read before that one. */
  first?(isFile: boolean): Named | undefined;
  /** What's in it, and in what unit. */
  shows(isExact: boolean): string;
  /** Where the numbers come from, for the Info panel. */
  info(): [string, string][];
  /** The main points, which only screen readers and Info get, and what would mislead people without it. */
  points: string; caveats: string;
  /** Works out again how the chart writes long numbers. */
  shorten(): void;
  /** Why there's nothing to show. */
  empty: string;
  /** The filters that are on, in words. */
  filters: string[];
};
/** What a card gets from the dashboard it's in. */
export type Shell = {
  level: number;
  /** The last date with real numbers. Projections come after it. */
  lastReal: string;
  /** The play button, when there's a chart over time. `words` goes beside it. */
  player?: ((words: HTMLElement) => HTMLElement) | undefined;
  check(card: Card): Result[];
  checkAll(): void;
  /** What its Menu shows for its setup code. */
  setup(): HTMLElement[];
  say(text: string): void;
  /** Called when the chart and its table trade places, or one of them gets longer or shorter. */
  changed(): void;
  clearFilters(): void;
  /** For a chart that can have a long list of names: shows this many of them, counting "Others". The chart and its table then both have them. */
  showNames?: ((most: number, above: number | undefined) => Promise<void>) | undefined;
  /** Shows the card as large as the window, or puts it back. */
  toggleFull(card: Card): void;
};
/** What's in the middle of a card. */
export type Drawn = { element: Element; key?: HTMLElement | undefined; pointed?: Pointed | undefined; read(spot: Spot): Words; hasFirst: boolean };

const many = (count: number) => count.toLocaleString("en-US");
export abstract class Card {
  readonly element: HTMLElement;
  readonly spec: AnyView;
  protected drawn: Element;
  protected tip: Tip | undefined;
  protected momentWords = html("span", { class: "soft" });
  /** The date that's marked on it, in words. */
  protected marked = "";
  protected tall: number;
  /** The most rows or names that show. */
  protected showing = FIRST;
  /** How many more show before the ones around a chosen name. It's undefined for a list that starts at the top. */
  private showingAbove: number | undefined;
  private above: HTMLButtonElement;
  protected more: HTMLButtonElement;
  private showNames: Shell["showNames"];
  private key: HTMLElement | undefined;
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
  protected source: TableSpec;
  protected tools: Tools;
  private allowed?: Offers;
  protected heading: HTMLElement;
  /** What its marks are, and what would mislead people without it. */
  protected notesBox: HTMLElement;
  /** Its title now, which can follow the filters. */
  title: string;
  /** Changes the title in each of its labels. */
  private labels?: ((now: string) => void)[];

  protected abstract readonly contents: Contents;
  /** The one number it shows, in words. Empty when it shows more. */
  get spoken() { return ""; }
  /** Draws it again, for a change that text sizes depend on, such as the font. */
  redraw() { this.contents.shorten(); this.draw(); this.write(); this.tip?.update(); }
  protected abstract draw(moves?: Moves): void;

  constructor(spec: AnyView, source: TableSpec, { level, player, check, checkAll, setup, say, changed, clearFilters, showNames, toggleFull }: Shell, now: Drawn) {
    const { element: drawn, key, hasFirst } = now;
    this.spec = spec; this.title = spec.title; this.source = source; this.drawn = drawn; this.key = key; this.tall = HEIGHTS[spec.height ?? "medium"];
    this.showNames = showNames;
    if (this.lists) this.showing = this.kind.most!;
    this.tip = this.tipFor(this.now = now); // The same one, or coming back to it would give it a second tooltip.
    const id = newId();
    this.tableBox = html("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": `Table: ${spec.title}`, hidden: true }, ...(hasFirst ? [this.firstTable] : []), this.table);
    /** Shows as much of its list as it should now, and says how much that is. `settle` keeps people's place. */
    const page = async (settle: () => void) => {
      if (this.lists) {
        try { await showNames!(this.showing, this.showingAbove); } catch { return; } // The dashboard says what went wrong.
      } else {
        this.tableIsOld = true;
        if (this.showsTable) this.fillTable(); else this.redraw();
        this.writeMore();
      }
      settle();
      const { shown, all, what } = this.pageNow;
      say(`Showing ${many(shown)} of ${many(all)} ${what}`);
      changed();
    };
    this.more = button(async () => {
      const { shown: had, all: has, before, least } = this.pageNow, wasAll = before + had >= has, next = this.showing + MORE;
      // The last press leaves room for names that only have rows on other dates.
      this.showing = wasAll ? least : next >= has ? next + MORE : next;
      if (wasAll) this.showingAbove = undefined; else if (before) this.showingAbove ??= 0;
      // The button moves when rows come or go, so people keep it in sight.
      await page(() => { if (wasAll) this.more.scrollIntoView({ block: "nearest", behavior: "instant" }); });
    }, { class: "small more" });
    this.above = button(async () => {
      // What people were looking at stays where it is, and the new ones come in over it.
      const first = this.showsTable ? this.table.querySelector<HTMLElement>("tbody th")! : this.drawn.querySelector<HTMLElement>("li:not([data-over]) button")!, top = () => first.getBoundingClientRect().top, was = top();
      this.showingAbove = (this.showingAbove ?? 0) + MORE;
      await page(() => { scrollBack(first, top() - was); if (this.above.hidden) (this.showsTable ? this.more : first).focus({ preventScroll: true }); });
    }, { class: "small above", hidden: true });
    this.heading = html(`h${level}` as "h3", { class: "name", id }, spec.title);
    const save = (file: Blob, ending: string, extra = "") => { download(file, this.title + extra, source.asOf, ending); return `The ${ending.toUpperCase()} file is ready`; };
    this.tools = new Tools({
      title: () => this.title, say, info: () => this.contents.info(), check: () => { this.fillTable(); return check(this); }, checkAll, setup, showTable: on => { this.showTable(on); changed(); }, clearFilters, toggleFull: () => toggleFull(this),
      actions: [
        ["Copy picture", async () => { await copyPng(toPng(this.picture())); return "Picture copied"; }],
        ["Copy table", async () => { await copyTable(this.rows(), this.notes(), this.contents.first?.(false)); return "Table copied"; }],
        ["Copy as Markdown", async () => { await copyMarkdown(this.rows(), this.notes(), this.contents.first?.(false)); return "Markdown copied"; }],
        ["Download picture (PNG)", async () => save(await toPng(this.picture()), "png"), "download"],
        ["Download picture (SVG)", () => save(toSvg(this.picture()), "svg"), "download"],
        ["Download moving picture (GIF)", async () => save(await toMovingGif(this.picture()), "gif"), "moving"],
        ["Download moving picture (SVG)", () => save(toSvg(this.picture(), true), "svg", " moving"), "moving"],
        ["Download numbers (CSV)", () => save(toCsv(this.contents.rows(true), this.notes(), this.contents.first?.(true)), "csv"), "download"],
      ],
    });
    this.table.classList.toggle("dated", KINDS[spec.kind].eachDate);
    this.notesBox = html("div", { class: "notes" }, key, this.summary, player?.(this.momentWords));
    this.element = html("section", { class: "view", "data-view": spec.kind, "data-width": spec.width, "aria-labelledby": id },
      html("div", { class: "head" }, this.heading, this.tools.bar), this.tools.panels, this.about, this.above, drawn, this.tableBox, this.more, this.notesBox, this.tip?.element);
    this.more.hidden = true;
    this.setTall(this.tall);
  }

  /** The chart in it now, and the tooltip of every one it has had. */
  private now: Drawn;
  private tips = new Map<Drawn, Tip | undefined>();
  private tipFor(drawn: Drawn) {
    const { element, pointed, read } = drawn, { tooltip } = this.spec;
    if (this.tips.has(drawn)) return this.tips.get(drawn);
    if (tooltip === "none") pointed?.slider?.remove();
    const tip = pointed && tooltip !== "none" ? new Tip(element, pointed, tooltip === "all", read) : undefined;
    element.classList.add("chart");
    this.tips.set(drawn, tip);
    return tip;
  }
  /** Puts another chart in place of the one that's there. */
  protected swap(next: Drawn) {
    if (next === this.now) return;
    this.tip?.close();
    const tip = this.tipFor(next);
    next.element.toggleAttribute("hidden", this.showsTable);
    this.drawn.replaceWith(next.element); if (next.key) this.key?.replaceWith(next.key); if (tip) this.tip?.element.replaceWith(tip.element);
    this.now = next; this.drawn = next.element; this.key = next.key; this.tip = tip;
  }
  /** What kind of chart it has now. A map stack can have bars. */
  protected get kind() { return KINDS[this.spec.kind]; }
  /** Whether it's a list of names that can get longer. */
  private get lists() { return !!this.showNames && !!this.kind.grows; }
  private turned: [number, number | undefined][] = [];
  /** How much of each layer's list shows stays as people left it. */
  protected turnPage(from: number, to: number) {
    if (from === to) return;
    this.turned[from] = [this.showing, this.showingAbove];
    [this.showing, this.showingAbove] = this.lists ? this.turned[to] ?? [this.kind.most!, undefined] : [FIRST, undefined];
  }

  protected get showsTable() { return !this.tableBox.hidden; }

  /** Draws new numbers, and everything around the chart. */
  protected update(moves?: Moves) {
    this.draw(this.showsTable ? undefined : moves);
    const { points, caveats, empty } = this.contents;
    this.write();
    this.summary.dataset.summary = empty && "empty";
    this.points.textContent = points + (points && caveats && " ");
    this.caveats.textContent = caveats;
    this.summary.classList.toggle("said", !caveats);
    this.summary.hidden = !points && !caveats;
    this.tableIsOld = true;
    if (this.showsTable) this.fillTable();
    this.writeMore();
    this.tools.update();
    this.tip?.update();
  }
  /** Whether there's a button for more rows. A table always has one, when it's long. */
  protected get pages() { return this.showsTable || this.lists; }
  /** How much of its list shows, and how long the list can be without a button. */
  private get pageNow() {
    const { names, rowCount } = this.contents;
    return this.lists ? { ...names!, what: "names", least: this.kind.most! } : { shown: Math.min(this.showing, rowCount), all: rowCount, before: 0, first: "", what: "rows", least: FIRST };
  }
  private writeMore() {
    const { shown, all, before, first, what, least } = this.pageNow, after = all - before - shown;
    this.more.hidden = !this.pages || all <= least || !after && shown < least;
    this.above.hidden = !before; this.above.textContent = `Show more ${what} above ${first && `${first} `}(${many(before)})`;
    this.element.classList.toggle("long", !this.more.hidden && shown > least);
    this.more.textContent = !after ? `Show fewer ${what}` : before ? `Show more ${what} below (${many(after)})` : `Show more ${what} (${many(shown)} of ${many(all)})`;
  }
  /** Says what the chart or its table shows. */
  protected write() { this.about.textContent = this.contents.shows(this.showsTable); }

  /** `moving` is true when motion is on. What doesn't move, such as a table, has no moving picture. */
  offer(offers: Offers) {
    this.allowed = offers;
    this.tools.offer({ ...offers, moving: offers.moving && this.kind.moves && this.tableBox.hidden === true });
  }

  /** What every file and copy carries with it. */
  private notes(isExact = true): [string, string][] {
    return [["Title", this.title], ["Shows", this.contents.shows(isExact)], ["Filters", this.contents.filters.join("; ") || "None"],
      ...(this.summary.textContent ? [["Summary", this.summary.textContent] as [string, string]] : []),
      ...(this.marked ? [["Date marked", this.marked] as [string, string]] : []),
      ["Source", readSource(this.source)]];
  }

  private picture() {
    this.tip?.close(); // Its mark is drawn on the chart.
    settle(this.element.getRootNode() as ShadowRoot);
    const notes = this.notes(!this.tableBox.hidden), text = (name: string) => `${name}: ${notes.find(([n]) => n === name)![1]}`;
    const foot = html("p", { class: "soft" }, `${this.marked && `${text("Date marked")}. `}${text("Filters")}. ${text("Source")}`);
    const showing = this.tableBox.hidden ? [this.drawn, ...this.key ? [this.key] : []] : [...(this.firstTable.isConnected ? [this.firstTable] : []), this.table], rows = this.contents.rowCount;
    if (this.pages && !this.lists && this.showing < rows) foot.prepend(`First ${many(this.showing)} of ${many(rows)} rows. `);
    this.element.append(foot); // Laid out with the chart for an instant, and never seen.
    try {
      return copyPicture([this.heading, this.about, ...showing, this.summary, foot], getComputedStyle(this.element).backgroundColor, this.title, notes.slice(1).map(([name]) => text(name)).join(" "));
    } finally { foot.remove(); }
  }

  private rows(most?: number) { return this.contents.rows(false, most) as string[][]; }

  protected showTable(on: boolean) {
    this.tableBox.hidden = !on;
    if (this.allowed) this.offer(this.allowed);
    this.write();
    this.drawn.toggleAttribute("hidden", on);
    // A hidden chart has no width, so it's drawn again when it comes back.
    if (on) { this.tableIsOld = true; this.fillTable(); } else this.redraw();
    this.writeMore();
  }

  /** The table is only built when it's showing, because it can be long. */
  fillTable() {
    if (!this.tableIsOld) return;
    this.tableIsOld = false;
    const first = this.contents.first?.(false);
    if (first) this.firstTable.replaceChildren(...tableParts(`${first.name}: ${this.title}`, first.rows as string[][]));
    const all = this.contents.rowCount, rows = this.rows(this.lists ? undefined : this.showing);
    const caption = `${this.title}. ${this.contents.shows(true)}${rows.length <= all ? ` First ${many(rows.length - 1)} of ${many(all)} rows.` : ""}`, old = [...this.table.rows];
    if (old.length !== rows.length || old.some((row, i) => row.cells.length !== rows[i]!.length)) { this.table.replaceChildren(...tableParts(caption, rows)); return; }
    // The same shape, so only the words that changed are written.
    this.table.caption!.textContent = caption;
    old.forEach((row, i) => [...row.cells].forEach((cell, k) => { if (cell.textContent !== rows[i]![k]) cell.textContent = rows[i]![k]!; }));
  }
  /** An open tooltip listens to the whole page, so it closes before the chart goes away. */
  leave() { this.tip?.close(); this.tools.leave(); }
  resize() { this.redraw(); }
  /** Everything in it that can have its title in a label. */
  protected get roots(): Element[] { return [this.element]; }
  /** Takes a title that follows the filters. The first time comes before anything is drawn. */
  retitle(title: string) {
    this.labels ??= labelsWith(this.spec.title, this.roots);
    if (title === this.title) return;
    this.title = title; this.heading.textContent = title; this.tableIsOld = true;
    for (const label of this.labels) label(title);
    this.tools.rename();
  }
  /** Fills the table when it's open and its title or numbers have changed. */
  freshen() { if (this.showsTable) this.fillTable(); }
  setFull(on: boolean) { this.tools.setFull(on); }
  /** For a card that holds others: whether one of them can be seen. */
  shows(_: Card) { return true; }
  /** For a card with words of its own that follow the filters. */
  reword(_: string) {}
  setFilters(filters: FilterWords[]) { this.tools.setFilters(filters); }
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
}
