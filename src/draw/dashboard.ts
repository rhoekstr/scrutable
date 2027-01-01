// Puts the charts on the page and keeps their filters in step.
import { columnsOf, isOthers, checkColumns, slim, specOf, type Answer, type Item, type Question } from "../data/answer.ts";
import { startCounter, type Counter } from "../data/counter.ts";
import { fail, onlyThese } from "../data/error.ts";
import { checkFilter, groupsIn, keeps, placeOf, type Filter } from "../data/filter.ts";
import type { Found } from "../data/find.ts";
import { readDate } from "../data/format.ts";
import { INCREMENTS, lengthOf, periodOf, type Increment, type Joined } from "../data/periods.ts";
import { readNotes, type Notes } from "../data/notes.ts";
import { isDated, nameGroups, table, type CodedColumn, type Input, type Rows, type Table, type TableSpec } from "../data/table.ts";
import { Checker, type Result } from "../check/check508.ts";
import { STYLE } from "../look/style.ts";
import { makeTheme, type Look, type Mode } from "../look/theme.ts";
import type { Card, Shell } from "./card.ts";
import type { FilterWords } from "./tools.ts";
import { checkTable, sayChecks } from "./checked.ts";
import { Choices } from "./choices.ts";
import { Dates } from "./dates.ts";
import { arrange, button, drawAll, html, newId, remOf, set, write } from "./dom.ts";
import { opener, type Drop } from "./drop.ts";
import { Full } from "./full.ts";
import type { Expand } from "./expand.ts";
import type { Grid } from "./grid.ts";
import { Inks, MAIN } from "./inks.ts";
import { hasLeaders, KINDS, listOf } from "./kinds.ts";
import { Moves, settle } from "./motion.ts";
import { loadFont, mapPart, partOf, partStyles, sayAlone, setupPart, type Setup } from "./parts.ts";
import { Player } from "./player.ts";
import type { Filtered } from "./reading.ts";
import type { Where } from "./stack.ts";
import { patterns } from "./texture.ts";
import { checkTitle, fillTitle, hasTags, tagsFor, type Tags } from "./titles.ts";
import { canPlay, countQuestions, hasDates, questionsFor, readView, View, type AnyView, type TitleSpec, type ViewSpec } from "./view.ts";
import { lower, readRange, readSource } from "./words.ts";

export type DashboardSpec = {
  /** It can follow the filters. `{state} population` is "All states population" until someone chooses one, and then "New Hampshire population". `state` is any column people can filter by, and `{dates}` is the dates that show. */
  title: string;
  /** The data: what `table()` made, or the same settings with `data` beside them, so a whole dashboard can be JSON. */
  table: Table | TableSpec & { data: Input | Rows };
  /** Charts, and headings between them: `{ kind: "title", title: "{state} at a glance" }`. */
  views: (ViewSpec | TitleSpec)[];
  /** Category or groups columns that get their own menu. */
  filters?: string[];
  /** A search through every name that charts can be filtered to. Without this, it shows when there are more than 20 of them. */
  find?: boolean;
  /** How long each step in the dates is: `day`, `week`, `month`, `quarter` or `year`. The Dates filter, the play button and charts over time all use it. Without this, it's the same as in the table. */
  each?: Increment;
  /** Light or dark, the accent color, the palette, patterns, contrast and movement. */
  look?: Look;
  /** What every chart's Menu has. Downloads and the 508 check are there unless you say false. The page can leave these out too, with data-downloads="off" or data-check="off". */
  menu?: { downloads?: boolean; check?: boolean;
    /** The setup code for each chart, so people can make one like it. It's off without this, and needs `import "@awrylabs/scrutable/setup"` unless you import `/all`. The page can turn it off with data-setup="off". */
    setup?: boolean };
  /** The address of scrutable-worker.js. Without it, the counting runs in the page. */
  worker?: string;
  /** The heading level for the title, from 1 to 5. It's 2 without this. */
  level?: number;
};
export type Dashboard = {
  /** Keeps only these names. An empty list turns this column's filter off. */
  filter(column: string, names: string[]): Promise<void>;
  /** Days, months, quarters or years, such as `2026-10-31`, `2026-10`, `2026-Q4` or `2026`. Ones outside the table move to the nearest ones in it. A range with no data is refused. */
  dates(from: string, to: string): Promise<void>;
  /** Turns every filter off, and shows all of the dates again. */
  clear(): Promise<void>;
  /** Changes only the settings you send, and keeps the filters. For a button that switches light and dark. */
  look(look: Look): void;
  /** Runs the 508 checker on what's showing now. Playing pauses, and a chart at full size goes back to its place first. */
  check(): Result[];
  /** Runs it, and shows the results as a table above the charts. */
  showCheck(): void;
  /** Rows sent, and rows left after adding up the ones that match. */
  rows: { sent: number; kept: number };
  /** False when the counting runs in the page, because no worker was given or it couldn't run. */
  readonly background: boolean;
  remove(): void;
};

/** One dashboard for each place on the page. A new one replaces the old one. */
const boards = new WeakMap<HTMLElement, Dashboard>();
/** Which call drew the newest dashboard in each place. A slow, older call must not replace it. */
const drawn = new WeakMap<HTMLElement, number>();
let calls = 0;
/** More than anyone can use in a menu, and enough for 27 years of days. */
const MOST_CHOICES = 10_000;
/** With more names than this, the search shows by itself. */
const MANY = 20;

/** The settings once every view has been read. */
type Ready = Omit<DashboardSpec, "views" | "table"> & { table: Table; views: AnyView[]; /** Headings, and how many charts are before each. */ heads: { title: string; at: number }[]; /** For each view, the place of the Expanding Card it's in. */ inside: (number | undefined)[]; setup?: ReturnType<Setup["make"]> };

