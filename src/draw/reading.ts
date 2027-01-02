// What a chart's numbers say: in its tooltip, its table, its sentences, its Info panel and its files.
import { isAtMoment, isOthers, MOST, overTimeOf, partsOf, specOf, STATUS, type Answer, type Numbers } from "../data/answer.ts";
import { fitted, format, LONGEST, readDate, type Format } from "../data/format.ts";
import { ARRIVED } from "../data/own.ts";
import { lengthOf } from "../data/periods.ts";
import { fill, fillAll } from "./sentence.ts";
import type { Notes } from "../data/notes.ts";
import { isDated, type NumberSpec, type TableSpec } from "../data/table.ts";
import type { Cell } from "./export.ts";
import { extraColumns, othersIn, readExtras, sayAhead, sayChange, sayCount, sayDates, sayNow, type Column } from "./extras.ts";
import { hasLeaders, KINDS, type Kind } from "./kinds.ts";
import { WHOLE, type MarkName, type Spot, type Words } from "./tip.ts";
import { readPill } from "./pill.ts";
import { sayLine } from "./trend.ts";
import type { AnyView, Chart, Settled, Shown } from "./view.ts";
import { cellOf, full, sayDate, isHidden, keyOf, listAll, lower, nameBefore, nameItem, readPeriod, readRange, readSource, readValue, sayHidden, someEmpty, someHidden, someMissing, upper, whyEmpty } from "./words.ts";
import { lowHigh } from "./zero.ts";

const LAST_IN = " Things counted at a moment use only the last date in it.";
/** The filters that are on, in words. `names` and `dates` say whether other columns or the dates are filtered. */
export type Filtered = { words: string[]; names: boolean; dates: boolean; /** The one date that's showing. */ moment?: string | undefined };

/** What a chart says about itself. */
type Told = Pick<Chart, "own" | "columns" | "summary" | "caveat" | "about" | "floats" | "regions" | "regionOf">;

export class Reading {
  readonly spec: AnyView;
  /** What the sentences and tables are about. */
  shown!: Settled;
  /** How the chart writes numbers, which can be shorter than it was asked. */
  short!: Format;
  /** The main points, which only screen readers and Info get, and what would mislead people without it. */
  points = ""; caveats = "";
  /** The caveats, one sentence at a time. */
  notes: string[] = [];
  /** Why there's nothing to show. */
  empty = "";
  private source: TableSpec;
  private chart: Told;
  private noted: Notes | undefined;
  /** The name a chart opened from a small one is about. Its answer doesn't have it. */
  private about: string | undefined;
  /** The last date with real numbers. Projections come after it. */
  private lastReal: string;
  /** The labels of several numbers. */
  private labels?: string[];
  /** With several numbers, the format each one has on the chart. */
  shorts?: Format[];
  private meaning: Pick<Shown, "label" | "format" | "formats" | "step" | "isRate" | "counted" | "along" | "shade" | "yesNo">;
  filters: string[] = [];

  constructor(spec: AnyView, table: TableSpec, chart: Told, notes: Notes | undefined, lastReal: string, about?: string) {
    this.spec = spec; this.source = table; this.chart = chart; this.noted = notes; this.lastReal = lastReal; this.about = about;
    const { read } = this, { label, format: usual } = read(spec.value);
    const { answer: yesNo } = table.rates?.[spec.value] ?? {};
    this.meaning = { label, format: usual, step: usual.step, isRate: Object.hasOwn(table.rates ?? {}, spec.value), ...(yesNo && { yesNo }) };
    if (spec.values) {
      const all = spec.values.map(read);
      this.labels = all.map(a => a.label);
      this.meaning.label = listAll(this.labels); this.meaning.formats = all.map(a => a.format);
    }
    if (KINDS[spec.kind].takes.includes("count")) this.meaning.counted = { ...(spec.count && !spec.per ? read(spec.count) : { label: "How many", format: format(",.0f") }), isNamed: !!spec.count && !spec.per, ...(spec.per && Object.hasOwn(table.columns, spec.per) && { per: this.labelOf(spec.per), ...(spec.count && { only: this.labelOf(spec.count) }) }) };
    if (spec.along !== undefined) this.meaning.along = read(spec.along);
    const second = spec.shade ?? spec.wide;
    if (second) this.meaning.shade = read(second);
  }

