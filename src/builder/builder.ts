// The dashboard builder: data first, then charts, then settings. What people see beside it is a real dashboard.
import { dashboard, type Dashboard } from "../draw/dashboard.ts";
import { button, html, svg, write } from "../draw/dom.ts";
import { download } from "../draw/export.ts";
import { lower, upper } from "../draw/words.ts";
import { fail, isAny, onlyThese } from "../data/error.ts";
import { readDate } from "../data/format.ts";
import { NEXT } from "../data/own.ts";
import { INCREMENTS } from "../data/periods.ts";
import { isDate, type ColumnSpec, type Table } from "../data/table.ts";
import { BUILDER, HANDLES } from "../look/builder.ts";
import { PALETTES } from "../look/palettes.ts";
import { STYLE } from "../look/style.ts";
import { makeTheme, type Look } from "../look/theme.ts";
import { allUnlike, chartOf, CHARTS, choicesFor, everyOne, hasKind, know, labelOf, retitled, titleFor, unlike, type Chart, type Known } from "./charts.ts";
import { box, check, menu, together, type Choice, type Control } from "./controls.ts";
import { draggable, placeIn } from "./drag.ts";
import { changed, fieldsFor, fieldsOf, fitIn, isPercent, kindName, shapeName } from "./fields.ts";
import { put, uses } from "./inside.ts";
import { levelsIn, type Levels } from "./levels.ts";
import { cleaned, endsOf, labelFor, rawFrom, textOf, type Row } from "./read.ts";
import { chartsIn, readSetup, readyFrom, rowsFor, specFor, tableFor, TAKEN, type Draft, type Setup, type Shapes } from "./saved.ts";
import { codeFor, isCodeName, setupFor, sumOf, SUMS, today, withDate, withType } from "./setup.ts";
import { isCalled, likely, withData, stepsFrom, stepsIn, waitingIn, withSteps } from "./steps.ts";

export type BuilderSpec = {
  /** The data to start with: the text of a CSV or JSON file, or a list of objects. Without it, people choose a file. */
  data?: string | Row[];
  /** What the data is called, such as "visits.csv". The code that people copy reads a file with this name. */
  file?: string;
  /** A dashboard to start with, such as one from `onChange`. */
  setup?: Setup;
  /** The shapes for maps, by what they're called: `{ usStates, usCounties }`, from the largest places to the smallest. */
  places?: Shapes;
  /** Example data that people can start with: the text of a file, by its name. */
  samples?: Record<string, string>;
  /** The address of scrutable-worker.js, as for `dashboard()`. */
  worker?: string;
  /** Gets the dashboard after each change, so an app can save it as JSON. It has no rows, only names that go in order, such as the answers to a survey or the steps in a process. */
  onChange?: (setup: Setup) => void;
};
export type Builder = {
  /** The dashboard now, the same as `onChange` gets. There isn't one before there's data. */
  readonly setup: Setup | undefined;
  /** The dashboard that's showing, to filter or check from code. Each change makes a new one. */
  readonly dashboard: Dashboard | undefined;
  /** The code for the whole dashboard. */
  code(): string;
  /** Shows a saved dashboard. Without data that has its columns, it asks for some, and this is false. */
  open(setup: Setup): Promise<boolean>;
  remove(): void;
};
/** The cards in an Expanding Card's open row. */
const insideOf = (card: HTMLElement) => [...card.querySelectorAll<HTMLElement>(".opened > .views > *")];
/** A file that people added. */
type Data = { raw: Row[]; file: string; /** Something to know about a column. */ notes: Record<string, string> };
/** What the panel shows: a tab, or the settings of the chart with this number, which are in the second one. */
type Panel = "setup" | "build" | "preview" | number;

