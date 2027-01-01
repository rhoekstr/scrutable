// Small charts: one in each cell of a table, or the same one for each name. Each opens as a whole chart, so nothing is left out.
import { columnsOf, isOthers, numbersAt, specOf, STATUS, type Answer, type Numbers } from "../data/answer.ts";
import { readDate } from "../data/format.ts";
import type { TableSpec } from "../data/table.ts";
import { wordsOf } from "./bars.ts";
import { Card, type Contents, type Shell } from "./card.ts";
import { keyList, markIcon } from "./dial.ts";
import { arrange, button, choice, html, measure, remOf, reuse, svg, tick, widthOf } from "./dom.ts";
import type { Cell } from "./export.ts";
import type { Full } from "./full.ts";
import { KINDS } from "./kinds.ts";
import type { Ends } from "./mini.ts";
import { MOST_MOVING, partsThatMove, REVEAL, type Moves } from "./motion.ts";
import { pillOf, readPill } from "./pill.ts";
import { cornersOf } from "./place.ts";
import { Reading, type Filtered } from "./reading.ts";
import { canShare, smallOf, together } from "./small.ts";
import { WHOLE, type Pointed, type Spot, type Words } from "./tip.ts";
import { DOT, nearest } from "./trend.ts";
import { makeChart, type AnyView, type Split } from "./view.ts";
import { full, listAll, lower, nameItem, readValue, sayHidden, upper } from "./words.ts";
import { isOff, sayOff, whyOff } from "./zero.ts";

/** What small charts get from the dashboard they're in. */
export type AroundGrid = Shell & {
  split: Omit<Split, "kept" | "label">;
  /** A column that one kind of small chart is split by, too, such as a survey's answers. */
  splitOf(column: string): Split;
  /** Shows one of them as a whole chart, in the full-size window. */
  open(column: number, name: string): void;
  /** For a card that expands: how to count the charts for a row and then open it, where that's a pop-up, how to draw its charts, and what to do after it opens or closes. */
  row: { count(name: string): void; full: Full; draw(isStill: boolean): void; changed(): void };
};
type Column = { title: string; reading: Reading; /** The place of each name in its answer. */ places: Map<string, number>; /** Undefined when each name has its own scale. */ shared?: Ends | undefined; /** What it says about zero. */ off: string; /** The place of the date it shows. */ at: number; wide: number };
export type Row = { element: HTMLElement; /** The button with its name, unless the card has only one row. */ name?: HTMLElement; cells: { element: HTMLElement; picture: SVGSVGElement; amount: HTMLElement; words: HTMLElement; mark: SVGElement }[] };

/** In rem: how tall a chart is, in a table and on its own, and the least room for a column. With less than two of them, a chart goes under its column's name. */
const TALL = { table: 2.75, multiples: 5, expand: 2.75 }, ROOM = 8;
/** The least width of a small chart, in pixels. */
const NARROW = 48;
/** In rem: the space around a small chart and its number. */
const EDGES = 1.625;

export class Grid extends Card {
  /** Whether it's a table, with a row for each name. */
  private isTable: boolean;
  protected contents: Contents;
  private columns: Column[];
  private names: string[] = [];
  private lines = new Map<string, Row>();
  private body: HTMLElement;
  private heads: HTMLElement[];
  private marks: ReturnType<typeof keyList>;
  protected around: AroundGrid;
  private label: string;
  private startMoving = partsThatMove();
  /** In rem: the longest number in each column. */
  private longest: number[] = [];
  private kept!: ReadonlySet<string>;
  /** What its small charts were last measured for. */
  private laid = "";

