// How two numbers go together: shaded where the crowd is, with a line through its middle and dots for the ones farthest from it.
import { MOST_FAR, STATUS, type Answer, type Field } from "../data/answer.ts";
import { levelsFor, middleLine } from "../data/field.ts";
import { type Format } from "../data/format.ts";
import { placeOf, rangesFrom, stepsIn, valueAt } from "../data/shape.ts";
import { contours } from "./contour.ts";
import { keyList } from "./dial.ts";
import { readBetween, readRangeOf, readStep, roundStep, ticksFor } from "./distribution.ts";
import { html, linesOf, measure, remOf, svg } from "./dom.ts";
import type { Cell } from "./export.ts";
import { GROW, moveFrom, REVEAL, SHIFT } from "./motion.ts";
import { spotFor } from "./tip.ts";
import { across as lineAlong, DOT, dotsAt, looksOf, nearest, paint, plotFor, sampleOf, shade, within, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem. The words at the top and bottom say what each direction is. */
const SPACE = { top: 1.75, bottom: 2.875, end: 0.75, height: 19, line: 1.0625 };
/** Inside the whole crowd, the darker parts hold these shares of each name's total. The outline is around the half. */
const BANDS = [0.75, 0.5, 0.25], HALF = BANDS.indexOf(0.5) + 1;
/** Each name's dots have a shape of their own, about as large as each other, around 0, 0. */
const MARKS = ["M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z", "M-2.75 -2.75H2.75V2.75H-2.75Z", "M0 -3.75L3.75 0L0 3.75L-3.75 0Z"];
/** How near a dot a pointer has to be, in pixels. */
const NEAR = 10;
/** The outline leaves out pieces smaller than this share of its largest. They're still shaded. */
const SPECK = 0.03;
/** A name's whole crowd, in place of one range or dot. */
const WHOLE = -1;

export function density({ title }: { title: string }): Chart {
  const { element, picture, lines, slider, cover, beside } = plotFor(`Ranges and outliers: ${title}`), key = keyList();
  element.classList.add("tall");
  /** Each crowd's edges and middle, in steps. A new width doesn't change them, so they're found once for each answer. */
  let found: { field: Field; crowds: { rings: [number, number][][][]; middle: number[] }[] } | undefined;
  let plot: { shown: Shown; x(step: number): number; y(step: number): number; dots: { x: number; y: number }[]; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined;

  return {
    element: html("div", {}, element, key.list),
    fitsWidth: true,
    pointed: {
      slider,
      sample: k => sampleOf(plot!.look[k]!),
      find(target, place, isAll) {
        if (!plot) return;
        const name = target.closest(".line-name");
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const { shown: { answer }, x, y, dots, wide, top, bottom } = plot, { starts, middles, far } = answer.field!, ranges = starts.length - 1;
        const { at, spotAt } = within(picture, wide, place);
        const away = (i: number) => Math.hypot(dots[i]!.x - at!.x, dots[i]!.y - at!.y), closest = at && dots.length ? nearest(dots.length, away) : -1;
        const d = !at ? Number(slider.value) : closest >= 0 && away(closest) <= NEAR ? ranges + closest : Math.max(0, Math.min(ranges - 1, starts.findLastIndex(s => x(s) <= at.x)));
        if (d >= ranges) { const { x, y } = dots[d - ranges]!; return { ...spotAt(d, x, y - DOT, y + DOT), k: far[d - ranges]!.k, beside: !!at }; }
        const spot = spotAt(d, x((starts[d]! + starts[d + 1]!) / 2), top, bottom);
        return isAll || !at ? spot : { ...spot, k: nearest(answer.items.length, k => Math.abs(y(middles[(k * ranges + d) * 3 + 1]!) - at.y)) };
      },
      mark(spot) {
        slot?.remove(); slot = undefined;
        if (!spot || !plot || spot.d === WHOLE) return;
        const { shown: { answer }, x, y, dots, look, top, bottom } = plot, { starts, middles } = answer.field!, ranges = starts.length - 1;
        if (spot.d >= ranges) { const { x, y } = dots[spot.d - ranges]!; slot = svg("circle", { class: "ring", "data-decoration": true, cx: x, cy: y, r: DOT + 2 }); picture.append(slot); return; }
        const from = x(starts[spot.d]!), to = x(starts[spot.d + 1]!);
        slot = svg("g", {}, svg("rect", { class: "ring", "data-decoration": true, x: from, width: to - from, y: top, height: bottom - top }), ...dotsAt(look, spot.k, (from + to) / 2, k => answer.field!.isEven ? NaN : y(middles[(k * ranges + spot.d) * 3 + 1]!)));
        picture.append(slot);
      },
    },
    draw(shown, moves) {
      const { answer, format, along, kept, label } = shown, { items, values, status } = answer, field = answer.field!, across = stepsIn(field.x), up = stepsIn(field.y), size = across * up, isAlone = items.length === 1 && !nameItem(items[0]!);
      const look = looksOf(shown);
      lines.hidden = isAlone;
      if (!isAlone) beside(shown, look, k => status[k] === STATUS.hidden ? "Hidden" : shown.counted!.format.short(values[k]!));

      const rem = remOf(), wide = Math.max(picture.clientWidth, 160), letters = 0.8125 * rem, width = measure(picture), room = (text: string) => width(text, letters);
      // A long name for a direction takes more lines, and the picture gets taller to make room.
      const [upName, overName] = [label, along!.label].map(name => linesOf(name, wide, text => width(text, letters, 600))) as [string[], string[]], LINE = SPACE.line * rem, more = [upName, overName].map(l => (l.length - 1) * LINE) as [number, number];
      const TOP = SPACE.top * rem + more[0], HEIGHT = SPACE.height * rem + more[0] + more[1], floor = HEIGHT - SPACE.bottom * rem - more[1];
      picture.style.height = `${HEIGHT}px`;
      const ups = ticksFor(field.y, format, () => 1.5 * rem, floor - TOP), left = Math.max(...ups.map(t => room(t.text))) + 8, right = wide - SPACE.end * rem, overs = ticksFor(field.x, along!.format, text => room(text) + rem, right - left);
      const x = (step: number) => left + step / across * (right - left), y = (step: number) => floor - step / up * (floor - TOP);
      const dots = field.far.map(({ x: a, y: b }) => ({ x: x(placeOf(field.x, a)), y: y(placeOf(field.y, b)) }));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const ranges = field.starts.length - 1, isNew = plot?.shown.answer.field!.starts.join() !== field.starts.join();
      slider.max = String(ranges + dots.length - 1);
      if (isNew) slider.value = String(Math.floor(ranges / 2));
      cover(left, right, floor);
      const wasDrawn = !!plot;
      plot = { shown, x, y, dots, look, wide, top: TOP, bottom: floor };

      if (found?.field !== field) found = { field, crowds: items.map((_, k) => {
        if (!(values[k]! > 0)) return { rings: [], middle: [] };
        const share = field.shares.subarray(k * size, (k + 1) * size);
        // With small counts hidden, a line would say exactly where the middle is.
        return { rings: [field.edges[k]!, ...levelsFor(share, BANDS)].map(level => contours(share, across, up, level)), middle: field.isEven ? [] : [...middleLine(share, across, up)] };
      }) };
      const { crowds } = found, shapes = items.flatMap((item, k) => {
        const { rings, middle: steps } = crowds[k]!, quiet = kept.size > 0 && !kept.has(nameItem(item));
        if (!rings.length) return [];
        const trace = (loops: [number, number][][]) => loops.map(loop => `M${loop.map(([a, b]) => `${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("L")}Z`).join("");
        const bands = rings.map(loops => { const band = shade("band", trace(loops)); band.style.fill = look[k]!.color; return band; });
        const outline = paint(svg("path", { class: "outline", d: trace(largest(rings[HALF]!, SPECK)) }), look[k]!);
        const middle = lineAlong(steps.map((step, i) => [x(i + 0.5), 0, step]), y);
        const line = paint(svg("path", { class: "path", d: middle }), look[k]!), mine = field.far.flatMap((far, i) => {
          if (far.k !== k) return [];
          const dot = svg("path", { class: "far", d: MARKS[k % MARKS.length]!, transform: `translate(${dots[i]!.x.toFixed(1)} ${dots[i]!.y.toFixed(1)})` });
          dot.style.fill = look[k]!.color;
          return [dot];
        });
        if (quiet) line.style.strokeWidth = "1.25";
        return [{ under: bands, over: [outline, ...(middle ? [svg("path", { class: "halo", "data-decoration": true, d: middle }), line] : []), ...mine] }];
      });
      // Every crowd is under every line, so none is hidden.
      const all = svg("g", { "data-grow": "across" }, ...shapes.flatMap(s => s.under), ...shapes.flatMap(s => s.over));
      picture.replaceChildren(
        ...ups.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(step), y2: y(step) })), ...overs.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), all,
        ...ups.map(({ step, text }) => svg("text", { x: left - 8, y: y(step) + letters * 0.35, "text-anchor": "end" }, text)), ...overs.map(({ step, text }) => svg("text", { x: Math.max(left + room(text) / 2 - 8, Math.min(wide - room(text) / 2, x(step))), y: floor + 1.125 * rem, "text-anchor": "middle" }, text)),
        ...upName.map((text, i) => svg("text", { x: 0, y: letters + i * LINE, class: "axis" }, text)),
        ...overName.map((text, i) => { const half = width(text, letters, 600) / 2; return svg("text", { x: Math.max(half, Math.min(wide - half, (left + right) / 2)), y: HEIGHT - 0.375 * rem - more[1] + i * LINE, "text-anchor": "middle", class: "axis" }, text); }));

      const icon = (...shapes: SVGElement[]) => svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, ...shapes), isDrawn = shapes.length > 0;
      const tint = isAlone ? look[0]!.color : "var(--others)", inked = (shape: SVGElement, property: "fill" | "stroke") => { shape.style[property] = tint; return shape; };
      key.draw(!isDrawn ? [] : [
        ...(field.isEven ? [] : [{ words: isAlone ? "Middle" : "The middle of each", icon: icon(inked(svg("line", { class: "path", x1: -7, x2: 7, y1: 0, y2: 0 }), "stroke")) }]),
        { words: "Half are inside", icon: icon(inked(svg("circle", { class: "outline", cx: 0, cy: 0, r: 5.5 }), "stroke")) },
        ...(dots.length ? [{ words: "Farthest from the rest", icon: icon(inked(svg("path", { class: "far", d: MARKS[isAlone ? 0 : 1]! }), "fill")) }] : [])]);

      if (moves) moves.add(() => () => moveFrom(all, wasDrawn ? { opacity: 0 } : REVEAL, wasDrawn ? SHIFT : GROW));
    },
    summary({ answer, format, along }) {
      const { items } = answer, { starts, counts, middles } = answer.field!, ranges = starts.length - 1, all = rangesAcross(answer, along!.format.spoken);
      return items.flatMap((item, k) => {
        const mine = Array.from({ length: ranges }, (_, i) => i), total = mine.reduce((sum, i) => sum + counts[k * ranges + i]!, 0);
        // The ends often hold only a few, and they'd say something else.
        const usual = mine.filter(i => counts[k * ranges + i]! >= total * 0.05 && !Number.isNaN(middles[(k * ranges + i) * 3 + 1]!)), [from, to] = [usual[0], usual.at(-1)];
        if (from === undefined || !(total > 0)) return [];
        const read = (i: number) => sayMiddle(answer.field!, k * ranges + i, format, true), who = nameItem(item) ? `${nameItem(item)}: the` : "The";
        return [from === to ? `${who} middle is ${read(from)}, with ${lower(along!.label)} at ${all[from]!}.` : answer.field!.isEven ? `${who} middle is ${read(from)}, with ${lower(along!.label)} at ${all[from]!}, and ${read(to!)}, at ${all[to!]!}.` : `${who} middle goes from ${read(from)}, with ${lower(along!.label)} at ${all[from]!}, to ${read(to!)}, at ${all[to!]!}.`];
      }).join(" ");
    },
    caveat({ answer, counted }) {
      const { off, hasMissing } = answer.field!, sum = off.reduce((a, b) => a + b, 0);
      return [answer.status.includes(STATUS.hidden) && "Some names are hidden.", sum > 0 && `${counted!.format.spoken(sum)} ${sum === 1 ? "is" : "are"} off the scale.`, hasMissing && "Some are missing one of the numbers, so they're left out."].filter(Boolean).join(" ");
    },
    own: {
      about: ({ answer: { items, field } }) => `It's darker where there are more. ${field!.isEven ? "Half" : "The line follows the middle, and half"} are inside the thin outline.${field!.far.length ? ` Dots are the ones farthest from the rest, up to ${MOST_FAR}${items.length > 1 ? " for each name" : ""}.` : ""}${items.length > 1 ? " Every name is as dark as the others, however many it has." : ""}${field!.x.isLog || field!.y.isLog ? " Where the scale's numbers multiply, each step is several times the one before." : ""}`,
      made: ({ counted, label, along }) => `Each row is put in its place by its ${lower(along!.label)} and ${lower(label)}${counted!.isNamed ? `, and counts once for each of its ${lower(counted!.label)}` : ""}. The shading is smoothed. The table has the counts.`,
      many: ({ answer }) => answer.field!.starts.length - 1 + answer.field!.far.length,
      rows(shown, isFile, most) {
        const { answer, counted, along, format } = shown, { items, status } = answer, { counts, far, isEven } = answer.field!, isAlone = items.length === 1 && !nameItem(items[0]!), ranges = answer.field!.starts.length - 1;
        const number = (n: number, f: Format): Cell => isFile ? Number(n.toPrecision(12)) : f.short(n), named = (k: number, what: string) => isAlone ? what : `${nameItem(items[k]!)}: ${lower(what)}`;
        const hidden = (k: number) => status[k] === STATUS.hidden, parts = ([["Middle", 1], ["Middle half, from", 0], ["Middle half, to", 2]] as const).slice(0, isEven ? 1 : 3);
        const middle = (at: number, part: number): Cell => { const { y, middles } = answer.field!, step = middles[at * 3 + part]!; return Number.isNaN(step) ? "" : isFile && !isEven ? roundStep(y, step, format) : sayMiddle(answer.field!, at, format, false, part); };
        return [[along!.label, ...items.flatMap((_, k) => [named(k, counted!.label), ...parts.map(([name]) => named(k, name))]), "Farthest from the rest"],
          ...rangesAcross(answer, along!.format.short).slice(0, most).map((range, i): Cell[] => [range, ...items.flatMap((_, k): Cell[] => { const at = k * ranges + i; return hidden(k) ? Array<Cell>(1 + parts.length).fill("Hidden") : [number(counts[at]!, counted!.format), ...parts.map(([, part]) => middle(at, part))]; }), ""]),
          ...far.slice(0, most === undefined ? undefined : Math.max(0, most - ranges)).map((dot): Cell[] => [number(dot.x, along!.format), ...items.flatMap((_, k): Cell[] => k === dot.k ? [number(dot.count, counted!.format), number(dot.y, format), ...Array<Cell>(parts.length - 1).fill("")] : Array<Cell>(1 + parts.length).fill("")), "Yes"])];
      },
      read(shown, { d, k }) {
        const { answer, label, counted, along, format } = shown, { items, values, status } = answer, { starts, counts, middles, far, isEven } = answer.field!, ranges = starts.length - 1, name = k === undefined ? "" : nameItem(items[k]!);
        const total = (k: number) => status[k] === STATUS.hidden ? "Hidden" : counted!.format.short(values[k]!);
        if (d === WHOLE) return { title: name || label, lines: [{ name: counted!.label, value: total(k!), k: k! }], more: [] };
        if (d >= ranges) { const dot = far[d - ranges]!, who = nameItem(items[dot.k]!); return { title: who || label, about: "Far from the rest", lines: [{ name: label, value: format.short(dot.y), k: dot.k }], more: [[along!.label, along!.format.short(dot.x)], ...(counted!.isNamed || dot.count > 1 ? [[counted!.label, counted!.format.short(dot.count)] as [string, string]] : [])] }; }
        const range = `${along!.label}: ${rangesAcross(answer, along!.format.short)[d]!}`, isNone = (k: number) => Number.isNaN(middles[(k * ranges + d) * 3]!), read = (k: number, part?: number) => status[k] === STATUS.hidden ? "Hidden" : isNone(k) ? "None" : sayMiddle(answer.field!, k * ranges + d, format, false, part);
        const one = k ?? (items.length === 1 ? 0 : undefined);
        return { title: name || range, ...(name && { about: range }), lines: (one === undefined ? items.map((_, i) => i) : [one]).map(i => ({ k: i, name: k === undefined && nameItem(items[i]!) || `Middle ${lower(label)}`, value: read(i) })),
          more: one === undefined || isNone(one) || status[one] === STATUS.hidden ? [] : [...(isEven ? [] : [["Middle half", `${read(one, 0)} to ${read(one, 2)}`] as [string, string]]), [counted!.label, counted!.format.short(counts[one * ranges + d]!)]] };
      },
    },
  };
}
/** The middle of one range for one name, or one end of its middle half. With small counts hidden, only the range it's in is known. */
function sayMiddle({ y, middles, isEven }: Field, at: number, format: Format, isSpoken: boolean, part = 1) {
  if (!isEven) return readStep(y, middles[at * 3 + part]!, format, isSpoken);
  const [from, to] = [middles[at * 3]!, middles[at * 3 + 2]!];
  return readBetween(from <= 0 && y.isCut[0] ? undefined : valueAt(y, from), to >= stepsIn(y) && y.isCut[1] ? undefined : valueAt(y, to), format[isSpoken ? "spoken" : "short"]);
}
/** The loops that are at least this share of the largest one. */
function largest(loops: [number, number][][], share: number) {
  const areas = loops.map(loop => Math.abs(loop.reduce((sum, [x, y], i) => { const [nextX, nextY] = loop[(i + 1) % loop.length]!; return sum + x * nextY - nextX * y; }, 0))), most = Math.max(...areas);
  return loops.filter((_, i) => areas[i]! >= most * share);
}
/** Each range of the number that goes across, in words. */
function rangesAcross({ field }: Answer, read: (n: number) => string) {
  return rangesFrom(field!.x, field!.starts, field!.isOpen).map(({ from, to, isLast }) => readRangeOf(from, to, isLast, read));
}
