import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { exactly, plain, readDate, type Format } from "../data/format.ts";
import { lengthOf, startOf, timeOf } from "../data/periods.ts";
import { arrange, choice, html, measure, picks, remOf, reuse, svg, tick, widthOf, writePair } from "./dom.ts";
import type { Extras } from "./extras.ts";
import { moveFrom, partsThatMove, SHIFT, type Moves } from "./motion.ts";
import { textured } from "./texture.ts";
import { cornersOf, type Kind, type Point as Place } from "./place.ts";
import { spotFor, type Spot } from "./tip.ts";
import type { Chart, Settled, Shown } from "./view.ts";
import { isHidden, keyOf, lower, nameItem, readValue, sayDate } from "./words.ts";
import { decider, FLAT, isOff, lowHigh, reachesZero, sayOff, usedOf, whyOff } from "./zero.ts";

/** Sizes in rem, so the picture follows the reader's own text size. */
const SPACE = { top: 0.75, bottom: 1.625, height: 15, letters: 0.8125 };
/** The least of the width that two scales leave for the lines. */
const PLOT = 0.45;
/** How much space there is at least between two dates under the chart, in rem. */
const APART = 2;
/** With this many dates or fewer, a line on its own gets a dot at each one. */
const FEW = 12;
/** Past this many points, lines go straight to their new shape. Moving that many makes the page drop frames. */
const MANY = 5_000;

/** The size of the dot on whatever is being pointed at. */
export const DOT = 5;
/** The most a date reaches to each side of its place, in pixels, for pointing at it. */
const REACH = 40;
/** `inside` is the marks that run along the middle of a line, as in `INSIDES`. */
export type LineLook = { color: string; inside: string };
export const inColor = <E extends SVGElement>(part: E, color: string) => { part.style.fill = color; return part; };
/** A line that hasn't happened yet is hollow. */
export const AHEAD = "none", GOAL: LineLook = { color: "var(--ink)", inside: "10 4" };