  constructor(spec: AnyView, table: TableSpec, around: AroundGrid) {
    const isTable = spec.kind === "table" || spec.kind === "expand" && !!spec.by, label = spec.by ? specOf(table, spec.by).label : "", key = keyList();
    const columns = spec.columns!.map((column): Column => {
      // The table's own summary is about every column, so it's always the built-in one.
      const whole = { ...column, by: spec.by, sentence: undefined } as AnyView;
      return { title: column.title!, reading: new Reading(whole, table, makeChart(whole, [], [], true), undefined, around.lastReal), places: new Map(), off: "", at: 0, wide: NARROW };
    });
    const heads = columns.map(({ title }) => html("th", { scope: "col", role: "columnheader" }, html("span", {}, title), html("span", { class: "soft" })));
    const body = isTable ? html("tbody", { role: "rowgroup" }) : spec.by ? html("ul", { class: "tiles" }) : html("div");
    const element = html("div", {}, isTable ? html("table", { class: "cells", role: "table" }, html("caption", {}, spec.title), html("thead", { role: "rowgroup" }, html("tr", { role: "row" }, html("th", { scope: "col", role: "columnheader" }, label), ...heads)), body) : body);
    super(spec, table, around, { element, key: key.list, pointed: { find: (...all) => this.find(...all), mark: spot => this.mark(spot) }, read: spot => this.read(spot), hasFirst: false });
    this.isTable = isTable; this.columns = columns; this.heads = heads; this.body = body; this.marks = key; this.around = around; this.label = label;
    this.contents = this.say();
  }

  protected override get pages() { return true; }

  /** One answer for each column. */
  show(answers: Answer[], [kept]: ReadonlySet<string>[], filtered: Filtered, moves?: Moves) {
    const split = { ...this.around.split, label: this.label, kept: kept! };
    this.kept = kept!;
    this.columns.forEach((column, c) => {
      const answer = answers[c]!;
      column.reading.take(answer, filtered, { splits: [...(this.spec.by ? [split] : []), ...columnsOf(column.reading.spec).slice(1).map(name => this.around.splitOf(name))], ink: split.ink });
      column.places = new Map(answer.items.map((item, k) => [nameItem(item), k]));
      const marked = KINDS[column.reading.spec.kind].eachDate ? answer.dates.indexOf(filtered.moment!) : -1;
      column.at = marked < 0 ? answer.projected - 1 : marked;
    });
    // The first column puts them in order. A name that's only in another column comes after.
    this.names = [...new Set(answers.flatMap(a => a.items.flatMap(item => isOthers(item) ? [] : [item.name])))];
    this.marked = filtered.moment === undefined ? "" : readDate(filtered.moment);
    this.momentWords.textContent = this.marked;
    return { sized: this.drawn, draw: () => this.update(moves) };
  }

  /** The names on this page of them. */
  get shownNames() { return this.names.slice(0, this.showing); }
  /** Goes back to a small chart that was open, or to the nearest thing there is. */
  focus(c: number, name: string) {
    const cell = this.lines.get(name)?.cells[c]?.element; // A filter can take its row off the page while it's open.
    (cell?.isConnected ? cell : this.element.querySelector<HTMLElement>(".tools button:not(.filtered)"))?.focus({ preventScroll: true });
    this.leave();
  }

