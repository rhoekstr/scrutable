// Lines that go along a number, such as a score at each share of the data, in place of dates.
import { STATUS, type Answer, type Item } from "../data/answer.ts";
import { exactly, plain, type Format } from "../data/format.ts";
import { axisFor, placeOf, stepsIn, type Scale } from "../data/shape.ts";
import { html, linesOf, measure, remOf, svg, widthOf } from "./dom.ts";
import type { Cell } from "./export.ts";
import { GROW, moveFrom, REVEAL, SHIFT } from "./motion.ts";
import { ticksFor } from "./steps.ts";
import { spotFor, WHOLE } from "./tip.ts";
import { DOT, dotsAt, inColor, isOnly, kindOf, lineOf, looksOf, nearest, plotFor, sampleOf, scale as roundsFor, shade, trace, within, type LineLook } from "./trend.ts";
import type { Chart, Settled, Shown } from "./view.ts";
import { cellOf, lower, nameItem, readValue, readWhole } from "./words.ts";
import { decider, FLAT, isOff, lowHigh, sayOff, usedOf, whyOff } from "./zero.ts";

/** Sizes in rem. */
const SPACE = { top: 0.75, bottom: 2.875, end: 0.75, height: 16, line: 1.0625 };
/** With this many points or fewer on its longest line, each one gets a dot. */
const FEW = 30;
/** With more changes of which line is highest than this, a sentence about each would be too long. */
const TURNS = 3;

/** The points: a number for each line at each place, and the lines in order by where they end. */
type Points = { items: Item[]; places: number[]; values: Float64Array; status: Uint8Array };
const known = new WeakMap<Answer, Points>();
/** Turns the answer on its side, so each place has a number for each line. Places that a filter leaves empty aren't there. Lines with every number hidden go by name, so their order doesn't say which is larger. */
export function pointsIn(answer: Answer, { from = -Infinity, to = Infinity }: Scale = {}): Points {
  const made = known.get(answer);
  if (made) return made;
  const { grid, items } = answer, { columns } = grid!, wide = columns.length, isThere = (k: number, a: number) => grid!.status[k * wide + a] !== STATUS.noRows;
  const shown = columns.map(({ name }, a) => ({ a, at: Number(name) })).filter(({ a, at }) => at >= from && at <= to && items.some((_, k) => isThere(k, a)));
  // With every number of two lines hidden, they go by name, so their order doesn't say which is larger.
  const order = items.map((item, k) => { const last = shown.findLast(({ a }) => !Number.isNaN(grid!.values[k * wide + a]!)); return { item, k, at: last?.at ?? -Infinity, end: last ? grid!.values[k * wide + last.a]! : 0 }; }).sort((a, b) => b.at > a.at ? 1 : b.at < a.at ? -1 : b.end - a.end || (a.at === -Infinity ? nameItem(a.item).localeCompare(nameItem(b.item), "en") : 0));
  const places = shown.flatMap(({ a }) => order.map(({ k }) => k * wide + a)), points = { items: order.map(o => o.item), places: shown.map(s => s.at), values: Float64Array.from(places, at => grid!.values[at]!), status: Uint8Array.from(places, at => grid!.status[at]!) };
  known.set(answer, points);
  return points;
}

/** One line's own places. It goes straight past a place where only other lines have a number, and breaks where its own is missing or hidden. */
const ownOf = ({ items: { length: width }, places, status }: Points, k: number) => [...places.keys()].filter(d => status[d * width + k] !== STATUS.noRows);
/** The numbers that are there. */
const knownIn = (values: Float64Array) => values.filter(v => !Number.isNaN(v));

