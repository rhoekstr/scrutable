// Each name's crowd in a density field: its shape, and what its outline says in words and in a table.
import { isOthers, MOST_FAR, type Answer, type Field } from "../data/answer.ts";
import { levelsFor, middleLine } from "../data/field.ts";
import { format as makeFormat, type Format } from "../data/format.ts";
import { endsIn, placeOf, stepsIn, type Axis } from "../data/shape.ts";
import { insideOf, trendIn, type Loop, type Trend } from "../data/together.ts";
import { contours } from "./contour.ts";
import { readStep, roundStep } from "./steps.ts";
import type { Cell } from "./export.ts";
import type { Settled } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Inside the whole crowd, the darker parts hold about these shares of each name's rows. The outline is around the half. */
const BANDS = [0.75, 0.5, 0.25], HALF = BANDS.indexOf(0.5) + 1;
/** The outline leaves out pieces smaller than this share of its largest. They're still shaded. */
const SPECK = 0.03;

export type Crowd = {
  /** The edge of each band, the lightest first, in steps. */
  bands: Loop[][];
  /** The middle of each column. Empty with small counts hidden, because a line would say exactly where it is. */
  middle: number[];
  outline: { loops: Loop[]; /** What's really inside, which is only about half. With small counts hidden, there's no count, and the share is rounded. */ count?: number; share: number; x: [number, number]; y: [number, number] };
  /** How many dots it has, and whether most are past an end of the outline, one way or the other. */
  outliers: { many: number; across: Side; up: Side };
  /** Missing with small counts hidden, and for "Others", which mixes names that may each go their own way. */
  trend?: Trend;
};
type Side = "higher" | "lower" | undefined;
/** Most of them, for an outlier's side. */
const MOST = 2 / 3;
/** The outline never holds less than this, and goes all the way around a place with this share of the rows. */
const LEAST = 0.45, HEAP = 0.1;
const known = new WeakMap<Field, (Crowd | undefined)[]>();
/** A new width doesn't change them, so they're found once for each answer. A name with nothing to show has none. */
export function crowdsOf({ items, values, field }: Answer): (Crowd | undefined)[] {
  const { x, y, far, cells, shares, edges, off, starts, isEven } = field!, across = stepsIn(x), up = stepsIn(y), size = across * up;
  if (!known.has(field!)) known.set(field!, items.map((item, k) => {
    if (!(values[k]! > 0)) return;
    const share = shares.subarray(k * size, (k + 1) * size), mine = cells.subarray(k * size, (k + 1) * size);
    const inside = (level: number) => { const loops = largest(contours(share, across, up, level)); return { loops, count: insideOf(mine, across, up, loops) }; }, levels = [edges[k]!, ...levelsFor(share, BANDS, mine)], total = mine.reduce((a, b) => a + b, 0);
    // Many rows in one place, such as at zero, need the outline to go around that place and not through it.
    let half = levels[HALF]!;
    mine.forEach((n, i) => { if (n > HEAP * total && share[i]! >= half) half = Math.min(half, ...around(i, across, up).map(near => share[near]!)); });
    let { loops, count } = inside(half);
    if (count < LEAST * total) for (let low = 0, high = half, tries = 0; tries < 8; tries++) {
      const level = (low + high) / 2, wider = inside(level);
      if (wider.count < LEAST * total) high = level; else { low = half = level; ({ loops, count } = wider); }
    }
    const bands = levels.map((level, i) => contours(share, across, up, i < HALF ? Math.min(level, half) : i === HALF ? half : level));
    const reach = (way: 0 | 1, ends: number[]): [number, number] => {
      const all = loops.flat().map(point => point[way]), from = Math.min(...all), to = Math.max(...all);
      return isEven ? [ends.findLast(e => e <= from) ?? 0, ends.find(e => e >= to) ?? ends.at(-1)!] : [from, to];
    };
    const part = count / (total + off[k]!), outline = { loops, ...(isEven ? { share: Math.round(part * 10) / 10 } : { count, share: part }), x: reach(0, starts), y: reach(1, endsIn(y)) }, dots = far.filter(dot => dot.k === k);
    const sideOf = (places: number[], [from, to]: [number, number]): Side => places.filter(p => p > to).length > places.length * MOST ? "higher" : places.filter(p => p < from).length > places.length * MOST ? "lower" : undefined;
    return { bands, middle: isEven ? [] : [...middleLine(share, across, up)], outline, outliers: { many: dots.length, across: sideOf(dots.map(d => placeOf(x, d.x)), outline.x), up: sideOf(dots.map(d => placeOf(y, d.y)), outline.y) },
      ...(!isEven && !isOthers(item) && { trend: trendIn(mine, across, up, x, y) }) };
  }));
  return known.get(field!)!;
}
/** The cells that touch this one. */
function around(cell: number, across: number, up: number) {
  const x = Math.floor(cell / up), y = cell % up;
  return [-1, 0, 1].flatMap(a => [-1, 0, 1].flatMap(b => (a || b) && x + a >= 0 && x + a < across && y + b >= 0 && y + b < up ? [(x + a) * up + y + b] : []));
}
/** The loops that are at least a speck next to the largest one. */
function largest(loops: Loop[]) {
  const areas = loops.map(loop => Math.abs(loop.reduce((sum, [x, y], i) => { const [nextX, nextY] = loop[(i + 1) % loop.length]!; return sum + x * nextY - nextX * y; }, 0))), most = Math.max(...areas);
  return loops.filter((_, i) => areas[i]! >= most * SPECK);
}