  take(answer: Answer, { words, names, dates, moment }: Filtered, look: Pick<Settled, "splits" | "ink" | "where" | "splitOf">) {
    if (this.labels) answer = asLines(answer, this.labels);
    const { spec, source } = this, column = source.columns[spec.value], { eachDate } = this.kind;
    // A target of 100,000 people is wrong for one department. A rate's target is right for everyone.
    const isPaused = column?.type === "number" && (names || dates && !eachDate && column.overTime === "sum");
    const extras = readExtras(spec, answer, this.labelOf, isPaused, this.isMoment(answer)), [first] = look.splits;
    this.shown = { answer, moment, within: words.join("; "), ...this.meaning, kept: first?.kept ?? new Set(), pick: first?.pick, extras, ...look };
    this.filters = words;
    this.shorten();
    const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");
    // Not known is an answer too.
    this.empty = spec.kind === "pill" && answer.also.some(a => a.values.some(n => n > 0)) ? "" : whyEmpty(answer, words.length > 0);
    const { sentence } = spec, own = sentence && !this.empty ? fillAll(sentence, eachDate, { shown: this.shown, labelOf: this.labelOf, about: this.about }) : "";
    this.points = this.empty ? "" : own || join(this.chart.summary?.(this.shown), ...this.sayExtras());
    this.notes = (this.empty ? [this.empty, someHidden(answer) && sayHidden(source, this.spec.per)] : [answer.caveat, this.chart.caveat?.(this.shown, this.drawn), ...this.sayCaveats(), this.hasMissing && this.sayMissing(), this.hasBreaks && "Some dates have no data.", someHidden(answer) && sayHidden(source, this.spec.per)]).filter(note => !!note) as string[];
    this.caveats = this.notes.join(" ");
  }

  /** The usual format, or a shorter one when the chart's numbers are long. A chart about shape shortens its own, because its values are counts. */
  shorten() {
    // A scale without zero is there to show small changes, so its numbers have to show them too. It has about 4 steps.
    const fit = (usual: Format, all: number[]) => { const [low, high] = lowHigh(all); return fitted(usual, all, LONGEST, this.hasZero === false ? (high - low) / 4 : 0); };
    const { format, formats } = this.meaning, { answer: { values, spread, field } } = this.shown;
    // Lines on one scale all have to fit it. With two scales, each has its own.
    this.shorts = formats?.map((f, k) => fit(f, [...values].filter((_, at) => this.spec.kind !== "dual" || at % formats.length === k)));
    if (this.shorts || spread || field || this.kind.shares) { this.short = this.shorts?.[0] ?? format; return; }
    const short = fit(format, [...this.drawnNumbers()]), main = Math.abs(values[0]!);
    // One large target can't leave a chart's only number with nothing to say.
    this.short = this.kind.isOne && main && main < 10 * short.step ? format : short;
  }
  /** What the chart draws, with its short numbers. */
  get drawn(): Settled { const { shown, short, shorts } = this; return { ...shown, format: short, ...(shorts && { formats: shorts }) }; }
  /** Every number the chart has room for, so they can all be written the same way. */
  *drawnNumbers() {
    const { answer: { values, flow, extent, grid }, extras: { min, max, compare, before, ranges } } = this.shown, besides = [min, max, compare?.at, before?.at, ...ranges.flatMap(r => [r.low, r.high])].filter(at => at !== undefined);
    if (grid) { yield* grid.values; return; }
    yield* values;
    if (extent) yield* [extent.low, extent.high];
    for (const stage of flow?.stages ?? []) yield* stage.values;
    for (const at of besides) for (let i = 0; i < values.length; i++) { yield at(i); if (this.kind.isOne) yield values[i]! - at(i); }
  }
  /** What the chart or its table shows, and in what unit. */
  shows(isExact: boolean) {
    const { unit } = isExact ? this.meaning.format : this.short;
    const { label, along, formats } = this.meaning, units = formats && (isExact ? formats : this.shorts!).map(f => f.unit);
    const when = this.isDated ? `. ${this.period}` : "";
    if (this.kind.shares) return `Share of ${lower(label)}${when}`;
    // Each number says its own unit, unless they share one.
    const sayAll = (names: string[], units: string[]) => listAll(names.map((name, k) => name + (units[k] && ` in ${units[k]}`))) + when;
    if (units && new Set(units).size > 1) return sayAll(this.labels!, units);
    if (this.spec.wide) { const { label: wide, format } = this.meaning.shade!; return sayAll([label, wide], [unit, format.unit]); }
    return `${label}${unit && `, in ${unit}`}${along ? `${unit && ","} by ${lower(along.label)}${along.format.unit && `, in ${along.format.unit}`}` : ""}${when}${this.explain()}`;
  }