  protected draw(moves?: Moves) {
    const names = this.shownNames, rem = remOf(), pen = measure(this.drawn), high = Math.round(TALL[this.spec.kind as "table"] * this.tall * rem), wide = widthOf(this.drawn), { columns } = this;
    const words = columns.map(column => names.map(name => this.amountOf(column, column.places.get(name)))), rooms = words.map(all => Math.max(...all.map(word => pen(word.replace(/\d/g, "0"), rem, 500))) / rem);
    // Going from date to date, the longest one so far counts, so the layout doesn't jump back and forth as the numbers change.
    this.longest = rooms.map((room, c) => this.marked ? Math.max(room, this.longest[c] ?? 0) : room);
    // A long number can leave its chart too little room, even in a wide enough column.
    const isCrowded = columns.some(({ reading: { spec: { kind } } }, c) => smallOf(kind) && wide / (columns.length + 1) - (this.longest[c]! + EDGES) * rem < NARROW);
    this.drawn.classList.toggle("stacked", wide > 0 && (isCrowded || wide < (columns.length + 1) * ROOM * rem));
    this.drawn.classList.toggle("tight", wide > 0 && wide < 2 * ROOM * rem);
    const rows = reuse(this.lines, names, name => this.build(name), this.names);
    arrange(this.body, this.inBody(rows.map(r => r.element)));
    rows.forEach((row, i) => row.name?.setAttribute("aria-pressed", String(this.kept.has(names[i]!))));
    columns.forEach((column, c) => {
      const { reading, places, title } = column;
      rows.forEach((row, i) => {
        const { amount, words: said, element, picture } = row.cells[c]!, k = places.get(names[i]!);
        if (reading.spec.kind === "pill" && k !== undefined) amount.replaceChildren(pillOf(readPill(reading.shown, k))); else amount.textContent = words[c]![i]!;
        element.style.setProperty("--room", `${rooms[c]!.toFixed(2)}rem`); picture.style.height = `${high}px`;
        said.textContent = `${names[i] ? `${names[i]}, ${lower(title)}` : title}: ${k === undefined ? "No data." : reading.say(k, column.at, this.spec.columns![c]!.sentence)}`;
      });
    });
    // All of the measuring comes before any of the drawing.
    // Measuring makes the browser lay out the page, so it's only for what can change how wide they are.
    const laid = [wide, rem, this.drawn.className, rows.length, ...rooms].join();
    if (!wide || laid !== this.laid) columns.forEach((column, c) => { column.wide = Math.max(NARROW, rows[0]?.cells[c]!.picture.clientWidth ?? 0); });
    this.laid = laid;
    const isMany = rows.length * columns.length > MOST_MOVING, { named, go } = this.startMoving(isMany ? undefined : moves), groups: SVGElement[] = [];
    columns.forEach((column, c) => {
      const { reading, places, wide } = column, { shown } = reading, spec = this.withZero(c, reading.spec), small = smallOf(spec.kind);
      if (!small) return;
      const own = this.names.map(name => { const k = places.get(name); return k !== undefined && small.ends ? small.ends(shown, k, spec) : [0, 0] as Ends; });
      column.shared = small.ends && this.share(column, own);
      const drawn = own.filter(([low, high]) => high > low).map(ends => column.shared ?? ends);
      column.off = spec.zero === false ? sayOff(drawn.filter(isOff).length, drawn.length) : "";
      rows.forEach((row, i) => {
        const name = names[i]!, k = places.get(name), { picture, mark } = row.cells[c]!;
        picture.setAttribute("viewBox", `0 0 ${wide} ${high}`);
        const group = svg("g", { "data-grow": "across" }, ...k === undefined ? [] : small.draw({ shown, k, wide, high, rem, ends: column.shared ?? own[i]!, ink: this.around.split.ink({ name }), at: column.at, sides: spec.sides, named: (part, e) => named(`${c} ${name} ${part}`, e) }));
        mark.replaceChildren();
        picture.replaceChildren(group, mark);
        groups.push(group);
      });
    });
    go(groups, groups.map(() => REVEAL));
    const separate = columns.filter(({ reading: { spec }, shared }) => smallOf(spec.kind)?.ends && !shared);
    // It's said where people compare: in the column's heading, or at the bottom when there isn't one.
    const { isTable } = this, hasHeads = isTable && !this.drawn.classList.contains("stacked");
    if (isTable) columns.forEach((column, c) => { this.heads[c]!.lastElementChild!.textContent = `${this.aboutColumn(column)}${hasHeads && separate.includes(column) ? ". Each row has its own scale" : ""}`; });
    const scales = !separate.length || hasHeads ? "" : `Each ${columns.length > 1 ? "row" : "chart"} has its own scale${separate.length < columns.length ? `: ${listAll(separate.map(c => c.title))}` : ""}`;
    // Every mark on a small chart is a target or something it's compared with.
    this.marks.draw([...columns.flatMap(({ title, reading: { shown, short, spec } }) => smallOf(spec.kind) ? wordsOf({ ...shown, format: short }).map(words => ({ words: columns.length > 1 ? `${title}, ${lower(words)}` : words, icon: smallOf(spec.kind)!.icon?.() ?? markIcon(false, spec.kind === "trend") })) : []), ...(scales ? [{ words: scales }] : [])]);
  }
  /** What else Info says. */
  protected get alsoInfo(): [string, string][] { return []; }
  /** Everything in the table's body, in order. */
  protected inBody(rows: HTMLElement[]) { return rows; }
  /** A small chart's settings, with whether its scale has zero. The whole chart that it opens gets the same. */
  withZero(c: number, spec: AnyView): AnyView { const { hasZero } = this.columns[c]!.reading; return hasZero === undefined ? spec : { ...spec, zero: hasZero }; }
  /** One scale for every name, when the app asks for it or all of them can be read on it. Names that aren't showing yet count too, so showing more never changes it. */
  private share({ reading: { spec, shown: { format } }, shared }: Column, own: Ends[]): Ends | undefined {
    if (this.spec.scales) return this.spec.scales === "shared" ? together(own, format) : undefined;
    // Going from date to date, the choice stays as it is. A bar with nothing beside it says something only on a shared scale.
    const isShared = this.marked ? !!shared : spec.kind === "bars" && !spec.target && spec.compare === undefined && !spec.earlier || canShare(own, smallOf(spec.kind)!.least);
    return isShared ? together(own, format) : undefined;
  }

