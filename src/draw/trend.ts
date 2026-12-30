import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { readDate, type Format } from "../data/format.ts";
import { DASHES } from "../look/theme.ts";
import { arrange, choice, html, remOf, svg, tick } from "./dom.ts";
import type { Extras } from "./extras.ts";
import { canTurnInto, carryOn, GROW, moveFrom, SHIFT } from "./motion.ts";
import { textured } from "./texture.ts";
import { spotFor } from "./tip.ts";
import type { Chart } from "./view.ts";
import { isHidden, keyOf, lower, nameItem, readValue } from "./words.ts";

/** Sizes in rem, so the picture follows the reader's own text size. `LETTER` is about as wide as one gets in a label, for a reader who spaces letters out. */
const SPACE = { top: 0.75, bottom: 1.625, height: 15 }, LETTER = 0.56;
/** With this many dates or fewer, a line on its own gets a dot at each one. */
const FEW = 12;
/** Past this many points, lines go straight to their new shape. Moving that many makes the page drop frames. */
const MANY = 5_000;

/** Uncovers something from left to right. The edges leave room for thick lines. Browsers can't blend this with having no edges, so it needs both ends. */
const REVEAL = [{ clipPath: "inset(-9px 100% -9px -9px)" }, { clipPath: "inset(-9px)" }];
/** The size of the dot on whatever is being pointed at. */
const DOT = 5;
type Look = { color: string; dash: string };
/** Dashes for a line that hasn't happened yet. */
const AHEAD = "3 4";