export const readInside = ({ outline: { share } }: Crowd) => `${Math.round(share * 100)}%`;
/** Both ends of the outline, one way. */
const readReach = (axis: Axis, [from, to]: [number, number], format: Format, isSpoken = false) => `${readStep(axis, from, format, isSpoken)} to ${readStep(axis, to, format, isSpoken)}`;

/** How far across a slope goes: 1, 10, 100 or the like, whichever fits the outlines. Every name shares it, so their slopes can be compared. */
function runOf(crowds: (Crowd | undefined)[], { x }: Field, { format, along }: Settled) {
  const wide = Math.max(...crowds.flatMap(c => c ? [roundStep(x, c.outline.x[1], along!.format) - roundStep(x, c.outline.x[0], along!.format)] : []));
  const steepest = Math.max(...crowds.flatMap(c => c?.trend?.kind === "steady" && c.trend.slope !== undefined ? [Math.abs(c.trend.slope)] : []));
  let run = 10 ** Math.floor(Math.log10(Math.max(wide / 2, along!.format.step)) + 1e-9);
  while (steepest * run < 10 * format.step && run * 10 <= wide * 1.5) run *= 10;
  return run;
}
const CLOSE = [[0.5, "closely"], [0.3, "fairly closely"], [0, "loosely"]] as const;
/** How a slope reads, for one name. `amount` is 0 when the format is too coarse to show it. */
function slopeOf({ trend }: Crowd, run: number, { step }: Format) {
  if (trend?.kind !== "steady") return;
  const amount = Number(((trend.slope ?? 0) * run).toPrecision(2));
  return { isUp: trend.isUp, how: CLOSE.find(([least]) => trend.close >= least)![1], amount: Math.abs(amount) < step / 2 ? 0 : amount };
}
function readRun(run: number, { format }: { format: Format }, isSpoken = false) {
  if (format.isPercent) return format.gap(run, true);
  const whole = makeFormat(format.code.replace(/\.\d/, ".0"));
  return (run >= whole.step ? whole : format)[isSpoken ? "spoken" : "short"](run);
}
const NO_SLOPE = { few: "Too few to say", none: "No clear trend", curved: "Not steady" };
function readSlope(crowd: Crowd, run: number, format: Format) {
  const { trend } = crowd, slope = slopeOf(crowd, run, format);
  if (!trend) return "None";
  return slope ? `${slope.amount ? `About ${format.gap(slope.amount)}` : slope.isUp ? "Up" : "Down"}, ${slope.how}` : NO_SLOPE[trend.kind as keyof typeof NO_SLOPE];
}

/** Where most of the outliers are, such as "higher years worked and lower average pay". Empty when they're on every side. */
const readSides = ({ outliers: { across, up } }: Crowd, { along, label }: Settled) => [across && `${across} ${lower(along!.label)}`, up && `${up} ${lower(label)}`].filter(Boolean).join(" and ");
function sayOutliers(crowd: Crowd, shown: Settled) {
  const { many } = crowd.outliers, sides = readSides(crowd, shown), far = many === MOST_FAR ? " farthest" : "";
  if (many === 1) return `Its one outlier has ${sides || "about the same numbers as the rest"}.`;
  return sides ? `Most of its ${many}${far} outliers have ${sides}.` : `Its ${many}${far} outliers are on different sides.`;
}
const readOutliers = (crowd: Crowd, shown: Settled) => { const { many } = crowd.outliers, sides = readSides(crowd, shown); return many ? `${many}${sides && `, ${many > 1 ? "most " : ""}with ${sides}`}` : "None"; };