const TABS: [Panel, string][] = [["setup", "Setup"], ["build", "Build"], ["preview", "Preview"]];
/** How someone sees the builder and its dashboard, whatever their device says. It isn't part of the dashboard. */
type Seen = Pick<Look, "mode" | "contrast" | "textures" | "motion"> & { width?: string };
const TYPES: Choice[] = [["category", "Category"], ["number", "Number"], ["date", "Date"], ["yesno", "Yes or no"], ["groups", "Several in one cell"], ["text", "Words to show"], ["", "Leave it out"]];
const ADDS: Choice[] = [["sum", "It adds up, such as visits"], ["last", "It's counted at a moment, such as employees"], ["none", "It doesn't add up, such as an age"]];
const FORMATS: Choice[] = [[",.0f", "1,234"], [",.1f", "1,234.5"], [",.2f", "1,234.56"], ["$,.0f", "$1,234"], ["$,.2f", "$1,234.56"], [".0%", "12%"], [".1%", "12.3%"]];
const WIDTHS: Choice[] = [["third", "A third of the row"], ["", "Half of the row"], ["full", "The whole row"]], HEIGHTS: Choice[] = [["short", "Short"], ["", "Medium"], ["tall", "Tall"]];
/** The first charts for new data, when it can show them. */
const FIRST = [["number"], ["trend", "pill"], ["survey", "stack", "points", "filled", "flows", "overlap"], ["bars"], ["heat"], ["stacked", "density", "distribution"]], CARDS = 4;
/** The same, for a log of steps. */
const FIRST_STEPS = [["process"], ["distribution"], ["trend"]];
/** A menu for a filter has a name on each line, so thousands of them aren't a menu. */
const MOST_NAMES = 1000;
const grip = () => svg("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, ...[3, 8, 13].flatMap(cy => [5, 11].map(cx => svg("circle", { cx, cy, r: 1.5 }))));

const soft = (text: string) => html("p", { class: "soft" }, text), row = (...children: (Node | string)[]) => html("div", { class: "ed-row" }, ...children);
/** Something to open. What's open stays open when the panel is built again. */
const fold = (key: string, name: string, ...children: (Node | string)[]) => html("details", { "data-key": key }, html("summary", {}, name), ...children);
/** A place for what's wrong with a file, and what puts words there. */
function alarm() { const wrong = html("p", { class: "ed-wrong", role: "alert", hidden: true }); return { wrong, say: (text: string | undefined) => { wrong.hidden = !text; wrong.textContent = text ?? ""; } }; }
/** The columns that a dashboard needs from its data. */
const neededBy = ({ columns, count }: Setup) => Object.keys(columns).filter(name => name !== count);
const many = (count: number, one: string, more: string) => `${count.toLocaleString("en")} ${count === 1 ? one : more}`;
const ids = new WeakMap<Draft, number>(); let last = 0;
/** A number for each chart, which stays when its settings or its place change. */
const idOf = (view: Draft) => { const id = ids.get(view) ?? ++last; ids.set(view, id); return id; };
/** The same chart with other settings. */
const still = (was: Draft, now: Draft) => { ids.set(now, idOf(was)); return now; };
/** Changes every chart, with the ones inside Expanding Cards. */
const mapped = (views: Draft[], make: (view: Draft) => Draft): Draft[] => views.map(view => { const made = make(view); return still(view, made.kind === "expand" ? { ...made, views: mapped(chartsIn(made), make) } : made); });
const cardsOf = (setup: Setup) => setup.views.filter(({ kind }) => kind === "expand");
/** A chart and where it is: its place on the dashboard, or in an Expanding Card. */
type Spot = { view: Draft; views: Draft[]; at: number; card: Draft | undefined };
function spotOf(setup: Setup, id: unknown): Spot | undefined {
  for (const card of [undefined, ...cardsOf(setup)]) {
    const views = card ? chartsIn(card) : setup.views, at = views.findIndex(view => idOf(view) === id);
    if (at >= 0) return { view: views[at]!, views, at, card };
  }
  return undefined;
}
/** The same dashboard with other charts where some were. */
const putBack = (setup: Setup, card: Draft | undefined, views: Draft[]): Setup => ({ ...setup, views: card ? setup.views.map(view => idOf(view) === idOf(card) ? still(view, { ...view, views }) : view) : views });
/** The same dashboard with a change to the charts that one is among. Without that one, nothing changes. */
const around = (setup: Setup, id: number, make: (spot: Spot) => Draft[]) => { const spot = spotOf(setup, id); return spot ? putBack(setup, spot.card, make(spot)) : setup; };
/** The last date in the data, if it can be read. */
const lastOf = (setup: Setup, raw: Row[]) => { try { return setup.date && endsOf(rowsFor(setup, raw), setup.date)?.[1].slice(0, 10); } catch { return; } };
/** The names from the data that are in a setup, and so in its code: every list in a chart that isn't of columns, the steps that end it, and the names with a color of their own. */
function namedIn({ steps, views, look }: Setup) {
  const found = new Set<string>(steps?.done);
  const walk = (value: unknown, key = "") => { if (!isAny(value) || key === "values" || key === "stages") return; if (Array.isArray(value) && !value.some(isAny)) for (const name of value) found.add(String(name)); else for (const [key, inner] of Object.entries(value)) walk(inner, key); };
  walk(views); for (const names of Object.values(look?.colors ?? {})) if (isAny(names)) for (const name of Object.keys(names)) found.add(name);
  return [...found];
}
/** A setting's list with one more name, or without it. An empty one is gone. */
const listed = (names: string[] = [], name: string, on: boolean) => { const others = names.filter(other => other !== name); return on ? [...others, name] : others.length ? others : undefined; };
/** How many of those the builder says. */
const MOST_SAID = 30;
/** The builder in each place. A new one takes the place of the last, as a dashboard does. */
const studios = new WeakMap<HTMLElement, Studio>();

/** Puts a builder in an element. It's an early beta, so its settings and its saved dashboards can change in any version. */
export async function builder(element: HTMLElement, spec: BuilderSpec = {}): Promise<Builder> {
  if (typeof element?.attachShadow !== "function") fail("The builder needs an element that's on the page to go in.");
  onlyThese(spec, ["data", "file", "setup", "places", "samples", "worker", "onChange"], "The builder");
  for (const [name, shapes] of Object.entries(spec.places ?? {})) if (!isCodeName(name)) fail(`The builder's places has "${name}", which can't be a name in code. Use letters and numbers, such as usStates.`); else if (!Array.isArray(shapes?.places)) fail(`The builder's places has "${name}", and it isn't a set of shapes. Use places: { usStates }.`);
  const saved = spec.setup && readSetup(JSON.stringify(spec.setup));
  if (spec.data !== undefined && typeof spec.data !== "string" && !Array.isArray(spec.data)) fail("The builder's data has to be the text of a CSV or JSON file, or a list with an object for each row.");
  studios.get(element)?.api.remove();
  const made = new Studio(element, spec, saved);
  studios.set(element, made);
  await made.start();
  return made.api;
}

class Studio {
  /** Every version, each with its data, for Undo. */
  private past: { setup: Setup; data: Data }[] = [];
  private now = -1;
  /** A saved dashboard that's waiting for its data. */
  private saved: Setup | undefined;
  /** Why the last data couldn't be used, when nobody was there to choose it. */
  private problem: string | undefined;
  private made: { key: string; data: Data; rows: Row[]; table: Table; known: Known; /** With a log of steps, the one with its columns. */ used: number; /** Every step in the log, in order, with the ones that end it. */ allSteps: string[]; levels: Levels; /** What's in each column of dates. */ days: Record<string, { isMonths: boolean; first: string; last: string; none: number }> } | undefined;
  private board: Dashboard | undefined;
  private panel: Panel = "setup";
  private seen: Seen = {};
  /** The controls for that, which are there in every tab. */
  private readonly seeing: Control[] = [];
  /** The Expanding Card that the next chart goes in. */
  private into: number | undefined;
  /** The names of the rows that are open in the dashboard, so they're open again after it's drawn. */
  private opened = new Map<number, string>();
  private isStarting = true;
  /** Nothing can be changed there, and the dashboard is as people will see it. */
  private get isPreview() { return this.panel === "preview"; }
  private removed = false;
  /** What has focus in the dashboard. Drawing it again makes everything in it new, so the same thing gets it back. */
  private held: string | undefined;
  /** One change at a time, each from what the one before it left. */
  private work: Promise<unknown> = Promise.resolve();
  /** Done once the mouse or finger that's down is up again. A box changes as the press starts, and drawing then would take away the button before its click. */
  private pressing: Promise<void> | undefined;
  /** What the panel was built for. While it's the same, its controls are only brought up to date. */
  private builtFor = "";
  private controls: Control[] = [];
  /** The control with a message beside it. */
  private wrong: Control | undefined;
  private readonly shapes: Shapes;
  private readonly root: ShadowRoot;
  private readonly status = html("div", { role: "status" });
  private readonly side = html("div", { class: "ed-side", role: "region", "aria-labelledby": "ed-part", tabindex: -1 });
  private readonly stage = html("div", {});
  private readonly empty = html("div", { class: "ed-start" });
  private readonly room = html("div", { class: "ed-stage" }, this.stage, this.empty);
  private readonly top = html("div", { class: "ed-top" });
  private readonly view = html("div", { class: "ed-view", role: "group", "aria-label": "How you see it" });
  private readonly frame: HTMLElement;
  private readonly undoing = button(() => this.step(-1), {}, "Undo");
  private readonly redoing = button(() => this.step(1), {}, "Redo");
  private readonly tabs = TABS.map(([panel, name]) => ({ panel, button: button(() => this.goTo(panel), {}, name) }));
  private readonly dark = matchMedia("(prefers-color-scheme: dark)");
  private readonly strong = matchMedia("(prefers-contrast: more)");
  private readonly done = new AbortController();
  private readonly spec: BuilderSpec;
  readonly api: Builder;

  constructor(element: HTMLElement, spec: BuilderSpec, saved: Setup | undefined) {
    this.spec = spec; this.shapes = spec.places ?? {}; this.saved = saved;
    this.top.append(html("nav", { "aria-label": "Parts of the builder" }, ...this.tabs.map(t => t.button)), html("div", {}, this.undoing, this.redoing));
    const see = (key: keyof Seen, value: unknown) => { this.seen = put(this.seen, key, value || undefined); this.reseen(); };
    const on = (key: "contrast" | "textures" | "motion", label: string, value: unknown) => check({ key: `see ${key}`, label }, () => !!this.seen[key], on => see(key, on && value));
    this.seeing.push(
      menu({ key: "see mode", label: "Light or dark" }, () => [["", "As on this device"], ["light", "Light"], ["dark", "Dark"]], () => this.seen.mode ?? "", value => see("mode", value)),
      on("contrast", "High contrast", "high"), on("textures", "Patterns", true), on("motion", "No movement", "reduced"),
      menu({ key: "see width", label: "Width" }, () => [["", "As wide as it goes"], ["tablet", "Tablet"], ["phone", "Phone"]], () => this.seen.width ?? "", value => see("width", value)),
    );
    this.view.append(html("span", {}, "Only for you:"), ...this.seeing.map(c => c.element));
    const body = html("div", { class: "ed-body" }, this.side, this.room);
    this.frame = html("div", { class: "ed", lang: "en", dir: "ltr", tabindex: -1 }, this.top, this.view, body, this.status);
    this.root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    const style = new CSSStyleSheet(); style.replaceSync(STYLE + BUILDER);
    this.root.adoptedStyleSheets = [style]; this.root.replaceChildren(this.frame);
    // Without the signal, the page would keep all of the data after the builder is gone.
    const { signal } = this.done;
    this.stage.attachShadow({ mode: "open" }).addEventListener("focusin", event => { const on = event.target as HTMLElement; this.held = on.getAttribute("aria-label") ?? on.textContent!; });
    new MutationObserver(changes => {
      const rows = changes.map(({ target }) => target as HTMLElement).filter(target => target.matches(".opens")); if (!rows.length) return;
      const cards = this.cards(), nameOf = (row: HTMLElement) => row.getAttribute("aria-label")!;
      for (const row of rows) {
        const view = this.setup.views[cards.findIndex(card => card.contains(row))]; if (!view) continue;
        if (row.getAttribute("aria-expanded") === "true") this.opened.set(idOf(view), nameOf(row)); else if (this.opened.get(idOf(view)) === nameOf(row)) this.opened.delete(idOf(view));
      }
      this.addInside();
    }).observe(this.stage.shadowRoot!, { subtree: true, attributeFilter: ["aria-expanded"] });
    this.root.addEventListener("focusin", event => { if (event.target !== this.stage) this.held = undefined; }, { signal });
    this.root.addEventListener("pointerdown", down => {
      this.pressing = new Promise(done => {
        const press = new AbortController(), { signal } = press, over = () => { press.abort(); done(); };
        for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => setTimeout(over), { capture: true, signal });
        // A list that opens may never say that the press is over, and what people choose in it shouldn't have to wait.
        this.root.addEventListener("change", event => { if (event.target === down.target) over(); }, { signal });
        setTimeout(over, 1_000);
      });
    }, { signal });
    const color = () => this.color();
    this.dark.addEventListener("change", color, { signal }); this.strong.addEventListener("change", color, { signal });
    this.frame.addEventListener("keydown", event => {
      const isBox = (event.target as Element).matches("input:not([type=checkbox]), textarea");
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !isBox && !event.defaultPrevented) { event.preventDefault(); this.step(event.shiftKey ? 1 : -1); }
    }, { signal });
    const now = () => this.past[this.now] && structuredClone(this.setup), shown = () => this.board;
    this.api = {
      get setup() { return now(); }, get dashboard() { return shown(); },
      code: () => this.past.length ? codeFor(this.setup, this.data.file) : fail("There's no dashboard yet. Add some data first."),
      open: setup => this.open(readSetup(JSON.stringify(setup))),
      remove: () => { if (this.removed) return; this.removed = true; this.done.abort(); this.board?.remove(); this.root.replaceChildren(); },
    };
  }
  async start() {
    const { data, file = "data.csv" } = this.spec;
    this.color(); this.render();
    if (data !== undefined && (this.problem = await this.load(data, file))) { this.builtFor = ""; this.render(); }
  }
  private get setup() { return this.past[this.now]!.setup; }
  private get data() { return this.past[this.now]!.data; }
  private get known() { return this.made!.known; }
  private say(text: string) { this.status.textContent = text; }

  /** Says why something can't be, beside it and out loud. */
  private refuse(from: Control, why: string) { this.wrong?.fail(""); this.wrong = from; from.fail(why); this.say(why); }
  /** Uses what someone typed, or says what it needs when the box is empty. */
  private needed(what: string, use: (text: string, from: Control) => void) { return (text: string, from: Control) => text ? use(text, from) : this.refuse(from, `It needs ${what}.`); }

  /** Draws a setup. Gives back what's wrong with it, and then the last one that worked is still there. `column` is the one that was changed. */
  private async draw(setup: Setup, data: Data, column?: string): Promise<string | undefined> {
    let isRead = false;
    try {
      const { views: _, filters: _f, look, title: _t, each: _e, ...rest } = setup, key = JSON.stringify(rest), isNew = key !== this.made?.key || data !== this.made.data;
      const made = isNew ? this.read(setup, data, key) : this.made!;
      isRead = true;
      // A column with a new name has it in the titles that the builder wrote.
      if (isNew && this.made?.data === data) { const { known } = this.made; setup.views = mapped(setup.views, view => retitled(view, known, view, made.known)); }
      const hasCharts = setup.views.some(({ kind }) => kind !== "title");
      if (hasCharts) {
        const own = this.lookNow(look);
        const spec = specFor(this.isPreview ? { ...setup, look: own } : { ...setup, look: own, views: setup.views.map(view => view.opens === "popup" ? { ...view, opens: "down" } : view) }, made.table, this.shapes);
        this.stage.hidden = false; // Charts need to know how wide they are.
        this.board = await dashboard(this.stage, { ...spec, ...(this.spec.worker && { worker: this.spec.worker }) });
        if (this.removed) return void this.board.remove();
      } else { this.board?.remove(); this.board = undefined; this.stage.hidden = true; }
      this.made = made;
      return;
    } catch (error) {
      this.stage.hidden = this.isStarting || !this.board;
      const using = column === undefined ? [] : isRead ? setup.views.filter(view => uses(view, column)).map(({ title }) => title) : Object.values(setup.rates ?? {}).filter(({ divide }) => divide.includes(column)).map(({ label }) => label);
      return using.length ? `${using.map(name => `"${name}"`).join(", ")} ${using.length > 1 ? "use" : "uses"} this column. Change or remove ${using.length > 1 ? "them" : "it"} first.` : !setup.date && this.past[this.now]?.setup.date && data === this.data ? "Some charts here go over time, so they need a date. Change or remove them first." : (error as Error).message;
    }
  }
  /** Reads the data as a setup has it. */
  private read(setup: Setup, data: Data, key: string): NonNullable<typeof this.made> {
    const { setup: ready, data: made, used } = readyFrom(setup, data.raw), { steps } = setup, allSteps = steps ? stepsIn(used, setup).order : [], was = !steps && this.made?.rows === used ? this.made : undefined;
    const known = know(ready.columns, ready.rates ?? {}, made, this.shapes, ready.count, steps && waitingIn(allSteps, steps), was?.known), days: NonNullable<typeof this.made>["days"] = {};
    for (const [name, column] of Object.entries(setup.columns)) if (column.type === "date") {
      if (was?.days[name]) { days[name] = was.days[name]; continue; }
      // A log of steps has only its own columns.
      const rows = Object.hasOwn(used[0] ?? {}, name) ? used : cleaned(data.raw, { [name]: column }, { ...(setup.dayFirst?.includes(name) && { dayFirst: [name] }) });
      const ends = endsOf(rows, name);
      if (ends) days[name] = { isMonths: ends[1].length === 7, first: readDate(ends[0].slice(0, 10)), last: readDate(ends[1].slice(0, 10)), none: rows.filter(row => typeof row[name] !== "string").length };
    }
    // A column's name can say that it has places.
    const isSame = was && Object.entries(known.columns).every(([name, { type, label }]) => was.known.columns[name]?.type === type && was.known.columns[name].label === label) && Object.keys(known.names).every(name => known.names[name] === was.known.names[name]);
    return { key, data, rows: used, used: used.length, allSteps, table: tableFor(ready, made), known, levels: isSame ? was.levels : levelsIn(known, made), days };
  }
  /** Makes a change, unless it can't be drawn. Then it says why, beside what was changed. */
  private change(make: (now: Setup) => Setup, say: string | (() => string) = "", from?: Control, then?: () => void, column?: string) {
    this.work = this.work.then(async () => {
      // Leaving a box with Tab changes it before focus gets to the next thing, and that has to be there still.
      await new Promise(done => setTimeout(done)); await this.pressing;
      if (this.removed) return;
      const { data } = this; let setup = this.setup, wrong: string | undefined;
      try { setup = make(setup); } catch (error) { wrong = (error as Error).message; }
      if (!wrong && setup === this.setup) return;
      wrong ??= await this.draw(setup, data, column);
      if (this.removed) return;
      this.wrong?.fail(""); from?.fail(""); this.wrong = undefined;
      if (wrong) return from ? this.refuse(from, wrong) : this.say(wrong);
      this.keep(setup, data); this.settle(typeof say === "string" ? say : say(), then);
    }).catch(() => {});
  }
  /** Changes one setting of the whole dashboard, such as "look.mode". Without a value, it's gone. */
  private set(key: string, value: unknown, from?: Control) { this.change(setup => put(setup, key, value), "", from); }
  /** Puts a new version after the one that's showing. */
  private keep(setup: Setup, data: Data) { this.past = [...this.past.slice(0, this.now + 1), { setup, data }]; this.now = this.past.length - 1; }
  /** Brings everything up to date after a change. */
  private settle(say: string, then?: () => void) {
    if (typeof this.panel === "number" && !spotOf(this.setup, this.panel)) this.panel = "build";
    if (this.into && !spotOf(this.setup, this.into)) this.into = undefined;
    this.color(); then?.(); this.render(); this.say(say);
    // What goes wrong in the app is the app's to see, and the builder goes on.
    try { this.spec.onChange?.(structuredClone(this.setup)); } catch (error) { reportError(error); }
  }
  private step(by: number) {
    this.work = this.work.then(async () => {
      const to = this.past[this.now + by];
      if (!to || this.removed) return;
      const wrong = await this.draw(to.setup, to.data);
      if (this.removed) return;
      if (wrong) return this.say(wrong);
      if (to.data !== this.data) { this.builtFor = ""; this.isStarting = false; }
      this.now += by; this.wrong?.fail(""); this.wrong = undefined;
      this.settle(by < 0 ? "Undone." : "Done again.");
    });
  }
  /** How the charts look to the person here. It isn't saved. While someone is editing, nothing grows or slides after each change. */
  private lookNow(look: Setup["look"]): Look {
    const { width: _, ...seen } = this.seen, { mode = "auto", contrast = "auto", textures = false, motion = "auto" } = look as Look ?? {};
    return { ...look, mode, contrast, textures, motion, ...seen, ...(!this.isPreview && { motion: "reduced" as const }) };
  }
  /** Changes only how it's seen, so the filters that someone chose stay. */
  private reseen() {
    this.color(); this.render();
    this.work = this.work.then(() => { if (!this.removed && this.past.length) this.board?.look(this.lookNow(this.setup.look)); });
  }
  /** Draws the same dashboard, after going to Preview or back. */
  private again() {
    this.color(); this.render();
    this.work = this.work.then(async () => {
      if (!this.past.length || this.removed) return;
      const wrong = await this.draw(this.setup, this.data);
      if (this.removed) return;
      this.render(); if (wrong) this.say(wrong);
    });
  }

  /** Takes in some data. Gives back what's wrong with it. */
  private async load(given: string | Row[], file: string): Promise<string | undefined> {
    let wrong: string | undefined;
    await (this.work = this.work.then(async () => {
      if (this.removed) return;
      this.problem = undefined;
      try {
        const raw = rawFrom(given), { setup: first, notes } = setupFor(raw, file), { saved } = this, old = saved ?? this.past[this.now]?.setup, missing = old ? neededBy(old).filter(name => !Object.hasOwn(raw[0]!, name)) : [];
        if (saved && missing.length) throw new Error(`The saved dashboard needs ${missing.length > 1 ? "columns" : "a column"} this data doesn't have: ${missing.join(", ")}.`);
        // The same columns again, such as next month's file, keep the charts. A saved dashboard keeps its date, unless the data has a later one.
        let keeps = !!old && !missing.length; const last = keeps && lastOf(old!, raw) || first.asOf;
        let setup = first;
        const data = { raw, file, notes };
        if (keeps) try { setup = withData({ ...old!, source: saved?.source ?? first.source, asOf: !saved || saved.date && last > saved.asOf ? last : saved.asOf }, raw); } catch (error) { if (saved) throw error; keeps = false; }
        wrong = await this.draw(setup, data);
        // The same names can have other things in them.
        if (wrong && keeps && !saved) { keeps = false; wrong = await this.draw(setup = first, data); }
        if (wrong || this.removed) return;
        const was = this.isPreview; this.keep(setup, data); this.saved = undefined; this.isStarting = false; this.panel = "setup"; this.builtFor = ""; if (was) this.again();
        this.settle(`${this.counted()}${old && !keeps ? " The columns aren't the same, so this is a new dashboard. Undo brings back the last one." : ""}`); this.side.focus();
      } catch (error) { wrong = (error as Error).message; }
    }));
    return wrong;
  }
  /** How many rows are in, and why some aren't. */
  private counted() {
    const { used } = this.made!, left = this.data.raw.length - used;
    return `${many(used, "row is", "rows are")} in.${left ? ` ${many(left, "has", "have")} ${this.setup.steps ? `no date that can be read, or no ${lower(this.setup.columns[this.setup.steps.item]!.label)}` : "no date that can be read"}, so ${left === 1 ? "it's" : "they're"} left out.` : ""}`;
  }
  private async open(setup: Setup): Promise<boolean> {
    this.saved = setup;
    if (this.past.length) { const wrong = await this.load(this.data.raw, this.data.file); if (!wrong) return true; this.problem = wrong; }
    this.restart();
    return false;
  }
  /** Goes back to where people choose their data. */
  private restart() { this.isStarting = true; this.builtFor = ""; this.render(); this.frame.focus(); }

  private color() {
    const look = this.lookNow(this.past[this.now]?.setup.look), mode = look.mode === "light" || look.mode === "dark" ? look.mode : this.dark.matches ? "dark" : "light";
    const { colors, font } = makeTheme(look, mode, look.contrast === "high" || this.strong.matches || document.documentElement.dataset.contrast === "high");
    for (const [name, value] of Object.entries(colors)) this.frame.style.setProperty(`--${name}`, value);
    this.frame.style.setProperty("--font", font); this.frame.style.colorScheme = mode;
  }
  /** Shows a part of the builder, and puts people at the start of it. */
  private goTo(panel: Panel, into?: number) {
    const was = this.isPreview;
    this.panel = panel; this.into = into; this.isStarting = false; this.builtFor = ""; this.wrong = undefined; this.say("");
    this.render(); this.side.focus(); this.side.scrollTop = 0;
    if (was !== this.isPreview) this.again();
  }
  private render() {
    const hasData = this.past.length > 0, isStart = !hasData || this.isStarting;
    this.frame.toggleAttribute("data-empty", isStart); this.frame.dataset.tab = typeof this.panel === "number" ? "build" : this.panel; this.stage.dataset.width = this.isPreview && this.seen.width || "";
    // Setup has no charts to see, and nobody should get to one with a key or a screen reader.
    this.room.inert = !isStart && this.panel === "setup";
    for (const control of this.seeing) control.sync();
    this.seeing.at(-1)!.element.hidden = isStart || !this.isPreview;
    this.top.hidden = !hasData;
    for (const { panel, button } of this.tabs) if (!isStart && panel === this.frame.dataset.tab) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    for (const [button, by] of [[this.undoing, -1], [this.redoing, 1]] as const) button.setAttribute("aria-disabled", String(!this.past[this.now + by]));
    this.stage.hidden = isStart || !this.board;
    this.empty.hidden = !isStart && (!!this.board || this.panel === "setup");
    const spot = hasData ? spotOf(this.setup, this.panel) : undefined, view = spot?.view, { columns = {}, rates = {}, steps, views = [] }: Partial<Setup> = this.past[this.now]?.setup ?? {};
    const shape = JSON.stringify([isStart, !!this.board, view ? [idOf(view), spot!.card && idOf(spot!.card), fieldsOf(view, this.known, this.shapes).map(({ key }) => key), isPercent(view, "value", this.known), view.kind === "expand" ? chartsIn(view).map(inside => [idOf(inside), inside.title]) : views.some(({ kind }) => kind === "expand")] : [this.panel, this.into], steps, this.setupShape(), Object.entries(columns).map(([name, { type }]) => [name, type]), Object.keys(rates), !!this.saved]);
    if (shape !== this.builtFor) {
      this.builtFor = shape; this.controls = [];
      const on = this.root.activeElement as HTMLElement | null, key = on?.dataset.key, wasIn = this.side.contains(on) || this.empty.contains(on), open = new Set([...this.side.querySelectorAll<HTMLElement>("details[open]")].map(d => d.dataset.key));
      this.empty.replaceChildren(...isStart ? this.startParts() : this.board ? [] : this.firstParts());
      this.side.replaceChildren(...isStart ? [] : view ? this.chartParts(view, spot!.card) : this.panel === "setup" ? this.setupParts() : this.panel === "build" ? this.addParts() : this.previewParts());
      for (const d of this.side.querySelectorAll<HTMLDetailsElement>("details")) if (d.dataset.key && open.has(d.dataset.key)) d.open = true;
      const heading = this.side.querySelector("h2"); if (heading) heading.id = "ed-part";
      if (key) this.root.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
      // What people pressed can be gone, such as a button that removes something.
      if (wasIn && !this.root.activeElement) (isStart ? this.frame : this.side).focus({ preventScroll: true });
    } else this.controls.forEach(control => control.sync());
    this.addHandles();
  }
  /** What Setup has that isn't a setting, such as the levels that were found. */
  private setupShape() { return this.panel === "setup" && this.made ? [this.setup.date, this.made.levels] : 0; }
  /** Keeps a control up to date from now on. */
  private with<C extends Control>(control: C): HTMLElement { this.controls.push(control); return control.element; }
  /** Something that isn't a control, and has words that change. */
  private live(element: HTMLElement, text: () => string) { const sync = () => write(element, text()); sync(); this.controls.push({ element, sync, fail() {} }); return element; }

  // ---- Starting

  private startParts(): HTMLElement[] {
    const { wrong, say } = alarm();
    const take = async (data: string, file: string) => say(await this.load(data, file)), read = async (file: File | undefined) => { if (file) { this.say(`Reading ${file.name}.`); await take(await file.text(), file.name); } };
    const choose = html("input", { type: "file", accept: ".csv,.tsv,.txt,.json,text/csv,application/json", "aria-label": "Choose a CSV or JSON file" }), pasted = html("textarea", { rows: 6, "aria-label": "Rows from a spreadsheet, with the names of the columns first" });
    choose.addEventListener("change", () => void read(choose.files?.[0]));
    const drop = html("div", { class: "ed-drop" }, html("p", {}, "Drop a CSV or JSON file here, or choose one."), choose);
    for (const type of ["dragenter", "dragover"]) drop.addEventListener(type, event => { event.preventDefault(); drop.setAttribute("data-over", ""); });
    drop.addEventListener("dragleave", () => drop.removeAttribute("data-over"));
    drop.addEventListener("drop", event => { event.preventDefault(); drop.removeAttribute("data-over"); void read(event.dataTransfer?.files[0]); });
    const samples = Object.entries(this.spec.samples ?? {});
    say(this.problem);
    return [
      html("h2", {}, this.saved ? `Add the data for "${this.saved.title}"` : "Start with your data"),
      html("p", {}, this.saved ? `It needs these columns: ${neededBy(this.saved).join(", ")}.` : "It stays in this browser, and nothing is sent anywhere. The first line needs the names of the columns."),
      drop, wrong,
      fold("paste", "Paste rows from a spreadsheet", pasted, button(() => void take(pasted.value, "data.csv"), {}, "Use these rows")),
      ...(samples.length ? [html("div", {}, html("p", {}, "Or try some made-up data:"), row(...samples.map(([name, text]) => button(() => void take(text, name), {}, labelFor(name.replace(/\.\w+$/, "")))))) ] : []),
      fold("open", "Open a dashboard you saved", this.opener(say)),
      ...(this.past.length ? [button(() => { this.saved = undefined; this.goTo("setup"); }, {}, "Keep the data I have")] : this.saved ? [button(() => { this.saved = undefined; this.builtFor = ""; this.render(); }, {}, "Start over")] : []),
    ];
  }
  private opener(say: (text: string | undefined) => void) {
    const choose = html("input", { type: "file", accept: ".json,application/json", "aria-label": "Choose a saved dashboard" });
    choose.addEventListener("change", async () => { const file = choose.files?.[0]; if (!file) return; try { await this.open(readSetup(await file.text())); } catch (error) { say((error as Error).message); } });
    return choose;
  }
  /** What shows in place of a dashboard with no charts. */
  private firstParts(): HTMLElement[] {
    return [
      html("h2", {}, "Add the first chart"), html("p", {}, "Check what each column is under Setup first. Then add a chart, or drag one here."),
      row(button(() => this.addFirst(), { class: "ed-main" }, "Start with a few charts"), button(() => this.goTo("build"), {}, "Choose a chart")),
    ];
  }
  private startOf(chart: Chart): Draft | string { const made = hasKind(chart.kind) ? chart.start(this.known) : "its import"; return typeof made === "string" ? made : { ...made, title: titleFor(made, this.known) } as Draft; }
  private addFirst() {
    // A heat table of two categories can be mostly empty, such as counties by states, so it's only for dates here.
    const ids = (this.known.waiting ? FIRST_STEPS : FIRST).map(ids => ids.filter(id => id !== "heat" || this.setup.date)), found = ids.flatMap(ids => ids.map(id => this.startOf(CHARTS.find(chart => chart.id === id)!)).find(made => typeof made !== "string") ?? []).slice(0, CARDS) as Draft[];
    // One with nothing beside it gets the whole row.
    for (let i = 0; i < found.length; i++) if (!found[i]!.width) { if (found[i + 1] && !found[i + 1]!.width) i++; else found[i]!.width = "full"; }
    this.change(setup => ({ ...setup, views: found.reduce((views, made) => [...views, unlike(made, views)], setup.views) }), `${many(found.length, "chart is", "charts are")} in. Change any of them with its Edit button.`, undefined, () => { const was = this.isPreview; this.panel = "build"; if (was) this.again(); });
  }

  // ---- Setup: the data, and what's true for the whole dashboard

  private setupParts(): HTMLElement[] {
    const { columns, count } = this.setup, names = [...Object.keys(this.data.raw[0]!), ...(count ? [count] : [])], typeOf = (name: string) => Object.hasOwn(columns, name) ? columns[name]!.type : undefined;
    const dates = names.filter(name => typeOf(name) === "date"), group = (title: string, about: string, found: string[], ...first: HTMLElement[]) => found.length ? [html("h3", {}, title), soft(about), ...first, ...found.map(name => this.fieldParts(name, Object.hasOwn(columns, name) ? columns[name] : undefined))] : [];
    const rates = Object.keys(this.setup.rates ?? {}), of = (...types: (string | undefined)[]) => names.filter(name => types.includes(typeOf(name)));
    return [
      html("h2", {}, "Setup"), this.live(soft(""), () => `${this.data.file}: ${this.counted()} Check what each column is, and change what isn't right.`),
      row(button(() => this.goTo("build"), { class: "ed-main" }, "Next: build"), button(() => this.restart(), {}, "Use other data")),
      ...group("Dates", "When things happened.", dates, html("div", { class: "ed-across" }, this.with(menu({ key: "timeline", label: "Charts go over time by" }, () => [...dates.map((name): Choice => [name, this.setup.columns[name]?.label ?? labelFor(name)]), ["", "None of them"]], () => this.setup.date ?? "", (name, from) => this.change(setup => this.dated(setup, withDate(setup, name || undefined, this.data.raw)), "", from, undefined, name || undefined))))),
      ...group("Measures", "The numbers that charts show.", of("number")),
      ...group("Dimensions", "What charts split and filter by.", of("category", "yesno", "groups")),
      ...group("Words", "They show beside a number, and nothing is split by them.", of("text")),
      ...group("Left out", "Charts don't use these.", of(undefined)),
      ...this.levelParts(), ...this.stepParts(),
      html("h3", {}, "Percents and averages"), soft("One column divided by another, so it's right for every filter. A row that's missing one of the two is left out."),
      ...rates.map(name => row(this.live(html("span", {}), () => { const rate = this.setup.rates?.[name]; return rate ? `${rate.label}: ${labelOf(rate.divide[0], this.known)} divided by ${lower(labelOf(rate.divide[1], this.known))}` : ""; }), button(() => this.change(({ rates: { [name]: _, ...others } = {}, ...setup }) => ({ ...setup, ...(Object.keys(others).length && { rates: others }) }), "Removed."), { "aria-label": `Remove: ${this.setup.rates![name]!.label}` }, "Remove"))),
      this.rateForm(),
      ...this.wholeParts(),
    ];
  }
  /** One column: what it is, how it's read, and some of what's in it. */
  private fieldParts(name: string, column: ColumnSpec | undefined): HTMLElement {
    const now = () => Object.hasOwn(this.setup.columns, name) ? this.setup.columns[name] : undefined, key = (part: string) => `column ${name} ${part}`;
    const set = (change: object, from: Control) => this.change(setup => ({ ...setup, columns: { ...setup.columns, [name]: { ...setup.columns[name], ...change } as ColumnSpec } }), "", from, undefined, name);
    const isCount = name === this.setup.count, examples = isCount ? [] : [...new Set(this.data.raw.slice(0, 200).map(row => textOf(row[name]).trim()).filter(Boolean))].slice(0, 3);
    const label = () => now()?.label ?? labelFor(name), isMain = () => name === this.setup.date;
    /** What the builder found in it. */
    const about = () => {
      const all = this.known.names[name], days = this.made!.days[name], places = this.known.placesIn[name];
      return [
        isCount ? "How many rows there are. The builder adds it, so things can be counted." : examples.length ? `Such as ${examples.map(text => `"${text.length > 40 ? `${text.slice(0, 40)}…` : text}"`).join(", ")}.` : "",
        days ? `${days.isMonths ? "Months" : "Days"} from ${days.first} to ${days.last}.${days.none ? ` ${many(days.none, "row has", "rows have")} "No date".` : ""}` : all && column?.type !== "date" ? `${many(all.length, "name", "names")}${places ? `, and they're ${lower(shapeName(places, this.shapes))}` : ""}.` : "",
        Object.hasOwn(this.data.notes, name) ? this.data.notes[name]! : "",
      ].filter(Boolean).join(" ");
    };
    const lengths = (): Choice[] => INCREMENTS.slice(this.made!.days[name]?.isMonths ? 2 : 0).map(each => [each, upper(each)]);
    return html("fieldset", { class: "ed-one" }, html("legend", {}, this.live(html("bdi", {}), label)), this.live(soft(""), about), html("div", { class: "ed-across" },
      ...(column ? [this.with(box({ key: key("label"), label: "What to call it" }, label, this.needed("a name", (text, from) => set({ label: text }, from))))] : []),
      ...(isCount ? [] : [this.with(menu({ key: key("type"), label: "It's a" }, () => TYPES, () => now()?.type ?? "", (value, from) => this.change(setup => this.dated(setup, withType(setup, name, value as ColumnSpec["type"] | "", label(), this.data.raw)), "", from, undefined, name)))]),
      ...(column?.type === "number" && !isCount ? [
        this.with(menu({ key: key("adds"), label: "How it adds up" }, () => ADDS, () => sumOf(now() as never), (value, from) => set(SUMS[value as keyof typeof SUMS], from))),
        this.with(menu({ key: key("format"), label: "How it reads" }, () => FORMATS, () => (now() as { format?: string }).format ?? "", (format, from) => set({ format }, from))),
      ] : []),
      ...(column?.type === "yesno" ? (["yes", "no"] as const).map(word => this.with(box({ key: key(word), label: `What ${word} is called` }, () => (now() as { yes?: string; no?: string })[word] ?? upper(word), (text, from) => set({ [word]: text || undefined }, from)))) : []),
      ...(column?.type === "date" ? [
        this.with(menu({ key: key("each"), label: "Show it by" }, () => isMain() ? [["", "As it is in the data"], ...lengths()] : lengths(), () => (isMain() ? this.setup.each : (now() as { each?: string }).each) ?? "", (each, from) => isMain() ? this.set("each", each || undefined, from) : set({ each }, from))),
        this.with(check({ key: key("first"), label: "The day comes before the month, such as 31/1/2026" }, () => !!this.setup.dayFirst?.includes(name), (on, from) => this.change(setup => this.dated(setup, put(setup, "dayFirst", listed(setup.dayFirst, name, on))), "", from))),
      ] : []),
    ));
  }
  /** Which columns are inside others, so people know what a map or a card can open. */
  private levelParts(): HTMLElement[] {
    const { chains, same } = this.made!.levels, name = (key: string) => labelOf(key, this.known); if (!chains.length && !same.length) return [];
    const say = (chain: string[]) => { const [outer, inner] = chain.slice(-2).map(key => lower(name(key))) as [string, string], isMap = chain.every(key => this.known.placesIn[key]); return `Each ${inner} is in one ${outer}. ${isMap ? "A Map Stack can go from one to the next." : "An Expanding Card can open one to show the next."}`; };
    return [
      html("h3", {}, "Levels"), soft("Columns that are inside others, worked out from the rows."),
      html("ul", { class: "ed-levels" }, ...chains.map(chain => html("li", {}, html("b", {}, chain.map(name).join(" › ")), " ", html("span", {}, say(chain)))), ...same.map(([a, b]) => html("li", {}, html("b", {}, `${name(a)} and ${lower(name(b))}`), " ", html("span", {}, "They always go together, so charts need only one of them.")))),
    ];
  }
  /** When the data was described by its last date, it still is after the dates are read another way. */
  private dated(was: Setup, next: Setup): Setup {
    const { raw } = this.data, had = lastOf(was, raw); if (had && was.asOf !== had) return next;
    const now = lastOf(next, raw); return now && (had || was.asOf < now || was.asOf === today()) ? { ...next, asOf: now } : next;
  }
  /** For a log of steps: what moves, the step it got to, and where it ends. */
  private stepParts(): HTMLElement[] {
    const { columns, date, steps } = this.setup, categories = Object.keys(columns).filter(name => columns[name]!.type === "category");
    if (!steps && (!hasKind("process") || !date || categories.length < 2)) return !steps && hasKind("process") && date && categories.some(isCalled) ? [html("h3", {}, "Steps in a process"), soft("To see how long each step takes, the column with what moves has to be a Category. Its IDs may have been read as numbers, so change \"It's a\" for that column.")] : [];
    const left = steps ? categories.filter(name => TAKEN.includes(name) && name !== steps.item && name !== steps.phase).map(name => `"${columns[name]!.label}"`) : [];
    const { raw } = this.data, use = (make: (setup: Setup) => Setup["steps"], from: Control) => { let gone = 0; this.change(setup => { const steps = make(setup), was = setup.steps, made = withSteps(setup, raw, steps, steps && steps.item === was?.item && steps.phase === was.phase ? this.made!.allSteps : undefined); gone = made.gone; return made.setup; }, () => gone ? `${many(gone, "chart", "charts")} used columns that aren't there now, and ${gone === 1 ? "is" : "are"} gone. Undo brings ${gone === 1 ? "it" : "them"} back.` : "", from); };
    const now = () => this.setup.steps;
    /** One of the two columns. Choosing what the other one has swaps them. */
    const pick = (key: "item" | "phase", label: string) => this.with(menu({ key: `steps ${key}`, label }, () => categories.map((name): Choice => [name, columns[name]!.label]), () => now()?.[key] ?? "", (name, from) => use(setup => {
      const was = setup.steps!, other = key === "item" ? "phase" : "item", next = { ...was, ...(was[other] === name && { [other]: was[key] }), [key]: name };
      return stepsFrom(setup, raw, next.item, next.phase, next.unit);
    }, from)));
    return [
      html("h3", {}, "Steps in a process"),
      this.with(check({ key: "steps", label: "Each row is something arriving in a step", help: "Such as an application that got to review on March 3. It makes a Process Map, with how long each step takes." }, () => !!now(), (on, from) => use(setup => { if (!on) return; const { item, phase } = likely(setup, rowsFor(setup, raw)); return stepsFrom(setup, raw, item!, phase!); }, from))),
      ...(steps ? [
        pick("item", "What moves"), pick("phase", "The step it got to"),
        this.with(together("Steps that end it", ...this.made!.allSteps.map(name => check({ key: `steps end ${name}`, label: name }, () => !!now()?.done?.includes(name), (on, from) => use(({ steps }) => put(steps!, "done", listed(steps!.done, name, on)), from))))),
        this.with(menu({ key: "steps unit", label: "Time is in" }, () => [["", "Days"], ["hours", "Hours"]], () => now()?.unit ?? "", (unit, from) => use(({ steps }) => put(steps!, "unit", unit || undefined), from))),
        soft("Charts now show how many were in each step, and for how long. The file's other categories can still split and filter them, using what each one's first row says. Its numbers aren't used."),
        ...(left.length ? [soft(`${left.join(" and ")} can't, because charts already use ${left.length > 1 ? "those names" : "that name"}. Rename ${left.length > 1 ? "them" : "it"} in the file.`)] : []),
      ] : []),
    ];
  }
  private rateForm() {
    const made = { label: "", top: "", bottom: "", format: ".1%" }, sums = () => choicesFor("sum", this.known).map((name): Choice => [name, labelOf(name, this.known)]);
    const label = box({ key: "rate label", label: "What to call it" }, () => made.label, text => { made.label = text; }), pick = (key: "top" | "bottom", name: string) => menu({ key: `rate ${key}`, label: name }, () => [["", "Choose one"], ...sums()], () => made[key], value => { made[key] = value; });
    const top = pick("top", "Divide"), bottom = pick("bottom", "By"), format = menu({ key: "rate format", label: "How it reads" }, () => FORMATS, () => made.format, value => { made.format = value; });
    return fold("rate", "Add one", ...[label, top, bottom, format].map(c => this.with(c)), button(() => {
      const wrong = !made.top ? top : !made.bottom ? bottom : undefined;
      if (wrong) return this.refuse(wrong, "Choose a column.");
      const say = made.label || `${labelOf(made.top, this.known)} per ${lower(labelOf(made.bottom, this.known))}`; let name = say;
      while (Object.hasOwn(this.known.columns, name) || Object.hasOwn(this.known.rates, name)) name += " 2";
      this.change(setup => ({ ...setup, rates: { ...setup.rates, [name]: { label: say, divide: [made.top, made.bottom], format: made.format } } }), `${say} is in.`, label);
    }, { "data-key": "rate add" }, "Add it"));
  }

  // ---- Charts

  private addParts(): HTMLElement[] {
    const card = spotOf(this.setup, this.into)?.view;
    const all = CHARTS.filter(chart => hasKind(chart.kind) && !(card && ["title", "expand"].includes(chart.kind))).map(chart => ({ chart, made: this.startOf(chart) })), can = all.filter(({ made }) => typeof made !== "string"), cannot = all.filter(({ made }) => typeof made === "string");
    return [
      ...(card ? [html("h2", {}, `Add a chart to "${card.title}"`), row(button(() => this.goTo(idOf(card)), { class: "ed-main" }, "Back to the card"))] : [html("h2", {}, "Build"), ...this.filterParts(), html("h3", {}, "Add a chart"), soft("Press one to add it at the end, or drag it to its place.")]),
      html("div", { class: "ed-list" }, ...can.map(({ chart }) => {
        const made = button(() => this.add(chart, undefined, card), { "data-key": `add ${chart.id}` }, html("b", {}, chart.name), html("span", {}, chart.asks));
        if (!card) this.drags(made, () => chart.name, at => this.add(chart, at), false);
        return made;
      })),
      ...(cannot.length ? [fold("cannot", many(cannot.length, "needs other data", "need other data"), html("ul", {}, ...cannot.map(({ chart, made }) => html("li", {}, html("b", {}, `${chart.name}: `), `${made}.`))))] : []),
    ];
  }
  /** Adds a chart at a place on the dashboard, or at the end of a card. */
  private add(chart: Chart, at = this.setup.views.length, card?: Draft) {
    const start = this.startOf(chart); if (typeof start === "string") return;
    let made = start;
    this.change(setup => {
      const now = card && setup.views.find(view => idOf(view) === idOf(card)); if (card && !now) return setup;
      made = allUnlike(now ? this.fitted(now, start) : start, everyOne(setup.views));
      if (!now) return { ...setup, views: setup.views.toSpliced(at, 0, made) };
      return putBack(setup, now, [...chartsIn(now), made]);
    }, () => card ? `${chart.name} is in "${card.title}". Its settings are open.` : `${chart.name} is in, at place ${this.find(idOf(made)) + 1}. Its settings are open.`, undefined, () => this.edit(idOf(made)));
  }
  /** A chart as it can be in a card, or why it can't be there. */
  private fitted(card: Draft, view: Draft) { return fitIn(card, view, this.known) ?? fail(`"${view.title}" compares the same names that "${card.title}" has a row for. Use a chart of something else.`); }
  /** Where a chart is now, in what it's in. */
  private find(id: Panel | undefined, setup = this.setup) { return spotOf(setup, id)?.at ?? -1; }
  /** A chart's card on the dashboard. One that's in a closed row has none. */
  private cardOf(id: number) { const { at, card } = spotOf(this.setup, id)!, top = this.cards()[card ? this.find(idOf(card)) : at]; return card && top ? insideOf(top)[at] ?? top : top; }
  /** Opens the settings of a chart, and brings it into view. */
  private edit(id: number) {
    this.goTo(id);
    // On a phone, the settings are above the charts, so people see those.
    const isBeside = this.side.offsetWidth < this.frame.clientWidth;
    (isBeside ? this.cardOf(id) : this.side)?.scrollIntoView({ block: isBeside ? "nearest" : "start" });
  }
  private chartParts(view: Draft, card: Draft | undefined): HTMLElement[] {
    const id = idOf(view), now = () => spotOf(this.setup, id)?.view ?? view, name = () => chartOf(now())?.name ?? kindName(now().kind);
    /** A value can be worked out from the chart as it is when its turn comes. */
    const set = (key: string, value: unknown, from: Control) => { let lost = 0; this.change(setup => {
      const spot = spotOf(setup, id); if (!spot) return setup;
      const { views, at, card } = spot, was = views[at]!, next = changed(was, key, typeof value === "function" ? value(was) : value, this.known);
      // The charts in a card can change with it, and they're still the same ones.
      if (next.kind === "expand" && next.views !== was.views) lost = chartsIn(was).length - chartsIn(next).length;
      const inside = [id, ...chartsIn(was).map(idOf)], made = key === "title" ? next : allUnlike(next, everyOne(setup.views).filter(other => !inside.includes(idOf(other))));
      chartsIn(made).forEach((view, i) => still(chartsIn(next)[i]!, view));
      return putBack(setup, card, views.with(at, still(was, made)));
    }, () => lost ? `${many(lost, "chart", "charts")} in the card compared the same names, so ${lost === 1 ? "it's" : "they're"} gone. Undo brings ${lost === 1 ? "it" : "them"} back.` : "", from); };
    const { first, more } = fieldsFor({ view: now, known: () => this.known, shapes: this.shapes, set, refuse: (from, why) => this.refuse(from, why) }), isTitle = view.kind === "title", isCard = view.kind === "expand", cards = () => cardsOf(this.setup);
    const size = (key: "width" | "height", label: string, choices: Choice[]) => menu({ key, label }, () => choices, () => String(now()[key] ?? ""), (value, from) => set(key, value || undefined, from));
    return [
      html("h2", {}, `Edit: ${name()}`),
      row(button(() => this.goTo(card ? idOf(card) : "build"), { class: "ed-main" }, card ? "Back to the card" : "Done"), button(() => this.move(id, -1), { "data-key": "earlier" }, "Earlier"), button(() => this.move(id, 1), { "data-key": "later" }, "Later"), button(() => this.copy(id), { "data-key": "copy" }, "Copy"), button(() => this.drop(id), {}, "Remove")),
      this.with(box({ key: "title", label: isTitle ? "Heading" : "Title" }, () => now().title, (text, from) => set("title", text || titleFor(now(), this.known), from))),
      ...(isCard ? [html("h3", {}, "Charts it opens"), html("div", { class: "ed-list" }, ...chartsIn(view).map(inside => button(() => this.edit(idOf(inside)), {}, html("b", {}, inside.title), " ", html("span", {}, chartOf(inside).name)))), button(() => this.goTo("build", id), { "data-key": "add inside" }, "Add a chart to it"), html("h3", {}, "The row itself")] : []),
      ...first.map(c => this.with(c)),
      ...(isTitle || isCard || !cards().length ? [] : [this.with(menu({ key: "where", label: "Where it is" }, () => [["", "On the dashboard"], ...cards().map((card): Choice => [String(idOf(card)), `In "${card.title}"`])], () => { const card = spotOf(this.setup, id)?.card; return card ? String(idOf(card)) : ""; }, (to, from) => this.moveInto(id, Number(to), from)))]),
      ...(isTitle || isCard ? [] : [this.with(together("Size", size("width", "Width", WIDTHS), size("height", "Height", HEIGHTS)))]),
      ...(more.length ? [fold("more", "More settings", ...more.map(c => this.with(c)))] : []),
    ];
  }
  /** Moves a chart into a card, or out to the dashboard after the one it was in. */
  private moveInto(id: number, to: number, from: Control) {
    const spot = spotOf(this.setup, id); if (!spot) return;
    if (spot.card && spot.views.length < 2) return this.refuse(from, "A card needs a chart. Add another one to it first.");
    this.change(setup => {
      const now = spotOf(setup, id); if (!now) return setup;
      const without = around(setup, id, ({ views, at }) => views.toSpliced(at, 1)), target = without.views.find(view => idOf(view) === to);
      if (target) return putBack(without, target, [...chartsIn(target), still(now.view, this.fitted(target, now.view))]);
      return now.card ? around(without, idOf(now.card), ({ views, at }) => views.toSpliced(at + 1, 0, now.view)) : setup;
    }, "Moved.", from);
  }
  private move(id: number, by: number) {
    const isLast = (setup: Setup) => { const spot = spotOf(setup, id); return !spot || spot.at + by < 0 || spot.at + by >= spot.views.length; };
    if (isLast(this.setup)) return this.say(by < 0 ? "It's already first." : "It's already last.");
    this.place(id, setup => isLast(setup) ? -1 : this.find(id, setup) + by);
  }
  /** Moves a chart to a place, counted without it. */
  private place(id: number, where: (setup: Setup) => number) {
    this.change(setup => {
      const to = where(setup);
      return to < 0 || to === this.find(id, setup) ? setup : around(setup, id, ({ view, views, at }) => views.toSpliced(at, 1).toSpliced(to, 0, view));
    }, () => `Moved to place ${this.find(id) + 1} of ${spotOf(this.setup, id)?.views.length}.`);
  }
  private copy(id: number) {
    let made: Draft | undefined;
    this.change(setup => around(setup, id, ({ view, views, at }) => views.toSpliced(at + 1, 0, made = allUnlike(structuredClone(view), everyOne(setup.views)))), "Copied. The copy is next, and its settings are open.", undefined, () => { this.panel = idOf(made!); });
  }
  private drop(id: number) {
    const spot = spotOf(this.setup, id); if (!spot) return;
    if (spot.card && spot.views.length < 2) return this.say("A card needs a chart. Add another one to it first, or remove the whole card.");
    this.change(setup => around(setup, id, ({ views, at }) => views.toSpliced(at, 1)), `"${spot.view.title}" is gone. Undo brings it back.`, undefined, () => this.goTo(spot.card ? idOf(spot.card) : "build"));
  }

  // ---- Filters, the whole dashboard, and the code

  /** The columns that a menu over the charts can have. */
  private filterNames() { return choicesFor("split", this.known).filter(name => this.known.names[name]!.length <= MOST_NAMES && !(this.known.waiting && name === NEXT)); }
  private filterParts(): HTMLElement[] {
    const names = this.filterNames(); if (!names.length) return [];
    const said = this.live(html("summary", {}), () => { const on = (this.setup.filters ?? []).map(name => labelOf(name, this.known)); return `Filters: ${on.length ? on.join(", ") : "none yet"}`; });
    return [html("details", { "data-key": "filters" }, said, this.with(together("Menus over the charts", ...names.map(name => check({ key: `filter ${name}`, label: labelOf(name, this.known) }, () => !!this.setup.filters?.includes(name), (on, from) => this.change(setup => put(setup, "filters", listed(setup.filters, name, on)), "", from))))))];
  }
  private wholeParts(): HTMLElement[] {
    const [name] = this.filterNames();
    return [
      html("h3", {}, "The whole dashboard"), html("div", { class: "ed-across" }, ...[
        box({ key: "title", label: "Title", help: name && `Put a column's name in braces to follow its filter, such as {${name}}.` }, () => this.setup.title, this.needed("a title", (title, from) => this.set("title", title, from))),
        box({ key: "source", label: "Where the data came from", help: "It shows under the dashboard." }, () => this.setup.source, this.needed("some words", (text, from) => this.set("source", text, from))),
        box({ key: "asOf", label: "The date it describes", type: "date" }, () => this.setup.asOf.length === 7 ? `${this.setup.asOf}-01` : this.setup.asOf, (text, from) => { if (isDate(text)) this.set("asOf", text, from); else this.refuse(from, "It needs a date."); }),
        box({ key: "hide", label: "Hide numbers from fewer rows than", help: "For presentation. It doesn't protect the data.", mode: "decimal" }, () => this.setup.hide ? String(this.setup.hide.below) : "", (text, from) => {
          const below = Number(text); if (text && !(below > 1)) return this.refuse(from, "Type a whole number over 1, or leave it empty.");
          this.set("hide", text ? { below } : undefined, from);
        }),
        menu({ key: "palette", label: "Colors" }, () => [["", "Violet"], ...Object.keys(PALETTES).slice(1).map((name): Choice => [name, upper(name.replace("-", " and "))])], () => String(this.setup.look?.palette ?? ""), (value, from) => this.set("look.palette", value || undefined, from)),
        menu({ key: "mode", label: "Light or dark, for everyone" }, () => [["", "Whichever each person uses"], ["light", "Light"], ["dark", "Dark"]], () => this.setup.look?.mode ?? "", (value, from) => this.set("look.mode", value || undefined, from)),
        check({ key: "textures", label: "Patterns as well as colors, for everyone" }, () => !!this.setup.look?.textures, (on, from) => this.set("look.textures", on || undefined, from)),
      ].map(c => this.with(c))),
    ];
  }
  private previewParts(): HTMLElement[] {
    const { wrong, say } = alarm(), code = () => codeFor(this.setup, this.data.file);
    const copy = async () => { try { await navigator.clipboard.writeText(code()); this.say("Code copied."); } catch { this.say("The browser doesn't allow copying here. Select the code to copy it."); } };
    const text = (kind: string, words: string, ending: string) => { download(new Blob([words], { type: kind }), this.setup.title, this.setup.asOf, ending); this.say("The file is ready."); };
    return [
      html("h2", {}, "Preview"), soft("This is the dashboard as people will see it. When it's right, take the code or a file."), row(button(() => void copy(), { class: "ed-main" }, "Copy the code"), button(() => text("text/javascript", code(), "js"), {}, "Download the code"), button(() => text("application/json", JSON.stringify(this.setup, null, 2), "json"), {}, "Download the dashboard")),
      soft(`The code reads your data from ${this.data.file}, and anyone who can open your page can read that whole file. The dashboard is a file that opens here again, and it asks for your data.`), this.live(soft(""), () => { const named = namedIn(this.setup); return `Your rows aren't in any of these files.${named.length ? ` These names from your data are: ${named.slice(0, MOST_SAID).join(", ")}${named.length > MOST_SAID ? `, and ${many(named.length - MOST_SAID, "more", "more")}` : ""}.` : ""}`; }),
      fold("code", "See the code", html("pre", { role: "group", "aria-label": "Code", tabindex: 0, dir: "ltr" }, this.live(html("code", {}), code))),
      fold("open", "Open one you saved", this.opener(say)), wrong,
    ];
  }

  // ---- On the dashboard itself

  /** The cards and headings, in the same order as the setup's. */
  private cards() { return [...this.stage.shadowRoot?.querySelector(".views")?.children ?? []].filter((e): e is HTMLElement => !e.classList.contains("ed-bar")); }
  /** Each card gets something to drag it by, and a button for its settings. They aren't part of its picture, or of the 508 check. */
  private addHandles() {
    const inside = this.stage.shadowRoot!, cards = this.board ? this.cards() : [], { held } = this;
    inside.querySelectorAll(".ed-bar").forEach(bar => bar.remove());
    if (this.isPreview || !cards.length) return;
    if (inside.adoptedStyleSheets.length < 2) { const style = new CSSStyleSheet(); style.replaceSync(HANDLES); inside.adoptedStyleSheets.push(style); }
    cards.forEach((card, i) => {
      const view = this.setup.views[i]!, id = idOf(view), handle = html("span", { class: "ed-grip", title: "Drag to move" }, grip());
      this.drags(handle, () => view.title, at => {
        const next = this.setup.views[at], before = next && idOf(next);
        if (before !== id) this.place(id, ({ views }) => { const others = views.filter(other => idOf(other) !== id), to = others.findIndex(other => idOf(other) === before); return to < 0 ? others.length : to; });
      }, true);
      const bar = html("div", { class: "ed-bar", "data-aside": true }, handle, this.editor(view));
      if (view.kind === "title") card.before(bar); else card.prepend(bar);
    });
    this.openRows();
    if (held === undefined || inside.activeElement || this.root.activeElement && this.root.activeElement !== this.stage) return;
    const all = [...inside.querySelectorAll<HTMLElement>("button")]; (all.find(b => (b.getAttribute("aria-label") ?? b.textContent) === held) ?? inside.querySelector<HTMLElement>(".ed-bar button"))?.focus({ preventScroll: true });
  }
  private editor(view: Draft) { const id = idOf(view); return button(() => this.edit(id), { "aria-label": `Edit: ${view.title}`, "aria-pressed": String(this.panel === id) }, "Edit"); }
  /** Opens the rows that were open before the dashboard was drawn again, and the one with what's being edited. */
  private openRows() {
    const cards = this.cards(), spot = spotOf(this.setup, this.panel), edited = spot?.card ?? spot?.view;
    this.setup.views.forEach((view, i) => {
      if (view.kind !== "expand") return;
      const rows = [...cards[i]!.querySelectorAll<HTMLButtonElement>(".opens")];
      if (!rows.some(row => row.getAttribute("aria-expanded") === "true")) (rows.find(row => rows.length > 1 ? row.getAttribute("aria-label") === this.opened.get(idOf(view)) : this.opened.has(idOf(view))) ?? (view === edited ? rows[0] : undefined))?.click();
    });
    this.addInside();
  }
  /** The charts in an open row get an Edit button too. A row can open and close at any time. */
  private addInside() {
    if (this.isPreview || !this.board) return;
    this.cards().forEach((card, i) => insideOf(card).forEach((element, at) => {
      const card = this.setup.views[i], view = card && chartsIn(card)[at];
      element.querySelector(":scope > .ed-bar")?.remove();
      if (view) element.prepend(html("div", { class: "ed-bar", "data-aside": true }, this.editor(view)));
    }));
  }
  private drags(handle: HTMLElement, name: () => string, drop: (at: number) => void, isTouch: boolean) {
    draggable(handle, name, { root: this.frame, drop, placeAt: (x, y) => placeIn(this.cards().map(card => card.getBoundingClientRect()), (this.board ? this.stage : this.empty).getBoundingClientRect(), x, y) }, isTouch);
  }
}