export async function dashboard(element: HTMLElement, asked: DashboardSpec): Promise<Dashboard> {
  if (typeof element?.attachShadow !== "function") fail("The dashboard needs an element that's on the page to go in.");
  onlyThese(asked, ["title", "table", "views", "filters", "find", "each", "look", "menu", "worker", "level"], "The dashboard");
  if (typeof asked.title !== "string" || !asked.title.trim()) fail("The dashboard needs a title.");
  if (typeof asked.table !== "object" || !asked.table || !("coded" in asked.table || "data" in asked.table)) return fail("The dashboard needs a table. Make one with table(), or put data beside its columns.");
  const { data, ...described } = { data: undefined, ...asked.table }, sent = data === undefined ? asked.table as Table : table(described as TableSpec, data);
  if (!Array.isArray(asked.views) || !asked.views.length) fail("The dashboard needs at least one view.");
  if (asked.filters !== undefined && !Array.isArray(asked.filters)) fail(`The dashboard's filters is "${asked.filters}". Use a list, such as filters: ["region"].`);
  if (asked.filters?.some(name => String(name).startsWith("\0"))) fail("The dashboard's filters have a column that isn't in the table.");
  const { charts, heads, inside } = flatten(asked.views);
  let spec: Ready = { ...asked, table: sent, heads, inside, views: charts.map(v => readView(v, sent.spec)) };
  if (spec.level !== undefined && ![1, 2, 3, 4, 5].includes(spec.level)) fail("The dashboard's level must be a whole number from 1 to 5.");
  if (spec.find !== undefined && typeof spec.find !== "boolean") fail(`The dashboard's find is "${spec.find}". Use true or false.`);
  onlyThese(spec.menu ?? {}, ["downloads", "check", "setup"], "The dashboard's menu");
  for (const [name, on] of Object.entries(spec.menu ?? {})) if (on !== undefined && typeof on !== "boolean") fail(`The menu's ${name} is "${on}". Use true or false.`);
  if (spec.menu?.setup) spec.setup = (setupPart() ?? fail(`The menu's setup is ${sayAlone("setup")}`)).make({ ...spec, views: charts });
  const each = checkEach(spec);
  checkLook(spec.look, spec.table); // Finds mistakes before anything is drawn.
  if (spec.views.some(v => v?.layers)) spec = { ...spec, ...partOf("map")?.map!.withLayers(spec.views, spec.table) };
  for (const v of spec.views) if (v.follow && !v.follows) fail(`"${v.title}" has follow: true, and there's no Map Stack on this dashboard with its places. Leave it out, or split it by the same column as the map.`);
  spec = spec.views.reduce((spec, v, i) => { const made = partOf(v.kind)?.derive?.(v, spec.table); return made ? { ...spec, table: made.table, views: spec.views.with(i, made.view) } : spec; }, spec);
  const call = ++calls, menus = spec.filters ?? [], asks = spec.views.map((v, i) => { const card = spec.inside[i], by = spec.views[card!]?.by, own = questionsFor(v, spec.table); return by ? own.map((q): Question => ({ ...q, within: { key: rowKey(card!), by } })) : own; }), questions = asks.flat(), whole = spec.table;
  // It also refuses columns that aren't there. The chart with the mistake comes first.
  asks.forEach((own, i) => { try { checkColumns(whole, own); } catch (error) { fail(`"${spec.views[i]!.title}": ${(error as Error).message}`); } });
  const slimmed = slim(whole, questions, menus);
  spec = { ...spec, views: spec.views.map(v => partOf(v.kind)?.map?.withSpots(v, whole) ?? v), table: slimmed };
  /** What titles can ask about: everything people can filter by. */
  const tags = tagsFor([...new Set([...menus, ...spec.views.flatMap(splitBy)])].map(column => [column, whole.spec.columns[column]!.label]));
  for (const { title, text, kind, steps } of [spec, ...heads, ...spec.views] as { title: string; text?: string; kind?: string; steps?: unknown }[]) { checkTitle(title, tags, isDated(whole.spec), "title", !!steps || kind === "bars"); if (text) checkTitle(text, tags, isDated(whole.spec), "text"); }
  const [counter] = await Promise.all([startCounter(spec.table, questions, menus, each, spec.worker), loadFont()]);
  try {
    if ((drawn.get(element) ?? 0) > call) throw new DOMException("A newer dashboard took this one's place.", "AbortError");
    const length = new Set(spec.table.coded[spec.table.spec.date]!.names.map(date => periodOf(date, each ?? "day"))).size; // Projected dates count too, because a chart draws every one.
    if (length > MOST_CHOICES) fail(`The table has ${length} dates, and a dashboard can have up to ${MOST_CHOICES}. Join them with each: "month" or each: "year".`);
    for (const column of menus) if (spec.table.coded[column]!.names.length > MOST_CHOICES) fail(`"${column}" has too many names for a menu, which can list up to ${MOST_CHOICES}.`);
    for (const { title, by, columns } of spec.views) if (columns && by && spec.table.coded[by]!.names.length > MOST_CHOICES) fail(`"${title}" has ${spec.table.coded[by!]!.names.length} names, and it can have up to ${MOST_CHOICES}. Split it by something with fewer.`);
    const notes = spec.views.map(v => v.description === undefined ? undefined : readNotes(whole, v.description, v.by, KINDS[v.kind].eachDate, each));
    boards.get(element)?.remove();
    const { api } = new Board(element, spec, counter, menus, notes, tags);
    boards.set(element, api); drawn.set(element, call);
    return api;
  } catch (error) { counter.stop(); throw error; }
}

/** How long the dates are joined, or nothing when the table's already are. */
function checkEach({ each, table: { spec, coded }, views }: Ready): Joined | undefined {
  if (each !== undefined && !INCREMENTS.includes(each)) fail(`The dashboard's each is "${each}". Use ${listOf([...INCREMENTS])}.`);
  if (each !== undefined && !isDated(spec)) fail(`The dashboard has each: "${each}", which joins dates, and the table has none. Leave it out.`);
  const own = lengthOf(coded[spec.date]!.names[0]!), least = each ?? own, isShort = (name: Increment, than: Increment) => INCREMENTS.indexOf(name) < INCREMENTS.indexOf(than);
  for (const [what, name] of [["The dashboard", each], ...views.map(view => [`"${view.title}"`, INCREMENTS.find(name => name === view.each)] as const)] as const) {
    if (!name) continue;
    if (isShort(name, own)) fail(`${what} has each: "${name}", and the table's dates are months. Use month, quarter or year, or send days.`);
    if (isShort(name, least)) fail(`${what} has each: "${name}", which is shorter than the dashboard's "${least}". Leave it out, or use a longer one.`);
  }
  return each === own || each === "day" ? undefined : each;
}

function checkLook(look: Look | undefined, { spec: { columns } }: Table) {
  makeTheme(look, "light");
  for (const column of Object.keys(look?.colors ?? {})) if (!Object.hasOwn(columns, column) || !["category", "groups"].includes(columns[column]!.type)) fail(`The look has colors for "${column}", which isn't a category or groups column.`);
}

/** Puts every chart in one list, with the ones in an Expanding Card after it, and takes the headings out from between them. */
function flatten(views: DashboardSpec["views"]) {
  const charts: ViewSpec[] = [], heads: Ready["heads"] = [], inside: Ready["inside"] = [];
  const add = (view: ViewSpec) => view && typeof view === "object" ? charts.push(view) - 1 : fail("One of the views is empty. Take it out.");
  for (const view of views) {
    if (view?.kind !== "title") {
      const at = add(view);
      // A card with a mistake in this is refused when it's checked.
      if (view.kind === "expand" && Array.isArray(view.views)) for (const one of view.views) inside[add(one)] = at;
      continue;
    }
    if (typeof view.title !== "string" || !view.title.trim()) fail("A view with the kind \"title\" is a heading, so it needs a title.");
    onlyThese(view, ["kind", "title"], `The heading "${view.title}"`);
    heads.push({ title: view.title, at: charts.length });
  }
  if (!charts.length) fail("The dashboard needs at least one chart.");
  return { charts, heads, inside };
}

