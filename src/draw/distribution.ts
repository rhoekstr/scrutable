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
import { dotsAt, kindOf, looksOf, lineOf, nearest, plotFor, sampleOf, shade, within, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem, as in a trend. `box` is one box plot, `over` is the space under them all, `end` is the least room for a bar past the end of the scale, and `stem` is for one name's. */
const SPACE = { top: 0.75, bottom: 1.625, side: 0.5, height: 15, box: 1.25, over: 0.75, end: 1.5, stem: 0.625 };
/** The least of the width that the curves get, before the bars past the ends lose their words. */
const CURVES = 0.5;
/** A curve this smooth needs no more points than this. */
const POINTS = 160;

export function distribution({ title, boxplot }: { title: string; boxplot?: boolean }): Chart {
  const { element, picture, lines, slider, cover, beside } = plotFor(`Ranges: ${title}`), key = keyList(), startMoving = partsThatMove();
  type Curve = /** NaN past its ends. */ ((step: number) => number) | undefined;
  /** Where one range is, in the order of the table. A bar past an end of the scale has no steps. */
  type Place = { from: number; to: number; step?: number; /** Where each name's own bar is. */ bars?: number[] };
  let plot: { shown: Shown; places: Place[]; curves: Curve[]; boxes: number[]; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined;

  return {
    element: html("div", {}, element, key.list),
    fitsWidth: true,
    pointed: {
      slider,
      sample: k => sampleOf(plot!.look[k]!),
      find(target, place, isAll) {
        if (!plot) return;
        const { places, curves, boxes, wide, top, bottom } = plot, name = target.closest(".line-name");
        // A name's own box is about all of it, and not one range.
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const { at, spotAt } = within(picture, wide, place);
        const d = !at ? Number(slider.value) : boxes.length && at.y < top - SPACE.over * remOf() / 2 ? WHOLE : Math.max(0, places.findLastIndex(p => p.from <= at.x));
        if (d === WHOLE) { const spot = spotAt(d, at?.x ?? wide / 2, 0, top); return isAll || !at ? spot : { ...spot, k: nearest(boxes.length, k => Math.abs(boxes[k]! - at.y)) }; }
        const { from, to, step, bars } = places[d]!, spot = spotAt(d, (from + to) / 2, top, bottom);
        return isAll || !at ? spot : { ...spot, k: nearest(curves.length, k => bars ? Math.abs(bars[k]! - at.x) : Math.abs((curves[k]?.(step!) ?? NaN) - at.y)) };
      },
      mark(spot) {
        slot?.remove(); slot = undefined;
        if (!spot || !plot || spot.d === WHOLE) return;
        const { places, curves, look, top, bottom } = plot, { from, to, step } = places[spot.d]!;
        slot = svg("g", {}, svg("rect", { class: "slot", "data-decoration": true, x: from, width: to - from, y: top, height: bottom - top }), ...step === undefined ? [] : dotsAt(look, spot.k, (from + to) / 2, k => curves[k]?.(step) ?? NaN));
        picture.prepend(slot);
      },
    },
    draw(shown, moves) {
      const { answer, format, step, kept, counted } = shown, { items, values } = answer, { axis, steps, starts, below, above, lowest, highest } = answer.spread!, many = stepsIn(axis), isAlone = items.length === 1 && !nameItem(items[0]!);
      const look = looksOf(shown), middles = middlesOf(answer, format), isEven = answer.spread!.isEven;
      lines.hidden = isAlone;
      if (!isAlone) beside(shown, look, k => middles[k]!.text);
      const mark = svg("line", { class: "middle", x1: 0, x2: 0, y1: -6, y2: 6 }), icon = svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, mark);
      mark.style.stroke = isAlone ? look[0]!.color : "var(--others)";
      // A line would say exactly where the middle is, and so would a box.
      const hasMiddles = !isEven && middles.some(m => m.step >= 0), parts = boxplot && hasMiddles ? items.map((_, k) => sharesOf(answer, k, format)) : [];
      const boxIcon = (d: string) => { const shape = svg("path", { class: "outline", "data-decoration": true, d }); shape.style.stroke = mark.style.stroke; return svg("svg", { "aria-hidden": "true", viewBox: "-9 -7 18 14" }, shape); }, [only] = parts;
      key.draw(!hasMiddles ? [] : [{ words: isAlone ? `Middle: ${middles[0]!.text}` : "The middle of each", icon }, ...!only ? [] : [
        { words: isAlone ? `Middle half: ${only.low.text} to ${only.high.text}` : "The middle half", icon: boxIcon("M-7 -5H7V5H-7Z") },
        { words: isAlone ? `Middle 90%: ${only.first.text} to ${only.last.text}` : "The middle 90%", icon: boxIcon("M-7 -4V4M-7 0H7M7 -4V4") }]]);

      const rem = remOf(), over = parts.length ? (parts.length * SPACE.box + SPACE.over) * rem : 0, TOP = SPACE.top * rem + over, BOTTOM = SPACE.bottom * rem, HEIGHT = SPACE.height * rem + over, wide = Math.max(picture.clientWidth, 160), floor = HEIGHT - BOTTOM, size = 0.8125 * rem;
      picture.style.height = `${HEIGHT}px`;
      const width = measure(picture), side = SPACE.side * rem, total = (list: number[]) => list.reduce((a, b) => a + b, 0), farthest = (list: number[], pick: (...all: number[]) => number) => pick(...list.filter(n => !Number.isNaN(n)));
      // Numbers too far from the rest get one bar past the end of the scale. Its room stays when a filter leaves nothing in it, so the scale doesn't move.
      const endsFor = (say: (text: string, word: string) => string) => ([[below, () => farthest(lowest, Math.min), "from"], [above, () => farthest(highest, Math.max), "to"]] as const).map(([counts, find, word], isAbove) => {
        if (isEven || !axis.isCut[isAbove]) return;
        // Without any there now, it keeps about as much room, so a filter doesn't move the rest.
        const many = total(counts), last = format.short(axis.edges.at(isAbove ? -1 : 0)!), words = say(many > 0 ? format.short(find()) : last, word), long = width(words, size), most = counted!.format.short(many), room = Math.max(SPACE.end * rem, items.length * SPACE.stem * rem, long, width(most, size));
        // Its words stay clear of the scale's last number.
        return { counts, text: many > 0 ? words : "", most, room, gap: Math.max(0.75 * rem, words ? width(last, size) / 2 + 0.5 * rem - (room - long) / 2 : 0) };
      });
      const tries = [(text: string, word: string) => `${word} ${text}`, (text: string) => text, () => ""].map(endsFor), isWide = (all: typeof tries[0]) => wide - 2 * side - all.reduce((sum, end) => sum + (end ? end.room + end.gap : 0), 0) >= CURVES * wide;
      const ends = tries.find(isWide) ?? tries.at(-1)!, [before, after] = ends, left = side + (before ? before.room + before.gap : 0), right = wide - side - (after ? after.room + after.gap : 0), x = (step: number) => left + step / many * (right - left), ticks = ticksFor(axis, format, text => width(text, size) + rem, right - left);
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
      // Each name's bar takes up as much space for each one as its curve does.
      const bars = ends.map((end, isAbove) => {
        if (!end) return;
        // With more than one name, each is a stem as thick as its line.
        const from = isAbove ? right + end.gap : side, thick = isAlone ? Math.min(1.75 * rem, end.room) : 4.5, first = from + end.room / 2 - (items.length - 1) / 2 * SPACE.stem * rem;
        return { ...end, from, to: from + end.room, thick, all: end.counts.map((n, k) => ({ share: values[k]! > 0 ? n / values[k]! / (thick / (right - left) * many) : 0, at: first + k * SPACE.stem * rem })) };
      });
      const high = Math.max(...heights.flatMap(h => h ? [h.shares.reduce((a, b) => Math.max(a, b))] : []), ...bars.flatMap(b => b ? b.all.map(({ share }) => share * 1.15) : []), 1e-12), y = (share: number) => floor - share / high * (floor - TOP);
      const curves = heights.map((h): Curve => h && (step => step < h.first || step > h.last + 1 ? NaN : y(h.shares[Math.min(Math.floor(step), h.last) - h.first]!)));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const placeOf = (bar: (typeof bars)[number]): Place[] => bar && total(bar.counts) > 0 ? [{ from: bar.from, to: bar.to, bars: bar.all.map(b => b.at) }] : [];
      const places = [...placeOf(bars[0]), ...starts.slice(0, -1).map((s, i): Place => ({ from: x(s), to: x(starts[i + 1]!), step: (s + starts[i + 1]!) / 2 })), ...placeOf(bars[1])];
      const isNew = plot?.places.length !== places.length || plot.shown.answer.spread!.starts.join() !== starts.join();
      slider.min = String(parts.length ? WHOLE : 0);
      if (isNew) { slider.max = String(places.length - 1); slider.value = String(Math.max(0, places.findLastIndex(p => p.from <= x(middles[0]?.step || 0)))); }
      cover(before ? 0 : left, after ? wide : right, floor);
      const boxes = parts.map((_, k) => (SPACE.top / 2 + (k + 0.5) * SPACE.box) * rem);
      plot = { shown, places, curves, boxes, look, wide, top: TOP, bottom: floor };

      const { named, go } = startMoving(moves);
      const shapes = items.map((_, k) => k).reverse().flatMap(k => {
        const h = heights[k], name = nameItem(items[k]!), quiet = kept.size > 0 && !kept.has(name);
        if (!h) return [];
        const { first, last, shares } = h, at = [first, ...Array.from({ length: Math.ceil((last - first) / every) }, (_, i) => first + i * every), last], { step } = middles[k]!;
        // Its ends are at the edges of their steps, so it reaches as far as they do.
        const line = at.map((s, i) => `${x(!i ? s : i === at.length - 1 ? s + 1 : s + 0.5).toFixed(1)} ${y(shares[s - first]!).toFixed(1)}`).join("L");
        const drawn = [...(isAlone ? [named("area", shade("area", `M${x(first).toFixed(1)} ${floor}L${line}L${x(last + 1).toFixed(1)} ${floor}Z`))] : []), ...lineOf(look[k]!, `M${line}`, kindOf(isAlone, quiet)).map((part, i) => named(`line ${i} ${name}`, part)),
          // Off the scale, there's no place to mark it. A box plot marks it already.
          ...(!isEven && !parts.length && step > 0 && step < many ? lineOf(look[k]!, `M${x(step).toFixed(1)} ${floor}L${x(step).toFixed(1)} ${curves[k]!(step).toFixed(1)}`, quiet ? "middle quiet" : "middle").map((part, i) => named(`middle ${i} ${name}`, part)) : [])];
        return drawn;
      });
      const tails = bars.flatMap((bar, i) => bar ? bar.all.map((b, k) => ({ ...b, k, i, half: bar.thick / 2 })).filter(b => bar.counts[b.k]! > 0) : []).flatMap(({ share, at, half, k, i }) => {
        const top = Math.min(y(share), floor - 3).toFixed(1), d = isAlone ? `M${(at - half).toFixed(1)} ${floor}V${top}H${(at + half).toFixed(1)}V${floor}` : `M${at.toFixed(1)} ${floor}V${top}`, name = nameItem(items[k]!);
        return [...(isAlone ? [named(`end area ${i}`, shade("area", `${d}Z`))] : []), ...lineOf(look[k]!, d, kindOf(isAlone, kept.size > 0 && !kept.has(name))).map((part, j) => named(`end ${i} ${j} ${name}`, part))];
      });
      const plots = parts.flatMap(({ first, low, middle, high, last }, k) => {
        if (!(middle.step >= 0)) return [];
        const at = boxes[k]!, half = 0.36 * rem, name = nameItem(items[k]!), n = (step: number) => x(step).toFixed(1), row = (by: number) => (at + by).toFixed(1), cap = (step: number) => step > 0 && step < many ? `M${n(step)} ${row(-half / 2)}V${row(half / 2)}` : "";
        const draw = (what: string, d: string, kind: string) => lineOf(look[k]!, d, kind).map((part, i) => named(`${what} ${i} ${name}`, part));
        return [...draw("reach", `M${n(first.step)} ${row(0)}H${n(low.step)}M${n(high.step)} ${row(0)}H${n(last.step)}${cap(first.step)}${cap(last.step)}`, "outline"),
          named(`box ${name}`, shade("area", `M${n(low.step)} ${row(-half)}H${n(high.step)}V${row(half)}H${n(low.step)}Z`)), ...draw("edge", `M${n(low.step)} ${row(-half)}H${n(high.step)}V${row(half)}H${n(low.step)}Z`, "outline"),
          ...draw("half", `M${n(middle.step)} ${row(-half)}V${row(half)}`, "path only")];
      });
      const curvesDrawn = svg("g", { "data-grow": "across" }, ...shapes, ...plots), beyond = svg("g", { "data-grow": "up" }, ...tails);
      picture.replaceChildren(...ticks.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), curvesDrawn, beyond,
        svg("line", { class: "base", "data-decoration": true, x1: left, x2: right, y1: floor, y2: floor }),
        ...bars.flatMap(bar => bar ? [svg("line", { class: "base", "data-decoration": true, x1: bar.from, x2: bar.to, y1: floor, y2: floor }),
          svg("text", { x: (bar.from + bar.to) / 2, y: Math.min(...bar.all.map(b => y(b.share)), floor - 2) - 0.375 * rem, "text-anchor": "middle" }, bar.most),
          svg("text", { x: (bar.from + bar.to) / 2, y: HEIGHT - 0.375 * rem, "text-anchor": "middle" }, bar.text)] : []),
        ...ticks.map(({ step, text }) => { const half = width(text, size) / 2; return svg("text", { x: Math.max(half, Math.min(wide - half, x(step))), y: HEIGHT - 0.375 * rem, "text-anchor": "middle" }, text); }));
      go(curvesDrawn, beyond);
    },
    summary({ answer, format }) {
      const { items } = answer, { isEven } = answer.spread!, read = items.map((_, k) => sharesOf(answer, k, format, true)), known = items.map((_, k) => k).filter(k => read[k]!.middle.step >= 0 && !isOthers(items[k]!));
      if (!known.length) return "";
      if (!nameItem(items[0]!)) { const { middle, low, high } = read[0]!; return isEven ? `The middle is ${middle.text}.` : `The middle is ${middle.text}. Half are below it. The middle half run from ${low.text} to ${high.text}${boxplot ? `, and the middle 90% from ${read[0]!.first.text} to ${read[0]!.last.text}` : ""}.`; }
      // Two middles in one range can't be put in order.
      if (isEven) return `Middles: ${known.map(k => `${nameItem(items[k]!)}, ${read[k]!.middle.text}`).join("; ")}.`;
      const some = known.length < items.length ? " shown" : "", sorted = known.toSorted((a, b) => read[b]!.middle.step - read[a]!.middle.step), [top, last] = [sorted[0]!, sorted.at(-1)!];
      const main = top === last ? `The middle for ${nameItem(items[top]!)} is ${read[top]!.middle.text}.` : `Highest middle${some}: ${nameItem(items[top]!)}, at ${read[top]!.middle.text}. Lowest${some}: ${nameItem(items[last]!)}, at ${read[last]!.middle.text}.`;
      return boxplot ? [main, ...items.flatMap((item, k) => { const { first, low, middle, high, last } = read[k]!; return middle.step >= 0 ? [`${nameItem(item)}: the middle half run from ${low.text} to ${high.text}, and the middle 90% from ${first.text} to ${last.text}.`] : []; })].join(" ") : main;
    },
    caveat({ answer: { spread, status } }) {
      return [status.includes(STATUS.hidden) && "Some names are hidden.", spread!.hasMissing && "Some have no number, so they're left out."].filter(Boolean).join(" ");
    },
    own: {
      about: ({ counted, answer: { items, spread } }) => `The curve is higher where there are more${counted!.isNamed ? ` ${lower(counted!.label)}` : ""}.${items.length > 1 ? " Every name's curve takes up the same space, however many it has." : ""}${!spread!.isEven && spread!.axis.isCut.some(Boolean) ? " A bar past the end of the scale holds the ones too far from the rest." : ""}${spread!.axis.isLog ? " Each mark on the scale is several times the one before." : ""}`,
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
          const { isEven } = answer.spread!, isOne = k !== undefined || items.length === 1, only = k ?? 0, { middle, low, high, first, last } = sharesOf(answer, only, format);
          if (!isOne) return { title: "The middle, and the middle half", more: [], lines: items.map((item, k) => { const { middle, low, high } = sharesOf(answer, k, format); return { k, name: nameItem(item), value: middle.step >= 0 ? `${middle.text} (${low.text} to ${high.text})` : middle.text }; }) };
          return { title: name || label, lines: [{ name: "Middle", value: middle.text, k: only }], more: status[only] === STATUS.hidden ? [] : [...(isEven ? [] : [["Middle half", `${low.text} to ${high.text}`], ...(boxplot ? [["Middle 90%", `${first.text} to ${last.text}`]] : [])] as [string, string][]), [counted!.label, counted!.format.short(answer.values[only]!)]] };
        }
        const { from, to, counts, isLast } = rangesOf(answer)[d]!, about = readRangeOf(from, to, isLast, format.short);
        return { title: name || about, ...(name && { about }), more: [], lines: (k === undefined ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: k === undefined && nameItem(items[i]!) || counted!.label, value: say(counts[i]!, i) })) };
      },
    },
  };
}
/** Stands for everything on the scale, in place of one range. */
const WHOLE = -1;

