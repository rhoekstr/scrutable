// How a number is spread out: a smooth curve that's higher where there are more.
import { STATUS, type Answer } from "../data/answer.ts";
import { type Format } from "../data/format.ts";
import { stepOf, stepsIn, valueAt, type Axis } from "../data/shape.ts";
import { keyList } from "./dial.ts";
import { html, measure, remOf, svg } from "./dom.ts";
import type { Cell } from "./export.ts";
import { canTurnInto, carryOn, GROW, moveFrom, SHIFT } from "./motion.ts";
import { smooth, widthFor } from "../data/smooth.ts";
import { spotFor } from "./tip.ts";
import { DOT, namesBeside, nearest, paint, REVEAL, sample, shade, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem, as in a trend. */
const SPACE = { top: 0.75, bottom: 1.625, side: 0.5, height: 15 };
/** A curve this smooth needs no more points than this. */
const POINTS = 160;

export function distribution({ title }: { title: string }): Chart {
  const picture = svg("svg", { "aria-hidden": "true" }), lines = html("ul", { class: "lines" }), beside = namesBeside(lines), key = keyList();
  const slider = html("input", { type: "range", class: "slide", min: 0, "aria-label": `Ranges: ${title}` });
  const element = html("div", {}, html("div", { class: "trend" }, picture, slider, lines), key.list);
  type Curve = { y(step: number): number } | undefined;
  let plot: { shown: Shown; x(step: number): number; curves: Curve[]; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined;
  let groups: SVGElement[] = [], parts = new Map<string, SVGElement>();
  const middleOf = (i: number) => { const { starts } = plot!.shown.answer.spread!; return (starts[i]! + starts[i + 1]!) / 2; };

  return {
    element,
    fitsWidth: true,
    pointed: {
      slider,
      sample: k => svg("svg", { "aria-hidden": "true" }, paint(sample("path"), plot!.look[k]!)),
      find(target, place, isAll) {
        if (!plot) return;
        const { shown: { answer }, x, curves, wide, top, bottom } = plot, name = target.closest(".line-name");
        // A name's own box is about all of it, and not one range.
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const box = picture.getBoundingClientRect(), scale = box.width / wide || 1, at = place && { x: (place.x - box.left) / scale, y: (place.y - box.top) / scale };
        const { starts } = answer.spread!, d = at ? Math.max(0, Math.min(starts.length - 2, starts.findLastIndex(s => x(s) <= at.x))) : Number(slider.value);
        const spot = { d, x: box.left + x(middleOf(d)) * scale, top: box.top + top * scale, bottom: box.top + bottom * scale };
        return isAll || !at ? spot : { ...spot, k: nearest(curves.length, k => curves[k] ? Math.abs(curves[k].y(middleOf(d)) - at.y) : Infinity) };
      },
      mark(spot) {
        slot?.remove(); slot = undefined;
        if (!spot || !plot || spot.d === WHOLE) return;
        const { shown: { answer }, x, curves, look, top, bottom } = plot, { starts } = answer.spread!, from = x(starts[spot.d]!), to = x(starts[spot.d + 1]!);
        slot = svg("g", {}, svg("rect", { class: "slot", "data-decoration": true, x: from, width: to - from, y: top, height: bottom - top }), ...curves.flatMap((curve, k) => {
          if (!curve || spot.k !== undefined && spot.k !== k) return [];
          const dot = svg("circle", { class: "spot", "data-decoration": true, cx: (from + to) / 2, cy: curve.y(middleOf(spot.d)), r: DOT });
          dot.style.fill = look[k]!.color;
          return [dot];
        }));
        picture.prepend(slot);
      },
    },
    draw(shown, moves) {
      const { answer, format, step, kept, ink } = shown, { items, values } = answer, { axis, steps, starts } = answer.spread!, many = stepsIn(axis), isAlone = items.length === 1 && !nameItem(items[0]!);
      const look = items.map(item => { const { color, dash } = ink(item); return { color: `var(--${color})`, dash }; }), middles = items.map((_, k) => sharesOf(answer, k, format).middle);
      lines.hidden = isAlone;
      if (!isAlone) beside(shown, look, k => middles[k]!.text);
      const icon = svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, paint(svg("line", { class: "middle", x1: 0, x2: 0, y1: -6, y2: 6 }), { color: isAlone ? look[0]!.color : "var(--others)", dash: "" }));
      key.draw(middles.some(m => m.step >= 0) ? [{ words: isAlone ? `Middle: ${middles[0]!.text}` : "The middle of each", icon }] : []);

      const rem = remOf(), TOP = SPACE.top * rem, BOTTOM = SPACE.bottom * rem, HEIGHT = SPACE.height * rem, wide = Math.max(picture.clientWidth, 160), floor = HEIGHT - BOTTOM, size = 0.8125 * rem;
      const width = measure(picture), left = SPACE.side * rem, right = wide - left, x = (step: number) => left + step / many * (right - left), ticks = ticksFor(axis, format, text => width(text, size) + rem, right - left);
      // Numbers that only come in certain sizes, such as whole years of age, would turn into a row of spikes. So would ranges that stand for many.
      const oneStep = Math.abs(valueAt(axis, many / 2 + 1) - valueAt(axis, many / 2)), least = Math.max(2, 0.7 * step / oneStep, starts.length - 1 < axis.parts.length ? Math.max(...starts.slice(1).map((s, i) => s - starts[i]!)) / 3 : 0);
      const every = Math.max(1, Math.floor(many / POINTS)), at = [...Array.from({ length: Math.ceil(many / every) }, (_, i) => i * every), many - 1];
      const heights = items.map((_, k) => {
        if (!(values[k]! > 0)) return;
        const mine = steps.subarray(k * many, (k + 1) * many), all = values[k]!;
        return smooth(mine, widthFor(mine, least)).map(c => c / all);
      });
      const high = Math.max(...heights.flatMap(h => h ? [h.reduce((a, b) => Math.max(a, b))] : []), 1e-12), y = (share: number) => floor - share / high * (floor - TOP);
      const curves = heights.map((h): Curve => h && { y: step => y(h[Math.max(0, Math.min(many - 1, Math.round(step)))]!) });
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const isNew = plot?.shown.answer.spread!.starts.join() !== starts.join();
      if (isNew) { slider.max = String(starts.length - 2); slider.value = String(Math.max(0, starts.findLastIndex(s => s <= (middles[0]!.step || 0)))); }
      slider.style.marginInlineStart = `${left}px`; slider.style.width = `${right - left}px`; slider.style.height = `${floor}px`;
      plot = { shown, x, curves, look, wide, top: TOP, bottom: floor };

      const drawnBefore = groups, place = (part: SVGElement) => moves?.midway(part, "d") || `path("${part.getAttribute("d")}")`;
      const was = new Map([...moves ? parts : []].map(([name, part]) => [name, place(part)]));
      parts = new Map();
      const named = (name: string, part: SVGElement) => { parts.set(name, part); return part; };
      const shapes = items.map((_, k) => k).reverse().flatMap(k => {
        const h = heights[k], name = nameItem(items[k]!), quiet = kept.size > 0 && !kept.has(name);
        if (!h) return [];
        const line = at.map(s => `${x(s + 0.5).toFixed(1)} ${y(h[s]!).toFixed(1)}`).join("L"), { step } = middles[k]!;
        const drawn = [...(isAlone ? [named("area", shade("area", `M${x(0).toFixed(1)} ${floor}L${line}L${x(many).toFixed(1)} ${floor}Z`))] : []), named(`line ${name}`, paint(svg("path", { class: "path", d: `M${line}` }), look[k]!)),
          // Off the scale, there's no place to mark it.
          ...(step > 0 && step < many ? [named(`middle ${name}`, paint(svg("path", { class: "middle", d: `M${x(step).toFixed(1)} ${floor}L${x(step).toFixed(1)} ${curves[k]!.y(step).toFixed(1)}` }), look[k]!))] : [])];
        if (quiet) for (const part of drawn) part.style.strokeWidth = "1.25";
        return drawn;
      });
      const over = svg("g", { "data-grow": "across" }, ...shapes);
      picture.replaceChildren(...ticks.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), over,
        svg("line", { class: "base", "data-decoration": true, x1: left, x2: right, y1: floor, y2: floor }),
        ...ticks.map(({ step, text }) => { const half = width(text, size) / 2; return svg("text", { x: Math.max(half, Math.min(wide - half, x(step))), y: HEIGHT - 0.375 * rem, "text-anchor": "middle" }, text); }));
      groups = [over];
      if (!moves) { drawnBefore.forEach((old, i) => carryOn(old, groups[i]!)); return; }
      const isSame = was.size > 0 && was.size === parts.size && [...parts].every(([name, part]) => was.has(name) && canTurnInto(was.get(name)!, place(part)));
      if (!isSame) moves.add(() => () => moveFrom(over, REVEAL, GROW));
      else for (const [name, part] of parts) if (was.get(name) !== place(part)) moves.add(() => () => moveFrom(part, { d: was.get(name)! }, SHIFT));
    },
    summary({ answer, format }) {
      const { items } = answer, read = items.map((_, k) => sharesOf(answer, k, format, true)), known = items.map((_, k) => k).filter(k => read[k]!.middle.step >= 0);
      if (!known.length) return "";
      if (!nameItem(items[0]!)) { const { middle, low, high } = read[0]!; return `The middle is ${middle.text}. Half are below it. The middle half run from ${low.text} to ${high.text}.`; }
      const sorted = known.toSorted((a, b) => read[b]!.middle.step - read[a]!.middle.step), [top, last] = [sorted[0]!, sorted.at(-1)!];
      return top === last ? `The middle for ${nameItem(items[top]!)} is ${read[top]!.middle.text}.` : `Highest middle: ${nameItem(items[top]!)}, at ${read[top]!.middle.text}. Lowest: ${nameItem(items[last]!)}, at ${read[last]!.middle.text}.`;
    },
    caveat({ answer: { spread, status }, format, counted }) {
      const { below, above, axis, hasMissing } = spread!, sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
      const say = (count: number, word: string, end: number) => count > 0 && `${counted!.format.spoken(count)} ${count === 1 ? "is" : "are"} off the scale, ${word} ${format.spoken(end)}.`;
      return [status.includes(STATUS.hidden) && "Some names are hidden.", say(sum(below), "below", axis.edges[0]!), say(sum(above), "above", axis.edges.at(-1)!), hasMissing && "Some have no number, so they're left out."].filter(Boolean).join(" ");
    },
    own: {
      about: ({ counted, answer: { items, spread } }) => `The curve is higher where there are more${counted!.isNamed ? ` ${lower(counted!.label)}` : ""}.${items.length > 1 ? " Every name's curve takes up the same space, however many it has." : ""}${spread!.axis.isLog ? " Each mark on the scale is several times the one before." : ""}`,
      made: ({ counted, label }) => `Each row's ${lower(label)} is put in its place on the scale${counted!.isNamed ? `, and counts once for each of its ${lower(counted!.label)}` : ""}. The curve is smoothed. The table has the counts.`,
      many: ({ answer }) => rangesOf(answer).length,
      rows(shown, isFile, most) {
        const { answer, label, counted, format } = shown, { items, status } = answer, isAlone = items.length === 1 && !nameItem(items[0]!), cell = (n: number, k: number): Cell => status[k] === STATUS.hidden ? "Hidden" : isFile ? Number(n.toPrecision(15)) : counted!.format.short(n);
        const share = (n: number, k: number): Cell => status[k] === STATUS.hidden ? "Hidden" : isFile ? Number((n / answer.values[k]!).toPrecision(6)) : readShare(n / answer.values[k]!), names = items.map(nameItem);
        return [[label, ...isAlone ? [counted!.label, "Share"] : [...names, ...isFile ? names.map(n => `${n}: share`) : []]],
          ...rangesOf(answer).slice(0, most).map(({ from, to, counts, isLast }) => [readRangeOf(from, to, isLast, format.short), ...counts.map(cell), ...isAlone || isFile ? counts.map(share) : []])];
      },
      read({ answer, format, label, counted }, { d, k }) {
        const { items, status } = answer, name = k === undefined ? "" : nameItem(items[k]!), say = (n: number, k: number) => status[k] === STATUS.hidden ? "Hidden" : `${counted!.format.short(n)} (${readShare(n / answer.values[k]!)})`;
        if (d === WHOLE) {
          const { middle, low, high } = sharesOf(answer, k!, format);
          return { title: name || label, lines: [{ name: "Middle", value: middle.text, k: k! }], more: status[k!] === STATUS.hidden ? [] : [["Middle half", `${low.text} to ${high.text}`], [counted!.label, counted!.format.short(answer.values[k!]!)]] };
        }
        // A range off the scale is only in the table, so the ones on the chart are found by where they start.
        const { from, to, counts, isLast } = rangesOf(answer).filter(r => !r.isOff)[d]!, about = readRangeOf(from, to, isLast, format.short);
        return { title: name || about, ...(name && { about }), more: [], lines: (k === undefined ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: k === undefined && nameItem(items[i]!) || counted!.label, value: say(counts[i]!, i) })) };
      },
    },
  };
}
/** Stands for everything on the scale, in place of one range. */
const WHOLE = -1;