export function curve({ title, alongScale, zero }: { title: string; alongScale?: Scale; zero?: boolean }): Chart {
  const { element, picture, lines, slider, cover, beside } = plotFor(`Points: ${title}`), head = html("li", { class: "soft" });
  const points = ({ answer }: Settled) => pointsIn(answer, alongScale);
  const floats = decider(zero, now => { const used = usedOf(points(now).values); return Number.isNaN(used) ? undefined : used < FLAT; });
  /** Whether each step multiplies. It decides once, so a filter doesn't change how people read it. */
  let isLog = alongScale?.log, isLogNow = false;
  let last: { within: string | undefined; up: number[]; over: number[] } | undefined;
  /** The ends of both scales. While dates play, they stay where they are, or go farther when they have to. All of the dates together can be much larger than any one, so that isn't where they start. */
  const endsFor = (now: Settled) => {
    const { values, places } = points(now), within = now.moment === undefined ? undefined : now.within, held = within !== undefined && last?.within === within ? last : { up: [], over: [] };
    return last = { within, up: lowHigh([...held.up, ...lowHigh(values)]), over: lowHigh([...held.over, ...lowHigh(places)]) };
  };
  // With every point off the scale, there's nothing to fit.
  const stepsOf = (now: Settled, format: Format) => { const { up } = endsFor(now); return roundsFor(Float64Array.from(up.every(Number.isFinite) && up.length ? up : [0, 1]), format, !floats(now)); };
  let plot: { points: Points; x(d: number): number; y(v: number): number; look: LineLook[]; wide: number; top: number; bottom: number } | undefined, guide: SVGElement | undefined, off = "";
  const sorted = (shown: Shown): Shown => ({ ...shown, answer: { ...shown.answer, items: points(shown).items } });

  return {
    element, fitsWidth: true, floats,
    pointed: {
      slider,
      sample: k => sampleOf(plot!.look[k]!),
      find(target, place, isAll) {
        if (!plot?.points.places.length) return;
        const { points: { places, items, values }, x, y, wide, top, bottom } = plot, name = target.closest(".line-name");
        if (name) { const spot = spotFor(name, place, WHOLE); return { ...spot, k: spot.k! - 1 }; } // The first one in the list says where the numbers are from.
        if (place && !picture.contains(target)) return;
        const { at, spotAt } = within(picture, wide, place), d = at ? nearest(places.length, d => Math.abs(x(d) - at.x)) : Number(slider.value);
        // A point reaches halfway to the ones beside it.
        const reach = (by: number) => Math.max(DOT + 2, Math.min(40, places[d + by] === undefined ? 40 : Math.abs(x(d + by) - x(d)) / 2)), spot = spotAt(d, x(d) - reach(-1), x(d) + reach(1), top, bottom, "column");
        if (isAll || !at) return spot;
        return { ...spot, k: nearest(items.length, k => Math.abs(y(values[d * items.length + k]!) - at.y)) };
      },
      mark(spot) {
        guide?.remove(); guide = undefined;
        if (!spot || !plot || spot.d === WHOLE) return;
        const { points: { items, values }, x, y, look, top, bottom } = plot, at = x(spot.d).toFixed(1);
        picture.append(guide = svg("g", {}, svg("line", { class: "guide", "data-decoration": true, x1: at, x2: at, y1: top, y2: bottom }), ...dotsAt(look, spot.k, at, k => y(values[spot.d * items.length + k]!))));
      },
    },
    names(now) {
      const shown = sorted(now), { places, items } = points(now), last = places.length - 1;
      lines.hidden = isOnly(shown.answer) || last < 0;
      if (lines.hidden) return picture;
      beside(shown, looksOf(shown), k => readValue(points(now), last * items.length + k, now.format));
      head.textContent = `At ${now.along!.format.short(places[last]!)}`; lines.prepend(head);
      return picture;
    },
    draw(now, moves) {
      const shown = sorted(now), all = points(now), { items, places, values } = all, { format } = now, along = now.along!, width = items.length, isAlone = isOnly(shown.answer), look = looksOf(shown);
      const rem = remOf(), wide = Math.max(widthOf(picture), 160), letters = 0.8125 * rem, size = measure(picture), room = (text: string) => size(text, letters), LINE = SPACE.line * rem;
      const overName = linesOf(along.label, wide, text => size(text, letters, 600)), more = (overName.length - 1) * LINE, TOP = SPACE.top * rem, HEIGHT = SPACE.height * now.tall * rem + more, floor = HEIGHT - SPACE.bottom * rem - more;
      const ticks = stepsOf(now, format), high = ticks.at(-1)!, low = ticks[0]!, write = plain(format, ticks).short, left = Math.max(...ticks.map(t => room(write(t)))) + 8, right = wide - SPACE.end * rem;
      const y = (v: number) => TOP + (high - v) / (high - low) * (floor - TOP);
      const [low0, high0] = endsFor(now).over as [number, number], first = alongScale?.from ?? (places.length ? low0 : 0), final = alongScale?.to ?? (places.length ? high0 : 1), isOne = !(first < final), axis = axisFor(places, along.format, { ...(!isOne && { from: first, to: final }), ...(isLog !== undefined && { log: isLog }) });
      isLogNow = axis.isLog; if (places.length > 1) isLog ??= isLogNow;
      const reach = stepsIn(axis), across = (share: number) => left + share * (right - left), x = (d: number) => across(isOne ? 0.5 : placeOf(axis, places[d]!) / reach);
      const overs = isOne ? places.map((at, d) => ({ at: x(d), text: along.format.short(at) })) : ticksFor(axis, along.format, text => room(text) + 0.625 * rem, right - left).map(({ step, text }) => ({ at: across(step / reach), text }));
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`); picture.style.height = `${HEIGHT}px`;
      const isNew = plot?.points.places.join() !== places.join(), wasDrawn = !!plot;
      if (isNew) { slider.max = String(Math.max(0, places.length - 1)); slider.value = slider.max; }
      slider.hidden = places.length < 2;
      cover(left, right, floor);
      plot = { points: all, x, y, look, wide, top: TOP, bottom: floor };

      const own = items.map((_, k) => ownOf(all, k)), hasDots = own.every(o => o.length <= FEW);
      const drawn = svg("g", { "data-grow": "across" }, ...own.map((mine, k) => {
        const heights = [...mine.map(d => values[d * width + k]!), NaN];
        // `trace` draws a line with one date as a short piece. Here it's a point like the others.
        const { path, area, dots } = trace({ dates: heights, items: [k], values: heights }, 0, d => x(mine[d]!), y);
        const all = hasDots ? mine.map((d, i) => [x(d), y(heights[i]!)]).filter(([, at]) => !Number.isNaN(at)) : dots;
        return [...(width === 1 && !isOff(ticks) && area ? [shade("area", area)] : []), ...(path ? lineOf(look[k]!, path, kindOf(isAlone)) : []), ...all.map(([cx, cy]) => inColor(svg("circle", { class: "mark", cx: cx!.toFixed(1), cy: cy!.toFixed(1), r: 3.5 }), look[k]!.color))];
      }).reverse().flat());
      picture.replaceChildren(
        ...ticks.flatMap(t => [svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(t), y2: y(t) }), svg("text", { x: left - 8, y: y(t) + letters * 0.35, "text-anchor": "end" }, write(t))]),
        ...overs.map(({ at }) => svg("line", { class: "grid", "data-decoration": true, x1: at, x2: at, y1: TOP, y2: floor })), drawn,
        ...overs.map(({ at, text }) => svg("text", { x: Math.max(left + room(text) / 2 - 8, Math.min(wide - room(text) / 2, at)), y: floor + 1.125 * rem, "text-anchor": "middle" }, text)),
        ...overName.map((text, i) => { const half = size(text, letters, 600) / 2; return svg("text", { x: Math.max(half, Math.min(wide - half, across(0.5))), y: HEIGHT - 0.375 * rem - more + i * LINE, "text-anchor": "middle", class: "axis" }, text); }));
      if (moves) moves.add(() => () => moveFrom(drawn, wasDrawn ? { opacity: 0 } : REVEAL, wasDrawn ? SHIFT : GROW));
    },
    summary: now => sayCurve(now, points(now)),
    caveat(now, drawn) {
      const { grid } = now.answer, many = knownIn(grid!.values).length - knownIn(points(now).values).length;
      off = sayOff(Number(isOff(stepsOf(now, drawn.format))));
      return [off, many > 0 && `${many.toLocaleString("en-US")} ${many === 1 ? "point is" : "points are"} off the scale.`, grid!.leftOut > 0 && `Rows without a number for ${lower(now.along!.label)} are left out.`].filter(Boolean).join(" ");
    },
    own: {
      about: ({ along, label }) => [`Each point is the ${lower(label)} at one ${lower(along!.label)}, and a straight line joins it to the next.`, isLogNow && "Going across, each step multiplies.", whyOff(off)].filter(Boolean).join(" "),
      many: now => points(now).places.length,
      rows(now, isFile, most) {
        const all = points(now), { items, places } = all, { along, format, label } = now;
        return [[along!.label, ...items.map(item => nameItem(item) || label)], ...places.slice(0, most).map((at, d): Cell[] => [isFile ? at : exactly(along!.format, [at]).short(at), ...items.map((_, k) => cellOf(all, d * items.length + k, format, isFile))])];
      },
      read(now, { d, k }) {
        const all = points(now), { items, places } = all, { along, format, label } = now, name = k === undefined ? "" : nameItem(items[k]!), at = (d: number) => exactly(along!.format, [places[d]!]).short(places[d]!), say = (d: number) => `${along!.label}: ${at(d)}`, read = (d: number, k: number) => readWhole(all, d * items.length + k, format);
        if (d === WHOLE) return { title: name || label, about: along!.label, lines: endsOf(all, k!).map(d => ({ k: k!, name: `At ${at(d)}`, value: read(d, k!) })), more: [] };
        return { title: name || say(d), ...(name && { about: say(d) }), lines: (k === undefined ? items.map((_, i) => i) : [k]).map(i => ({ k: i, name: k === undefined && nameItem(items[i]!) || label, value: read(d, i) })), more: [] };
      },
    },
  };
}

/** Where one line starts and ends, its highest and its lowest, each only once. */
function endsOf(all: Points, k: number) {
  const value = (d: number) => all.values[d * all.items.length + k]!, own = [...all.places.keys()].filter(d => !Number.isNaN(value(d))), values = own.map(value);
  const ends = [0, ...lowHigh(values).map(v => values.indexOf(v)), own.length - 1];
  return own.filter((_, i) => ends.includes(i));
}

/** One line: where it starts, ends and turns. Several: which one is highest, and where that changes. */
export function sayCurve({ format, along }: Settled, all: Points): string {
  const { items, places, values, status } = all, width = items.length;
  const shown = status.includes(STATUS.hidden) ? " of those shown" : "", at = (d: number) => exactly(along!.format, [places[d]!]).spoken(places[d]!), value = (d: number, k: number) => format.spoken(values[d * width + k]!);
  if (!places.length) return "";
  if (width === 1) {
    const ends = endsOf(all, 0), name = nameItem(items[0]!), start = name && `${name}: `, first = ends[0]!, final = ends.at(-1)!;
    if (!ends.length) return "";
    if (first === final) return `${start}${value(first, 0)} at ${at(first)}.`;
    const [a, b] = [values[first]!, values[final]!], turns = ends.slice(1, -1).filter(d => values[d]! > Math.max(a, b) || values[d]! < Math.min(a, b)).map(d => `${values[d]! > Math.max(a, b) ? "Highest" : "Lowest"}${shown}: ${value(d, 0)}, at ${at(d)}.`);
    return [`${start}${value(final, 0)} at ${at(final)}, ${a === b ? "the same as" : `${b > a ? "up" : "down"} from ${value(first, 0)}`} at ${at(first)}.`, ...turns].join(" ");
  }
  const rowOf = (d: number) => values.subarray(d * width, (d + 1) * width), mostAt = (d: number) => Math.max(...knownIn(rowOf(d)));
  /** The highest line at a place, or -1 when two are. */
  const tiesAt = (d: number) => { const most = mostAt(d); return rowOf(d).filter(v => v === most).length; }, leader = (d: number) => tiesAt(d) === 1 ? rowOf(d).indexOf(mostAt(d)) : -1;
  const compared = [...places.keys()].filter(d => knownIn(rowOf(d)).length > 1), name = (k: number) => nameItem(items[k]!), isAll = compared.length === places.length;
  if (!compared.length) return `No two${shown} are at the same ${lower(along!.label)}.`;
  const runs: { k: number; from: number; to: number }[] = [];
  for (const d of compared) { const k = leader(d), run = runs.at(-1); if (run?.k === k) run.to = d; else runs.push({ k, from: d, to: d }); }
  const end = runs.at(-1)!, turns = runs.length - 1, span = ({ from, to }: { from: number; to: number }) => from === to ? `at ${at(from)}` : `from ${at(from)} to ${at(to)}`;
  if (runs.every(r => r.k >= 0) && runs.length <= TURNS) return runs.length === 1 ? `${name(end.k)} is highest${shown} ${compared.length > 1 ? `${isAll ? "everywhere" : "wherever there's more than one"}, with ${value(end.to, end.k)} at ${at(end.to)}` : `at ${at(end.to)}, with ${value(end.to, end.k)}`}.`
    : `${runs.map((run, i) => `${i ? `then ${name(run.k)}` : `${name(run.k)} is highest${shown}`} ${span(run)}`).join(", ")}${isAll ? "" : ", where there's more than one"}. It ends at ${value(end.to, end.k)}.`;
  return end.k < 0 ? `${["Two", "Three", "Four", "Five"][tiesAt(end.to) - 2]} are highest${shown} at ${at(end.to)}, with ${format.spoken(mostAt(end.to))}.` : `${name(end.k)} is highest${shown} at ${at(end.to)}, with ${value(end.to, end.k)}. The highest one changes ${turns === 1 ? "once" : `${turns.toLocaleString("en-US")} times`} before that.`;
}