export function trend({ title }: { title: string }): Chart {
  // The picture is hidden from screen readers. The summary, the line names and the table say the same thing better.
  const picture = svg("svg", { "aria-hidden": "true" }), lines = html("ul", { class: "lines" });
  // It lies over the lines, and shows only when it has focus. The arrow keys, Home and End move it.
  const slider = html("input", { type: "range", class: "slide", min: 0, "aria-label": `Dates: ${title}` });
  const element = html("div", { class: "trend" }, picture, slider, lines);
  /** Where everything was drawn, for pointing at it. */
  let plot: { answer: Answer; x(d: number): number; y(v: number): number; look: Look[]; wide: number; top: number; bottom: number } | undefined, guide: SVGElement | undefined;
  /** The parts that move: everything but the scale and its words. They're in two groups, because the scale goes between them. */
  let groups: SVGElement[] = [], parts = new Map<string, SVGElement>();
  /** The place of the newest real date. Focus can land on a name while the chart is still being drawn, before `plot` is up to date. */
  let newest = 0;
  const labels = new Map<string, HTMLElement>(), looks = new Map<string, number>();

  /** Each name keeps its color and dashes for as long as it's on the chart. */
  function chooseLooks({ items }: Answer) {
    const names = items.flatMap(item => isOthers(item) ? [] : [item.name]);
    for (const old of looks.keys()) if (!names.includes(old)) looks.delete(old);
    for (const name of names) if (!looks.has(name)) {
      const taken = [...looks.values()];
      looks.set(name, DASHES.findIndex((_, i) => !taken.includes(i)));
    }
    return items.map(item => isOthers(item)
      ? { color: "var(--others)", dash: "1 4" }
      : { color: `var(--series-${looks.get(item.name)! + 1})`, dash: DASHES[looks.get(item.name)!]! });
  }

  return {
    element,
    fitsWidth: true,
    pointed: {
      slider,
      sample: k => svg("svg", { "aria-hidden": "true" }, paint(sample("path"), plot!.look[k]!)),
      find(target, place, isAll) {
        if (!plot) return;
        const { answer: { dates, items, values }, x, y, wide, top, bottom } = plot, name = target.closest("button.line-name, .line-name:not(.key)");
        if (name) return spotFor(name, place, newest);
        const box = picture.getBoundingClientRect(), scale = box.width / wide || 1;
        const near = (many: number, far: (i: number) => number) => { let best = 0; for (let i = 1; i < many; i++) if (!(far(i) >= far(best))) best = i; return best; };
        if (place && !picture.contains(target)) return;
        const at = place && { x: (place.x - box.left) / scale, y: (place.y - box.top) / scale }, d = at ? near(dates.length, d => Math.abs(x(d) - at.x)) : Number(slider.value);
        // It goes under the lines, so it never hides one, and moving down reaches it.
        const spot = { d, x: box.left + x(d) * scale, top: box.top + top * scale, bottom: box.top + bottom * scale };
        if (isAll || !at) return spot;
        // A missing number is never the nearest, unless they all are.
        return { ...spot, k: near(items.length, k => { const v = values[d * items.length + k]!; return Number.isNaN(v) ? Infinity : Math.abs(y(v) - at.y); }) };
      },
      mark(spot) {
        guide?.remove(); guide = undefined;
        if (!spot || !plot) return;
        const { answer: { items, values }, x, y, look, top, bottom } = plot, at = x(spot.d).toFixed(1);
        picture.append(guide = svg("g", {}, svg("line", { class: "guide", "data-decoration": true, x1: at, x2: at, y1: top, y2: bottom }), ...items.flatMap((_, k) => {
          const v = values[spot.d * items.length + k]!;
          if (Number.isNaN(v) || spot.k !== undefined && spot.k !== k) return [];
          const dot = svg("circle", { class: "spot", "data-decoration": true, cx: at, cy: y(v), r: DOT });
          dot.style.fill = look[k]!.color;
          return [dot];
        })));
      },
    },
    draw({ answer, format, kept, pick, extras, label: meaning }, moves) {
      const { dates, items, values, projected } = answer, width = items.length, last = projected - 1, latest = last * width, isAlone = width === 1 && !nameItem(items[0]!), key = explain(answer, extras, format, meaning, isAlone), look = chooseLooks(answer);

      newest = last;
      lines.hidden = isAlone && !key.length;
      for (const key of labels.keys()) if (!items.some(item => keyOf(item) === key)) labels.delete(key);
      lines.querySelectorAll(".key").forEach(old => old.remove());
      if (!isAlone) arrange(lines, items.map((item, k) => {
        const others = isOthers(item), key = keyOf(item);
        const label = labels.get(key) ?? html("li", {}, choice("line-name", pick && !others ? () => pick(key) : undefined, tick(), svg("svg", { "aria-hidden": "true" }, sample("path")), html("span", { class: "text" })));
        labels.set(key, label);
        paint(label.querySelector("line")!, look[k]!);
        label.querySelector(".text")!.textContent = `${nameItem(item)}: ${readValue(answer, latest + k, format)}`;
        if (pick && !others) label.firstElementChild!.setAttribute("aria-pressed", String(kept.has(key)));
        return label;
      }));
      lines.append(...key);

      const rem = remOf(), TOP = SPACE.top * rem, BOTTOM = SPACE.bottom * rem, HEIGHT = SPACE.height * rem, wide = Math.max(picture.clientWidth, 160), ticks = scale(withExtras(values, extras), format), high = ticks.at(-1)!, low = ticks[0]!;
      const tickNames = ticks.map(format.short), room = (text: string) => text.length * LETTER * rem, left = Math.max(...tickNames.map(room)) + 8, right = wide - 6;
      const times = dates.map(d => Date.parse(d)), span = times.at(-1)! - times[0]!;
      const x = (d: number) => span ? left + (times[d]! - times[0]!) / span * (right - left) : (left + right) / 2;
      const y = (v: number) => TOP + (high - v) / (high - low) * (HEIGHT - TOP - BOTTOM);
      const final = dates.length - 1, isTight = room(readDate(dates[0]!)) + room(readDate(dates[final]!)) + rem > right - left;
      // On a small screen with large text, there's only room for the last date. The line above the chart has both.
      const ends: [number, string][] = span ? [...(isTight ? [] : [[0, "start"] as [number, string]]), [final, "end"]] : [[0, "middle"]];
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      // New dates start the slider at the newest real one.
      const isNew = plot?.answer.dates.join() !== dates.join(), isMany = values.length > MANY;
      if (isNew) { slider.max = String(final); slider.value = String(last); }
      slider.hidden = !final;
      slider.style.marginInlineStart = `${left}px`; slider.style.width = `${right - left}px`; slider.style.height = `${HEIGHT - BOTTOM}px`;
      plot = { answer, x, y, look, wide, top: TOP, bottom: HEIGHT - BOTTOM };
      const { min, max, compare, ranges } = extras, isPlain = !min && !max && !compare && !ranges.length && projected === dates.length;
      const marked = width === 1 && dates.length > 1 ? dates.map((_, d) => d).filter(d => !Number.isNaN(values[d]!) && (dates.length <= FEW || d === last)) : [];
      const at = (d: number) => d * width, points = (from: number, low: (d: number) => number, high: (d: number) => number) => dates.slice(from).map((_, i): Point => [x(from + i), low(from + i), high(from + i)]);
      const behind = [
        // A line on its own is shaded down to zero. More than one would hide each other.
        ...(width === 1 && isPlain ? [shade("area", trace(answer, 0, x, y).area)] : []),
        // Where the target says the line should be.
        ...(min || max ? [shade("good", band(points(0, d => min ? min(at(d)) : low, d => max ? max(at(d)) : high), y))] : []),
        ...(projected < dates.length ? [shade("future", `M${x(last).toFixed(1)} ${TOP}H${right}V${HEIGHT - BOTTOM}H${x(last).toFixed(1)}Z`)] : []),
        // A range starts from the last real number, because that one is known.
        ...ranges.filter(r => isKnown(r, answer)).map(({ low, high, isInner }) => shade(rangeClass(isInner), band(points(last, d => d === last ? values[at(d)]! : low(at(d)), d => d === last ? values[at(d)]! : high(at(d))), y))),
        ...(compare ? between(points(0, d => compare.at(d), d => values[d]!), y) : []),
      ].filter(shape => shape.getAttribute("d"));
      const goals = [min, max, compare?.at].flatMap(limit => limit ? [svg("path", { class: "goal", d: across(points(0, () => 0, d => limit(at(d))), y) })] : []);
      const drawnBefore = groups, place = (part: SVGElement, name: string) => moves?.midway(part, name) || (name === "d" ? `path("${part.getAttribute("d")}")` : `${part.getAttribute(name)}px`);
      // What was halfway somewhere starts from there, and it has to be asked before the old parts go.
      const was = new Map([...moves && !isMany ? parts : []].map(([name, part]) => [name, Object.fromEntries((part.tagName === "path" ? ["d"] : ["cx", "cy"]).map(p => [p, place(part, p)]))]));
      parts = new Map();
      const named = <E extends SVGElement>(name: string, part: E) => { parts.set(name, part); return part; };
      const under = svg("g", { "data-grow": "across" },
        ...behind.map((shape, i) => named(`behind ${i}`, shape)));
      const over = svg("g", { "data-grow": "across" },
        // The largest line is drawn last, so it's on top.
        ...items.map((_, k) => k).reverse().flatMap(k => {
          const { path, dots } = trace(answer, k, x, y, 0, projected), quiet = kept.size > 0 && !kept.has(nameItem(items[k]!));
          const later = projected < dates.length ? trace(answer, k, x, y, last, dates.length) : { path: "", dots: [] };
          const drawn = [path, later.path].flatMap((d, i) => {
            if (!d) return [];
            const line = named(`line ${i} ${keyOf(items[k]!)}`, paint(svg("path", { class: "path", d }), i && isAlone ? { ...look[k]!, dash: AHEAD } : look[k]!));
            if (quiet) line.style.strokeWidth = "1.25";
            return [line];
          });
          return [...drawn, ...[...dots, ...later.dots].map(([cx, cy], i) => {
            const dot = named(`dot ${i} ${keyOf(items[k]!)}`, svg("circle", { cx, cy, r: 3.5 }));
            dot.style.fill = look[k]!.color;
            return dot;
          })];
        }),
        ...marked.map((d, i) => named(`mark ${i}`, svg("circle", { class: "mark", cx: x(d), cy: y(values[d]!), r: d === last ? 4.5 : 3 }))),
        ...goals.map((goal, i) => named(`goal ${i}`, goal)));
      picture.replaceChildren(under,
        ...ticks.flatMap((t, i) => [
          svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(t), y2: y(t) }),
          svg("text", { x: left - 8, y: y(t) + rem / 4, "text-anchor": "end" }, tickNames[i]!)]),
        ...ends.map(([d, anchor]) => svg("text", { x: x(d), y: HEIGHT - 0.375 * rem, "text-anchor": anchor }, readDate(dates[d]!))),
        over,
        // One line has a key that says this.
        ...(projected < dates.length && !isAlone ? [svg("text", { class: "note", x: right - 4, y: HEIGHT - BOTTOM - 0.375 * rem, "text-anchor": "end" }, "Projected")] : []));
      groups = [under, over];

      if (!moves || isMany && !isNew) { drawnBefore.forEach((old, i) => carryOn(old, groups[i]!)); return; }
      // The same dates and names shift to their new places. Anything else is a new picture, so it's drawn from left to right.
      const isSame = was.size > 0 && was.size === parts.size && [...parts].every(([name, part]) => { const old = was.get(name); return old && (!old.d || canTurnInto(old.d, place(part, "d"))); });
      if (!isSame) moves.add(() => () => { for (const group of groups) moveFrom(group, REVEAL, GROW); });
      else for (const [name, part] of parts) {
        const from = was.get(name)!;
        if (Object.entries(from).some(([p, value]) => value !== place(part, p))) moves.add(() => () => moveFrom(part, from, SHIFT));
      }
    },
    summary({ answer: { dates, items, values, status, largerInOthers, projected }, format, label }) {
      const width = items.length, last = projected - 1, start = readDate(dates[0]!), end = readDate(dates[last]!);
      const now = values[last * width]!, before = values[0]!; // The largest comes first.
      if (status[last * width] === STATUS.hidden) return `The number for ${end} is hidden.`;
      if (Number.isNaN(now)) return `There is no data for ${end}.`;
      const name = nameItem(items[0]!), who = name ? `${name} is highest${largerInOthers ? " of those shown" : ""}, with ` : `${label}: `;
      let change = "";
      if (last > 0 && !Number.isNaN(before))
        change = now === before ? `, the same as in ${start}` : `, ${now > before ? "up" : "down"} from ${format.spoken(before)} in ${start}`;
      return `${who}${format.spoken(now)} in ${end}${change}.`;
    },
  };
}