/** For the summary, a sentence or two for each name. */
export function sayCrowds(shown: Settled): string {
  const { answer, label, along, format } = shown, { items } = answer, field = answer.field!, crowds = crowdsOf(answer), run = runOf(crowds, field, shown), up = lower(label), across = lower(along!.label);
  return items.flatMap((item, k) => {
    const crowd = crowds[k], who = nameItem(item);
    if (!crowd?.outline.loops.length) return [];
    const { outline: { loops, x, y }, trend } = crowd, slope = slopeOf(crowd, run, format), about = field.isEven ? "about " : "";
    const where = `${who ? `${who}: the` : "The"} outline ${loops.length > 1 ? `has ${loops.length} parts and ` : ""}holds ${about}${readInside(crowd)}, with ${across} from ${readReach(field.x, x, along!.format, true)} and ${up} from ${readReach(field.y, y, format, true)}.`;
    const way = slope && (slope.isUp ? "goes up" : "goes down"), by = slope?.amount ? ` by about ${format.gap(Math.abs(slope.amount), true)} for each ${readRun(run, along!, true)} more in ${across}` : ` as ${across} goes up`;
    return [where, ...(slope ? [`${label} ${way}${by}. They go together ${slope.how}.`] : !trend ? [] : [{ few: "There are too few to say how they go together.", none: "There's no clear trend.", curved: `${label} doesn't change at a steady rate, so it has no slope.` }[trend.kind as keyof typeof NO_SLOPE]]), ...(crowd.outliers.many ? [sayOutliers(crowd, shown)] : [])];
  }).join(" ");
}
/** For the tooltip on a name. */
export function pairsOf(shown: Settled, k: number): [string, string][] {
  const { answer, label, along, format } = shown, field = answer.field!, crowds = crowdsOf(answer), crowd = crowds[k], run = runOf(crowds, field, shown);
  if (!crowd) return [];
  return [["In the outline", `${field.isEven ? "About " : ""}${readInside(crowd)}`], [along!.label, readReach(field.x, crowd.outline.x, along!.format)], [label, readReach(field.y, crowd.outline.y, format)],
    ...(crowd.trend ? [[`Slope, for each ${readRun(run, along!)} more`, readSlope(crowd, run, format)] as [string, string]] : []), ...(crowd.outliers.many ? [["Outliers", readOutliers(crowd, shown)] as [string, string]] : [])];
}
/** A row for each name. A file gets the counts in full. */
export function crowdRows(shown: Settled, isFile: boolean): Cell[][] {
  const { answer, label, along, counted, format, splits } = shown, { items } = answer, field = answer.field!, crowds = crowdsOf(answer), run = runOf(crowds, field, shown), hasSlopes = crowds.some(c => c?.trend), hasOutliers = field.far.length > 0;
  const end = (axis: Axis, step: number, format: Format): Cell => isFile ? roundStep(axis, step, format) : readStep(axis, step, format);
  return [[splits[0]?.label ?? "Name", ...(field.isEven ? [] : [`${counted!.label} in the outline`]), "Share in the outline", `${along!.label}, from`, `${along!.label}, to`, `${label}, from`, `${label}, to`, ...(hasSlopes ? [`Slope, for each ${readRun(run, along!)} more in ${lower(along!.label)}`] : []), ...(hasOutliers ? ["Outliers"] : [])],
    ...items.flatMap((item, k): Cell[][] => {
      const crowd = crowds[k];
      if (!crowd) return [];
      const { count, share, x, y } = crowd.outline, whole = count === undefined ? [] : [Math.round(count)];
      return [[nameItem(item) || "All", ...(isFile ? whole : whole.map(counted!.format.short)), isFile ? Number(share.toFixed(4)) : `${field.isEven ? "About " : ""}${readInside(crowd)}`, ...x.map(s => end(field.x, s, along!.format)), ...y.map(s => end(field.y, s, format)), ...(hasSlopes ? [readSlope(crowd, run, format)] : []), ...(hasOutliers ? [readOutliers(crowd, shown)] : [])]];
    })];
}