/** What a card's questions and the filter that opens its row are both called. */
const ROW = "\0row ", rowKey = (card: number) => ROW + card, isRow = (f: Filter) => f.kind === "keep" && f.column.startsWith(ROW);
/** Every column it's split by, in its small charts too. */
const splitBy = (view: AnyView) => [...(view.steps ? [] : columnsOf(view)), ...[...view.columns ?? [], ...view.steps ?? []].flatMap(columnsOf)];
/** Whether it shows dates, so it gets a play button. An Expanding Card with only one row goes without. */
const isOverTime = (view: AnyView) => (view.kind !== "expand" || !!view.by) && (canPlay(view) || !!view.columns?.some(hasDates));

class Board {
  readonly api: Dashboard;
  private root: ShadowRoot;
  private board: HTMLElement;
  private status = html("p", { role: "status", class: "soft" });
  private title: HTMLElement;
  private heads: { title: string; at: number; element: HTMLElement }[];
  private tags: Tags;
  private active = html("div", { class: "active" });
  private menus = new Map<string, { list: Choices; say(words: string): void }>();
  private dates: Dates;
  private search: Choices | undefined;
  /** The filters in the list, one for each column. Each is made once and kept. */
  private parts = new Map<string, { element: HTMLElement; remove: HTMLElement; list?: Choices }>();
  /** The rest of that list: the dates' filter, the button that clears them all, and what it says when none are on. */
  private datesOff = button(() => this.quietly(this.change({ kind: "dates", ...this.allDates })), {});
  private clearAll = button(() => this.quietly(this.clear()), { class: "plain" }, "Clear all");
  private nothing = html("span", { class: "soft" });
  private views: (View | Grid)[] = [];
  /** A small chart that's open as a whole one. `show` gives it the newest numbers. */
  private opened?: { view: View; show(moves?: Moves): void } | undefined;
  /** The columns people can filter by. */
  private coded: Record<string, CodedColumn> = {};
  /** The filters in the list over the charts, to know when it has to change. */
  private listed = "";
  /** The filters that are on. The menus, buttons and charts all follow this. */
  private chosen = new Map<string, Set<string>>();
  private range: { from: string; to: string };
  /** The one date that charts show when they aren't over time. Without one, they show the whole range. */
  private moment: string | undefined;
  /** For map stacks, the part that shows, and the filters it was for. */
  private placed: { key: string; wheres: (Where | undefined)[] } = { key: "", wheres: [] };
  private player = new Player({
    dates: () => this.counter.dates.filter(d => d >= this.range.from && d <= this.range.to), now: () => this.moment, step: () => this.spec.each ?? "date", isStill: () => this.board.hasAttribute("data-still"),
    go: date => this.change({ kind: "moment", at: date }),
    changed: isPlaying => { if (isPlaying) { this.closeReport(); this.announce("Playing. Press Pause to stop on a date."); } else if (!this.removed) { this.say(); this.repairSoon(); void this.hold(); } },
  });
  private waiting = new Map<string, Filter>();
  private working: Promise<void> | undefined;
  /** For each card with a row that someone wants open, its name. It opens once its charts are counted. */
  private opening = new Map<number, string>();
  private checker: Checker;
  private full = new Full(this.status);
  /** The results of checking every chart, until the filters, dates or look change. */
  private report = html("div", { class: "panel", role: "region", tabindex: -1, "aria-label": "508 check of every chart", hidden: true });
  /** What had focus before the results showed, so it can go back there. */
  private cameFrom: HTMLElement | null = null;
  private repairing = 0;
  private removed = false;
  /** The cards that are off the screen. They go right to where they belong, because nobody would see them move. */
  private away = new Set<Element>();
  private sight = new IntersectionObserver(seen => { for (const { target, isIntersecting } of seen) if (isIntersecting) this.away.delete(target); else this.away.add(target); }, { rootMargin: "25%" });
  /** The newest answers for each view. Small charts have one for each column. */
  private answers: Answer[][];
  private spec: Ready;
  private counter: Counter;

