// How a number is spread out: a smooth curve that's higher where there are more.
import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { exactly, readGrowth, type Format } from "../data/format.ts";
import { endsIn, partFor, placeOf, rangesFrom, stepOf, stepsIn, valueAt, type Axis, type Part, type Scale } from "../data/shape.ts";
import { keyList } from "./dial.ts";
import { measure, remOf, svg } from "./dom.ts";
import type { Cell } from "./export.ts";
import { openFrom, partsThatMove, riseFrom } from "./motion.ts";
import { endsWith, smooth, widthFor } from "../data/smooth.ts";
import { spotFor } from "./tip.ts";
import { dotsAt, kindOf, looksOf, lineOf, nearest, plotFor, sampleOf, shade, within, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem, as in a trend. `box` is one box plot, `over` is the space under them all, `end` is the least room for a bar past the end of the scale, and `stem` is for one name's. */
const SPACE = { top: 0.75, bottom: 1.625, side: 0.5, height: 15, box: 1.25, over: 0.75, end: 1.5, stem: 0.625 };
/** The least of the width that the curves get, before the bars past the ends lose their words. */
const CURVES = 0.5;
/** The most of the height that a bar past an end gets. The rest is for the number over it. */
const TALLEST = 0.87;
/** Every curve has this many points, so one can turn into another. A curve this smooth needs no more. */
const POINTS = 200;

/** Zooms a scale in to what a chart draws. A scale that an app set stays as it is, and `zero` keeps zero on it. While dates play, it holds still, or gets longer when it has to. */
export function zoomer(scale?: Scale, zero?: boolean) {
  let last: { within: string; part: Part } | undefined;
  return ({ moment, within }: Shown, axis: Axis, starts: number[], low: number, high: number): Part => {
    if (scale?.from !== undefined || scale?.to !== undefined) return { from: 0, to: stepsIn(axis) };
    if (zero && low <= high) { const none = placeOf(axis, 0); low = Math.min(low, none); high = Math.max(high, none); }
    const held = moment !== undefined && last?.within === within ? last.part : undefined, part = partFor(starts, low, high);
    // With small counts hidden, a date can have other ranges, and the ends have to be on those.
    last = { within, part: held ? { from: starts.findLast(s => s <= Math.min(held.from, part.from)) ?? starts[0]!, to: starts.find(s => s >= Math.max(held.to, part.to)) ?? starts.at(-1)! } : part };
    return last.part;
  };
}

export function distribution({ title, boxplot, scale: asked, zero }: { title: string; boxplot?: boolean; scale?: Scale; zero?: boolean }): Chart {
  const { element, picture, lines, slider, cover, beside } = plotFor(`Ranges: ${title}`), key = keyList(), startMoving = partsThatMove(), zoom = zoomer(asked, zero);
  type Curve = /** NaN past its ends. */ ((step: number) => number) | undefined;
  /** Where one range is, in the order of the table. A bar past an end of the scale has no steps. */
  type Place = { id: number | "below" | "above"; from: number; to: number; step?: number; /** Where each name's own bar is. */ bars?: number[] };
  let plot: { shown: Shown; places: Place[]; /** Which of them the slider goes through. Zoomed in, it leaves out the ones that aren't on the chart. */ stops: number[]; curves: Curve[]; boxes: number[]; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined;
  /** How the ends were last written, and the most room each has had, so a filter doesn't move the scale. */
  let held = { size: "", way: 0, rooms: [] as { room: number; gap: number }[] };

  return {
    element, key: key.list,
    fitsWidth: true,
    pointed: {
      slider,
      stopAt: i => plot!.stops[i]!,
      sample: k => sampleOf(plot!.look[k]!),
      find(target, place, isAll) {
        if (!plot) return;
        const { places, stops, curves, boxes, wide, top, bottom } = plot, name = target.closest(".line-name");
        if (place && !curves.length) return; // A filter left nothing to point at.
        // A name's own box is about all of it, and not one range.
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const { at, spotAt } = within(picture, wide, place);
        const d = !at ? stops[Number(slider.value)]! : boxes.length && at.y < top - SPACE.over * remOf() / 2 ? WHOLE : stops.findLast(d => d !== WHOLE && places[d]!.from <= at.x) ?? stops.find(d => d !== WHOLE)!;
        if (d === WHOLE) {
          if (isAll || !at) return spotAt(d, 0, wide, 0, top);
          const k = nearest(boxes.length, k => Math.abs(boxes[k]! - at.y)), half = SPACE.box * remOf() / 2;
          return { ...spotAt(d, 0, wide, boxes[k]! - half, boxes[k]! + half), k };
        }
        const { from, to, step, bars } = places[d]!, spot = spotAt(d, from, to, top, bottom, "column");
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
      const { answer, format, step, counted } = shown, { items, values } = answer, { axis, steps, starts, below, above, lowest, highest } = answer.spread!, many = stepsIn(axis), isAlone = items.length === 1 && !nameItem(items[0]!);
      const look = looksOf(shown), shares = readShares(answer, format, boxplot), middles = shares.map(s => s.middle), isEven = answer.spread!.isEven;
      lines.hidden = isAlone;
      if (!isAlone) beside(shown, look, k => middles[k]!.text);
      const mark = svg("line", { class: "middle", x1: 0, x2: 0, y1: -6, y2: 6 }), icon = svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, mark);
      mark.style.stroke = isAlone ? look[0]!.color : "var(--others)";
      // A line would say exactly where the middle is, and so would a box.
      const hasMiddles = !isEven && middles.some(m => m.step >= 0), parts = boxplot && hasMiddles ? shares : [];
      const boxIcon = (d: string) => { const shape = svg("path", { class: "outline", "data-decoration": true, d }); shape.style.stroke = mark.style.stroke; return svg("svg", { "aria-hidden": "true", viewBox: "-9 -7 18 14" }, shape); }, [only] = parts;
      key.draw(!hasMiddles ? [] : [{ words: isAlone ? `Middle: ${middles[0]!.text}` : "Middle", icon }, ...!only ? [] : [
        { words: isAlone ? `Middle half: ${only.low.text} to ${only.high.text}` : "Middle half", icon: boxIcon("M-7 -5H7V5H-7Z") },
        { words: isAlone ? `Middle 90%: ${only.first.text} to ${only.last.text}` : "Middle 90%", icon: boxIcon("M-7 -4V4M-7 0H7M7 -4V4") }]]);

      const rem = remOf(), over = parts.length ? (parts.length * SPACE.box + SPACE.over) * rem : 0, TOP = SPACE.top * rem + over, BOTTOM = SPACE.bottom * rem, HEIGHT = SPACE.height * shown.tall * rem + over, wide = Math.max(picture.clientWidth, 160), floor = HEIGHT - BOTTOM, size = 0.8125 * rem;
      picture.style.height = `${HEIGHT}px`;
      const width = measure(picture), side = SPACE.side * rem, total = (list: number[]) => list.reduce((a, b) => a + b, 0);
      // Numbers too far from the rest get one bar past the end of the scale. Without any there, there's no bar, and the curves get its room.
      const endsFor = (say: (text: string, word: string) => string) => ([[below, () => Math.min(...lowest), "from"], [above, () => Math.max(...highest), "to"]] as const).map(([counts, find, word], isAbove) => {
        const many = total(counts);
        if (isEven || !(many > 0)) return;
        const last = format.short(axis.edges.at(isAbove ? -1 : 0)!), words = say(format.short(outward(find(), format, !!isAbove)), word), long = width(words, size), most = counted!.format.short(many), room = Math.max(SPACE.end * rem, items.length * SPACE.stem * rem, long, width(most, size));
        // Its words stay clear of the scale's last number.
        return { counts, text: words, most, room, gap: Math.max(0.75 * rem, words ? width(last, size) / 2 + 0.5 * rem - (room - long) / 2 : 0) };
      });
      const tries = [(text: string, word: string) => `${word} ${text}`, (text: string) => text, () => ""], scale = [wide, size, ...axis.edges].join(" "), most = (1 - CURVES) * wide - 2 * side;
      if (held.size !== scale) held = { size: scale, way: 0, rooms: [] };
      let ends: ReturnType<typeof endsFor>, rooms: typeof held.rooms, taken: number;
      for (;; held = { size: scale, way: held.way + 1, rooms: [] }) {
        ends = endsFor(tries[held.way]!);
        // A bar that's still there keeps its room, so a filter doesn't move the scale. Going from date to date, an empty end keeps it too.
        rooms = ends.map((end, i) => { const old = end || shown.moment ? held.rooms[i] : undefined; return { room: Math.max(end?.room ?? 0, old?.room ?? 0), gap: Math.max(end?.gap ?? 0, old?.gap ?? 0) }; });
        taken = rooms.reduce((sum, { room, gap }) => sum + room + gap, 0);
        if (taken <= most || held.way === tries.length - 1) break;
      }
      held.rooms = rooms;
      // On a very narrow screen even bare bars can want more than their half. They get thinner then, and lose a number that no longer fits.
      if (taken > most) rooms = rooms.map(({ room, gap }) => ({ room: room * most / taken, gap: gap * most / taken }));
      const stem = Math.min(SPACE.stem * rem, ...ends.flatMap((end, i) => end ? [rooms[i]!.room / items.length] : [])), [before, after] = rooms as [typeof rooms[0], typeof rooms[0]], left = side + before.room + before.gap, right = wide - side - after.room - after.gap;
      // Numbers that only come in certain sizes, such as whole years of age, would turn into a row of spikes. So would ranges that stand for many.
      const least = leastWidth(answer, step);
      const heights = items.map((_, k) => {
        if (!(values[k]! > 0)) return;
        const mine = steps.subarray(k * many, (k + 1) * many), all = values[k]!, wide = widthFor(mine, least), ends = endsWith(mine);
        if (ends.first > ends.last) return; // They're all off the scale.
        // It never runs past the first and last of them, unless they're so close together that there'd be nothing to see.
        const spare = Math.max(0, Math.ceil((6 * wide - (ends.last - ends.first)) / 2)), first = Math.max(0, ends.first - spare), last = Math.min(many - 1, ends.last + spare);
        return { first, last, shares: smooth(mine.subarray(first, last + 1), wide).map(c => c / all) };
      });
      // Past an end of the scale, there's a bar, so that end stays.
      const drawn = heights.flatMap(h => h ? [h] : []), part = zoom(shown, axis, starts, total(below) > 0 ? 0 : Math.min(...drawn.map(h => h.first)), total(above) > 0 ? many : Math.max(...drawn.map(h => h.last + 1))), long = part.to - part.from;
      const x = (step: number) => left + (step - part.from) / long * (right - left), ticks = ticksFor(axis, format, text => width(text, size) + rem, right - left, part);
      // Each name's bar takes up as much space for each one as its curve does.
      const bars = ends.map((end, isAbove) => {
        if (!end) return;
        // With more than one name, each is a stem as thick as its line.
        const { room, gap } = rooms[isAbove]!, from = isAbove ? right + gap : side, thick = isAlone ? Math.min(1.75 * rem, room) : 4.5, first = from + room / 2 - (items.length - 1) / 2 * stem;
        return { ...end, most: width(end.most, size) > room ? "" : end.most, from, to: from + room, thick, all: end.counts.map((n, k) => ({ share: values[k]! > 0 ? n / values[k]! / (thick / (right - left) * long) : 0, at: first + k * stem })) };
      });
      // The curves set the height, because a lot past an end would flatten them. A bar that needs more is cut short, with a gap to show it. The number over it still says how many.
      const tops = heights.flatMap(h => h ? [h.shares.reduce((a, b) => Math.max(a, b))] : []), high = Math.max(...tops.length ? tops : bars.flatMap(b => b ? b.all.map(({ share }) => share / TALLEST) : []), 1e-12), barTop = (share: number) => y(Math.min(share, high * TALLEST)), y = (share: number) => floor - share / high * (floor - TOP);
      const curves = heights.map((h): Curve => h && (step => step < h.first || step > h.last + 1 ? NaN : y(h.shares[Math.min(Math.floor(step), h.last) - h.first]!)));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const placeOf = (bar: (typeof bars)[number], id: "below" | "above"): Place[] => bar ? [{ id, from: bar.from, to: bar.to, bars: bar.all.map(b => b.at) }] : [];
      const places = [...placeOf(bars[0], "below"), ...starts.slice(0, -1).map((s, i): Place => ({ id: s, from: x(s), to: x(starts[i + 1]!), step: (s + starts[i + 1]!) / 2 })), ...placeOf(bars[1], "above")];
      // The slider stays on the same range, wherever that is now. It starts at the middle, and goes back there when its range is gone.
      const stops = [...(parts.length ? [WHOLE] : []), ...places.flatMap(({ step }, d) => step === undefined || step > part.from && step < part.to ? [d] : [])];
      const old = plot?.stops[Number(slider.value)], same = old === undefined ? -1 : old === WHOLE ? stops.indexOf(WHOLE) : stops.findIndex(d => d !== WHOLE && places[d]!.id === plot!.places[old]?.id);
      slider.max = String(stops.length - 1);
      slider.value = String(same >= 0 ? same : Math.max(0, stops.findLastIndex(d => d !== WHOLE && places[d]!.from <= x(middles[0]?.step || 0))));
      cover(ends[0] ? 0 : left, ends[1] ? wide : right, floor);
      const boxes = parts.map((_, k) => (SPACE.top / 2 + (k + 0.5) * SPACE.box) * rem);
      plot = { shown, places, stops, curves, boxes, look, wide, top: TOP, bottom: floor };

      const { named, go } = startMoving(moves);
      /** A line that looks like one name's, and moves on its own. */
      const lineFor = (k: number, what: string, d: string, kind: string) => lineOf(look[k]!, d, kind).map((part, i) => named(`${what} ${i} ${nameItem(items[k]!)}`, part));
      const base = (x1: number, x2: number) => svg("line", { class: "base", "data-decoration": true, x1, x2, y1: floor, y2: floor }), write = (text: string, x: number, y = HEIGHT - 0.375 * rem) => svg("text", { x, y, "text-anchor": "middle" }, text);
      const shapes = items.map((_, k) => k).reverse().flatMap(k => {
        const h = heights[k];
        if (!h) return [];
        const { first, last, shares } = h, { step, isOff } = middles[k]!;
        // Its ends are at the edges of their steps, so it reaches as far as they do.
        const line = Array.from({ length: POINTS + 1 }, (_, i) => {
          const from = i / POINTS * shares.length, at = Math.max(0, Math.min(shares.length - 1, from - 0.5)), low = Math.floor(at), one = shares[low]!;
          return `${x(first + from).toFixed(1)} ${y(one + ((shares[low + 1] ?? one) - one) * (at - low)).toFixed(1)}`;
        }).join("L");
        return [...(isAlone ? [named("area", shade("area", `M${x(first).toFixed(1)} ${floor}L${line}L${x(last + 1).toFixed(1)} ${floor}Z`))] : []), ...lineFor(k, "line", `M${line}`, kindOf(isAlone)),
          // Off the scale, there's no place to mark it. A box plot marks it already.
          ...(!isEven && !parts.length && step >= 0 && !isOff ? lineFor(k, "middle", `M${x(step).toFixed(1)} ${floor}L${x(step).toFixed(1)} ${curves[k]!(step).toFixed(1)}`, "middle") : [])];
      });
      const tails = bars.flatMap((bar, i) => bar ? bar.all.map((b, k) => ({ ...b, k, i, half: bar.thick / 2 })).filter(b => bar.counts[b.k]! > 0) : []).flatMap(({ share, at, half, k, i }) => {
        const height = Math.min(barTop(share), floor - 3), top = height.toFixed(1), d = isAlone ? `M${(at - half).toFixed(1)} ${floor}V${top}H${(at + half).toFixed(1)}V${floor}` : `M${at.toFixed(1)} ${floor}V${top}`, name = nameItem(items[k]!);
        return [...(isAlone ? [named(`end area ${i}`, shade("area", `${d}Z`))] : []), ...lineFor(k, `end ${i}`, d, kindOf(isAlone)),
          ...(share > high * TALLEST ? [named(`cut ${i} ${name}`, svg("path", { class: "cut", d: `M${(at - half - 3).toFixed(1)} ${(height + 0.9 * rem).toFixed(1)}L${(at + half + 3).toFixed(1)} ${(height + 0.6 * rem).toFixed(1)}` }))] : [])];
      });
      const plots = parts.flatMap(({ first, low, middle, high, last }, k) => {
        if (!(middle.step >= 0)) return [];
        const at = boxes[k]!, half = 0.36 * rem, name = nameItem(items[k]!), n = (step: number) => x(step).toFixed(1), row = (by: number) => (at + by).toFixed(1), cap = ({ step, isOff }: Point) => !isOff ? `M${n(step)} ${row(-half / 2)}V${row(half / 2)}` : "";
        // A side that's off the scale stays open.
        const [near, far] = low.isOff ? [high, low] : [low, high], edge = `M${n(far.step)} ${row(-half)}H${n(near.step)}${near.isOff ? "M" + n(near.step) + " " : "V"}${row(half)}H${n(far.step)}${far.isOff ? "" : "Z"}`;
        return [svg("g", { "data-grow": "out" }, ...lineFor(k, "reach", `M${n(first.step)} ${row(0)}H${n(low.step)}M${n(high.step)} ${row(0)}H${n(last.step)}${cap(first)}${cap(last)}`, "outline"),
          named(`box ${name}`, shade("area", `M${n(low.step)} ${row(-half)}H${n(high.step)}V${row(half)}H${n(low.step)}Z`)), ...lineFor(k, "edge", edge, "outline"),
          ...(!middle.isOff ? lineFor(k, "half", `M${n(middle.step)} ${row(-half)}V${row(half)}`, "path only") : []))];
      });
      // The line under the curves is in their group, so they grow from there in a moving picture too.
      const curvesDrawn = svg("g", { "data-grow": "rise" }, ...shapes, base(left, right)), beyond = svg("g", { "data-grow": "rise" }, ...tails);
      picture.replaceChildren(...ticks.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), curvesDrawn, ...plots, beyond,
        ...bars.flatMap(bar => bar ? [base(bar.from, bar.to), write(bar.most, (bar.from + bar.to) / 2, Math.min(...bar.all.map(b => barTop(b.share)), floor - 2) - 0.375 * rem), write(bar.text, (bar.from + bar.to) / 2)] : []),
        ...ticks.map(({ step, text }) => { const half = width(text, size) / 2; return write(text, Math.max(half, Math.min(wide - half, x(step)))); }));
      // Box plots open out of their middles.
      go([curvesDrawn, beyond, ...plots], [riseFrom(floor), riseFrom(floor), ...parts.flatMap(({ middle }, k) => middle.step >= 0 ? [openFrom(x(middle.step), boxes[k]!)] : [])]);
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
    caveat({ answer: { spread, status }, counted }) {
      return [status.includes(STATUS.hidden) && "Some names are hidden.", spread!.missing ? `No total yet: ${counted!.format.spoken(spread!.missing)}.` : spread!.hasMissing && "Some have no number, so they're left out."].filter(Boolean).join(" ");
    },
    own: {
      about: ({ counted, answer: { items, spread } }) => `The curve is higher where there are more${counted!.isNamed ? ` ${lower(counted!.label)}` : ""}.${items.length > 1 ? " Every name's curve takes up the same space, however many it has." : ""}${!spread!.isEven && [...spread!.below, ...spread!.above].some(n => n > 0) ? " A bar past an end of the scale stands for everything beyond it. One with a gap near its top is cut short, and would be higher." : ""}${spread!.axis.isLog ? " Each mark on the scale is several times the one before." : ""}${boxplot && !spread!.isEven ? " In the box plot, the box is the middle half, the line in it is the middle, and the lines on each side reach to the ends of the middle 90%." : ""}`,
      made: ({ counted, label }) => counted!.per ? `${label} is added up for each ${lower(counted!.per)}, over the rows that match, and each total is put in its place on the scale. One with a missing number has no total. The curve is smoothed. The table has the counts.` : `Each row's ${lower(label)} is put in its place on the scale${counted!.isNamed ? `, and counts once for each of its ${lower(counted!.label)}` : ""}. The curve is smoothed. The table has the counts.`,
      many: ({ answer, format }) => rangesOf(answer, format).length,
      rows(shown, isFile, most) {
        const { answer, label, counted, format } = shown, { items, status } = answer, isAlone = items.length === 1 && !nameItem(items[0]!), cell = (n: number, k: number): Cell => status[k] === STATUS.hidden ? "Hidden" : isFile ? Number(n.toPrecision(15)) : counted!.format.short(n);
        const share = (n: number, k: number): Cell => status[k] === STATUS.hidden ? "Hidden" : isFile ? answer.values[k]! > 0 ? Number((n / answer.values[k]!).toPrecision(6)) : "" : readShare(n / answer.values[k]!), names = items.map(nameItem);
        return [[label, ...isAlone ? [counted!.label, "Share"] : [...names, ...isFile ? names.map(n => `${n}: share`) : []]],
          ...rangesOf(answer, format).slice(0, most).map(({ text, counts }) => [text, ...counts.map(cell), ...isAlone || isFile ? counts.map(share) : []])];
      },
      read({ answer, format, label, counted }, { d, k }) {
        const { items, status } = answer, name = k === undefined ? "" : nameItem(items[k]!), say = (n: number, k: number) => status[k] === STATUS.hidden ? "Hidden" : `${counted!.format.short(n)} (${readShare(n / answer.values[k]!)})`;
        if (d === WHOLE) {
          const { isEven } = answer.spread!, isOne = k !== undefined || items.length === 1, only = k ?? 0, { middle, low, high, first, last } = sharesOf(answer, only, format);
          if (!isOne) return { title: "Middle, and middle half", more: [], lines: items.map((item, k) => { const { middle, low, high } = sharesOf(answer, k, format); return { k, name: nameItem(item), value: middle.step >= 0 ? `${middle.text} (${low.text} to ${high.text})` : middle.text }; }) };
          return { title: name || label, lines: [{ name: "Middle", value: middle.text, k: only }], more: status[only] === STATUS.hidden ? [] : [...(isEven ? [] : [["Middle half", `${low.text} to ${high.text}`], ...(boxplot ? [["Middle 90%", `${first.text} to ${last.text}`]] : [])] as [string, string][]), [counted!.label, counted!.format.short(answer.values[only]!)]] };
        }
        const { text: about, counts } = rangesOf(answer, format)[d]!;
        return { title: name || about, ...(name && { about }), more: [], lines: (k === undefined ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: k === undefined && nameItem(items[i]!) || counted!.label, value: say(counts[i]!, i) })) };
      },
    },
  };
}
/** The least a curve is smoothed, in steps. */
export function leastWidth({ spread }: Answer, step: number) {
  const { axis, starts } = spread!, many = stepsIn(axis), oneStep = Math.abs(valueAt(axis, many / 2 + 1) - valueAt(axis, many / 2));
  return Math.max(2, 0.7 * step / oneStep, starts.length - 1 < axis.parts.length ? Math.max(...starts.slice(1).map((s, i) => s - starts[i]!)) / 3 : 0);
}
/** Stands for everything on the scale, in place of one range. */
export const WHOLE = -1;