type Range = { /** Without one, it goes on forever. */ from?: number; to?: number; counts: number[]; /** It keeps its own end. */ isLast: boolean; /** It's not on the chart. */ isOff: boolean };
/** Every range with its counts, and one at each end for anything off the scale. */
export function rangesOf({ items, spread }: Answer): Range[] {
  const { axis, steps, starts, below, above, isOpen } = spread!, many = stepsIn(axis), last = starts.length - 2, edges = starts.map(s => Number(valueAt(axis, s).toPrecision(12)));
  const some = (list: number[]) => list.some(n => n > 0);
  return [
    ...(some(below) ? [{ to: edges[0]!, counts: below, isLast: false, isOff: true }] : []),
    ...starts.slice(0, -1).map((start, i): Range => ({
      ...((i || !isOpen[0]) && { from: edges[i]! }), ...((i < last || !isOpen[1]) && { to: edges[i + 1]! }), isLast: i === last, isOff: false,
      // Hidden ranges are spread out evenly, which leaves a little rounding.
      counts: items.map((_, k) => Number(steps.subarray(k * many + start, k * many + starts[i + 1]!).reduce((a, b) => a + b, 0).toPrecision(12))),
    })),
    ...(some(above) ? [{ from: edges.at(-1)!, counts: above, isLast: true, isOff: true }] : []),
  ];
}
export function readRangeOf(from: number | undefined, to: number | undefined, isLast: boolean, read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "All" : `Under ${read(to)}`;
  return to === undefined ? `${read(from)} or more` : `${read(from)} to ${isLast ? "" : "under "}${read(to)}`;
}
const TENTHS = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const readShare = (share: number) => share > 0 && share < 0.0005 ? "less than 0.1%" : Number.isNaN(share) ? "No data" : TENTHS.format(share);