  protected build(name: string): Row {
    const cells = this.columns.map((column, c) => {
      const picture = svg("svg", { "aria-hidden": "true" }), amount = html("span", { class: "amount", "aria-hidden": "true" }), words = html("span", { class: "said" }), mark = svg("g");
      const hasChart = !!smallOf(column.reading.spec.kind);
      return { element: hasChart ? button(() => this.around.open(c, name), { class: "cell", "aria-haspopup": "dialog", "data-column": c, "data-name": name }, picture, amount, words) : html("span", { class: "cell plain" }, amount, words), picture, amount, words, mark };
    });
    if (!this.spec.by) return { element: html("ul", { class: "glance" }, ...cells.map((cell, c) => html("li", {}, html("span", { class: "soft column", "aria-hidden": "true" }, this.columns[c]!.title), cell.element))), cells };
    const title = choice("cell-name", () => this.around.split.pick?.(name), tick(), name), { isTable } = this;
    // A narrow table is laid out as blocks, and browsers forget what its parts are without these roles.
    const element = isTable ? html("tr", { role: "row" }, html("th", { scope: "row", role: "rowheader" }, title), ...cells.map((cell, c) => html("td", { role: "cell" }, html("span", { class: "soft column", "aria-hidden": "true" }, this.columns[c]!.title), cell.element))) : html("li", {}, title, cells[0]!.element);
    return { element, name: title, cells };
  }
  /** The number beside a chart: the newest one, or the one on the date that's marked. */
  private amountOf({ reading, at }: Column, k?: number): string {
    if (k === undefined) return "No data";
    const { shown, short, spec } = reading, { answer } = shown;
    if (answer.spread) return reading.describe({ d: WHOLE, k, shape: [] }).lines[0]!.value;
    if (spec.kind === "pill") return readPill(reading.shown, k).words;
    return smallOf(spec.kind)?.amount?.({ ...shown, format: answer.survey ? shown.format : short }, k, spec) ?? readValue(answer, KINDS[spec.kind].eachDate ? at * answer.items.length + k : k, short);
  }
  /** What a column's numbers are, when its title doesn't say it all. */
  private aboutColumn({ title, reading }: Column) {
    const { label } = reading.shown, about = reading.shows(false), what = smallOf(reading.spec.kind)?.what?.(reading.shown, reading.spec) ?? "", rest = title === label ? about.slice(label.length).replace(/^[,.] /, "") : about;
    return `${what && `${what}. `}${upper(rest)}`;
  }