const shade = (kind: string, d: string) => svg("path", { class: kind, "data-decoration": true, d });
/** A short line to go beside a name. */
const sample = (kind: string) => svg("line", { class: kind, x1: 1, x2: 27, y1: 6, y2: 6 });
function paint<L extends SVGElement>(line: L, { color, dash }: Look) {
  line.style.stroke = color;
  line.style.strokeDasharray = dash;
  return line;
}

/** The line, broken where data is missing. A number with no neighbors becomes a dot. With one date, each is a short piece of its line, so the dashes still tell them apart. */
function trace({ dates, items, values }: Answer, k: number, x: (d: number) => number, y: (v: number) => number, from = 0, to = dates.length) {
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
const across = (points: Point[], y: Up) => runs(points).map(run => `M${join(run.map(([x, , high]) => [x, high]), y)}`).join("");
/** The space from the low side to the high side. */
const band = (points: Point[], y: Up) => runs(points).map(run => `M${join([...run.map(([x, , high]): [number, number] => [x, high]), ...run.toReversed().map(([x, low]): [number, number] => [x, low])], y)}Z`).join("");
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
function explain(answer: Answer, { min, max, compare, ranges }: Extras, format: Format, label: string, isAlone: boolean) {
  const { values, projected, dates } = answer;
  if (!min && !max && !compare && projected === dates.length) return [];
  const latest = (projected - 1) * (values.length / dates.length), box = "M0 0H28V12H0Z";
  const entry = (text: string, ...shapes: SVGElement[]) => html("li", { class: "line-name key" }, svg("svg", { "aria-hidden": "true" }, ...shapes), html("span", {}, text));
  const fill = (kind: string) => shade(kind, box);
  const say = (limit: (at: number) => number) => Number.isNaN(limit(latest)) && isHidden(answer, latest) ? "Hidden" : format.short(limit(latest));
  const line = (dash: string) => paint(sample("path"), { color: "var(--series-1)", dash });
  const target = [
    ...(min ? [entry(`Minimum: ${say(min)}`, sample("goal"))] : []),
    ...(max ? [entry(`Maximum: ${say(max)}`, sample("goal"))] : []),
    ...(min || max ? [entry("On target", fill("good"))] : []),
  ];
  if (!isAlone) return target;
  return [
    entry(`${label}: ${readValue(answer, latest, format)}`, line("")),
    ...(compare ? [entry(`${compare.label}: ${say(compare.at)}`, sample("goal")), entry(`Above ${lower(compare.label)}`, fill("over")), entry(`Below ${lower(compare.label)}`, ...striped(box))] : []),
    ...target,
    ...(projected < dates.length ? [entry(`Projected: ${readValue(answer, values.length - 1, format)}`, line(AHEAD))] : []),
    ...ranges.flatMap(range => isKnown(range, answer) ? [entry(`${range.level}% range`, fill(rangeClass(range.isInner)))] : []),
  ];
}

/** Every number the chart has to have room for. */
function withExtras(values: Float64Array, { min, max, compare, ranges }: Extras) {
  const all = [min, max, compare?.at, ...ranges.flatMap(r => [r.low, r.high])].filter(e => e !== undefined);
  return all.length ? Float64Array.from([...values, ...all.flatMap(e => Array.from(values, (_, at) => e(at)))]) : values;
}

/** Round numbers that include zero, and never closer together than the format can show. */
function scale(values: Float64Array, { step: finest }: Format): number[] {
  let low = 0, high = 0;
  for (const v of values) { if (v < low) low = v; if (v > high) high = v; }
  if (low === high) return [0, finest];
  const rough = Math.max((high - low) / 4, finest), power = 10 ** Math.floor(Math.log10(rough) + 1e-9);
  const shows = (step: number) => Math.abs(step / finest - Math.round(step / finest)) < 1e-6;
  const step = [1, 2, 2.5, 5, 10].map(s => s * power).find(s => s >= rough * (1 - 1e-9) && shows(s))!;
  const first = Math.floor(low / step), last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