type Point = { /** NaN when there's nothing to find the middle of. */ step: number; text: string };
/** The middle, and the ends of the middle half. They're found on the scale's steps, so they're rounded to what a step can tell apart. */
function sharesOf({ status, spread }: Answer, k: number, format: Format, isSpoken = false): Record<"low" | "middle" | "high", Point> {
  const { axis, steps, below, above } = spread!, many = stepsIn(axis), mine = steps.subarray(k * many, (k + 1) * many), write = isSpoken ? format.spoken : format.short;
  const find = (share: number): Point => {
    const step = status[k] === STATUS.hidden ? NaN : stepOf(mine, share, below[k], above[k]);
    if (Number.isNaN(step)) return { step, text: status[k] === STATUS.hidden ? "Hidden" : "No data" };
    if (step <= 0 && below[k]!) return { step: 0, text: `below ${write(axis.edges[0]!)}` };
    if (step >= many && above[k]!) return { step: many, text: `above ${write(axis.edges.at(-1)!)}` };
    return { step, text: readStep(axis, step, format, isSpoken) };
  };
  return { low: find(0.25), middle: find(0.5), high: find(0.75) };
}

/** The number at a place on the scale, rounded to what one step can tell apart. */
export function readStep(axis: Axis, step: number, format: Format, isSpoken = false) {
  const value = valueAt(axis, step), near = Math.min(Math.floor(step), stepsIn(axis) - 1), size = Math.abs(valueAt(axis, near + 1) - valueAt(axis, near)), round = Math.max(format.step, 10 ** Math.floor(Math.log10(size)));
  return format[isSpoken ? "spoken" : "short"](Number((Math.round(value / round) * round).toPrecision(12)));
}