/** Every range with its counts, and one at each end for anything off the scale. */
function rangesOf({ items, spread }: Answer, format: Format): { text: string; counts: number[] }[] {
  const { axis, steps, starts, below, above, lowest, highest, isOpen } = spread!, many = stepsIn(axis);
  const some = (list: number[]) => list.some(n => n > 0);
  return [
    ...(some(below) ? [{ text: readRangeOf(outward(Math.min(...lowest), format, false), axis.edges[0]!, false, format.short), counts: below }] : []),
    ...rangesFrom(axis, starts, isOpen).map(({ from, to, isLast }, i) => ({ text: readRangeOf(from, to, isLast, format.short),
      // Hidden ranges are spread out evenly, which leaves a little rounding.
      counts: items.map((_, k) => Number(steps.subarray(k * many + starts[i]!, k * many + starts[i + 1]!).reduce((a, b) => a + b, 0).toPrecision(12))),
    })),
    ...(some(above) ? [{ text: `Over ${format.short(axis.edges.at(-1)!)}, up to ${format.short(outward(Math.max(...highest), format, true))}`, counts: above }] : []),
  ];
}
/** A number past an end of the scale, rounded away from it. Rounded the other way, 100.3 would be "over 100, up to 100". */
const outward = (n: number, { step }: Format, isAbove: boolean) => { const steps = Number((n / step).toPrecision(12)); return Number(((isAbove ? Math.ceil(steps) : Math.floor(steps)) * step).toPrecision(15)); };
export function readRangeOf(from: number | undefined, to: number | undefined, isLast: boolean, read: (n: number) => string) {
  if (from === undefined) return to === undefined ? "All" : `Under ${read(to)}`;
  // The end of the scale is in its last range.
  return to === undefined ? `${read(from)} or more` : `${read(from)} to ${isLast ? "" : "under "}${read(to)}`;
}
const readShare = (share: number) => Number.isNaN(share) ? "No data" : readGrowth(share);

