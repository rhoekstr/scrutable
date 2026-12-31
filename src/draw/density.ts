// How two numbers go together: shaded where the crowd is, with a line through its middle and dots for the ones farthest from it.
import { isOthers, MOST_FAR, STATUS, type Answer, type Field } from "../data/answer.ts";
import type { Format } from "../data/format.ts";
import { endsIn, placeOf, rangesFrom, stepsIn, valueAt, type Part, type Scale } from "../data/shape.ts";
import { crowdRows, crowdsOf, pairsOf, readInside, sayCrowds } from "./crowd.ts";
import { keyList } from "./dial.ts";
import { readBetween, readRangeOf, readStep, roundStep, ticksFor, zoomer } from "./steps.ts";
import { html, linesOf, measure, newId, remOf, svg, widthOf } from "./dom.ts";
import type { Cell } from "./export.ts";
import { GROW, moveFrom, REVEAL, SHIFT } from "./motion.ts";
import { middleOf } from "./place.ts";
import { pattern, type Texture } from "./texture.ts";
import { spotFor } from "./tip.ts";
import { across as lineAlong, DOT, dotsAt, isOnly, kindOf, lineOf, looksOf, nearest, plotFor, shade, within, type LineLook } from "./trend.ts";
import type { Chart, Shown } from "./view.ts";
import { lower, nameItem } from "./words.ts";

/** Sizes in rem. The words at the top and bottom say what each direction is. */
const SPACE = { top: 1.75, bottom: 2.875, end: 0.75, height: 19, line: 1.0625 };
/** Each name's dots have a shape of their own, about as large as each other, around 0, 0. */
const MARKS = ["M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z", "M-2.75 -2.75H2.75V2.75H-2.75Z", "M0 -3.75L3.75 0L0 3.75L-3.75 0Z"];
/** How near a dot a pointer has to be, in pixels. */
const NEAR = 10;
/** How a name looks beside the chart: its shading, as dark as the middle of a crowd. */
const swatch = (paint: Paint) => svg("svg", { "aria-hidden": "true" }, ...shaded(paint, "M1 1H27V12H1Z", "sample"));
/** A name's whole crowd, in place of one range or dot. */
const WHOLE = -1;

/** A color, and the address of a pattern drawn in it. */
type Paint = { color: string; pattern: string; texture: Texture };
/** Shading, with its pattern in the same color. Where bands are on top of each other, both get darker. */
function shaded({ color, pattern, texture }: Paint, d: string, kind: string) {
  const fill = shade(kind, d), lines = shade(`${kind} hatch`, d);
  fill.style.fill = color; lines.setAttribute("fill", `url(#${pattern})`); lines.setAttribute("data-texture", texture);
  lines.style.setProperty("--texture", color);
  return [fill, lines];
}

