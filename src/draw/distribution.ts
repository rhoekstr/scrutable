// How a number is spread out: a smooth curve that's higher where there are more.
import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { exactly, readGrowth, type Format } from "../data/format.ts";
import { endsIn, rangesFrom, stepOf, stepsIn, valueAt, type Axis } from "../data/shape.ts";
import { keyList } from "./dial.ts";
import { html, measure, remOf, svg } from "./dom.ts";
import type { Cell } from "./export.ts";
import { partsThatMove } from "./motion.ts";
import { endsWith, smooth, widthFor } from "../data/smooth.ts";
import { spotFor } from "./tip.ts";
import { dotsAt, looksOf, nearest, paint, plotFor, sampleOf, shade, within, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem, as in a trend. */
const SPACE = { top: 0.75, bottom: 1.625, side: 0.5, height: 15 };
/** A curve this smooth needs no more points than this. */
const POINTS = 160;

export function distribution({ title }: { title: string }): Chart {
  const { element, picture, lines, slider, cover, beside } = plotFor(`Ranges: ${title}`), key = keyList(), startMoving = partsThatMove();
  type Curve = /** NaN past its ends. */ ((step: number) => number) | undefined;
  let plot: { shown: Shown; x(step: number): number; curves: Curve[]; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined;
  const middleOf = (i: number) => { const { starts } = plot!.shown.answer.spread!; return (starts[i]! + starts[i + 1]!) / 2; };

  return {
    element: html("div", {}, element, key.list),
    fitsWidth: true,
    pointed: {
      slider,
      sample: k => sampleOf(plot!.look[k]!),
      find(target, place, isAll) {
        if (!plot) return;
        const { shown: { answer }, x, curves, wide, top, bottom } = plot, name = target.closest(".line-name");
        // A name's own box is about all of it, and not one range.
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const { at, spotAt } = within(picture, wide, place);
        const { starts } = answer.spread!, d = at ? Math.max(0, Math.min(starts.length - 2, starts.findLastIndex(s => x(s) <= at.x))) : Number(slider.value);
        const spot = spotAt(d, x(middleOf(d)), top, bottom);
        return isAll || !at ? spot : { ...spot, k: nearest(curves.length, k => Math.abs((curves[k]?.(middleOf(d)) ?? NaN) - at.y)) };
      },
      mark(spot) {
        slot?.remove(); slot = undefined;
        if (!spot || !plot || spot.d === WHOLE) return;
        const { shown: { answer }, x, curves, look, top, bottom } = plot, { starts } = answer.spread!, from = x(starts[spot.d]!), to = x(starts[spot.d + 1]!);
        slot = svg("g", {}, svg("rect", { class: "slot", "data-decoration": true, x: from, width: to - from, y: top, height: bottom - top }), ...dotsAt(look, spot.k, (from + to) / 2, k => curves[k]?.(middleOf(spot.d)) ?? NaN));
        picture.prepend(slot);
      },
    },
    draw(shown, moves) {
      const { answer, format, step, kept } = shown, { items, values } = answer, { axis, steps, starts } = answer.spread!, many = stepsIn(axis), isAlone = items.length === 1 && !nameItem(items[0]!);
      const look = looksOf(shown), middles = middlesOf(answer, format), isEven = answer.spread!.isEven;
      lines.hidden = isAlone;
      if (!isAlone) beside(shown, look, k => middles[k]!.text);
      const icon = svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, paint(svg("line", { class: "middle", x1: 0, x2: 0, y1: -6, y2: 6 }), { color: isAlone ? look[0]!.color : "var(--others)", dash: "" }));
      // A line would say exactly where the middle is.
      key.draw(!isEven && middles.some(m => m.step >= 0) ? [{ words: isAlone ? `Middle: ${middles[0]!.text}` : "The middle of each", icon }] : []);

      const rem = remOf(), TOP = SPACE.top * rem, BOTTOM = SPACE.bottom * rem, HEIGHT = SPACE.height * rem, wide = Math.max(picture.clientWidth, 160), floor = HEIGHT - BOTTOM, size = 0.8125 * rem;
      const width = measure(picture), left = SPACE.side * rem, right = wide - left, x = (step: number) => left + step / many * (right - left), ticks = ticksFor(axis, format, text => width(text, size) + rem, right - left);
      // Numbers that only come in certain sizes, such as whole years of age, would turn into a row of spikes. So would ranges that stand for many.
      const oneStep = Math.abs(valueAt(axis, many / 2 + 1) - valueAt(axis, many / 2)), least = Math.max(2, 0.7 * step / oneStep, starts.length - 1 < axis.parts.length ? Math.max(...starts.slice(1).map((s, i) => s - starts[i]!)) / 3 : 0);
      const every = Math.max(1, Math.floor(many / POINTS));
      const heights = items.map((_, k) => {
        if (!(values[k]! > 0)) return;
        const mine = steps.subarray(k * many, (k + 1) * many), all = values[k]!, wide = widthFor(mine, least), ends = endsWith(mine);
        if (ends.first > ends.last) return; // They're all off the scale.
        // It never runs past the first and last of them, unless they're so close together that there'd be nothing to see.
        const spare = Math.max(0, Math.ceil((6 * wide - (ends.last - ends.first)) / 2)), first = Math.max(0, ends.first - spare), last = Math.min(many - 1, ends.last + spare);
        return { first, last, shares: smooth(mine.subarray(first, last + 1), wide).map(c => c / all) };
      });
      const high = Math.max(...heights.flatMap(h => h ? [h.shares.reduce((a, b) => Math.max(a, b))] : []), 1e-12), y = (share: number) => floor - share / high * (floor - TOP);
      const curves = heights.map((h): Curve => h && (step => step < h.first || step > h.last + 1 ? NaN : y(h.shares[Math.min(Math.floor(step), h.last) - h.first]!)));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const isNew = plot?.shown.answer.spread!.starts.join() !== starts.join();
      if (isNew) { slider.max = String(starts.length - 2); slider.value = String(Math.max(0, starts.findLastIndex(s => s <= (middles[0]?.step || 0)))); }
      cover(left, right, floor);
      plot = { shown, x, curves, look, wide, top: TOP, bottom: floor };

      const { named, go } = startMoving(moves);
      const shapes = items.map((_, k) => k).reverse().flatMap(k => {
        const h = heights[k], name = nameItem(items[k]!), quiet = kept.size > 0 && !kept.has(name);
        if (!h) return [];
        const { first, last, shares } = h, at = [first, ...Array.from({ length: Math.ceil((last - first) / every) }, (_, i) => first + i * every), last], { step } = middles[k]!;
        // Its ends are at the edges of their steps, so it reaches as far as they do.
        const line = at.map((s, i) => `${x(!i ? s : i === at.length - 1 ? s + 1 : s + 0.5).toFixed(1)} ${y(shares[s - first]!).toFixed(1)}`).join("L");
        const drawn = [...(isAlone ? [named("area", shade("area", `M${x(first).toFixed(1)} ${floor}L${line}L${x(last + 1).toFixed(1)} ${floor}Z`))] : []), named(`line ${name}`, paint(svg("path", { class: "path", d: `M${line}` }), look[k]!)),
          // Off the scale, there's no place to mark it.
          ...(!isEven && step > 0 && step < many ? [named(`middle ${name}`, paint(svg("path", { class: "middle", d: `M${x(step).toFixed(1)} ${floor}L${x(step).toFixed(1)} ${curves[k]!(step).toFixed(1)}` }), look[k]!))] : [])];
        if (quiet) for (const part of drawn) part.style.strokeWidth = "1.25";
        return drawn;
      });
      const over = svg("g", { "data-grow": "across" }, ...shapes);
      picture.replaceChildren(...ticks.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), over,
        svg("line", { class: "base", "data-decoration": true, x1: left, x2: right, y1: floor, y2: floor }),
        ...ticks.map(({ step, text }) => { const half = width(text, size) / 2; return svg("text", { x: Math.max(half, Math.min(wide - half, x(step))), y: HEIGHT - 0.375 * rem, "text-anchor": "middle" }, text); }));
      go(over);
    },
    summary({ answer, format }) {
      const { items } = answer, { isEven } = answer.spread!, read = items.map((_, k) => sharesOf(answer, k, format, true)), known = items.map((_, k) => k).filter(k => read[k]!.middle.step >= 0 && !isOthers(items[k]!));
      if (!known.length) return "";
      if (!nameItem(items[0]!)) { const { middle, low, high } = read[0]!; return isEven ? `The middle is ${middle.text}.` : `The middle is ${middle.text}. Half are below it. The middle half run from ${low.text} to ${high.text}.`; }
      // Two middles in one range can't be put in order.
      if (isEven) return `Middles: ${known.map(k => `${nameItem(items[k]!)}, ${read[k]!.middle.text}`).join("; ")}.`;
      const some = known.length < items.length ? " shown" : "", sorted = known.toSorted((a, b) => read[b]!.middle.step - read[a]!.middle.step), [top, last] = [sorted[0]!, sorted.at(-1)!];
      return top === last ? `The middle for ${nameItem(items[top]!)} is ${read[top]!.middle.text}.` : `Highest middle${some}: ${nameItem(items[top]!)}, at ${read[top]!.middle.text}. Lowest${some}: ${nameItem(items[last]!)}, at ${read[last]!.middle.text}.`;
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
        const share = (n: number, k: number): Cell => status[k] === STATUS.hidden ? "Hidden" : isFile ? answer.values[k]! > 0 ? Number((n / answer.values[k]!).toPrecision(6)) : "" : readShare(n / answer.values[k]!), names = items.map(nameItem);
        return [[label, ...isAlone ? [counted!.label, "Share"] : [...names, ...isFile ? names.map(n => `${n}: share`) : []]],
          ...rangesOf(answer).slice(0, most).map(({ from, to, counts, isLast }) => [readRangeOf(from, to, isLast, format.short), ...counts.map(cell), ...isAlone || isFile ? counts.map(share) : []])];
      },
      read({ answer, format, label, counted }, { d, k }) {
        const { items, status } = answer, name = k === undefined ? "" : nameItem(items[k]!), say = (n: number, k: number) => status[k] === STATUS.hidden ? "Hidden" : `${counted!.format.short(n)} (${readShare(n / answer.values[k]!)})`;
        if (d === WHOLE) {
          const { middle, low, high } = sharesOf(answer, k!, format), { isEven } = answer.spread!;
          return { title: name || label, lines: [{ name: "Middle", value: middle.text, k: k! }], more: status[k!] === STATUS.hidden ? [] : [...(isEven ? [] : [["Middle half", `${low.text} to ${high.text}`] as [string, string]]), [counted!.label, counted!.format.short(answer.values[k!]!)]] };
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

type Range = { /** Without one, it goes on forever. */ from?: number | undefined; to?: number | undefined; counts: number[]; /** It keeps its own end. */ isLast: boolean; /** It's not on the chart. */ isOff: boolean };
/** Every range with its counts, and one at each end for anything off the scale. */
function rangesOf({ items, spread }: Answer): Range[] {
  const { axis, steps, starts, below, above, isOpen } = spread!, many = stepsIn(axis);
  const some = (list: number[]) => list.some(n => n > 0);
  return [
    ...(some(below) ? [{ to: axis.edges[0]!, counts: below, isLast: false, isOff: true }] : []),
    ...rangesFrom(axis, starts, isOpen).map((range, i): Range => ({ ...range, isOff: false,
      // Hidden ranges are spread out evenly, which leaves a little rounding.
      counts: items.map((_, k) => Number(steps.subarray(k * many + starts[i]!, k * many + starts[i + 1]!).reduce((a, b) => a + b, 0).toPrecision(12))),
    })),
    ...(some(above) ? [{ from: axis.edges.at(-1)!, counts: above, isLast: true, isOff: true }] : []),
  ];
}
export function readRangeOf(from: number | undefined, to: number | undefined, isLast: boolean, read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "All" : `Under ${read(to)}`;
  return to === undefined ? `${read(from)} or more` : `${read(from)} to ${isLast ? "" : "under "}${read(to)}`;
}
const readShare = (share: number) => Number.isNaN(share) ? "No data" : readGrowth(share);

type Point = { /** NaN when there's nothing to find the middle of. */ step: number; text: string };
/** Every name's middle, all written the same way, and as short as they can be. */
function middlesOf(answer: Answer, format: Format) {
  const find = (format: Format) => answer.items.map((_, k) => sharesOf(answer, k, format).middle), usual = find(format), { axis, isEven } = answer.spread!, known = usual.filter(m => m.step >= 0);
  if (!known.length) return usual;
  const short = exactly(format, isEven ? axis.edges : [...known.map(m => roundStep(axis, m.step, format)), axis.edges[0]!, axis.edges.at(-1)!]);
  return short === format ? usual : find(short);
}
/** The middle, and the ends of the middle half. They're found on the scale's steps, so they're rounded to what a step can tell apart. With small counts hidden, only the range they're in is known. */
function sharesOf({ status, spread }: Answer, k: number, format: Format, isSpoken = false): Record<"low" | "middle" | "high", Point> {
  const { axis, steps, below, above, starts, isOpen, isEven } = spread!, many = stepsIn(axis), mine = steps.subarray(k * many, (k + 1) * many), write = isSpoken ? format.spoken : format.short;
  const find = (share: number): Point => {
    const step = status[k] === STATUS.hidden ? NaN : stepOf(mine, share, below[k], above[k]);
    if (Number.isNaN(step)) return { step, text: status[k] === STATUS.hidden ? "Hidden" : "No data" };
    if (isEven) { const { from, to } = rangesFrom(axis, starts, isOpen)[starts.findLastIndex(s => s < step)]!; return { step, text: readBetween(from, to, write) }; }
    if (step <= 0 && below[k]!) return { step: 0, text: `below ${write(axis.edges[0]!)}` };
    if (step >= many && above[k]!) return { step: many, text: `above ${write(axis.edges.at(-1)!)}` };
    return { step, text: readStep(axis, step, format, isSpoken) };
  };
  return { low: find(0.25), middle: find(0.5), high: find(0.75) };
}

/** Where something is, when only its range is known. */
export function readBetween(from: number | undefined, to: number | undefined, read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "somewhere on the scale" : `under ${read(to)}`;
  return to === undefined ? `${read(from)} or more` : `between ${read(from)} and ${read(to)}`;
}

/** The number at a place on the scale, rounded to what one step can tell apart. */
export function roundStep(axis: Axis, step: number, format: Format) {
  const value = valueAt(axis, step), near = Math.min(Math.floor(step), stepsIn(axis) - 1), size = Math.abs(valueAt(axis, near + 1) - valueAt(axis, near)), round = Math.max(format.step, 10 ** Math.floor(Math.log10(size)));
  return Number((Math.round(value / round) * round).toPrecision(15));
}
export const readStep = (axis: Axis, step: number, format: Format, isSpoken = false) => format[isSpoken ? "spoken" : "short"](roundStep(axis, step, format));

/** As many of the axis's round numbers as there's room for. Long ones are shortened when that loses nothing. On a logarithmic scale, each one is on its own, because they're so far apart in size. */
export function ticksFor(axis: Axis, format: Format, room: (text: string) => number, wide: number) {
  const { edges, isLog } = axis, places = endsIn(axis), many = stepsIn(axis), size = (edges.at(-2) ?? 1) - (edges[1] ?? 0), unit = edges.length > 3 ? size / (edges.length - 3) : edges.at(-1)! - edges[0]!;
  const shared = isLog ? format : exactly(format, edges), all = edges.map((edge, i) => ({ edge, step: places[i]!, text: (isLog ? exactly(format, [edge]) : shared).short(edge) }));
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