  /** How the names in each column look, in every chart that's split by it. */
  private inks = new Map<string, Inks>();
  /** How each number looks, in every chart of several numbers. */
  private numberInks = new Inks();
  /** What the console has already said. */
  private told = new Set<string>();
  private device = { dark: matchMedia("(prefers-color-scheme: dark)"), contrast: matchMedia("(prefers-contrast: more)"), still: matchMedia("(prefers-reduced-motion: reduce)") };
  constructor(element: HTMLElement, spec: Ready, counter: Counter, menus: string[], notes: (Notes | undefined)[], tags: Tags) {
    this.spec = spec; this.tags = tags; this.counter = counter; this.answers = this.byView(counter.first); this.range = this.allDates;
    const { columns } = spec.table.spec, level = spec.level ?? 2, { dates } = counter;
    for (const column of [...menus, ...spec.views.flatMap(splitBy)]) this.coded[column] = spec.table.coded[column]!;
    for (const column of spec.views.flatMap(splitBy)) this.inks.set(column, new Inks());

    this.dates = new Dates(dates, ({ from, to }) => { if (!this.removed) this.quietly(this.pickDates(from, to)); });
    const others = menus.map(column => {
      const { button, label, say } = opener(columns[column]!.label), list = this.choicesOf([column], columns[column]!.label, button);
      this.menus.set(column, { list, say });
      return html("div", { class: "field" }, label, list.element);
    });
    const named = Object.keys(this.coded), hasMany = named.reduce((sum, column) => sum + this.namesIn(column).length, 0) > MANY;
    if (named.length && (spec.find ?? hasMany)) {
      const id = newId(), field = html("input", { id, type: "search", class: "find", autocomplete: "off", spellcheck: "false", enterkeyhint: "search" });
      this.search = this.choicesOf(named, "Names found", field);
      others.push(html("div", { class: "field" }, html("label", { for: id }, "Find a name"), this.search.element));
    }
    this.title = html(`h${level}` as "h2", { class: "title" }, spec.title);
    this.heads = spec.heads.map(head => ({ ...head, element: html(`h${level + 1}` as "h3", { class: "heading" }, head.title) }));
    this.nothing.textContent = `Showing all.${spec.views.some(v => columnsOf(v).length) ? " Choose a name in a chart to filter." : ""}`;

    this.views = spec.views.map((v, i) => {
      const shell = this.shellFor(i, () => this.views[i]?.title ?? v.title, isOverTime(v), Number(spec.heads.some(h => h.at <= i)) + Number(spec.inside[i] !== undefined)), splits = (v.steps ?? [v]).flatMap(columnsOf).map(column => this.splitFor(column, i));
      if (v.columns) return new (partOf(v.kind)!.grid!.Grid)(v, spec.table.spec, { ...shell, split: splits[0]!, row: { count: name => { this.opening.set(i, name); this.wait({ kind: "keep", column: rowKey(i), names: [name] }); this.quietly(this.catchUp()); }, full: this.full, draw: isStill => this.show(false, i, isStill), changed: () => { this.closeReport(); this.player.leave(); this.repairSoon(); } }, splitOf: name => ({ ...this.splitFor(name, i), label: columns[name]!.label, kept: this.keptIn(name) }), open: (column, name) => this.open(i, column, name) });
      return new View(v, spec.table.spec, { ...shell, showNames: (most, above) => { this.closeReport(); return this.change({ kind: "most", question: this.firstOf(i) + (this.placed.wheres[i]?.step ?? 0), most, above }); }, notes: notes[i], splits, goTo: step => this.quietly(this.goUp(v.steps!, step)), ink: item => v.values ? this.numberInks.of(item, i) : this.inkOf(i) });
    });
    this.board = html("div", { class: "board", lang: "en", dir: "ltr", tabindex: -1 },
      this.title,
      html("div", { class: "filters", role: "group", "aria-label": "Filters" }, ...(dates.length > 1 ? [this.dates.field] : []) /* With only one date, there's nothing to choose. */, ...others, this.active),
      this.report, html("div", { class: "views" }, ...[...this.views.map(v => v.element), undefined].flatMap((view, i) => [...this.heads.filter(h => h.at === i).map(h => h.element), ...(view ? [view] : [])])),
      html("p", { class: "soft foot" }, `Source: ${readSource(spec.table.spec)}`), this.status, this.full.dialog, patterns());
    spec.inside.forEach((row, i) => { if (row !== undefined) (this.views[row] as Expand).add(this.views[i]!); }); // Out of the page's own list, and into the card's.

    this.root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    const style = new CSSStyleSheet();
    style.replaceSync([STYLE, ...partStyles()].join(""));
    this.root.adoptedStyleSheets = [style];
    this.root.replaceChildren(this.board);
    // Safari takes focus away from a button that's pressed. Then Escape would miss what the button opened, and closing it would lose people's place.
    // More rows can move a list under the pointer, so the second half of a double click doesn't choose what's there now.
    let wasMore = false;
    for (const type of ["mousedown", "click"] as const) this.board.addEventListener(type, event => {
      const isMore = !!(event.target as Element).closest(".more");
      if (event.detail < 2) wasMore = isMore;
      else if (wasMore && !isMore) { event.preventDefault(); event.stopPropagation(); }
    }, { capture: true });
    this.board.addEventListener("mousedown", event => {
      const pressed = (event.target as Element).closest("button");
      if (pressed && !event.button) setTimeout(() => {
        const { activeElement } = this.root; // Something else may have it by now, and keeps it.
        if (pressed.isConnected && pressed !== activeElement && (!activeElement || activeElement.contains(pressed))) pressed.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      });
    });
    this.checker = new Checker(this.root, () => { this.cards.forEach(v => v.resize()); this.drops.forEach(d => d.place()); });

    const recolor = () => { this.closeReport(); this.color(); this.cards.forEach(v => v.redraw()); this.checker.repair(); awaitFont(); };
    this.report.addEventListener("keydown", event => { if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); this.closeReport(); } });
    this.color();
    this.show();
    this.showFilters();
    this.checker.repair();
    // The device and the page can both change their minds while the charts are showing.
    const asked = Object.values(this.device), page = new MutationObserver(recolor);
    asked.forEach(a => a.addEventListener("change", recolor));
    page.observe(document.documentElement, { attributeFilter: ["data-contrast", "data-motion", "data-textures", "data-downloads", "data-check", "data-setup"] });
    // The page's own font can arrive after the charts are drawn, and its letters aren't the same width.
    let fontSoon = 0;
    const drawFont = () => { if (this.spec.look?.font && !this.removed) { this.cards.forEach(v => v.redraw()); this.full.fit(); this.repairSoon(); } }, newFont = () => { clearTimeout(fontSoon); fontSoon = window.setTimeout(drawFont); };
    document.fonts.addEventListener("loadingdone", newFont);
    // Safari never says so, but it does keep this promise. The others do both, so the timer draws once for the two.
    const awaitFont = () => { if (document.fonts.status === "loading") void document.fonts.ready.then(newFont); };
    awaitFont();
    const wide = () => parseFloat(getComputedStyle(this.board).width);
    let width = wide(), rem = remOf();
    const resize = new ResizeObserver(() => {
      if (Math.abs(wide() - width) < 0.5 && remOf() === rem) return; // The observer also calls once as it starts, when nothing has changed.
      width = wide(); rem = remOf(); // The report stays, because it can bring a scroll bar with it, and people zoom in to read it.
      this.seen.forEach(v => v.resize()); this.drops.forEach(d => d.place());
      this.repairSoon();
    });
    // The title is as wide as the board, and drawing never changes its height, so this isn't called again for its own work.
    resize.observe(this.board.querySelector(".title")!);
    this.views.forEach(v => this.sight.observe(v.element));

    this.api = {
      filter: async (column, names) => this.keep(column, names),
      dates: async (from, to) => isDated(this.spec.table.spec) ? this.pickDates(from, to) : fail("The table has no dates, so there are none to choose."),
      clear: async () => this.clear(),
      look: look => { const all = { ...this.spec.look, ...look }; checkLook(all, this.spec.table); this.spec = { ...this.spec, look: all }; recolor(); },
      check: () => { this.player.pause(); this.full.closeAll(); this.seen.forEach(v => v.fillTable()); this.checker.repair(); return this.checker.inspect(); },
      showCheck: () => {
        const { activeElement } = this.root, from = activeElement ?? (element.getRootNode() as Document | ShadowRoot).activeElement;
        if (!this.report.contains(from)) this.cameFrom = from as HTMLElement | null;
        this.report.hidden = true;
        const found = this.api.check();
        this.tell(...sayChecks(found));
        this.report.replaceChildren(...checkTable(found, "508 check of every chart"), button(() => this.closeReport(), { class: "small" }, "Close"));
        this.report.hidden = false; this.report.focus({ preventScroll: true }); this.report.scrollIntoView({ block: "start", behavior: "instant" }); // It can be taller than the window, and its first words are the ones to start with.
      },
      rows: { sent: spec.table.rows, kept: counter.rows },
      get background() { return counter.background; },
      remove: () => {
        this.removed = true; this.player.pause(); this.drops.forEach(d => d.close()); this.full.closeAll(); this.views.forEach(v => v.leave());
        clearTimeout(this.repairing); resize.disconnect(); page.disconnect(); this.sight.disconnect(); document.fonts.removeEventListener("loadingdone", newFont); asked.forEach(a => a.removeEventListener("change", recolor)); counter.stop(); this.board.remove();
        if (boards.get(element) === this.api) boards.delete(element);
      },
    };
  }

  /** Focus that was in the results goes back to where it came from, or to the dashboard when that's gone. */
  private closeReport() {
    const { report, cameFrom, board } = this, hadFocus = report.contains(this.root.activeElement);
    report.hidden = true;
    if (!hadFocus) return;
    cameFrom?.focus();
    if (!cameFrom?.matches(":focus")) board.focus({ preventScroll: true });
  }

  /** What every card gets, whatever is in it. */
  private shellFor(i: number, title: () => string, isOverTime: boolean, under = 0, small?: string): Shell {
    const say = (text: string) => this.announce(`${title()}: ${text}.`);
    return {
      level: Math.min(6, (this.spec.level ?? 2) + 1 + under), lastReal: this.counter.dates.at(-1)!, player: isOverTime ? words => this.player.buttonsFor(title, words) : undefined,
      check: card => { this.player.pause(); this.checker.repair(); const found = this.checker.inspect(card.element); this.tell(...sayChecks(found)); return found; }, checkAll: () => this.api.showCheck(), say, setup: () => this.spec.setup!(i, say, small),
      changed: () => { this.full.fit(); this.repairSoon(); }, clearFilters: () => this.quietly(this.clear()), toggleFull: card => { this.full.toggle(card); this.repairSoon(); },
    };
  }
  /** The name whose row a chart is open in, with its column. */
  private rowOf(i: number) { const card = this.spec.inside[i], name = card === undefined ? "" : (this.views[card] as Expand).opened; return name ? { card: card!, by: this.spec.views[card!]!.by!, name } : undefined; }
  /** A chart that isn't split looks like the name it's about, when it's about one. */
  private inkOf(i: number) { const row = this.rowOf(i); return row ? this.inks.get(row.by)!.of({ name: row.name }, row.card) : MAIN; }
  /** How a chart's names look, and what choosing one does. */
  private splitFor(column: string, chart: number) {
    return { groups: groupsIn(this.coded[column]!), names: this.coded[column]!.names, isColored: () => this.colored.has(column), ink: (item: Item) => this.inks.get(column)!.of(item, chart), pick: (name: string) => this.toggle(column, name) };
  }
  /** Every card people can see. */
  private get cards() { return this.withOpened(this.seen); }
  /** And the ones in a card that's closed, which keep up with what doesn't need drawing. */
  private get all() { return this.withOpened(this.views); }
  private withOpened(cards: Card[]) { return this.opened ? [...cards, this.opened.view] : cards; }
  /** Without the ones in a card that's closed. Those are only drawn when it opens. */
  private get seen() { return this.views.filter((_, i) => this.isSeen(i)); }
  private isSeen(i: number) { const row = this.spec.inside[i]; return row === undefined || this.views[row]!.shows(this.views[i]!); }
  /** Where a view's questions start among all of them. */
  private firstOf(i: number) { return this.spec.views.slice(0, i).reduce((sum, v) => sum + countQuestions(v), 0); }
  /** Puts answers with the views that asked for them. One that hasn't changed is null, and keeps the old one. */
  private byView(answers: (Answer | null)[]): Answer[][] {
    return this.spec.views.map((v, i) => Array.from({ length: countQuestions(v) }, (_, c) => answers[this.firstOf(i) + c] ?? this.answers[i]![c]!));
  }

  /** Opens one of the small charts as a whole one. A bar opens with the bars it's beside, because on its own there'd be nothing to see. */
  private open(i: number, c: number, name: string) {
    const { spec: { table: { spec: table }, views } } = this, { by, columns } = views[i]!, column = columns![c]!, isWhole = KINDS[column.kind].by === "always" || !by, label = by ? table.columns[by]!.label : "";
    const spec = (this.views[i] as Grid).withZero(c, { ...column, by: isWhole ? by : undefined, title: !by ? column.title! : isWhole ? `${column.title} by ${lower(label)}` : `${name}: ${column.title}` });
    const own = columnsOf(spec), view = new View(spec, table, { ...this.shellFor(i, () => spec.title, isOverTime(spec), 0, column.title), about: isWhole ? undefined : name, splits: own.map(column => this.splitFor(column, i)), ink: () => by ? this.inks.get(by)!.of({ name }, i) : MAIN });
    const show = (moves?: Moves) => {
      const answer = this.answers[i]![c]!, grid = this.views[i] as Grid;
      view.show([partOf(this.spec.views[i]!.kind)!.grid!.only(answer, isWhole ? grid.shownNames : [name], !isWhole)], own.map(column => this.keptIn(column)), this.filtered(isWhole ? own : [by!], isWhole ? this.wordsFor(i) : [`${label}: ${name}`, ...this.wordsFor(i, by)]), moves).draw();
      if (KINDS[spec.kind].eachDate) view.follow(this.moment, moves);
    };
    this.views[i]!.leave();
    show();
    this.opened = { view, show };
    view.setFilters(this.funnel);
    this.offer(); this.player.update();
    this.full.visit(view, () => { view.leave(); this.player.forget(view.element); this.opened = undefined; (this.views[i] as Grid).focus(c, name); this.repairSoon(); });
    this.repairSoon();
  }
  /** The filters that a chart counts by, in words, with the row it's open in. Without the one on `but`. */
  private wordsFor(i: number, but?: string) {
    const row = this.rowOf(i), on = this.filtersOn.filter(f => !f.column || f.column !== but && f.column !== row?.by).map(f => f.words);
    return row ? [`${this.labelOf(row.by)}: ${row.name}`, ...on] : on;
  }
  /** The filters that a chart split by these columns heeds. */
  private filtered(own: string[], words: string[]): Filtered {
    return { words, names: [...this.chosen.keys()].some(c => !own.includes(c)), dates: !!this.rangeText || !!this.moment, moment: this.moment };
  }

  /** The device, the page's attributes and the look can each ask for high contrast or less movement. None of them can turn down what another asked for. */
  private color() {
    const look = this.spec.look ?? {}, { device } = this, page = document.documentElement.dataset;
    const mode: Mode = look.mode === "light" || look.mode === "dark" ? look.mode : device.dark.matches ? "dark" : "light";
    const isHigh = look.contrast === "high" || page.contrast === "high" || device.contrast.matches;
    const { colors, fixes, own, font } = makeTheme(look, mode, isHigh);
    for (const [column, inks] of this.inks) inks.own = Object.hasOwn(own, column) ? own[column]! : { colors: {}, near: [] };
    this.board.toggleAttribute("data-high", isHigh);
    this.board.toggleAttribute("data-still", look.motion === "reduced" || page.motion === "reduced" || device.still.matches);
    this.board.toggleAttribute("data-textures", !!look.textures || page.textures === "on");
    if (this.board.hasAttribute("data-still")) settle(this.root);
    this.offer(); this.player.update();
    for (const [name, value] of Object.entries(colors)) this.board.style.setProperty(`--${name}`, value);
    this.board.style.setProperty("--font", font);
    this.board.style.colorScheme = mode;
    this.checker.reset();
    fixes.forEach(f => this.checker.note(f));
    this.tell(...fixes.map(f => `${f.detail}.`), ...Object.entries(look.colors ?? {}).flatMap(([column, names]) => {
      const coded = this.coded[column], known = new Set(coded && [...coded.names, ...groupsIn(coded)]);
      return !coded ? [] : Object.keys(names).filter(name => !known.has(name)).map(name => `"${column}" has no "${name}", so its color isn't used.`);
    }));
  }

  /** For the person building the page, once each. */
  private tell(...messages: string[]) { for (const m of messages) if (!this.told.has(m)) { this.told.add(m); console.info(`Scrutable: ${m}`); } }

  /** The app and its page can each leave a choice out of every Menu. Neither can bring back what the other left out. */
  private offer() {
    const { menu = {} } = this.spec, page = document.documentElement.dataset, download = menu.downloads !== false && page.downloads !== "off";
    const offers = { download, moving: download && !this.board.hasAttribute("data-still"), check: menu.check !== false && page.check !== "off", setup: !!menu.setup && page.setup !== "off" };
    for (const card of this.all) card.offer(offers);
  }

  // Changing the filters. Every change is checked before anything on the page moves.
  private get allDates() { const { dates } = this.counter; return { from: dates[0]!, to: dates.at(-1)! }; }
  /** Fills in every title that follows the filters. */
  private entitle(showing: AnyView[]) {
    const dates = this.moment ? readDate(this.moment) : readRange(this.range.from, this.range.to), fill = (title: string, chosen = this.chosen, level?: string) => fillTitle(title, this.tags, chosen, dates, level);
    write(this.title, fill(this.spec.title));
    for (const { title, element } of this.heads) write(element, fill(title));
    this.views.forEach((view, i) => { const { title, text } = this.spec.views[i]!, { by } = showing[i]!, row = this.rowOf(i); if (hasTags(title)) view.retitle(fill(title, row && new Map(this.chosen).set(row.by, new Set([row.name])), by && this.labelOf(by))); if (text) view.reword(fill(text)); });
    this.full.rename(); this.player.update();
  }
  private get rangeText() {
    const { from, to } = this.allDates;
    return this.range.from === from && this.range.to === to ? "" : readRange(this.range.from, this.range.to);
  }
  /** The names people can choose from: a column's groups, or its categories. */
  private namesIn(column: string) { const coded = this.coded[column]!; return coded.members ? groupsIn(coded) : coded.names; }
  /** What a filter calls its column. Choosing a place on a flow map keeps what starts or ends there, and the data can have a column for each of those too. */
  private labelOf(column: string) { const { label } = this.spec.table.spec.columns[column]!; return this.coded[column]?.isFlow ? `${label}, from or to` : label; }
  /** Every filter that's on, in words. */
  private get filtersOn() {
    const { rangeText } = this;
    const on: { column?: string; name: string; values: string[]; words: string }[] = [...this.chosen].map(([column, names]) => { const name = this.labelOf(column), values = [...names]; return { column, name, values, words: `${name}: ${values.join(", ")}` }; });
    if (rangeText) on.push({ name: "Dates", values: [rangeText], words: rangeText });
    return on;
  }
  /** What every chart's funnel lists. Charts also follow the date that Play or Step stopped on. */
  private get funnel(): FilterWords[] { return [...this.filtersOn, ...(this.moment ? [{ name: "Date", values: [readDate(this.moment)] }] : [])]; }
  private change(...filters: Filter[]) {
    if (this.removed) throw new Error("The dashboard was removed.");
    const checked = filters.map(f => checkFilter(f, { dates: this.counter.dates, coded: this.coded }));
    for (const f of checked) {
      if (f.kind === "moment") this.moment = f.at;
      else if (f.kind === "dates") { this.range = f; if (this.moment && (this.moment < f.from || this.moment > f.to)) { this.moment = undefined; this.wait({ kind: "moment" }); } }
      else if (f.kind === "most") { /* Only the counting needs it. */ }
      else if (f.names.length) this.chosen.set(f.column, new Set(f.names));
      else this.chosen.delete(f.column);
      this.wait(f);
    }
    this.showFilters();
    return this.catchUp();
  }
  private catchUp() { return this.working ??= this.work(); }
  private wait(f: Filter) { this.waiting.set(placeOf(f), f); }
  /** Another choice on one layer of a map takes back the ones under it, because they were in the last one. It also chooses the areas above it and no others, so the map stays there when the filter that led to them is gone. */
  private keep(column: string, names: string[]) {
    const above = new Map(this.layersWith(column).flatMap(({ steps, at }) => mapPart().aboveOf(steps, at, names, this.chosen).filter(([larger, all]) => all.length && (all.length !== this.chosen.get(larger)?.size || all.some(name => !this.chosen.get(larger)!.has(name))))));
    return this.change(...this.letGo(this.under(column)), ...[...new Map([...partOf("map")?.map!.heldWith(this.spec.views, this.placed.wheres, this.answers, column, names) ?? [], ...above]), [column, names] as const].map(([column, names]): Filter => ({ kind: "keep", column, names })));
  }
  /** The layers of every map that has this one, and its place in them. */
  private layersWith(column: string) { return this.spec.views.flatMap(({ steps = [], follows }) => { const at = follows ? -1 : steps.findIndex(s => s.by === column); return at < 0 ? [] : [{ steps, at }]; }); }
  /** The layers under one, in every map that has it. */
  private under(column: string) { return this.layersWith(column).flatMap(({ steps, at }) => steps.slice(at + 1).map(s => s.by!)); }
  private letGo(columns: string[]) { return [...new Set(columns)].filter(c => this.chosen.has(c)).map((column): Filter => ({ kind: "keep", column, names: [] })); }
  /** Goes back up to one layer of a map. */
  private goUp(steps: AnyView[], step: number) { return this.change(...this.letGo(steps.slice(step).flatMap(s => [s.by!, ...this.under(s.by!)]))); }
  private pickDates(from: string, to: string) { return this.change({ kind: "dates", from, to }); }
  private clear() {
    this.player.pause();
    return this.change({ kind: "moment" }, { kind: "dates", ...this.allDates }, ...this.letGo([...this.chosen.keys()]));
  }
  /** A list of the names in some columns. Choosing one filters by it, and choosing it again lets it go. */
  private choicesOf(columns: string[], label: string, opener: HTMLButtonElement | HTMLInputElement) {
    const isChosen = ({ column, name }: Found) => !!this.chosen.get(column)?.has(name);
    return new Choices(label, {
      // A chart can choose a name that isn't one of the column's own, such as "Fire and Parks" from a donut.
      all: () => columns.flatMap(column => [...new Set([...this.namesIn(column), ...this.chosen.get(column) ?? []])].map(name => ({ column, name }))),
      labelOf: column => this.labelOf(column), isChosen,
      toggle: found => { const names = new Set(this.chosen.get(found.column)); if (!names.delete(found.name)) names.add(found.name); this.quietly(this.keep(found.column, [...names])); },
      clear: () => this.quietly(this.change(...this.letGo(columns.flatMap(c => [c, ...this.under(c)])))),
      say: text => this.announce(text), closed: () => { if (this.removed) return; this.showFilters(); if (!this.working && !this.player.isPlaying) this.say(); },
    }, opener);
  }
  private toggle(column: string, name: string) {
    const coded = this.coded[column]!, chosen = this.chosen.get(column) ?? new Set<string>(), kept = this.keptIn(column);
    // Taking one intersection out of a chosen group leaves that group's other intersections.
    const next = !kept.has(name) ? [...chosen, name] : (chosen.has(name) ? [...chosen] : coded.names.filter(n => kept.has(n))).filter(n => n !== name);
    this.quietly(this.keep(column, next));
  }
  /** For clicks. If something goes wrong, the status line has already said so. */
  private quietly(change: Promise<void>) { change.catch(() => {}); }

  /** Everything that's chosen, to tell when it changes. */
  private get chosenKey() { return JSON.stringify([...this.chosen].map(([column, names]) => [column, ...names])); }
  /** The names a column's own filter keeps. Empty when that filter is off. */
  private keptIn(column: string): ReadonlySet<string> {
    const chosen = this.chosen.get(column);
    if (!chosen || this.coded[column]!.isFlow) return chosen ?? new Set();
    const kept = keeps(this.coded[column]!, chosen);
    return new Set(this.coded[column]!.names.filter((_, i) => kept[i]));
  }

  /** After Pause. What was on its way, such as in a process, waits where people can see it. */
  private async hold() {
    await null; // The dates can all be back by then, or a chart is about to be drawn anyway.
    if (!this.removed && !this.working && !this.player.isPlaying && this.moment !== undefined) this.show(true);
  }
  /** One change is counted at a time. Changes made meanwhile wait, and only the newest of each kind is used. */
  private async work() {
    await null;
    try {
      let isStep = true, isQuiet = true, isOnlyRows = true;
      while (this.waiting.size) {
        const changes = [...this.waiting.values()];
        isStep &&= changes.every(f => f.kind === "moment");
        isQuiet &&= changes.every(f => f.kind === "most" || isRow(f)); // The button says what it did.
        isOnlyRows &&= !this.spec.table.spec.hide && changes.every(isRow); // With small counts hidden, a row can change the ranges of charts outside it.
        this.waiting.clear();
        this.answers = this.byView(await this.counter.filter(changes));
        // While someone drags the dates, changes come faster than a lot of rows can be counted. The charts still follow.
        if (!this.removed && !this.opening.size && this.waiting.size && [...this.waiting.values()].every(f => f.kind === "dates")) this.show();
      }
      if (this.removed) throw new Error("The dashboard was removed.");
      if (!isOnlyRows) this.show(isStep);
      for (const [card, name] of this.opening) (this.views[card] as Expand).open(name);
      if (!isQuiet && !this.player.isPlaying) this.say();
    } catch (error) {
      this.announce("The charts couldn't be updated. Reload the page to try again.");
      throw error;
    } finally { this.working = undefined; this.opening.clear(); }
  }
  /** How to draw each chart that hasn't been opened yet, as it was when the page loaded. */
  private unopened?: Map<number, () => void>;
  /** After a step to another date, charts over time only move their bar. With `row`, it draws only the charts in that card. */
  private show(isStep = false, row?: number, isStill = false) {
    const moves = isStill || this.board.hasAttribute("data-still") ? undefined : new Moves(this.root, this.player.isPlaying ? this.player.pace : undefined);
    const hadFocus = this.root.activeElement, isFirst = !this.unopened, unopened = this.unopened ??= new Map();
    // One date can have fewer places than the rest, so a map stays where it is while the dates play.
    const key = this.chosenKey;
    if (this.moment === undefined || key !== this.placed.key) this.placed = { key, wheres: partOf("map")?.map!.wheresIn(this.spec.views, this.chosen, this.answers, this.moment !== undefined, this.placed.wheres, (i, step, inside) => (this.views[i] as View).canShow(step, inside)) ?? [] };
    const { wheres } = this.placed;
    const views = this.spec.views.map((view, i) => view.steps?.[wheres[i]!.step] ?? view), namesIn = (items: Item[]) => items.flatMap(item => isOthers(item) ? [] : [item.name]);
    /** How the names in a chart over time look. Another chart can need new colors on a new date, and then its lines have to change too. */
    const looksIn = (view: AnyView, i: number) => isStep && view.by && hasDates(view) && KINDS[view.kind].tellsApart ? JSON.stringify(this.answers[i]![0]!.items.map(item => this.inks.get(view.by!)!.of(item, i))) : "", looks = views.map(looksIn);
    const isRate = ({ value }: AnyView) => Object.hasOwn(this.spec.table.spec.rates ?? {}, value);
    // It counts every category, so its shares are of them all, and then shows only the chosen ones.
    const shown = this.answers.map((all, i) => { const answers = wheres[i] ? [mapPart().answerIn(this.spec.views[i]!, wheres[i], all)] : all, view = views[i]!, kept = hasLeaders(view) && this.keptIn(view.across!); return kept && kept.size ? [mapPart().onlyLed({ answer: answers[0]!, isRate: isRate(view) }, kept)] : partOf(view.kind)?.asks && answers.length > 1 ? [{ ...answers[0]!, more: answers.slice(1) }] : answers; });
    // A place that isn't on the map doesn't use up a color.
    const leaders = views.map((view, i) => hasLeaders(view) ? mapPart().coloredIn({ answer: shown[i]![0]!, isRate: isRate(view) }, mapPart().atlasOf(view.places!)) : []);
    for (const [column, inks] of this.inks) inks.update(views.map((view, i) => {
      const { kind, by } = view;
      // The smallest ones share the look of "Others".
      if (hasLeaders(view)) return column === view.across ? leaders[i]! : [];
      if (!columnsOf(view).includes(column) || !KINDS[kind].tellsApart) return [];
      const { items, flow } = shown[i]![0]!;
      if (flow) return this.colored.has(column) ? namesIn(flow.stages.find(s => s.column === column)!.items) : [];
      // A donut has one color for each group, whether or not it has a piece of its own right now.
      return kind === "overlap" ? groupsIn(this.coded[by!]!).map(group => nameGroups([group])) : namesIn(items);
    }));
    this.numberInks.update(views.map(({ values = [] }) => values.map(v => specOf(this.spec.table.spec, v).label)));
    const movesFor = (i: number) => row === undefined && this.away.has(this.views[i]!.element) ? undefined : moves;
    drawAll(() => [{ draw: () => this.entitle(views) }, ...shown.map((answers, i) => {
      if (row !== undefined && this.spec.inside[i] !== row) return { draw() {} };
      const own = columnsOf(views[i]!), eachDate = hasDates(views[i]!), all = this.answers[i]!, keptIn = (column: string) => { const kept = this.keptIn(column); return kept.size ? kept : wheres[i]?.lit ?? kept; }, filtered = this.filtered(own, this.wordsFor(i));
      if (!this.isSeen(i)) {
        // A chart settles some things the first time, such as whether its scale has zero. So one that opens after a filter starts from these.
        if (isFirst) { const kept = own.map(keptIn); unopened.set(i, () => { if (this.answers[i] !== all) this.views[i]!.show(answers as [Answer], kept, filtered, undefined, wheres[i]).draw(); }); }
        return { draw() {} };
      }
      unopened.get(i)?.(); unopened.delete(i);
      const next = !isStep || !eachDate || looksIn(views[i]!, i) !== looks[i] ? this.views[i]!.show(answers as [Answer], own.map(keptIn), filtered, movesFor(i), wheres[i]) : undefined;
      return { ...next, draw: () => { next?.draw(); if (canPlay(views[i]!)) (this.views[i] as View).follow(this.moment, movesFor(i)); } };
    })]);
    for (const view of this.views) if (view.spec.kind === "expand") (view as Expand).closeLost();
    this.opened?.show(moves);
    this.seen.forEach(v => v.freshen()); // A title with the date in it changes when the numbers don't.
    this.full.update();
    if (moves) requestAnimationFrame(() => { if (!this.board.hasAttribute("data-still")) moves.start(); });
    if (hadFocus && !this.root.activeElement) {
      this.board.focus({ preventScroll: true });
      this.checker.note({ rule: "Focus isn't lost", detail: "The control with focus went away, so focus moved to the dashboard" });
    }
    this.repairSoon();
  }
  /** The columns whose names need colors in a Sankey chart or a survey: the ones that have them in another kind of chart, or that the look gives colors. Without either, a Sankey chart gets them for one stage, and the same one in as many Sankey charts as possible. Colors in every stage would look like the same names. */
  private get colored() {
    const { views } = this.spec, flows = views.flatMap(({ stages }) => stages ? [stages] : []), many = (stage: string) => flows.filter(s => s.includes(stage)).length;
    const colored = new Set([...views.flatMap(view => view.steps ?? [view]).flatMap(view => hasLeaders(view) ? [view.across!] : view.by && KINDS[view.kind].tellsApart ? [view.by] : []), ...[...this.inks].flatMap(([column, { own }]) => Object.keys(own.colors).length ? [column] : [])]);
    /** Whether every chart that has it still needs a color. */
    const isFree = (stage: string) => !flows.some(s => s.includes(stage) && s.some(other => colored.has(other)));
    for (const stages of flows) if (!stages.some(s => colored.has(s))) colored.add(stages.toSorted((a, b) => Number(isFree(b)) - Number(isFree(a)) || many(b) - many(a))[0]!);
    return colored;
  }
  /** New parts get checked too, once people have stopped changing things. */
  private repairSoon() {
    clearTimeout(this.repairing);
    if (this.player.isPlaying) return;
    this.repairing = window.setTimeout(() => this.checker.repair(), 250);
  }

  /** Puts the menus in step, and lists every filter that's on with a way to turn it off. */
  private showFilters() {
    this.player.update();
    this.dates.update(this.range); this.search?.update();
    for (const [column, { list, say }] of this.menus) {
      const names = [...this.chosen.get(column) ?? []];
      say(names.length > 1 ? `${names.length} chosen` : names[0] ?? "All"); list.update();
    }
    const { filtersOn, funnel } = this;
    for (const card of this.all) card.setFilters(funnel);
    // Going from date to date doesn't change these.
    const listed = `${this.rangeText} ${this.chosenKey}`;
    if (this.listed !== listed) this.closeReport(); // It was about what was showing.
    this.listed = listed;
    const name = (remove: HTMLElement, words: string) => { write(remove, `${words} ✕`); set(remove, "aria-label", `Remove filter: ${words}`); };
    const items = filtersOn.map(({ column, words }) => {
      if (column === undefined) { name(this.datesOff, words); return this.datesOff; }
      const part = this.partFor(column);
      name(part.remove, words);
      return part.element;
    });
    const hadFocus = this.active.contains(this.root.activeElement);
    // A list that's open stays, even when the last name in it goes.
    for (const [column, { element, list, remove }] of this.parts) {
      list?.update(); remove.hidden = !this.chosen.has(column);
      if (remove.hidden && list?.isOpen) items.push(element);
    }
    arrange(this.active, !items.length ? [this.nothing] : filtersOn.length > 1 ? [...items, this.clearAll] : items);
    if (hadFocus && !this.active.contains(this.root.activeElement)) ([...this.board.querySelectorAll<HTMLElement>(".filters :is(button, input)")].find(e => e.checkVisibility()) ?? this.board).focus({ preventScroll: true });
    for (const drop of this.drops) if (drop !== this.dates) drop.place(); // The words before one may be longer now. Dates come first.
  }

  /** Everything that opens over the charts. */
  private get drops(): Drop[] { return [this.dates, this.search, ...[...this.menus, ...this.parts].map(([, { list }]) => list)].filter(d => !!d); }
  /** A filter in the list. The charts show only what's chosen, so when the column has no menu, a list of its names comes with it. */
  private partFor(column: string) {
    const made = this.parts.get(column);
    if (made) return made;
    const remove = button(() => this.quietly(this.keep(column, [])), {}), { label } = this.spec.table.spec.columns[column]!;
    const list = this.menus.has(column) ? undefined : this.choicesOf([column], label, html("button", { type: "button", class: "plain", "aria-label": `Add another: ${label}` }, "Add another"));
    const part = { element: html("div", { class: "filter-on" }, remove, list?.element), remove, ...list && { list } };
    this.parts.set(column, part);
    return part;
  }

  /** Longer words can take room from a chart at full size. */
  private announce(text: string) { this.status.textContent = text; this.full.update(); }
  /** Says once what the filters did. */
  private say() {
    const on = [...[...this.chosen.values()].map(s => [...s].join(", ")), this.moment ? readDate(this.moment) : this.rangeText].filter(Boolean);
    const charts = this.seen.filter(v => v.spec.columns?.length !== 0 /* Only words. */), numbers = [...new Set(charts.map(v => v.spoken).filter(Boolean))].slice(0, 2);
    this.announce(`${on.length ? `Filtered to ${on.join("; ")}` : "Showing all"}.${numbers.length ? ` ${numbers.join(". ")}.` : charts.length ? ` ${charts.length} chart${charts.length === 1 ? "" : "s"} updated.` : ""}`);
  }
}