type Range = { /** Without one, it goes on forever. */ from?: number | undefined; to?: number | undefined; counts: number[]; /** It keeps its own end. */ isLast: boolean | "past" };
/** Every range with its counts, and one at each end for anything off the scale. */
function rangesOf({ items, spread }: Answer): Range[] {
  const { axis, steps, starts, below, above, lowest, highest, isOpen } = spread!, many = stepsIn(axis);
  const some = (list: number[]) => list.some(n => n > 0), known = (list: number[]) => list.filter(n => !Number.isNaN(n));
  return [
    ...(some(below) ? [{ from: Math.min(...known(lowest)), to: axis.edges[0]!, counts: below, isLast: false }] : []),
    ...rangesFrom(axis, starts, isOpen).map((range, i): Range => ({ ...range,
      // Hidden ranges are spread out evenly, which leaves a little rounding.
      counts: items.map((_, k) => Number(steps.subarray(k * many + starts[i]!, k * many + starts[i + 1]!).reduce((a, b) => a + b, 0).toPrecision(12))),
    })),
    ...(some(above) ? [{ from: axis.edges.at(-1)!, to: Math.max(...known(highest)), counts: above, isLast: "past" as const }] : []),
  ];
}
export function readRangeOf(from: number | undefined, to: number | undefined, isLast: boolean | "past", read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "All" : `Under ${read(to)}`;
  // The end of the scale is in its last range.
  if (isLast === "past") return `Over ${read(from)}, up to ${read(to!)}`;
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
/** The middle, and the ends of the middle half and the middle 90%. They're found on the scale's steps, so they're rounded to what a step can tell apart. With small counts hidden, only the range they're in is known. */
function sharesOf({ status, spread }: Answer, k: number, format: Format, isSpoken = false): Record<"first" | "low" | "middle" | "high" | "last", Point> {
  const { axis, steps, below, above, starts, isOpen, isEven } = spread!, many = stepsIn(axis), mine = steps.subarray(k * many, (k + 1) * many), write = isSpoken ? format.spoken : format.short;
  const find = (share: number): Point => {
    const step = status[k] === STATUS.hidden ? NaN : stepOf(mine, share, below[k], above[k]);
    if (Number.isNaN(step)) return { step, text: status[k] === STATUS.hidden ? "Hidden" : "No data" };
    if (isEven) { const { from, to } = rangesFrom(axis, starts, isOpen)[starts.findLastIndex(s => s < step)]!; return { step, text: readBetween(from, to, write) }; }
    if (step <= 0 && below[k]!) return { step: 0, text: `below ${write(axis.edges[0]!)}` };
    if (step >= many && above[k]!) return { step: many, text: `above ${write(axis.edges.at(-1)!)}` };
    return { step, text: readStep(axis, step, format, isSpoken) };
  };
  return { first: find(0.05), low: find(0.25), middle: find(0.5), high: find(0.75), last: find(0.95) };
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