/** One line, a line for each name, or a line for each of several numbers. With `dual`, two numbers each have a scale of their own. `isEach` is for small charts, with one for each name. */
export function trend({ title, kind, zero, isEach }: { title: string; kind: string; zero?: boolean; isEach: boolean }): Chart {
  const isDual = kind === "dual", hasMany = isDual || isEach;
  /** Each scale's numbers. It goes straight to them, because looking through them all for every name is slow with hundreds of names. */
  const listsIn = ({ answer: { values, items: { length: width } }, extras }: Settled) => { const all = withExtras(values, extras); return hasMany ? Array.from({ length: width }, (_, k) => Float64Array.from({ length: all.length / width }, (_, d) => all[d * width + k]!)) : [all]; };
  const floats = decider(zero, now => {
    const all = listsIn(now), used = all.map(usedOf).filter(u => !Number.isNaN(u)), flat = used.filter(u => u < FLAT).length;
    // Small charts decide together, so they can be compared, and most of them have to need it. Two scales do too, and one that reaches zero keeps it for both.
    return !used.length ? undefined : isEach ? flat > used.length / 2 : flat > 0 && !(isDual && all.some(reachesZero));
  });
  const scalesOf = (now: Settled) => { const all = listsIn(now).map((list, k) => scale(list, now.formats?.[k] ?? now.format, !floats(now))); return isDual ? inStep(all) : all; };
  /** What it says about zero. Small charts share scales, so the grid they're in says it for them. */
  let off = "";
  // The picture is hidden from screen readers. The summary, the line names and the table say the same thing better.
  const { element, picture, lines, slider, cover, beside } = plotFor(`Dates: ${title}`);
  // Each name goes over its own scale.
  element.classList.toggle("dual", isDual);
  /** Where everything was drawn, for pointing at it. */
  let plot: { answer: Answer; x(d: number): number; y(v: number, k: number): number; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, guide: SVGElement | undefined;
  /** Everything moves but the scale and its words. It's in two groups, because the scale goes between them. */
  const startMoving = partsThatMove();
  /** The place of the date that the names' numbers are for. Focus can land on a name while the chart is still being drawn, before `plot` is up to date. */
  let read = 0;
  /** Marks the date the other charts show. */
  const now = nowBar();
  let follow: Chart["follow"];
  /** Writes the names and their numbers on one date. */
  const readAt = (shown: Shown, d: number) => {
    read = d;
    const { answer, format, formats, extras, label } = shown, isAlone = isOnly(answer), key = explain(answer, extras, format, label, isAlone, d);
    lines.hidden = isAlone && !key.length;
    lines.querySelectorAll(".key").forEach(old => old.remove());
    if (!isAlone) beside(shown, looksOf(shown), k => readValue(answer, d * answer.items.length + k, formats?.[k] ?? format));
    lines.append(...key);
  };

  return {
    element,
    fitsWidth: true,
    follow: (at, moves) => follow?.(at, moves),
    pointed: {
      slider,
      sample: k => sampleOf(plot!.look[k]!),
      find(target, place, isAll) {
        if (!plot) return;
        const { answer: { dates, items, values }, x, y, wide, top, bottom } = plot, name = target.closest("button.line-name, .line-name:not(.key)");
        if (name) return spotFor(name, place, read);
        if (place && !picture.contains(target)) return;
        const { at, spotAt } = within(picture, wide, place), d = at ? nearest(dates.length, d => Math.abs(x(d) - at.x)) : Number(slider.value);
        // It goes under the lines, so it never hides one, and moving down reaches it.
        // A date reaches halfway to the ones beside it, so a pointer gets to the next one before it gets to the pop-up.
        const half = Math.max(DOT + 2, Math.min(REACH, dates.length > 1 ? (x(1) - x(0)) / 2 : 0)), spot = spotAt(d, x(d) - half, x(d) + half, top, bottom, "column");
        if (isAll || !at) return spot;
        // A missing number is never the nearest, unless they all are.
        return { ...spot, k: nearest(items.length, k => Math.abs(y(values[d * items.length + k]!, k) - at.y)) };
      },
      mark(spot) {
        guide?.remove(); guide = undefined;
        if (!spot || !plot) return;
        const { answer: { items, values }, x, y, look, top, bottom } = plot, at = x(spot.d).toFixed(1);
        picture.append(guide = svg("g", {}, svg("line", { class: "guide", "data-decoration": true, x1: at, x2: at, y1: top, y2: bottom }), ...dotsAt(look, spot.k, at, k => y(values[spot.d * items.length + k]!, k))));
      },
    },
    names(shown) { readAt(shown, shown.at ?? shown.answer.projected - 1); return picture; },
    draw(shown, moves) {
      const { answer, format, formats, extras } = shown;
      const { dates, items, values, projected } = answer, width = items.length, last = projected - 1, isAlone = isOnly(answer), look = looksOf(shown);

      const rem = remOf(), TOP = SPACE.top * rem, BOTTOM = SPACE.bottom * rem, HEIGHT = SPACE.height * shown.tall * rem, given = Math.max(widthOf(picture), 160), scales = scalesOf(shown), ticks = scales[0]!, high = ticks.at(-1)!, low = ticks[0]!;
      const size = measure(picture), room = (text: string) => size(text, SPACE.letters * rem), write = (longest?: number) => scales.map((all, i) => { const usual = formats?.[i] ?? format; return all.map(plain(longest ? exactly(usual, all, longest) : usual, all).short); });
      const sides = (names: string[][]) => { const [left, end = 6] = names.map(all => Math.max(...all.map(room)) + 8) as [number, number?]; return { left, end }; };
      // Two scales can take most of a narrow screen, so their numbers get shorter there. If that isn't enough, the picture shrinks to fit.
      const taken = (names: string[][]) => { const { left, end } = sides(names); return left + end; }, tries = (isDual ? [undefined, 5, 4, 3] : [undefined]).map(write);
      const tickNames = tries.find(names => taken(names) <= given * (1 - PLOT)) ?? tries.reduce((a, b) => taken(b) < taken(a) ? b : a);
      const { left, end } = sides(tickNames), wide = Math.max(given, left + end + 3 * rem), right = wide - end;
      const places = placesFor(dates, left, right), x = (d: number) => places[d]!;
      const y = (v: number, k = 0) => { const all = scales[k] ?? ticks, high = all.at(-1)!; return TOP + (high - v) / (high - all[0]!) * (HEIGHT - TOP - BOTTOM); };
      const final = dates.length - 1, wideOf = (d: number) => room(readDate(dates[d]!)), oldestWide = wideOf(0), newestWide = wideOf(final);
      // Without room for both under the lines, each goes under its own end, and can reach below the scale's numbers. When even that's too tight, there's only the last one. The line above the chart has both.
      const isTight = oldestWide + newestWide + rem > right - left, from = Math.max(oldestWide / 2, left), to = Math.min(wide - newestWide / 2, right);
      const ends: [number, string, number?][] = places[0] === places.at(-1) ? [[0, "middle"]] : !isTight ? [[0, "start"], ...datesBetween(dates, x, wideOf, APART * rem).map((d): [number, string] => [d, "middle"]), [final, "end"]] : to - from >= (oldestWide + newestWide + rem) / 2 ? [[0, "middle", from], [final, "middle", to]] : [[final, "end"]];
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`); picture.style.height = `${HEIGHT}px`;
      // New dates start the slider at the newest real one.
      const isNew = plot?.answer.dates.join() !== dates.join(), isMany = values.length > MANY;
      if (isNew) { slider.max = String(final); slider.value = String(last); }
      slider.hidden = !final;
      cover(left, right, HEIGHT - BOTTOM);
      plot = { answer, x, y, look, wide, top: TOP, bottom: HEIGHT - BOTTOM };
      const { min, max, compare, ranges } = extras, isPlain = !min && !max && !compare && !ranges.length && projected === dates.length;
      const marked = width === 1 && dates.length > 1 ? dates.map((_, d) => d).filter(d => !Number.isNaN(values[d]!) && (dates.length <= FEW || d === last)) : [];
      const at = (d: number) => d * width, points = (from: number, low: (d: number) => number, high: (d: number) => number) => dates.slice(from).map((_, i): Point => [x(from + i), low(from + i), high(from + i)]);
      const behind = [
        // A line on its own is shaded down to zero, when that's on the scale. More than one would hide each other.
        ...(width === 1 && isPlain && !isOff(ticks) ? [shade("area", trace(answer, 0, x, y).area)] : []),
        // Where the target says the line should be.
        ...(min || max ? [shade("good", band(points(0, d => min ? min(at(d)) : low, d => max ? max(at(d)) : high), y))] : []),
        ...(projected < dates.length ? [shade("future", `M${x(last).toFixed(1)} ${TOP}H${right}V${HEIGHT - BOTTOM}H${x(last).toFixed(1)}Z`)] : []),
        // A range starts from the last real number, because that one is known.
        ...ranges.filter(r => isKnown(r, answer)).map(({ low, high, isInner }) => shade(rangeClass(isInner), band(points(last, d => d === last ? values[at(d)]! : low(at(d)), d => d === last ? values[at(d)]! : high(at(d))), y))),
        ...(compare ? between(points(0, d => compare.at(d), d => values[d]!), y) : []),
      ].filter(shape => shape.getAttribute("d"));
      const goals = [min, max, compare?.at].flatMap(limit => limit ? [lineOf(GOAL, across(points(0, () => 0, d => limit(at(d))), y), "goal")] : []);
      const { named, go } = startMoving(isMany && !isNew ? undefined : moves, !isMany);
      const under = svg("g", { "data-grow": "across" },
        ...behind.map((shape, i) => named(`behind ${i}`, shape)));
      const over = svg("g", { "data-grow": "across" },
        // The largest line is drawn last, so it's on top.
        ...items.map((_, k) => k).reverse().flatMap(k => {
          const up = (v: number) => y(v, k), { path, dots } = trace(answer, k, x, up, 0, projected);
          const later = projected < dates.length ? trace(answer, k, x, up, last, dates.length) : { path: "", dots: [] };
          const drawn = [path, later.path].flatMap((d, i) => {
            const parts = d ? lineOf(i && isAlone ? { ...look[k]!, inside: AHEAD } : look[k]!, d, kindOf(isAlone)) : [];
            return parts.map((part, j) => named(`line ${i} ${j} ${keyOf(items[k]!)}`, part));
          });
          return [...drawn, ...[...dots, ...later.dots].map(([cx, cy], i) => {
            return named(`dot ${i} ${keyOf(items[k]!)}`, inColor(svg("circle", { cx, cy, r: 3.5 }), look[k]!.color));
          })];
        }),
        ...marked.map((d, i) => named(`mark ${i}`, inColor(svg("circle", { class: "mark", cx: x(d), cy: y(values[d]!), r: d === last ? 4.5 : 3 }), look[0]!.color))),
        ...goals.flatMap((parts, i) => parts.map((part, j) => named(`goal ${i} ${j}`, part))));
      picture.replaceChildren(under,
        ...ticks.flatMap((t, i) => [
          svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(t), y2: y(t) }),
          svg("text", { x: left - 8, y: y(t) + rem / 4, "text-anchor": "end" }, tickNames[0]![i]!),
          ...(isDual ? [svg("text", { x: right + 8, y: y(t) + rem / 4 }, tickNames[1]![i]!)] : [])]),
        // The edge by each scale is drawn like its line.
        ...(isDual ? [left, right].flatMap((at, k) => lineOf(look[k]!, `M${at.toFixed(1)} ${TOP}V${HEIGHT - BOTTOM}`, "path edge")) : []),
        ...ends.map(([d, anchor, at = x(d)]) => svg("text", { x: at, y: HEIGHT - 0.375 * rem, "text-anchor": anchor }, readDate(dates[d]!))),
        over,
        // One line has a key that says this.
        ...(projected < dates.length && !isAlone ? [svg("text", { class: "note", x: right - 4, y: HEIGHT - BOTTOM - 0.375 * rem, "text-anchor": "end" }, "Projected")] : []));
      go([under, over]);
      const show = (at: number | undefined, moves?: Moves) => now.show(at === undefined ? undefined : { x: x(at), top: TOP, bottom: HEIGHT - BOTTOM, dots: look.map(({ color }, k) => ({ color, y: y(values[at * width + k]!, k) })) }, moves);
      picture.append(now.element);
      show(shown.at);
      follow = (at, moves) => { readAt(shown, at ?? last); show(at, moves); };
    },
    floats,
    caveat(now, drawn) { const all = isEach ? [] : scalesOf(drawn), which = all.flatMap((ticks, k) => isOff(ticks) ? [k] : []); return off = sayOff(which.length, all.length, isDual ? nameItem(now.answer.items[which[0] ?? 0]!) : ""); },
    about: () => whyOff(off),
    summary({ answer, format, formats, label }) {
      // Several numbers each have their own sentence. Of several names, it's about the largest, which isn't always the first: the dates in a second date are in order.
      const { items, values, projected } = answer, size = (k: number) => { const n = values[(projected - 1) * items.length + k]!; return isOthers(items[k]!) || Number.isNaN(n) ? -Infinity : n; }, top = items.reduce((best, _, k) => size(k) > size(best) ? k : best, 0);
      return formats ? formats.map((f, k) => `${nameItem(answer.items[k]!)}: ${sayLine(answer, k, f)}`).join(" ") : sayLine(answer, top, format, nameItem(items[top]!) || label);
    },
  };
}

/** Steps between dates: days, then months and years, then whole numbers of weeks for weekly data. */
const STEPS: [months: number, days: number][] = [...[1, 2, 7, 14].map((days): [number, number] => [0, days]), ...[1, 2, 3, 6, 12, 24, 60, 120, 240, 600, 1200, 2400, 6000].map((months): [number, number] => [months, 0]), ...[28, 56, 182, 364].map((days): [number, number] => [0, days])];
/** More of these than could ever fit under a chart. */
const MANY_DATES = 200, DAY = 864e5;
/** Dates a day, a week, a month, a year or so apart, wherever there's room for all of them with this much space around each. The first and last already have their own words, and the last one here can be left out to make room for those. */
export function datesBetween(dates: string[], x: (d: number) => number, room: (d: number) => number, apart: number): number[] {
  const [year, month, day] = startOf(dates[0]!).split("-").map(Number) as [number, number, number], final = dates.length - 1, places = new Map(dates.map((date, d) => [timeOf(date), d]));
  const first = timeOf(dates[0]!), end = timeOf(dates[final]!), stop = x(final) - room(final) - apart, hasNoDays = !["day", "week"].includes(lengthOf(dates[0]!));
  const lastOf = (m: number) => new Date(new Date(0).setUTCFullYear(year, m + 1, 0)).getUTCDate(), isEnd = !hasNoDays && day === lastOf(month - 1);
  next: for (const [months, days] of STEPS) {
    const step = (months * 30 + days) * DAY, found: number[] = [];
    if (hasNoDays && days || (end - first) / step > MANY_DATES) continue;
    let edge = x(0) + room(0), known = 0, all = 0;
    for (let i = 1; ; i++) {
      // A month after January 31 is the end of February.
      const m = month - 1 + i * months, time = months ? new Date(0).setUTCFullYear(year, m, isEnd ? lastOf(m) : Math.min(day, lastOf(m))) : first + i * step;
      if (!(time < end)) break;
      const d = places.get(time);
      all++;
      if (d === undefined) continue; // Data can skip a date, and then nothing is said there.
      known++;
      if (x(d) + room(d) / 2 > stop) continue;
      if (x(d) - room(d) / 2 - apart < edge) continue next;
      found.push(d); edge = x(d) + room(d) / 2;
    }
    // Steps that only meet the data by chance would leave uneven gaps.
    if (found.length && known > all / 2) return found;
  }
  return [];
}
/** The newest number on a line, and how it changed. `name` starts the sentence. A line on its own isn't the highest of anything, such as the one a filter leaves. */
export function sayLine({ dates, items, values, status, largerInOthers, projected }: Answer, k: number, format: Format, name = "") {
  const width = items.length, last = projected - 1, start = sayDate(dates[0]!), end = sayDate(dates[last]!), now = values[last * width + k]!, before = values[k]!;
  if (status[last * width + k] === STATUS.hidden) return `The number for ${end} is hidden.`;
  if (Number.isNaN(now)) return `There is no data for ${end}.`;
  const change = !last || Number.isNaN(before) ? "" : now === before ? `, the same as in ${start}` : `, ${now > before ? "up" : "down"} from ${format.spoken(before)} in ${start}`;
  return `${!name ? "" : width === 1 || nameItem(items[k]!) !== name ? `${name}: ` : `${name} is highest${largerInOthers || status.subarray(last * width, projected * width).includes(STATUS.hidden) ? " of those shown" : ""}, with `}${format.spoken(now)} in ${end}${change}.`;
}

/** What a chart with names beside it is made of. The slider lies over the picture, and shows only when it has focus. The arrow keys, Home and End move it. */
export function plotFor(label: string) {
  const picture = svg("svg", { "aria-hidden": "true" }), lines = html("ul", { class: "lines" }), slider = html("input", { type: "range", class: "slide", min: 0, "aria-label": label });
  return {
    element: html("div", { class: "trend" }, picture, slider, lines), picture, lines, slider, beside: namesBeside(lines),
    cover(left: number, right: number, floor: number) { slider.style.marginInlineStart = `${left}px`; slider.style.width = `${right - left}px`; slider.style.height = `${floor}px`; },
  };
}
/** A bar across the lines at one date, with a dot on each of them. It slides from one date to the next. */
function nowBar() {
  const bar = svg("line", { class: "now" }), element = svg("g", { hidden: true }, bar);
  let dots: SVGElement[] = [];
  type At = { x: number; top: number; bottom: number; dots: { color: string; y: number }[] };
  return {
    element,
    show(at: At | undefined, moves?: Moves) {
      const was = !element.hasAttribute("hidden");
      element.toggleAttribute("hidden", !at);
      if (!at) return;
      dots = at.dots.map((_, k) => dots[k] ?? svg("circle", { class: "spot", r: DOT }));
      arrange(element, [bar, ...dots]);
      const place = (part: SVGElement, to: Record<string, string>) => {
        const from = Object.fromEntries(Object.keys(to).map(name => [name, moves?.midway(part, name) ?? part.style.getPropertyValue(name)]));
        for (const [name, value] of Object.entries(to)) part.style.setProperty(name, value);
        if (was && moves) moves.add(() => () => moveFrom(part, from, SHIFT));
      };
      bar.setAttribute("y1", String(at.top)); bar.setAttribute("y2", String(at.bottom));
      place(bar, { transform: `translateX(${at.x.toFixed(1)}px)` });
      dots.forEach((dot, k) => {
        const { color, y } = at.dots[k]!, isEmpty = Number.isNaN(y);
        dot.toggleAttribute("hidden", isEmpty);
        if (isEmpty) { dot.removeAttribute("style"); return; } // It comes back in place, without sliding from an old one.
        dot.style.fill = color;
        dot.setAttribute("cx", at.x.toFixed(1)); dot.setAttribute("cy", y.toFixed(1)); // Pictures read these.
        place(dot, { cx: `${at.x.toFixed(1)}px`, cy: `${y.toFixed(1)}px` });
      });
    },
  };
}
/** Where a pointer is in a picture, and where something in the picture is on the screen. */
export function within(picture: Element, wide: number, place?: Place) {
  const box = picture.getBoundingClientRect(), scale = box.width / wide || 1;
  return {
    at: place && { x: (place.x - box.left) / scale, y: (place.y - box.top) / scale },
    /** Something in the picture that a pop-up is about. */
    spotAt: (d: number, left: number, right: number, top: number, bottom: number, kind?: Kind): Spot => ({ d, at: place, ...(kind && { kind }), shape: cornersOf({ left: box.left + left * scale, right: box.left + right * scale, top: box.top + top * scale, bottom: box.top + bottom * scale }) }),
  };
}
/** A dot on every line, or only on one. */
export const dotsAt = (look: LineLook[], only: number | undefined, cx: number | string, y: (k: number) => number) => look.flatMap(({ color }, k) => {
  const cy = y(k);
  if (Number.isNaN(cy) || only !== undefined && only !== k) return [];
  return [inColor(svg("circle", { class: "spot", "data-decoration": true, cx, cy, r: DOT }), color)];
});
/** Whether it's one line without a name, so it needs no list of names. */
export const isOnly = ({ items }: Answer) => items.length === 1 && !nameItem(items[0]!);
export const looksOf = ({ answer: { items }, ink }: Shown): LineLook[] => items.map(item => { const { color, inside } = ink(item); return { color: `var(--${color})`, inside }; });
/** A short piece of a line, to go beside its name. */
const piece = (look: LineLook, kind?: string) => lineOf(look, "M1 6.5H27", kind);
export const sampleOf = (look: LineLook) => svg("svg", { "aria-hidden": "true" }, ...piece(look));

/** The names beside a chart with lines, each with a piece of its line, or another `sample` of how it looks, and what `read` says about it. */
function namesBeside(lines: Element) {
  const labels = new Map<string, HTMLElement>();
  return ({ answer: { items }, kept, pick }: Shown, look: LineLook[], read: (k: number) => string, sample = (k: number) => sampleOf(look[k]!)) => {
    const made = reuse(labels, items.map(keyOf), (key, k) => html("li", {}, choice("line-name", isOthers(items[k]!) ? undefined : picks(pick, key), tick(), svg("svg"), html("span", { class: "text" }), html("strong"))));
    arrange(lines, items.map((item, k) => {
      const label = made[k]!;
      label.querySelector("svg")!.replaceWith(sample(k));
      writePair(label.querySelector(".text")!, label.querySelector("strong")!, nameItem(item), read(k));
      if (pick && !isOthers(item)) label.firstElementChild!.setAttribute("aria-pressed", String(kept.has(keyOf(item))));
      return label;
    }));
  };
}
/** Where each date goes. One on its own is in the middle. */
export function placesFor(dates: string[], left: number, right: number) {
  const times = dates.map(timeOf), first = times[0]!, span = times.at(-1)! - first;
  return times.map(t => span ? left + (t - first) / span * (right - left) : (left + right) / 2);
}
/** Which one is the least far. One that's NaN never is, unless they all are. */
export const nearest = (many: number, far: (i: number) => number) => { let best = 0; for (let i = 1; i < many; i++) if (far(i) < far(best) || Number.isNaN(far(best))) best = i; return best; };

export const shade = (kind: string, d: string) => svg("path", { class: kind, "data-decoration": true, d });
/** A line on its own is thinner, because it has no other lines to be told from. */
export const kindOf = (isAlone: boolean) => isAlone ? "path only" : "path";
/** A line, and the marks inside it. */
export function lineOf({ color, inside }: LineLook, d: string, kind = "path") {
  const line = svg("path", { class: kind, d });
  line.style.stroke = color;
  if (!inside) return [line];
  const marks = svg("path", { class: "inlay", "data-decoration": true, d });
  marks.style.strokeDasharray = inside;
  return [line, marks];
}

/** The line, broken where data is missing. A number with no neighbors becomes a dot. With one date, each is a short piece of its line, so the marks inside still tell them apart. */
export function trace({ dates, items, values }: { [part in "dates" | "items"]: ArrayLike<unknown> } & { values: ArrayLike<number> }, k: number, x: (d: number) => number, y: (v: number) => number, from = 0, to = dates.length) {
  const at = (d: number) => d < from || d >= to ? NaN : values[d * items.length + k]!, dots: [number, number][] = [];
  let path = "", area = "";
  for (let d = from; d < to; d++) {
    if (Number.isNaN(at(d))) continue;
    const before = !Number.isNaN(at(d - 1)), after = !Number.isNaN(at(d + 1));
    if (dates.length === 1) path = `M${(x(d) - 13).toFixed(1)} ${y(at(d)).toFixed(1)}h26`;
    else if (!before && !after) dots.push([x(d), y(at(d))]);
    else {
      const point = `${x(d).toFixed(1)} ${y(at(d)).toFixed(1)}`;
      path += `${before ? "L" : "M"}${point}`;
      if (!before) area += `M${x(d).toFixed(1)} ${y(0).toFixed(1)}`;
      area += `L${point}`;
      if (!after) area += `L${x(d).toFixed(1)} ${y(0).toFixed(1)}Z`;
    }
  }
  return { path, dots, area };
}

type Point = [x: number, low: number, high: number];
type Up = (value: number) => number;
/** Splits points into runs with no gaps. */
function runs(points: Point[]): Point[][] {
  const found: Point[][] = [];
  let run: Point[] | undefined;
  for (const point of points) if (point.some(Number.isNaN)) run = undefined; else if (run) run.push(point); else found.push(run = [point]);
  return found.map(run => {
    if (run.length > 1) return run;
    // One date on its own gets a little width, so it can be seen. It stops halfway to the dates beside it, which have no data.
    const [[x, low, high]] = run as [Point], i = points.indexOf(run[0]!), room = Math.min(13, ...[points[i - 1], points[i + 1]].flatMap(p => p ? [Math.abs(p[0] - x) / 2] : []));
    return [[x - room, low, high], [x + room, low, high]];
  });
}
const join = (places: [number, number][], y: Up) => places.map(([x, v]) => `${x.toFixed(1)} ${y(v).toFixed(1)}`).join("L");
/** A line along the high side. */
export const across = (points: Point[], y: Up) => runs(points).map(run => `M${join(run.map(([x, , high]) => [x, high]), y)}`).join("");
/** The space from the low side to the high side. */
export const band = (points: Point[], y: Up) => runs(points).map(run => `M${join([...run.map(([x, , high]): [number, number] => [x, high]), ...run.toReversed().map(([x, low]): [number, number] => [x, low])], y)}Z`).join("");
/** Shades the space between two lines. It's solid where the second is above the first, and striped where it's below. */
function between(points: Point[], y: Up): SVGElement[] {
  // Lines can cross between two dates, and the shading has to change right there.
  const all = points.flatMap(([x, a, b], i): Point[] => {
    const [x2, a2, b2] = points[i + 1] ?? [x, a, b], part = (b - a) / (b - a - (b2 - a2));
    return (b - a) * (b2 - a2) < 0 ? [[x, a, b], [x + (x2 - x) * part, a + (a2 - a) * part, a + (a2 - a) * part]] : [[x, a, b]];
  });
  const above = band(all.map(([x, a, b]) => [x, a, Math.max(a, b)]), y), below = band(all.map(([x, a, b]) => [x, Math.min(a, b), a]), y);
  return [shade("over", above), ...striped(below)];
}
function striped(d: string) {
  const stripes = textured("series-2", d);
  stripes.classList.add("on");
  return [shade("under", d), stripes];
}

const isKnown = ({ low, high }: Extras["ranges"][number], { values }: Answer) => values.some((_, at) => !Number.isNaN(low(at) + high(at)));
const rangeClass = (isInner: boolean) => isInner ? "range inner" : "range";

/** What the lines and shading mean. Many lines already have their names beside them, so only the target is added. */
function explain(answer: Answer, { min, max, compare, ranges }: Extras, format: Format, label: string, isAlone: boolean, d: number) {
  const { values, projected, dates } = answer;
  if (!min && !max && !compare && projected === dates.length) return [];
  const latest = d * (values.length / dates.length), box = "M0 0H28V12H0Z";
  const entry = (name: string, value: string, ...shapes: SVGElement[]) => { const text = html("span"), amount = html("strong"); writePair(text, amount, name, value); return html("li", { class: "line-name key" }, svg("svg", { "aria-hidden": "true" }, ...shapes), text, value && amount); };
  const fill = (kind: string) => shade(kind, box), named = !compare ? "" : compare.said ? compare.label : lower(compare.label);
  const say = (limit: (at: number) => number) => Number.isNaN(limit(latest)) && isHidden(answer, latest) ? "Hidden" : format.short(limit(latest));
  const line = (inside: string) => piece({ color: "var(--series-1)", inside }, "path only");
  const target = [
    ...(min ? [entry("Minimum", say(min), ...piece(GOAL, "goal"))] : []),
    ...(max ? [entry("Maximum", say(max), ...piece(GOAL, "goal"))] : []),
    ...(min || max ? [entry("On target", "", fill("good"))] : []),
  ];
  if (!isAlone) return target;
  return [
    entry(label, readValue(answer, latest, format), ...line("")),
    ...(compare ? [entry(compare.label, say(compare.at), ...piece(GOAL, "goal")), entry(`Above ${named}`, "", fill("over")), entry(`Below ${named}`, "", ...striped(box))] : []),
    ...target,
    ...(projected < dates.length ? [entry("Projected", readValue(answer, values.length - 1, format), ...line(AHEAD))] : []),
    ...ranges.flatMap(range => isKnown(range, answer) ? [entry(`${range.level}% range`, "", fill(rangeClass(range.isInner)))] : []),
  ];
}

/** Every number the chart has to have room for. A target needs room even when a filter leaves nothing else. */
function withExtras(values: Float64Array, { min, max, compare, ranges }: Extras) {
  const all = [min, max, compare?.at, ...ranges.flatMap(r => [r.low, r.high])].filter(e => e !== undefined);
  return all.length ? Float64Array.from([...values, ...all.flatMap(e => Array.from(values.length ? values : [0], (_, at) => e(at)))]) : values;
}

/** Two scales with as many steps as each other, so they share the lines behind them. When both have zero, it's in the same place on both. */
export function inStep(scales: number[][]) {
  if (!scales.every(s => s.includes(0))) {
    const most = Math.max(...scales.map(s => s.length));
    // The shorter one gets longer toward zero first, and never past it.
    return scales.map(s => { const step = s[1]! - s[0]!, more = most - s.length, start = Math.round(s[0]! / step), end = start + s.length - 1, under = end <= 0 ? Math.max(0, more + end) : Math.min(more, Math.max(0, start)); return Array.from({ length: most }, (_, i) => (start - under + i) * step); });
  }
  const under = Math.max(...scales.map(s => s.indexOf(0))), over = Math.max(...scales.map(s => s.length - 1 - s.indexOf(0)));
  return scales.map(s => { const step = s[1]! - s[0]!; return Array.from({ length: under + over + 1 }, (_, i) => (i - under) * step); });
}

/** Round numbers that every value fits between, never closer together than the format can show. They include zero, unless `hasZero` says not to. */
export function scale(values: Float64Array, { step: finest }: Format, hasZero = true): number[] {
  let [low, high] = lowHigh(values);
  if (hasZero || low > high) { low = Math.min(low, 0); high = Math.max(high, 0); }
  // Adding up decimals can leave two equal numbers a hair apart.
  // One that the format can't show exactly goes between two round numbers, like the rest. Next to a huge number, one step is too small for a computer to add.
  const at = Math.round(low / finest), apart = Math.max(1, Math.abs(at) * 1e-14);
  if (high - low < finest * 1e-6 && Math.abs(low / finest - at) < 1e-6) return at ? [at - apart, at, at + apart].map(n => n * finest) : [0, finest];
  const rough = Math.max((high - low) / 4, finest), power = 10 ** Math.floor(Math.log10(rough) + 1e-9);
  const shows = (step: number) => Math.abs(step / finest - Math.round(step / finest)) < 1e-6;
  const step = [1, 2, 2.5, 5, 10].map(s => s * power).find(s => s >= rough * (1 - 1e-9) && shows(s))!;
  const first = Math.floor(low / step), last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