  /** What the tooltip says. It reads like the table, so the two always agree. */
  describe(spot: Spot): Words {
    const words = this.describeSpot(spot), region = this.chart.regionOf?.(words.title);
    return region ? { ...words, more: [["Region", region], ...words.more] } : words;
  }
  private describeSpot(spot: Spot): Words {
    if (this.chart.own) return this.chart.own.read(this.shown, spot);
    const { d, k } = spot;
    const { answer, label } = this.shown, { items, dates, projected } = answer, width = items.length, isAll = k === undefined;
    const when = this.kind.eachDate ? `${readDate(dates[d]!)}${d >= projected ? " (projected)" : ""}` : "", name = isAll ? "" : nameItem(items[k]!), at = d * width + (k ?? 0);
    const lines = (isAll ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: isAll && nameItem(items[i]!) || label, value: this.readCell(d * width + i), note: this.noteAt(d * width + i) }));
    if (this.labels) return { title: when, lines: lines.map(line => ({ ...line, name: this.labels![line.k]! })), more: [] };
    if (spot.mark) return this.describeMark(spot.mark, at, name);
    const more = !isAll && isOthers(items[k]!) ? [] : this.columns(isAll && width > 1).map((c): [string, string] => [c.label, String(this.readColumn(c, at, false))]).filter(([, value]) => value);
    return { title: name || when || label, ...(name && when && { about: when }), lines, more };
  }
  /** A target or a comparison, how this number sits beside it, and the number itself. */
  describeMark(mark: MarkName, at: number, name: string): Words {
    const { extras, label } = this.shown, other = othersIn(extras).find(o => o.from === mark), columns = this.columns(false), column = columns.find(c => c.from === mark)!;
    const beside = columns.filter(c => !other ? c.label === "Target" : c.label === (mark === "before" ? "Change" : "Difference") || other.isBefore && c.label === "Change (%)");
    return { title: name || label, lines: [{ k: 0, name: other ? nameBefore(other.isBefore ? extras.before! : other, extras.before) : column.label, value: String(this.readColumn(column, at, false)) }],
      more: [[label, this.readCell(at)], ...beside.map((c): [string, string] => [c.label, String(this.readColumn(c, at, false))]).filter(([, value]) => value)] };
  }
  noteAt(at: number) {
    const { answer } = this.shown, { items, dates, status } = answer, width = items.length;
    return status[at] === STATUS.hidden ? "" : this.noted?.at(keyOf(items[at % width]!), dates[Math.floor(at / width)]!) ?? "";
  }
  cell(at: number, isFile: boolean): Cell { const { answer, format, formats } = this.shown; return cellOf(answer, at, formats?.[at % formats.length] ?? format, isFile); }
  readCell(at: number) { return String(this.cell(at, false)); }
  /** What goes beside each number. With many lines, there's no room for whether each one meets the target. */
  columns(isShared: boolean): Column[] {
    const { answer: { values, items, projected, also }, extras, format, isRate, shade } = this.shown;
    const own = (numbers: Numbers, { label, format }: { label: string; format: Format }): Column => ({ label, own: { numbers, format }, cell: at => numbers.values[at]! });
    if (shade) return [own(also[0]!, shade), ...(this.chart.columns?.(this.shown, name => this.read(name)) ?? [])];
    return extraColumns(at => values[at]!, extras, format, at => at >= projected * items.length, isRate).filter(c => !isShared || c.label !== "Target");
  }
  readColumn({ cell, from, own, write = this.shown.format.short }: Column, at: number, isFile: boolean): Cell {
    if (own) return cellOf(own.numbers, at, own.format, isFile);
    const { answer, extras } = this.shown, value = cell(at);
    return typeof value === "string" ? value : Number.isNaN(value) && isHidden(answer, at) ? "Hidden" : isFile ? full(value) : write(value) + (from && extras.isPartial(from, at) ? " (some missing)" : "");
  }

  /** What a line is compared with, and where projections end. Marks on bars have a key. */
  private explain() {
    const { answer: { projected, dates }, extras: { before } } = this.shown;
    if (!this.kind.eachDate) return "";
    return before ? `. Compared with ${readRange(before.from, before.to)}` : projected < dates.length ? `. Projected to ${readDate(dates.at(-1)!)}` : "";
  }
  private sayExtras() {
    const { answer, extras, format, isRate } = this.shown, { items, values, projected, dates } = answer, last = projected - 1, { eachDate: isTrend, isOne, saysDistance } = this.kind;
    return [
      ...(!isTrend && !isOne || items.length > 1 ? [sayCount(answer, extras, isTrend ? "line" : this.spec.kind === "change" ? "row" : "bar", format)]
        : [(!extras.before || extras.compare !== extras.before) && sayNow(values[last]!, last, extras, format, isTrend ? ` in ${sayDate(dates[last]!)}` : "", saysDistance), sayChange(values[last]!, last, this.oneDate, format, isRate), last > 0 && sayDates(answer, extras)]),
      sayAhead(answer, extras, format),
    ];
  }
  /** What a trend's latest number is compared with is one date, or the days in a joined one, and not the whole range. */
  private get oneDate() { const { extras } = this.shown; return this.kind.eachDate && extras.before ? { ...extras, before: { ...extras.before, from: extras.before.to, ...extras.before.newest } } : extras; }
  /** Whether the scale always has zero. Undefined for a chart that doesn't choose. */
  get hasZero() { const floats = this.chart.floats?.(this.shown); return floats === undefined ? undefined : !floats; }
  private sayCaveats() {
    const { answer: { dates, items, also, leftOut, cut = [], until = dates.at(-1)! }, extras } = this.shown;
    return [
      !!leftOut && `${items.length} of ${items.length + leftOut} are shown.`,
      extras.isTooEarly && "The data has no prior period to compare with. Choose later or fewer dates.",
      ...cut.map(({ name, from, to }) => `${readDate(name)} has only ${readRange(from, to)}.`),
      extras.before && this.isUnfinished && `${readDate(until)} isn't complete, but it's compared with a full month.`,
      extras.isCrossed && "Where a minimum is above its maximum, there's no target to meet.",
      extras.isPaused && "The target is for the unfiltered total, so it's hidden.",
      extras.gaps.length > 0 && `Some numbers behind the ${extras.gaps.join(" and the ")} are missing.`,
      also.some(a => a.status.includes(STATUS.mixed)) && "Ranges can't be added up, so they're hidden where several rows are combined.",
    ];
  }

  get kind(): Kind { return KINDS[this.spec.kind]; }
  /** The one number this view shows, in words. Empty when it shows more. */
  get spoken() { return this.kind.isOne ? `${this.meaning.label}: ${this.spec.kind === "pill" ? readPill(this.shown, 0).words : readValue(this.shown.answer, 0, this.meaning.format, true)}` : ""; }

  private labelOf = (name: string) => specOf(this.source, name).label;
  private read = (name: string) => { const { label, format: code } = specOf(this.source, name); return { label, format: format(code) }; };
  /** Whether the data has dates. Without any, nothing says one but the source. */
  private get isDated() { return isDated(this.source); }
  private get period() { const said = readPeriod(this.shown.answer, this.labelOf); return this.isMoment(this.shown.answer) ? `As of ${said}` : said; }
  /** True for a number at one moment, such as how many people there are, however many dates are chosen. */
  private isMoment({ covers }: Answer) { return covers.every(({ from, to }) => from === to) && (this.spec.values ?? covers.map(c => c.column)).every(name => partsOf(this.source, name)!.every(p => isAtMoment(this.source, p))); }

  /** True when the last month showing adds up only the days so far. */
  private get isUnfinished() {
    const { asOf, columns } = this.source, { covers, until } = this.shown.answer, sums = covers.filter(({ column }) => (columns[column] as NumberSpec | undefined)?.overTime === "sum"), last = sums.length ? until ?? sums.at(-1)!.to : undefined;
    return last?.length === 7 && asOf.startsWith(last) && new Date(Date.parse(asOf) + 864e5).toISOString().startsWith(last);
  }

  /** Whether any number is missing, or part of one. A dot's shade counts too. */
  private get hasMissing() { const { answer, shade } = this.shown; return this.spec.kind !== "pill" && someMissing(answer) || !!shade && someMissing(answer.also[0]!); }
  /** A rate says how many rows it leaves out. That's in all of the data, and not only in what's showing. For a log of steps there's no count, because its rows were made from the ones that were sent. */
  private sayMissing() {
    const { spec, source: { rates = {}, hide, columns } } = this, all = [...new Set([...spec.values ?? [spec.value], spec.shade, spec.wide].filter(name => name !== undefined))], left = all.filter(name => rates[name]?.leftOut);
    return [...(left.length < all.length ? ["Some numbers are missing."] : []), ...left.map(name => {
      const { rows, of } = rates[name]!.leftOut!;
      return `${all.length > 1 ? this.labelOf(name) : "This"} leaves out ${hide || Object.hasOwn(columns, ARRIVED) ? "rows" : `${rows.toLocaleString("en")} of the ${of.toLocaleString("en")} rows`} in the data, because a number is missing.`;
    })].join(" ");
  }
  private get hasBreaks() { return this.kind.eachDate && someEmpty(this.shown.answer); }

  /** One name's numbers in a sentence, for a small chart. `d` is the place of the date it's on. An app can have its own sentence, which is about the latest date. */
  say(k: number, d: number, sentence?: string): string {
    const { answer, extras, format, isRate } = this.shown, { values, projected, items } = answer, isLatest = !this.kind.eachDate || d === projected - 1, at = this.kind.eachDate ? d * items.length + k : k;
    if (this.spec.kind === "pill") return `${readPill(this.shown, k).words}.`; // It has the counts already.
    if (this.chart.own) { const { lines, more } = this.describe({ d: WHOLE, k, shape: [] }); return [...lines.map(l => [l.name, l.value]), ...more].map(([name, value]) => `${name}: ${value}.`).join(" "); }
    const own = sentence && isLatest ? fill(sentence, k, this.kind.eachDate, { shown: this.shown, labelOf: this.labelOf }) : "";
    if (own) return own + (!this.kind.eachDate && answer.status[at] === STATUS.partial ? " Some numbers are missing." : "");
    return [!isLatest ? `${this.readCell(at)} in ${sayDate(answer.dates[d]!)}.` : this.kind.eachDate ? upper(sayLine(answer, k, format)) : `${this.readCell(k)}.`, sayNow(values[at]!, at, extras, format, "", this.kind.saysDistance), sayChange(values[at]!, at, isLatest ? this.oneDate : extras, format, isRate)].filter(Boolean).join(" ");
  }

  /** Where the number comes from, for the Info panel. */
  info(): [string, string][] {
    const { answer, splits } = this.shown, { spec, source } = this;
    const all = spec.values ?? [spec.value, spec.shade ?? spec.wide].filter(name => name !== undefined), counted = [...all.flatMap(name => partsOf(source, name)!), ...(spec.along ? partsOf(source, spec.along)! : []), ...(spec.count ? [spec.count] : [])], isLast = counted.some(p => (source.columns[p] as NumberSpec).overTime === "last");
    const names = this.names, isShare = (this.kind.shares || hasLeaders(spec)) && splits.at(-1)!.kept.size > 0, isCompared = this.kind.keeps && splits[0]!.kept.size > 0;
    const isRunning = (part: string) => overTimeOf(source, part) === "running";
    const making = (name: string) => { if (name.startsWith(MOST)) return `${this.labelOf(name)} is the most on any date showing.`; const parts = partsOf(source, name)!, answer = source.rates?.[name]?.answer; return answer ? `The share of known answers that are "${answer.yes}".` : parts.length > 1 ? `${this.labelOf(parts[0]!)} divided by ${this.labelOf(parts[1]!)}. Each is added up first.` : (source.columns[name] as NumberSpec).across === "none" ? `${this.labelOf(name)}, as it was sent in each row.` : `${this.labelOf(name)}, added up from the rows that match${isRunning(name) ? ", from the first date there is to the last one showing" : ""}.`; };
    const made = all.length > 1 ? all.map(v => partsOf(source, v)!.length > 1 ? `${this.labelOf(v)} is ${lower(making(v))}` : making(v)).join(" ") : making(spec.value);
    const each = answer.grid?.each, when = !this.isDated ? "" : each ? ` There's one for each ${each}.${isLast && each !== "date" ? LAST_IN : ""}` : KINDS[spec.kind].eachDate ? ` There's one for each ${answer.until === undefined ? "date" : lengthOf(answer.dates[0]!)}.${isLast && answer.until !== undefined ? LAST_IN : ""}` : isLast ? " Things counted at a moment use only the latest date." : counted.every(isRunning) ? "" : " Every date showing is included.";
    const { regions = [] } = this.chart, { points } = this, about = this.chart.own ? this.chart.own.about(this.shown) : this.chart.about?.(this.shown);
    return ([
      ["In short", points],
      ["How to read it", about],
      ["Source", readSource(source)],
      ["Map shapes", spec.places?.source && `${spec.places.source}.${regions.length ? ` Its regions are pulled apart: ${listAll(regions, true)}. Each one keeps its shape, and they all have one scale.` : ""}`],
      ["How it's made", (this.chart.own?.made?.(this.shown) ?? made) + when],
      ["Rounding", this.shorts?.some((s, k) => s !== this.meaning.formats![k]) ? "The chart shortens its numbers so they fit. The table has them in full." : !this.shorts && this.short !== this.meaning.format && `The chart ${this.short.unit === this.meaning.format.unit ? "leaves out some decimals" : `counts in ${this.short.unit}`}, so its numbers fit. The table has them in full.`],
      ["Dates", this.isDated && `${this.period}.`],
      ["Projections", spec.projection && `Dates after ${readDate(this.lastReal)} are projected. They come with the data, from "${this.labelOf(spec.projection.value)}". Scrutable doesn't work them out.`],
      ["Compared with", this.shown.extras.before && `The same dates ${answer.earlier!.years === 1 ? "a year" : `${answer.earlier!.years} years`} earlier: ${readRange(answer.earlier!.from, answer.earlier!.to)}.`],
      ["Filters in use", `${this.filters.join("; ") || "None"}.${isShare ? " The shares are still of everything, so a choice doesn't make its own share 100%." : isCompared ? ` The other ${spec.kind === "bars" ? "bars" : "phases"} stay, to compare with.` : ""}`],
      ["Not shown", names.all > names.shown && `${names.before ? `The ${names.shown} around your choice are shown` : isCompared ? `Your choices and the next largest are shown, ${names.shown} in all` : `The ${names.shown} largest are shown`}. The other ${names.all - names.shown} are added up as "Others".`],
      ["Small counts", source.hide && `${sayHidden(source, spec.per)} When only one is small, the next smallest is hidden too. This is for presentation, and it doesn't protect the data.`],
      ["Missing numbers", [(this.hasMissing || (this.shown.answer.spread ?? this.shown.answer.field)?.hasMissing) && "Some are missing. They're left out, and never counted as zero. A percent or an average leaves out a row when either of its two numbers is missing.", this.hasBreaks && "Some dates have no rows in the data, so the line breaks there."].filter(Boolean).join(" ") || "None."],
    ] as [string, string | false | undefined][]).filter((row): row is [string, string] => !!row[1]);
  }

  first(isFile: boolean) { const first = this.chart.own?.first?.(this.shown, isFile); return first && { ...first, rows: this.withRegions(first.rows) }; }
  /** How many names have a place of their own, and how many there are with the ones in "Others". */
  get names() { const { items, before = 0 } = this.shown.answer, own = items.filter(item => !isOthers(item) && !item.over), shown = own.length;
    return { shown, all: shown + (items.find(isOthers)?.others ?? 0), before, first: items[0]?.over && own[0] ? nameItem(own[0]) : "" };
  }
  get rowCount() { const { dates, items } = this.shown.answer; return this.chart.own?.many(this.shown) ?? (this.kind.eachDate ? dates.length : items.length); }

  /** The first row holds the column names, and `most` stops it early. A file gets numbers in full, and dates as they are in the data. */
  rows(isFile: boolean, most?: number): Cell[][] {
    const rows = this.rowsOf(isFile, most);
    return this.chart.own?.first ? rows : this.withRegions(rows); // A chart with a table for its places has them there.
  }
  private withRegions(rows: Cell[][]) {
    if (!this.chart.regionOf) return rows;
    // Its region goes right after its name, as it does for a screen reader on the map.
    return rows.map(([name, ...rest], i) => [name!, i ? this.chart.regionOf!(String(name)) ?? "" : "Region", ...rest]);
  }
  private rowsOf(isFile: boolean, most?: number): Cell[][] {
    const { answer, label } = this.shown, { dates, items, projected } = answer, { by } = this.spec, width = items.length, { eachDate } = this.kind;
    const day = isFile ? (date: string) => date : readDate, own = this.chart.own?.rows(this.shown, isFile, most);
    // Without a name, the one row says its dates.
    const head = this.isDated ? "Dates" : "Rows", all = () => this.isDated ? readPeriod(answer, this.labelOf, day) : this.filters.length ? "The ones that match" : "All";
    if (own) return by || !this.kind.isOne ? own : own.map(([, ...rest], i) => [i ? all() : head, ...rest]);
    const cell = (at: number) => this.cell(at, isFile), extra = (c: Column, at: number) => this.readColumn(c, at, isFile);
    const more = this.columns(eachDate && width > 1);
    if (isFile && projected < dates.length) more.push({ label: "Projected", cell: at => at >= projected * width ? "Yes" : "No" });
    // Each line that has words gets a column for them.
    const { noted: notes } = this;
    if (notes) items.forEach((item, k) => {
      if (eachDate ? dates.some((_, d) => this.noteAt(d * width + k)) : !k) more.push({ label: eachDate && width > 1 ? `${nameItem(item)}: ${notes.label}` : notes.label, cell: at => this.noteAt(at + (eachDate ? k : 0)) });
    });
    if (eachDate) return [["Date", ...items.map(i => nameItem(i) || label), ...more.map(c => c.label)],
      ...dates.slice(0, most).map((date, d) => [day(date) + (d >= projected && !isFile ? " (projected)" : ""), ...items.map((_, k) => cell(d * width + k)), ...more.map(c => extra(c, d * width))])];
    // A number can include many dates, so its row says all of them.
    return [[by ? [...items.flatMap(item => item.over ?? []), by].map(this.labelOf).map((l, i) => i ? lower(l) : l).join(", ") : head, label, ...more.map(c => c.label)],
      ...items.slice(0, most).map((item, k) => [nameItem(item) || all(), cell(k), ...more.map(c => isOthers(item) ? "" : extra(c, k))])];
  }
}

/** Several numbers for each date, laid out as if each were a name. Then the chart, its table and its tooltip treat every one as a line. */
function asLines(answer: Answer, labels: string[]): Answer {
  const all = [answer, ...answer.also], many = all.length, values = new Float64Array(many * answer.dates.length), status = new Uint8Array(values.length);
  all.forEach((numbers, k) => { for (let d = 0; d < answer.dates.length; d++) { values[d * many + k] = numbers.values[d]!; status[d * many + k] = numbers.status[d]!; } });
  return { ...answer, items: labels.map(name => ({ name })), values, status, also: [] };
}