  private find: Pointed["find"] = (target, place) => {
    const cell = target.closest<HTMLElement>("button.cell"), { column, name } = cell?.dataset ?? {};
    if (!cell || name === undefined || this.lines.get(name)?.cells[Number(column)]?.element !== cell) return; // A card can have other small charts in a row that's open.
    const c = Number(column), { reading, places, wide, at } = this.columns[c]!, k = places.get(name), dates = smallOf(reading.spec.kind)?.places?.(reading.shown, wide), picture = this.lines.get(name)!.cells[c]!.picture.getBoundingClientRect();
    if (k === undefined) return;
    const { spread, survey } = reading.shown.answer, d = spread || survey ? WHOLE : !dates ? 0 : place ? nearest(dates.length, d => Math.abs(dates[d]! * picture.width / wide - (place.x - picture.left))) : at;
    return { d, k, c, shape: cornersOf(cell.getBoundingClientRect()), at: place, kind: "row" };
  };
  private read({ c, ...spot }: Spot): Words { return this.columns[c!]!.reading.describe(spot); }
  /** Marks the date the tooltip is about. */
  private mark(spot?: Spot) {
    for (const { cells } of this.lines.values()) for (const { mark } of cells) mark.replaceChildren();
    if (!spot) return;
    const { reading, wide } = this.columns[spot.c!]!, x = smallOf(reading.spec.kind)?.places?.(reading.shown, wide)[spot.d];
    if (x === undefined) return;
    const { mark, picture } = this.lines.get(nameItem(reading.shown.answer.items[spot.k!]!))!.cells[spot.c!]!;
    mark.replaceChildren(svg("line", { class: "guide", "data-decoration": true, x1: x, x2: x, y1: DOT, y2: picture.viewBox.baseVal.height - DOT }));
  }

