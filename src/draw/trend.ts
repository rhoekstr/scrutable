import { isOthers, type Answer } from "../data/answer.ts";
import { readDate, type Format } from "../data/format.ts";
import { DASHES } from "../look/theme.ts";
import { arrange, choice, html, svg, tick } from "./dom.ts";
import { lower, type Extras } from "./extras.ts";
import { textured } from "./texture.ts";
import type { Chart } from "./view.ts";
import { nameItem, readValue } from "./words.ts";

const TOP = 12, BOTTOM = 26, HEIGHT = 240;
/** With this many dates or fewer, a line on its own gets a dot at each one. */
const FEW = 12;

/** Dashes for a line that hasn't happened yet. */
const AHEAD = "3 4";

export function trend(): Chart {
  // The picture is hidden from screen readers. The summary, the line names and the table say the same thing better.
  const picture = svg("svg", { "aria-hidden": "true" }), lines = html("ul", { class: "lines" });
  const element = html("div", { class: "trend" }, picture, lines);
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

  const chart: Chart = {
    element,
    resize: shown => chart.draw(shown),
    draw({ answer, format, kept, pick, extras, label: meaning }) {
      const { dates, items, values, projected } = answer, width = items.length, last = projected - 1, latest = last * width, isAlone = width === 1 && !nameItem(items[0]!), key = explain(answer, extras, format, meaning, isAlone), look = chooseLooks(answer);

      lines.hidden = isAlone && !key.length;
      for (const key of labels.keys()) if (!items.some(item => (isOthers(item) ? "" : item.name) === key)) labels.delete(key);
      if (isAlone) lines.replaceChildren(...key); else arrange(lines, items.map((item, k) => {
        const others = isOthers(item), key = others ? "" : item.name;
        let label = labels.get(key);
        if (!label) {
          const sample = svg("svg", { "aria-hidden": "true" }, svg("line", { class: "path", x1: 1, x2: 27, y1: 6, y2: 6 }));
          labels.set(key, label = html("li", {}, choice("line-name", pick && !others ? () => pick(key) : undefined, tick(), sample, html("span", { class: "text" }))));
        }
        paint(label.querySelector("line")!, look[k]!);
        label.querySelector(".text")!.textContent = `${nameItem(item)}: ${readValue(answer, latest + k, format)}`;
        if (pick && !others) label.firstElementChild!.setAttribute("aria-pressed", String(kept.has(key)));
        return label;
      }));
      if (!isAlone) { lines.querySelectorAll(".key").forEach(old => old.remove()); lines.append(...key); }

      const wide = Math.max(picture.clientWidth, 160), ticks = scale(withExtras(values, extras), format), high = ticks.at(-1)!, low = ticks[0]!;
      const tickNames = ticks.map(format.short), left = Math.max(...tickNames.map(n => n.length)) * 7.5 + 8, right = wide - 6;
      const times = dates.map(d => Date.parse(d)), span = times.at(-1)! - times[0]!;
      const x = (d: number) => span ? left + (times[d]! - times[0]!) / span * (right - left) : (left + right) / 2;
      const y = (v: number) => TOP + (high - v) / (high - low) * (HEIGHT - TOP - BOTTOM);
      const ends: [number, string][] = span ? [[0, "start"], [dates.length - 1, "end"]] : [[0, "middle"]];
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      // A line on its own is shaded down to zero. More than one would hide each other.
      const { min, max, compare, ranges } = extras, isPlain = !min && !max && !compare && !ranges.length && projected === dates.length;
      const shaded = width === 1 && isPlain ? trace(answer, 0, x, y).area : "";
      const marked = width === 1 && dates.length > 1 ? dates.map((_, d) => d).filter(d => !Number.isNaN(values[d]!) && (dates.length <= FEW || d === last)) : [];
      const at = (d: number) => d * width, points = (from: number, low: (d: number) => number, high: (d: number) => number) => dates.slice(from).map((_, i): Point => [x(from + i), low(from + i), high(from + i)]);
      const behind = [
        // Where the target says the line should be.
        ...(min || max ? [svg("path", { class: "good", "data-decoration": true, d: band(points(0, d => min ? min(at(d)) : low, d => max ? max(at(d)) : high), y) })] : []),
        ...(projected < dates.length ? [svg("path", { class: "future", "data-decoration": true, d: `M${x(last).toFixed(1)} ${TOP}H${right}V${HEIGHT - BOTTOM}H${x(last).toFixed(1)}Z` })] : []),
        // A range starts from the last real number, because that one is known.
        ...ranges.filter(r => isKnown(r, answer)).map(({ low, high }, i) => svg("path", { class: rangeClass(i, ranges.length), "data-decoration": true, d: band(points(last, d => d === last ? values[at(d)]! : low(at(d)), d => d === last ? values[at(d)]! : high(at(d))), y) })),
        ...(compare ? between(points(0, d => compare.at(d), d => values[d]!), y) : []),
      ].filter(shape => shape.getAttribute("d"));
      const limits = [min, max].flatMap(limit => limit ? [svg("path", { class: "goal", d: across(points(0, () => 0, d => limit(at(d))), y) })] : []);
      picture.replaceChildren(
        ...(shaded ? [svg("path", { class: "area", "data-decoration": true, d: shaded })] : []),
        ...behind,
        ...ticks.flatMap((t, i) => [
          svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(t), y2: y(t) }),
          svg("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" }, tickNames[i]!)]),
        ...ends.map(([d, anchor]) => svg("text", { x: x(d), y: HEIGHT - 6, "text-anchor": anchor }, readDate(dates[d]!))),
        // The largest line is drawn last, so it's on top.
        ...items.map((_, k) => k).reverse().flatMap(k => {
          const { path, dots } = trace(answer, k, x, y, 0, projected), quiet = kept.size > 0 && !kept.has(nameItem(items[k]!));
          const later = projected < dates.length ? trace(answer, k, x, y, last, dates.length) : { path: "", dots: [] };
          const drawn = [path, later.path].map((d, i) => {
            const line = svg("path", { class: "path", d });
            paint(line, i && isAlone ? { ...look[k]!, dash: AHEAD } : look[k]!);
            if (quiet) line.style.strokeWidth = "1.25";
            return line;
          });
          dots.push(...later.dots);
          return [...drawn.filter(line => line.getAttribute("d")), ...dots.map(([cx, cy]) => {
            const dot = svg("circle", { cx, cy, r: 3.5 });
            dot.style.fill = look[k]!.color;
            return dot;
          })];
        }),
        ...marked.map(d => svg("circle", { class: "mark", cx: x(d), cy: y(values[d]!), r: d === last ? 4.5 : 3 })),
        ...(compare ? [svg("path", { class: "goal", d: across(points(0, () => 0, d => compare.at(d)), y) })] : []),
        ...limits,
        // One line has a key that says this.
        ...(projected < dates.length && !isAlone ? [svg("text", { class: "note", x: right - 4, y: HEIGHT - BOTTOM - 6, "text-anchor": "end" }, "Projected")] : []));
    },
    summary({ answer: { dates, items, values, largerInOthers, projected }, format, label }) {
      const width = items.length, last = projected - 1, start = readDate(dates[0]!), end = readDate(dates[last]!);
      const now = values[last * width]!, before = values[0]!; // The largest comes first.
      if (Number.isNaN(now)) return `There is no data for ${end}.`;
      const name = nameItem(items[0]!), who = name ? `${name} is highest${largerInOthers ? " of those shown" : ""}, with ` : `${label}: `;
      let change = "";
      if (last > 0 && !Number.isNaN(before))
        change = now === before ? `, the same as in ${start}` : `, ${now > before ? "up" : "down"} from ${format.spoken(before)} in ${start}`;
      return `${who}${format.spoken(now)} in ${end}${change}.`;
    },
  };
  return chart;
}