export function density({ title, outline, middle, scale, alongScale, zero }: { title: string; outline?: boolean; middle?: boolean; scale?: Scale; alongScale?: Scale; zero?: boolean }): Chart {
  const { element, picture, lines, slider, cover, beside } = plotFor(`Ranges and outliers: ${title}`), key = keyList();
  const id = newId(), paintsOf = (shown: Shown) => looksOf(shown).map(({ color }, k): Paint => ({ color, texture: shown.ink(shown.answer.items[k]!).texture, pattern: `${id}-${k}` })), zoomX = zoomer(alongScale, zero), zoomY = zoomer(scale, zero);
  let plot: { shown: Shown; x(step: number): number; y(step: number): number; dots: { x: number; y: number }[]; /** The ranges on the chart, and then the dots. */ stops: number[]; look: LineLook[]; paints: Paint[]; wide: number; top: number; bottom: number } | undefined, slot: SVGElement | undefined;
  /** Outlines and middle lines on top of each other are hard to read, so unless an app says otherwise, they only show when there's one name. */
  const shows = (setting: boolean | undefined, items: Answer["items"]) => setting ?? items.length === 1;

  /** Which of them show now, and which only show once there's one name. Hidden names have neither. */
  const sayLines = (answer: Answer) => {
    const { items, field } = answer, drawn = crowdsOf(answer).filter(crowd => crowd?.bands[0]!.length).length;
    if (!drawn) return "";
    const parts = [{ words: "an outline around about half of them", setting: element.closest("[data-high]") ? true : outline }, ...(field!.isEven ? [] : [{ words: "a line through the middle", setting: middle }])];
    const list = (start: string, all: typeof parts) => all.length ? ` ${start} ${all.map(p => p.words).join(" and ")}.` : "";
    return list(items.length === 1 ? "It has" : drawn === items.length ? "Each name has" : "Each name that isn't hidden has", parts.filter(p => shows(p.setting, items))) + list("Choose a name to see", parts.filter(p => p.setting === undefined && !shows(p.setting, items)));
  };

  return {
    element, key: key.list,
    fitsWidth: true,
    pointed: {
      slider,
      stopAt: i => plot!.stops[i]!,
      sample: k => swatch(plot!.paints[k]!),
      find(target, place, isAll) {
        if (!plot) return;
        const name = target.closest(".line-name");
        if (place && !plot.shown.answer.items.length) return; // A filter left nothing to point at.
        if (name) return spotFor(name, place, WHOLE);
        if (place && !picture.contains(target)) return;
        const { shown: { answer }, x, y, dots, stops, wide, top, bottom } = plot, { starts, middles, far } = answer.field!, ranges = starts.length - 1;
        const { at, spotAt } = within(picture, wide, place);
        const away = (i: number) => Math.hypot(dots[i]!.x - at!.x, dots[i]!.y - at!.y), closest = at && dots.length ? nearest(dots.length, away) : -1;
        const d = !at ? stops[Number(slider.value)]! : closest >= 0 && away(closest) <= NEAR ? ranges + closest : stops.findLast(d => d < ranges && x(starts[d]!) <= at.x) ?? stops[0]!;
        if (d >= ranges) { const { x, y } = dots[d - ranges]!; return { ...spotAt(d, x - DOT - 2, x + DOT + 2, y - DOT - 2, y + DOT + 2), k: far[d - ranges]!.k }; }
        const spot = spotAt(d, x(starts[d]!), x(starts[d + 1]!), top, bottom, "column");
        const k = isAll || !at ? undefined : nearest(answer.items.length, k => Math.abs(y(middles[(k * ranges + d) * 3 + 1]!) - at.y)), one = k ?? (answer.items.length === 1 ? 0 : undefined);
        const around = one === undefined ? undefined : crowdsOf(answer)[one]?.outline, centerOf = ([from, to]: [number, number]) => (from + to) / 2;
        // The box goes to the side away from the crowd, so it doesn't cover the outline or the line.
        return { ...spot, ...(k !== undefined && { k }), ...(around && { clear: middleOf(spotAt(d, x(centerOf(around.x)), x(centerOf(around.x)), y(centerOf(around.y)), y(centerOf(around.y))).shape) }) };
      },
      mark(spot) {
        slot?.remove(); slot = undefined;
        if (!plot || !spot || spot.d === WHOLE) return;
        const { shown: { answer }, x, y, dots, look, top, bottom } = plot, { starts, middles } = answer.field!, ranges = starts.length - 1;
        if (spot.d >= ranges) { const { x, y } = dots[spot.d - ranges]!; slot = svg("circle", { class: "ring", "data-decoration": true, cx: x, cy: y, r: DOT + 2 }); picture.append(slot); return; }
        const from = x(starts[spot.d]!), to = x(starts[spot.d + 1]!);
        slot = svg("g", {}, svg("rect", { class: "ring", "data-decoration": true, x: from, width: to - from, y: top, height: bottom - top }), ...dotsAt(look, spot.k, (from + to) / 2, k => answer.field!.isEven ? NaN : y(middles[(k * ranges + spot.d) * 3 + 1]!)));
        picture.append(slot);
      },
    },
    names(shown) {
      const { answer: { values, status }, counted } = shown;
      lines.hidden = isOnly(shown.answer);
      if (!lines.hidden) { const paints = paintsOf(shown); beside(shown, looksOf(shown), k => status[k] === STATUS.hidden ? "Hidden" : counted!.format.short(values[k]!), k => swatch(paints[k]!)); }
      return picture;
    },
    draw(shown, moves) {
      const { answer, format, along, label } = shown, { items } = answer, field = answer.field!, isOne = items.length === 1, isAlone = isOnly(answer);
      const look = looksOf(shown), paints = paintsOf(shown);
      const rem = remOf(), wide = Math.max(widthOf(picture), 160), letters = 0.8125 * rem, width = measure(picture), room = (text: string) => width(text, letters);
      // A long name for a direction takes more lines, and the picture gets taller to make room.
      const [upName, overName] = [label, along!.label].map(name => linesOf(name, wide, text => width(text, letters, 600))) as [string[], string[]], LINE = SPACE.line * rem, more = [upName, overName].map(l => (l.length - 1) * LINE) as [number, number];
      const TOP = SPACE.top * rem + more[0], HEIGHT = SPACE.height * shown.tall * rem + more[0] + more[1], floor = HEIGHT - SPACE.bottom * rem - more[1];
      picture.style.height = `${HEIGHT}px`;
      const crowds = crowdsOf(answer), hasOutlines = shows(outline, items), hasMiddles = shows(middle, items);
      // It zooms in to the shading, the dots, and every range that the table lists. With small counts hidden, there are no dots to say where the last ones are.
      const ranges = field.starts.length - 1, used = [...field.counts].flatMap((n, at) => n > 0 ? [field.starts[at % ranges]!, field.starts[at % ranges + 1]!] : []);
      const [across, up] = ([[field.x, "x", zoomX, field.starts], [field.y, "y", zoomY, endsIn(field.y)]] as const).map(([axis, way, zoom, starts], i) => {
        const all = [...crowds.flatMap(c => c ? c.bands[0]!.flatMap(loop => loop.map(point => point[i]!)) : []), ...field.far.map(dot => placeOf(axis, dot[way])), ...(i ? [] : used)];
        return zoom(shown, axis, starts, all.reduce((a, b) => Math.min(a, b), Infinity), all.reduce((a, b) => Math.max(a, b), -Infinity));
      }) as [Part, Part];
      const ups = ticksFor(field.y, format, () => 1.5 * rem, floor - TOP, up), left = Math.max(...ups.map(t => room(t.text))) + 8, right = wide - SPACE.end * rem, overs = ticksFor(field.x, along!.format, text => room(text) + rem, right - left, across);
      const x = (step: number) => left + (step - across.from) / (across.to - across.from) * (right - left), y = (step: number) => floor - (step - up.from) / (up.to - up.from) * (floor - TOP);
      const dots = field.far.map(({ x: a, y: b }) => ({ x: x(placeOf(field.x, a)), y: y(placeOf(field.y, b)) }));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const isIn = (s: number) => s >= across.from && s < across.to, stops = [...field.starts.slice(0, -1).flatMap((s, d) => isIn(s) ? [d] : []), ...dots.map((_, i) => ranges + i)];
      const old = plot && plot.shown.answer.field!.starts.join() === field.starts.join() ? stops.indexOf(plot.stops[Number(slider.value)]!) : -1;
      slider.max = String(stops.length - 1);
      slider.value = String(old >= 0 ? old : Math.floor((stops.length - dots.length) / 2));
      cover(left, right, floor);
      const wasDrawn = !!plot;
      plot = { shown, x, y, dots, stops, look, paints, wide, top: TOP, bottom: floor };

      const shapes = items.flatMap((_, k) => {
        const crowd = crowds[k];
        if (!crowd?.bands[0]!.length) return [];
        const trace = (loops: [number, number][][]) => loops.map(loop => `M${loop.map(([a, b]) => `${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("L")}Z`).join("");
        const bands = crowd.bands.flatMap(loops => shaded(paints[k]!, trace(loops), "band"));
        // It's always there, because high contrast shows it whatever an app says. Shading has no edge.
        const edge = svg("g", { class: hasOutlines ? "around on" : "around" }, ...lineOf(look[k]!, trace(crowd.outline.loops), "outline"));
        const path = hasMiddles ? lineAlong(crowd.middle.map((step, i) => [x(i + 0.5), 0, step]), y) : "", line = path ? [svg("path", { class: "halo", "data-decoration": true, d: path }), ...lineOf(look[k]!, path, kindOf(isAlone))] : [], mine = field.far.flatMap((far, i) => {
          if (far.k !== k) return [];
          const dot = svg("path", { class: "far", d: MARKS[k % MARKS.length]!, transform: `translate(${dots[i]!.x.toFixed(1)} ${dots[i]!.y.toFixed(1)})` });
          dot.style.fill = look[k]!.color;
          return [dot];
        });
        return [{ under: bands, over: mine, edge, line }];
      });
      // Every crowd is under every dot, so none is hidden.
      const all = svg("g", { "data-grow": "across" }, ...shapes.flatMap(s => s.under), ...shapes.flatMap(s => s.over), ...shapes.map(s => s.edge), ...shapes.flatMap(s => s.line));
      picture.replaceChildren(
        svg("defs", {}, ...paints.map(({ color, pattern: name, texture }) => { const made = pattern(texture, name); (made.firstElementChild as SVGElement).style.stroke = color; return made; })),
        ...ups.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(step), y2: y(step) })), ...overs.map(({ step }) => svg("line", { class: "grid", "data-decoration": true, x1: x(step), x2: x(step), y1: TOP, y2: floor })), all,
        ...ups.map(({ step, text }) => svg("text", { x: left - 8, y: y(step) + letters * 0.35, "text-anchor": "end" }, text)), ...overs.map(({ step, text }) => svg("text", { x: Math.max(left + room(text) / 2 - 8, Math.min(wide - room(text) / 2, x(step))), y: floor + 1.125 * rem, "text-anchor": "middle" }, text)),
        ...upName.map((text, i) => svg("text", { x: 0, y: letters + i * LINE, class: "axis" }, text)),
        ...overName.map((text, i) => { const half = width(text, letters, 600) / 2; return svg("text", { x: Math.max(half, Math.min(wide - half, (left + right) / 2)), y: HEIGHT - 0.375 * rem - more[1] + i * LINE, "text-anchor": "middle", class: "axis" }, text); }));

      const icon = (...shapes: SVGElement[]) => svg("svg", { "aria-hidden": "true", viewBox: "-7 -7 14 14" }, ...shapes), isDrawn = shapes.length > 0;
      const tint = isOne ? look[0]!.color : "var(--others)", inked = (shape: SVGElement, property: "fill" | "stroke") => { shape.style[property] = tint; return shape; };
      key.draw(!isDrawn ? [] : [
        { words: "Stronger shade: more", icon: icon(...[6.5, 4.5, 2.5].map(r => inked(svg("circle", { class: "band", "data-decoration": true, cx: 0, cy: 0, r }), "fill"))) },
        html("li", { class: hasOutlines ? "around on" : "around" }, icon(inked(svg("circle", { class: "outline", "data-decoration": true, cx: 0, cy: 0, r: 5 }), "stroke")), isOne ? `Outline: ${field.isEven ? "about " : ""}${readInside(crowds[0]!)}` : "Outlines: most crowded part"),
        ...(shapes.some(s => s.line.length) ? [{ words: isOne ? "Line: the middle" : "Lines: the middle", icon: icon(inked(svg("path", { class: "outline", "data-decoration": true, d: "M-7 0H7" }), "stroke")) }] : []),
        ...(dots.length ? [{ words: "Outliers", icon: icon(inked(svg("path", { class: "far", d: MARKS[isOne ? 0 : 1]! }), "fill")) }] : [])]);

      if (moves) moves.add(() => () => moveFrom(all, wasDrawn ? { opacity: 0 } : REVEAL, wasDrawn ? SHIFT : GROW));
    },
    summary: sayCrowds,
    caveat({ answer, counted }) {
      const { off, hasMissing } = answer.field!, sum = off.reduce((a, b) => a + b, 0);
      return [answer.status.includes(STATUS.hidden) && "Some names are hidden.", sum > 0 && `${counted!.format.spoken(sum)} ${sum === 1 ? "is" : "are"} off the scale.`, hasMissing && "Some are missing one of the numbers, so they're left out."].filter(Boolean).join(" ");
    },
    own: {
      about: ({ answer, answer: { items, field } }) => `The shade is stronger where there are more.${sayLines(answer)} The table has how many are really inside an outline.${field!.far.length ? ` Dots are the ones farthest from the rest, up to ${MOST_FAR}${items.length > 1 ? " for each name" : ""}.` : ""}${items.length > 1 ? " Every name is as dark as the others, however many it has." : ""}${field!.x.isLog || field!.y.isLog ? " Where the scale's numbers multiply, each step is several times the one before." : ""}`,
      made: ({ counted, label, along, answer: { items, field: { isEven } = {} } }) => `Each row is put in its place by its ${lower(along!.label)} and ${lower(label)}${counted!.isNamed ? `, and counts once for each of its ${lower(counted!.label)}` : ""}. The shading is smoothed. The table has the counts.${isEven ? "" : " A slope is the middle of the slopes between pairs of points, so a few far ones don't pull it."}${!isEven && items.some(isOthers) ? ' "Others" has none, because it mixes names that may each go their own way.' : ""}`,
      first: (shown, isFile) => ({ name: "Outlines", rows: crowdRows(shown, isFile) }),
      many: ({ answer }) => answer.field!.starts.length - 1 + answer.field!.far.length,
      rows(shown, isFile, most) {
        const { answer, counted, along, format } = shown, { items, status } = answer, { counts, far, isEven } = answer.field!, isAlone = items.length === 1 && !nameItem(items[0]!), ranges = answer.field!.starts.length - 1;
        const number = (n: number, f: Format): Cell => isFile ? Number(n.toPrecision(12)) : f.short(n), named = (k: number, what: string) => isAlone ? what : `${nameItem(items[k]!)}: ${lower(what)}`;
        const hidden = (k: number) => status[k] === STATUS.hidden, parts = ([["Middle", 1], ["Middle half, from", 0], ["Middle half, to", 2]] as const).slice(0, isEven ? 1 : 3);
        const middle = (at: number, part: number): Cell => { const { y, middles } = answer.field!, step = middles[at * 3 + part]!; return Number.isNaN(step) ? "" : isFile && !isEven ? roundStep(y, step, format) : sayMiddle(answer.field!, at, format, false, part); };
        return [[along!.label, ...items.flatMap((_, k) => [named(k, counted!.label), ...parts.map(([name]) => named(k, name))]), "Outliers"],
          ...rangesAcross(answer, along!.format.short).slice(0, most).map((range, i): Cell[] => [range, ...items.flatMap((_, k): Cell[] => { const at = k * ranges + i; return hidden(k) ? Array<Cell>(1 + parts.length).fill("Hidden") : [number(counts[at]!, counted!.format), ...parts.map(([, part]) => middle(at, part))]; }), ""]),
          ...far.slice(0, most === undefined ? undefined : Math.max(0, most - ranges)).map((dot): Cell[] => [number(dot.x, along!.format), ...items.flatMap((_, k): Cell[] => k === dot.k ? [number(dot.count, counted!.format), number(dot.y, format), ...Array<Cell>(parts.length - 1).fill("")] : Array<Cell>(1 + parts.length).fill("")), "Yes"])];
      },
      read(shown, { d, k }) {
        const { answer, label, counted, along, format } = shown, { items, values, status } = answer, { starts, counts, middles, far, isEven } = answer.field!, ranges = starts.length - 1, name = k === undefined ? "" : nameItem(items[k]!);
        const total = (k: number) => status[k] === STATUS.hidden ? "Hidden" : counted!.format.short(values[k]!);
        if (d === WHOLE) return { title: name || label, lines: [{ name: counted!.label, value: total(k!), k: k! }], more: pairsOf(shown, k!) };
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
/** Each range of the number that goes across, in words. */
function rangesAcross({ field }: Answer, read: (n: number) => string) {
  return rangesFrom(field!.x, field!.starts, field!.isOpen).map(({ from, to, isLast }) => readRangeOf(from, to, isLast, read));
}