  /** The words, table and files for all of the columns together. */
  private say(): Contents {
    const grid = this, { columns } = this, [first] = columns.map(c => c.reading) as [Reading], join = (parts: string[]) => [...new Set(parts.filter(Boolean))].join(" ");
    return {
      get rowCount() { return grid.names.length; },
      get filters() { return first.filters; },
      get empty() { return columns.every(c => c.reading.empty) ? first.empty : ""; },
      get points() { return join(columns.map(({ title, reading }) => reading.points && `${columns.length > 1 ? `${title}: ` : ""}${reading.points}`)); },
      // What's true of every column is said once. Anything else says which columns it's about.
      get caveats() {
        const notesOf = ({ off, reading }: Column) => off ? [off, ...reading.notes] : reading.notes, notes = [...new Set(columns.flatMap(notesOf))];
        return notes.map(note => { const about = columns.filter(c => notesOf(c).includes(note)); return about.length === columns.length || note === sayHidden(grid.source) ? note : `${listAll(about.map(c => c.title))}: ${lower(note)}`; }).join(" ");
      },
      shorten() { for (const { reading } of columns) reading.shorten(); },
      shows: isExact => columns.length > 1 ? `One row for each ${lower(this.label)}` : first.shows(isExact),
      rows: (isFile, most) => {
        const tables = columns.map(column => this.tableOf(column, isFile)), names = this.names.slice(0, most);
        return [[this.label, ...tables.flatMap(t => t.heads)], ...names.map((name): Cell[] => [name, ...columns.flatMap(({ places }, c) => { const k = places.get(name); return k === undefined ? tables[c]!.heads.map(() => isFile ? "" : "No data") : tables[c]!.cells(k); })])];
      },
      info: () => {
        const all = columns.map(c => new Map(c.reading.info())), about = all[0]!, one = (name: string): [string, string][] => about.has(name) ? [[name, about.get(name)!]] : [], shared = columns.filter(c => c.shared);
        return [...(this.contents.points ? [["In short", this.contents.points] as [string, string]] : []), ["To see more", "Click a small chart, or press Enter on it, to open the whole chart."], ...one("Source"),
          ...this.alsoInfo,
          ...columns.flatMap(({ title }, c): [string, string][] => [[title, [whyOff(columns[c]!.off) || all[c]!.get("How to read it"), all[c]!.get("How it's made"), all[c]!.get("Dates") && `Dates: ${all[c]!.get("Dates")}`].filter(Boolean).join(" ")]]),
          ...(shared.length ? [["One scale", `Every ${lower(this.label)} is on the same scale${shared.length < columns.length ? ` in ${listAll(shared.map(c => c.title))}` : ""}, so sizes can be compared.`] as [string, string]] : []),
          ...(new Set(all.map(a => a.get("Filters in use"))).size > 1 ? columns.map(({ title }, c): [string, string] => [`Filters in use for ${lower(title)}`, all[c]!.get("Filters in use")!]) : one("Filters in use")), ...one("Small counts"), ["Missing numbers", join(all.map(a => a.get("Missing numbers")!).filter(text => text !== "None.")) || "None."]];
      },
    };
  }
  /** One column's part of the table. A trend has its first and last numbers, and the whole chart's table has the rest. */
  private tableOf({ title, reading }: Column, isFile: boolean): { heads: string[]; cells(k: number): Cell[] } {
    const { shown: { answer }, spec } = reading, { dates, projected, items } = answer;
    if (KINDS[spec.kind].eachDate) {
      const places = [...new Set([0, projected - 1])];
      return { heads: places.map(d => `${title}, ${isFile ? dates[d] : readDate(dates[d]!)}`), cells: k => places.map(d => reading.cell(d * items.length + k, isFile)) };
    }
    if (answer.spread) {
      const words = (k: number) => { const { lines, more } = reading.describe({ d: WHOLE, k, shape: [] }); return [...lines.map((l): [string, string] => [l.name, l.value]), ...more]; }, counted = reading.shown.counted!, heads = [...new Set(items.flatMap((_, k) => words(k).map(([name]) => name)))];
      // A file has numbers, and not words, wherever it can.
      const number = (head: string, k: number) => !isFile || answer.status[k] === STATUS.hidden ? undefined : head === "Middle" ? smallOf(spec.kind)!.middle!(reading.shown, k) : head === counted.label ? answer.values[k]! : undefined;
      return { heads: heads.map(h => `${title}: ${lower(h)}`), cells: k => { const found = new Map(words(k)); return heads.map(h => { const n = number(h, k); return n === undefined ? found.get(h) ?? "" : full(n); }); } };
    }
    const [head, ...rows] = reading.rows(isFile);
    return { heads: head!.slice(1).map((h, i) => i || answer.survey ? `${title}: ${lower(String(h))}` : title), cells: k => rows[k]!.slice(1) };
  }
}
/** The part of an answer that's about these names. With `isAlone`, one name is the whole chart, so it isn't written there. */
export function only({ extent, ...answer }: Answer, names: string[], isAlone: boolean): Answer {
  const { items, values, status, dates } = answer, width = items.length, places = names.map(name => items.findIndex(item => nameItem(item) === name)), range = isAlone ? extent?.each?.get(names[0]!) : extent, leftOut = items.length - names.length;
  const cells = dates.flatMap((_, d) => places.map(k => k < 0 ? -1 : d * width + k)), pick = <N extends Numbers>(all: N) => numbersAt(all, cells), { spread, earlier, survey } = answer;
  const each = <T>(list: T[], none: T) => places.map(k => k < 0 ? none : list[k]!);
  const many = spread ? spread.steps.length / width : 0;
  return {
    ...answer, ...pick({ values, status }), items: isAlone ? [{ name: "" }] : names.map((name, i) => places[i]! < 0 ? { name } : items[places[i]!]!), also: answer.also.map(pick), ...(earlier && { earlier: pick(earlier) }), ...(range && range.low <= range.high && { extent: range }), ...(!isAlone && leftOut > 0 && { leftOut }),
    ...(survey && { survey: { ...numbersAt(survey, places.flatMap(k => survey.names.map((_, a) => k < 0 ? -1 : k * survey.names.length + a))), answered: Float64Array.from(places, k => k < 0 ? 0 : survey.answered[k]!) } }),
    ...(spread && { spread: { ...spread, steps: Float64Array.from({ length: many * places.length }, (_, i) => { const k = places[Math.floor(i / many)]!; return k < 0 ? 0 : spread.steps[k * many + i % many]!; }),
      below: each(spread.below, 0), above: each(spread.above, 0), lowest: each(spread.lowest, Infinity), highest: each(spread.highest, -Infinity) } }),
  };
}