type Point = { /** NaN when there's nothing to find the middle of. */ step: number; text: string; /** It's past an end of the scale. */ isOff?: boolean };
/** Every name's middle, all written the same way, and as short as they can be. With `isAll`, the rest of a box plot's numbers are written that way too. */
function readShares(answer: Answer, format: Format, isAll = false) {
  const find = (format: Format) => answer.items.map((_, k) => sharesOf(answer, k, format)), usual = find(format), { axis, isEven } = answer.spread!, known = usual.flatMap(s => isAll ? Object.values(s) : [s.middle]).filter(m => m.step >= 0);
  if (!known.length) return usual;
  const short = exactly(format, isEven ? axis.edges : [...known.map(m => roundStep(axis, m.step, format)), axis.edges[0]!, axis.edges.at(-1)!]);
  return short === format ? usual : find(short);
}
/** The middle, and the ends of the middle half and the middle 90%. They're found on the scale's steps, so they're rounded to what a step can tell apart. With small counts hidden, only the range they're in is known. */
function sharesOf({ status, spread }: Answer, k: number, format: Format, isSpoken = false): Record<"first" | "low" | "middle" | "high" | "last", Point> {
  const { axis, steps, below, above, starts, isOpen, isEven } = spread!, many = stepsIn(axis), mine = steps.subarray(k * many, (k + 1) * many), write = isSpoken ? format.spoken : format.short, before = below[k]!, after = above[k]!, all = before + mine.reduce((a, b) => a + b, 0) + after;
  const find = (share: number): Point => {
    const step = status[k] === STATUS.hidden ? NaN : stepOf(mine, share, below[k], above[k]);
    if (Number.isNaN(step)) return { step, text: status[k] === STATUS.hidden ? "Hidden" : "No data" };
    if (isEven) { const { from, to } = rangesFrom(axis, starts, isOpen)[starts.findLastIndex(s => s < step)]!; return { step, text: readBetween(from, to, write) }; }
    if (before && all * share <= before) return { step: 0, isOff: true, text: `below ${write(axis.edges[0]!)}` };
    if (after && all * share > all - after) return { step: many, isOff: true, text: `above ${write(axis.edges.at(-1)!)}` };
    return { step, text: readStep(axis, step, format, isSpoken) };
  };
  return { first: find(0.05), low: find(0.25), middle: find(0.5), high: find(0.75), last: find(0.95) };
}

/** The step a name's middle is at, or NaN. One off the scale is below zero. */
/** The middle as a number, for a file. */
export function middleOf(answer: Answer, k: number, format: Format) { const { step } = sharesOf(answer, k, format).middle; return step < 0 ? NaN : roundStep(answer.spread!.axis, step, format); }
export function middleStep(answer: Answer, k: number, format: Format) { const { step, isOff } = sharesOf(answer, k, format).middle; return isOff ? -1 : step; }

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
export function ticksFor(axis: Axis, format: Format, room: (text: string) => number, wide: number, part: Part = { from: 0, to: stepsIn(axis) }) {
  const { edges, isLog } = axis, places = endsIn(axis), many = part.to - part.from, size = (edges.at(-2) ?? 1) - (edges[1] ?? 0), unit = edges.length > 3 ? size / (edges.length - 3) : edges.at(-1)! - edges[0]!;
  const shared = isLog ? format : exactly(format, edges), all = edges.map((edge, i) => ({ edge, step: places[i]!, text: (isLog ? exactly(format, [edge]) : shared).short(edge) })).filter(({ step }) => step >= part.from && step <= part.to);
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