/** As many of the axis's round numbers as there's room for. */
export function ticksFor(axis: Axis, format: Format, room: (text: string) => number, wide: number) {
  const { edges, parts, isLog } = axis, many = stepsIn(axis), size = (edges.at(-2) ?? 1) - (edges[1] ?? 0), unit = edges.length > 3 ? size / (edges.length - 3) : edges.at(-1)! - edges[0]!;
  const all = edges.map((edge, i) => ({ edge, step: parts.slice(0, i).reduce((a, b) => a + b, 0), text: format.short(edge) }));
  const digit = (edge: number) => Number(edge.toExponential()[0]);
  const rules = isLog ? [() => true, (e: number) => digit(e) !== 2, (e: number) => digit(e) === 1, (e: number) => digit(e) === 1 && Math.round(Math.log10(e)) % 2 === 0, (e: number) => digit(e) === 1 && Math.round(Math.log10(e)) % 3 === 0]
    : [1, 2, 4, 5, 10].map(n => (e: number) => Math.abs(e / unit / n - Math.round(e / unit / n)) < 1e-6);
  for (const rule of rules) {
    const some = all.filter(t => rule(t.edge)), fits = some.every((t, i) => !i || (t.step - some[i - 1]!.step) / many * wide >= (room(t.text) + room(some[i - 1]!.text)) / 2);
    if (some.length > 1 && fits) return some;
  }
  const ends = [all[0]!, all.at(-1)!];
  return room(ends[0]!.text) + room(ends[1]!.text) <= wide ? ends : [ends[1]!];
}