function paint(line: SVGElement, { color, dash }: { color: string; dash: string }) {
  line.style.stroke = color;
  line.style.strokeDasharray = dash;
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
  // One date on its own gets a little width, so it can be seen.
  return found.map(run => run.length > 1 ? run : [[run[0]![0] - 13, run[0]![1], run[0]![2]], [run[0]![0] + 13, run[0]![1], run[0]![2]]]);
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
  return [svg("path", { class: "over", "data-decoration": true, d: above }), ...striped(below)];
}
function striped(d: string) {
  const stripes = textured("series-2", d);
  stripes.classList.add("on");
  return [svg("path", { class: "under", "data-decoration": true, d }), stripes];
}

const isKnown = ({ low, high }: Extras["ranges"][number], { values }: Answer) => values.some((_, at) => !Number.isNaN(low(at) + high(at)));
const rangeClass = (i: number, count: number) => i || count === 1 ? "range inner" : "range";

/** What the lines and shading mean. Many lines already have their names beside them, so only the target is added. */
function explain(answer: Answer, { min, max, compare, ranges }: Extras, format: Format, label: string, isAlone: boolean) {
  const { values, projected, dates } = answer;
  if (!min && !max && !compare && projected === dates.length) return [];
  const last = projected - 1, box = "M0 0H28V12H0Z", name = compare && lower(compare.label);
  const line = (dash?: string) => { const made = svg("line", { class: dash === undefined ? "goal" : "path", x1: 1, x2: 27, y1: 6, y2: 6 }); if (dash !== undefined) paint(made, { color: "var(--series-1)", dash }); return [made]; };
  const entry = (sample: SVGElement[], text: string) => html("li", { class: "line-name key" }, svg("svg", { "aria-hidden": "true" }, ...sample), html("span", {}, text));
  const fill = (kind: string) => [svg("path", { class: kind, "data-decoration": true, d: box })];
  const now = (projected - 1) * (values.length / dates.length);
  const target = [...([["Minimum", min], ["Maximum", max]] as const).flatMap(([name, limit]) => limit ? [entry(line(), `${name}: ${format.short(limit(now))}`)] : []), ...(min || max ? [entry(fill("good"), "On target")] : [])];
  if (!isAlone) return target;
  return [
    entry(line(""), `${label}: ${format.short(values[last]!)}`),
    ...(compare ? [entry(line(), `${compare.label}: ${format.short(compare.at(last))}`), entry(fill("over"), `Above ${name}`), entry(striped(box), `Below ${name}`)] : []),
    ...target,
    ...(projected < dates.length ? [entry(line(AHEAD), `Projected: ${format.short(values.at(-1)!)}`)] : []),
    ...ranges.flatMap((range, i) => isKnown(range, answer) ? [entry(fill(rangeClass(i, ranges.length)), `${range.level}% range`)] : []),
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
