// How two numbers go together: shaded where the crowd is, with a line through its middle and dots for the ones farthest from it.
import { STATUS, type Answer } from "../data/answer.ts";
import { levelsFor, middleLine } from "../data/field.ts";
import { type Format } from "../data/format.ts";
import { placeOf, stepsIn, valueAt } from "../data/shape.ts";
import { contours } from "./contour.ts";
import { keyList } from "./dial.ts";
import { readRangeOf, readStep, ticksFor } from "./distribution.ts";
import { html, measure, remOf, svg } from "./dom.ts";
import type { Cell } from "./export.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { spotFor } from "./tip.ts";
import { DOT, namesBeside, nearest, paint, REVEAL, sample, shade, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem. The words at the top and bottom say what each direction is. */
const SPACE = { top: 1.75, bottom: 2.875, end: 0.75, height: 19 };
/** Inside the whole crowd, the darker parts hold these shares of each name's total. The outline holds the one after. */
const BANDS = [0.75, 0.5, 0.25], OUTLINE = 0.5;
/** Each name's dots have a shape of their own, about as large as each other, around 0, 0. */
const MARKS = ["M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z", "M-2.75 -2.75H2.75V2.75H-2.75Z", "M0 -3.75L3.75 0L0 3.75L-3.75 0Z"];
/** How near a dot a pointer has to be, in pixels. */
const NEAR = 10;
/** The outline leaves out pieces smaller than this share of its largest. They're still shaded. */
const SPECK = 0.03;
/** A name's whole crowd, in place of one range or dot. */
const WHOLE = -1;

export function density({ title }: { title: string }): Chart {
  const picture = svg("svg", { "aria-hidden": "true" }), lines = html("ul", { class: "lines" }), beside = namesBeside(lines), key = keyList();
  const slider = html("input", { type: "range", class: "slide", min: 0, "aria-label": `Ranges and outliers: ${title}` });
  const element = html("div", {}, html("div", { class: "trend tall" }, picture, slider, lines), key.list);
  let plot: { shown: Shown; x(step: number): number; y(step: number): number; dots: { x: number; y: number }[]; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined, asked = "";

  return {
    element,
    fitsWidth: true,
    pointed: {
      slider,
      sample: k => svg("svg", { "aria-hidden": "true" }, paint(sample("path"), plot!.look[k]!)),
      find(target, place, isAll) {
        if (!plot) return;
        const name = target.closest(".line-name");
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const { shown: { answer }, x, y, dots, wide, top, bottom } = plot, { starts, middles, far } = answer.field!, ranges = starts.length - 1;
        const box = picture.getBoundingClientRect(), scale = box.width / wide || 1, at = place && { x: (place.x - box.left) / scale, y: (place.y - box.top) / scale };
        const away = (i: number) => Math.hypot(dots[i]!.x - at!.x, dots[i]!.y - at!.y), closest = at && dots.length ? nearest(dots.length, away) : -1;
        const d = !at ? Number(slider.value) : closest >= 0 && away(closest) <= NEAR ? ranges + closest : Math.max(0, Math.min(ranges - 1, starts.findLastIndex(s => x(s) <= at.x)));
        if (d >= ranges) { const { x, y } = dots[d - ranges]!; return { d, k: far[d - ranges]!.k, beside: !!at, x: box.left + x * scale, top: box.top + (y - DOT) * scale, bottom: box.top + (y + DOT) * scale }; }
        const spot = { d, x: box.left + x((starts[d]! + starts[d + 1]!) / 2) * scale, top: box.top + top * scale, bottom: box.top + bottom * scale };
        return isAll || !at ? spot : { ...spot, k: nearest(answer.items.length, k => Math.abs(y(middles[(k * ranges + d) * 3 + 1]!) - at.y)) };
      },
      mark(spot) {
        slot?.remove(); slot = undefined;
        if (!spot || !plot || spot.d === WHOLE) return;
        const { shown: { answer }, x, y, dots, look, top, bottom } = plot, { starts, middles } = answer.field!, ranges = starts.length - 1;
        if (spot.d >= ranges) { const { x, y } = dots[spot.d - ranges]!; slot = svg("circle", { class: "ring", "data-decoration": true, cx: x, cy: y, r: DOT + 2 }); picture.append(slot); return; }
        const from = x(starts[spot.d]!), to = x(starts[spot.d + 1]!);
        slot = svg("g", {}, svg("rect", { class: "ring", "data-decoration": true, x: from, width: to - from, y: top, height: bottom - top }), ...answer.items.flatMap((_, k) => {
          const middle = middles[(k * ranges + spot.d) * 3 + 1]!;
          if (Number.isNaN(middle) || spot.k !== undefined && spot.k !== k) return [];
          const dot = svg("circle", { class: "spot", "data-decoration": true, cx: (from + to) / 2, cy: y(middle), r: DOT });
          dot.style.fill = look[k]!.color;
          return [dot];
        }));
        picture.append(slot);
      },
    },
    draw(shown, moves) {
      const { answer, format, along, kept, ink, label } = shown, { items, values } = answer, field = answer.field!, across = stepsIn(field.x), up = stepsIn(field.y), size = across * up, isAlone = items.length === 1 && !nameItem(items[0]!);
      const look = items.map(item => { const { color, dash } = ink(item); return { color: `var(--${color})`, dash }; });
      lines.hidden = isAlone;
      if (!isAlone) beside(shown, look, k => shown.counted!.format.short(values[k]!));

      const rem = remOf(), TOP = SPACE.top * rem, HEIGHT = SPACE.height * rem, floor = HEIGHT - SPACE.bottom * rem, wide = Math.max(picture.clientWidth, 160), letters = 0.8125 * rem, width = measure(picture), room = (text: string) => width(text, letters);
      const ups = ticksFor(field.y, format, () => 1.5 * rem, floor - TOP), left = Math.max(...ups.map(t => room(t.text))) + 8, right = wide - SPACE.end * rem, overs = ticksFor(field.x, along!.format, text => room(text) + rem, right - left);
      const x = (step: number) => left + step / across * (right - left), y = (step: number) => floor - step / up * (floor - TOP);
      const dots = field.far.map(({ x: a, y: b }) => ({ x: x(placeOf(field.x, a)), y: y(placeOf(field.y, b)) }));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      slot = undefined;
      const ranges = field.starts.length - 1, isNew = field.starts.join() !== asked;
      slider.max = String(ranges + dots.length - 1);
      if (isNew) { asked = field.starts.join(); slider.value = String(Math.floor(ranges / 2)); }
      slider.style.marginInlineStart = `${left}px`; slider.style.width = `${right - left}px`; slider.style.height = `${floor}px`;
      const wasDrawn = !!plot;
      plot = { shown, x, y, dots, look, wide, top: TOP, bottom: floor };

      const shapes = items.flatMap((item, k) => {
        if (!(values[k]! > 0)) return [];
        const share = field.shares.subarray(k * size, (k + 1) * size), quiet = kept.size > 0 && !kept.has(nameItem(item));
        const trace = (level: number, isWhole = true) => largest(contours(share, across, up, level), isWhole ? 0 : SPECK).map(loop => `M${loop.map(([a, b]) => `${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("L")}Z`).join("");
        const bands = [field.edges[k]!, ...levelsFor(share, BANDS)].map(level => { const band = shade("band", trace(level)); band.style.fill = look[k]!.color; return band; });
        const outline = paint(svg("path", { class: "outline", d: trace(levelsFor(share, [OUTLINE])[0]!, false) }), look[k]!);
        let isDown = false;
        const middle = [...middleLine(share, across, up)].map((step, i) => { if (Number.isNaN(step)) { isDown = false; return ""; } const start = isDown ? "L" : "M"; isDown = true; return `${start}${x(i + 0.5).toFixed(1)} ${y(step).toFixed(1)}`; }).join("");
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
      const word = (text: string, spot: Record<string, string | number>) => svg("text", spot, text);
      picture.replaceChildren(
        ...ups.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(step), y2: y(step) })), ...overs.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), all,
        ...ups.map(({ step, text }) => word(text, { x: left - 8, y: y(step) + letters * 0.35, "text-anchor": "end" })), ...overs.map(({ step, text }) => word(text, { x: Math.max(left + room(text) / 2 - 8, Math.min(wide - room(text) / 2, x(step))), y: floor + 1.125 * rem, "text-anchor": "middle" })),
        word(label, { x: 0, y: letters, class: "axis" }), word(along!.label, { x: (left + right) / 2, y: HEIGHT - 0.375 * rem, "text-anchor": "middle", class: "axis" }));

      const icon = (...shapes: SVGElement[]) => svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, ...shapes), isDrawn = shapes.length > 0;
      const tint = isAlone ? look[0]!.color : "var(--others)", inked = (shape: SVGElement, property: "fill" | "stroke") => { shape.style[property] = tint; return shape; };
      key.draw(!isDrawn ? [] : [
        { words: isAlone ? "Middle" : "The middle of each", icon: icon(inked(svg("line", { class: "path", x1: -7, x2: 7, y1: 0, y2: 0 }), "stroke")) },
        { words: "Half are inside", icon: icon(inked(svg("circle", { class: "outline", cx: 0, cy: 0, r: 5.5 }), "stroke")) },
        ...(dots.length ? [{ words: "Farthest from the rest", icon: icon(...(isAlone ? [inked(svg("path", { class: "far", d: MARKS[0]! }), "fill")] : [inked(svg("path", { class: "far", d: MARKS[1]! }), "fill")])) }] : [])]);

      if (moves) moves.add(() => () => moveFrom(all, wasDrawn ? { opacity: 0 } : REVEAL, wasDrawn ? SHIFT : GROW));
    },
    summary({ answer, format, along }) {
      const { items } = answer, { starts, counts, middles, y } = answer.field!, ranges = starts.length - 1, all = rangesAcross(answer, along!.format.spoken);
      return items.flatMap((item, k) => {
        const mine = Array.from({ length: ranges }, (_, i) => i), total = mine.reduce((sum, i) => sum + counts[k * ranges + i]!, 0);
        // The ends often hold only a few, and they'd say something else.
        const usual = mine.filter(i => counts[k * ranges + i]! >= total * 0.05 && !Number.isNaN(middles[(k * ranges + i) * 3 + 1]!)), [from, to] = [usual[0], usual.at(-1)];
        if (from === undefined || !(total > 0)) return [];
        const read = (i: number) => readStep(y, middles[(k * ranges + i) * 3 + 1]!, format, true), who = nameItem(item) ? `${nameItem(item)}: the` : "The";
        return [from === to ? `${who} middle is ${read(from)}, with ${lower(along!.label)} at ${all[from]!}.` : `${who} middle goes from ${read(from)}, with ${lower(along!.label)} at ${all[from]!}, to ${read(to!)}, at ${all[to!]!}.`];
      }).join(" ");
    },
    caveat({ answer, counted }) {
      const { off, hasMissing } = answer.field!, sum = off.reduce((a, b) => a + b, 0);
      return [answer.status.includes(STATUS.hidden) && "Some names are hidden.", sum > 0 && `${counted!.format.spoken(sum)} ${sum === 1 ? "is" : "are"} off the scale.`, hasMissing && "Some are missing one of the numbers, so they're left out."].filter(Boolean).join(" ");
    },
    own: {
      about: ({ answer: { items, field } }) => `It's darker where there are more. The line follows the middle, and half are inside the thin outline.${field!.far.length ? ` Dots are the ones farthest from the rest, up to 40${items.length > 1 ? " for each name" : ""}.` : ""}${items.length > 1 ? " Every name is as dark as the others, however many it has." : ""}${field!.x.isLog || field!.y.isLog ? " Where the scale's numbers multiply, each step is several times the one before." : ""}`,
      made: ({ counted, label, along }) => `Each row is put in its place by its ${lower(along!.label)} and ${lower(label)}${counted!.isNamed ? `, and counts once for each of its ${lower(counted!.label)}` : ""}. The shading is smoothed. The table has the counts.`,
      many: ({ answer }) => answer.field!.starts.length - 1 + answer.field!.far.length,
      rows(shown, isFile, most) {
        const { answer, counted, along, format } = shown, { items, status } = answer, { counts, middles, far, y } = answer.field!, isAlone = items.length === 1 && !nameItem(items[0]!), ranges = answer.field!.starts.length - 1;
        const number = (n: number, f: Format): Cell => isFile ? Number(n.toPrecision(12)) : f.short(n), middle = (at: number): Cell => Number.isNaN(at) ? "" : isFile ? Number(valueAt(y, at).toPrecision(6)) : readStep(y, at, format), named = (k: number, what: string) => isAlone ? what : `${nameItem(items[k]!)}: ${lower(what)}`;
        const hidden = (k: number) => status[k] === STATUS.hidden;
        return [[along!.label, ...items.flatMap((_, k) => [named(k, counted!.label), named(k, "Middle"), named(k, "Middle half, from"), named(k, "Middle half, to")]), "Farthest from the rest"],
          ...rangesAcross(answer, along!.format.short).slice(0, most).map((range, i): Cell[] => [range, ...items.flatMap((_, k): Cell[] => { const at = k * ranges + i, [low, mid, high] = middles.subarray(at * 3, at * 3 + 3); return hidden(k) ? Array<Cell>(4).fill("Hidden") : [number(counts[at]!, counted!.format), middle(mid!), middle(low!), middle(high!)]; }), ""]),
          ...far.slice(0, most === undefined ? undefined : Math.max(0, most - ranges)).map((dot): Cell[] => [number(dot.x, along!.format), ...items.flatMap((_, k): Cell[] => k === dot.k ? [number(dot.count, counted!.format), number(dot.y, format), "", ""] : ["", "", "", ""]), "Yes"])];
      },
      read(shown, { d, k }) {
        const { answer, label, counted, along, format } = shown, { items, values, status } = answer, { starts, counts, middles, far, y } = answer.field!, ranges = starts.length - 1, name = k === undefined ? "" : nameItem(items[k]!);
        const total = (k: number) => status[k] === STATUS.hidden ? "Hidden" : counted!.format.short(values[k]!);
        if (d === WHOLE) return { title: name || label, lines: [{ name: counted!.label, value: total(k!), k: k! }], more: [] };
        if (d >= ranges) { const dot = far[d - ranges]!, who = nameItem(items[dot.k]!); return { title: who || label, about: "Far from the rest", lines: [{ name: label, value: format.short(dot.y), k: dot.k }], more: [[along!.label, along!.format.short(dot.x)], ...(counted!.isNamed ? [[counted!.label, counted!.format.short(dot.count)] as [string, string]] : [])] }; }
        const range = `${along!.label}: ${rangesAcross(answer, along!.format.short)[d]!}`, at = (k: number, part: number) => middles[(k * ranges + d) * 3 + part]!, read = (k: number, part: number) => status[k] === STATUS.hidden ? "Hidden" : Number.isNaN(at(k, part)) ? "None" : readStep(y, at(k, part), format);
        const one = k ?? (items.length === 1 ? 0 : undefined);
        return { title: name || range, ...(name && { about: range }), lines: (one === undefined ? items.map((_, i) => i) : [one]).map(i => ({ k: i, name: k === undefined && nameItem(items[i]!) || `Middle ${lower(label)}`, value: read(i, 1) })),
          more: one === undefined || Number.isNaN(at(one, 1)) || status[one] === STATUS.hidden ? [] : [["Middle half", `${read(one, 0)} to ${read(one, 2)}`], [counted!.label, counted!.format.short(counts[one * ranges + d]!)]] };
      },
    },
  };
}
/** The loops that are at least this share of the largest one. */
function largest(loops: [number, number][][], share: number) {
  const areas = loops.map(loop => Math.abs(loop.reduce((sum, [x, y], i) => { const [nextX, nextY] = loop[(i + 1) % loop.length]!; return sum + x * nextY - nextX * y; }, 0))), most = Math.max(...areas);
  return loops.filter((_, i) => areas[i]! >= most * share);
}
/** Each range of the number that goes across, in words. */
function rangesAcross({ field }: Answer, read: (n: number) => string) {
  const { x, starts, isOpen } = field!, edges = starts.map(s => Number(valueAt(x, s).toPrecision(12))), last = starts.length - 2;
  return starts.slice(0, -1).map((_, i) => readRangeOf(!i && isOpen[0] ? undefined : edges[i]!, i === last && isOpen[1] ? undefined : edges[i + 1]!, i === last, read));
}
