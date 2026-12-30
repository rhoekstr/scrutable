import { isOthers, type Answer } from "../data/answer.ts";
import { readDate, type Format } from "../data/format.ts";
import { DASHES } from "../look/theme.ts";
import { arrange, choice, html, svg, tick } from "./dom.ts";
import type { Chart } from "./view.ts";
import { nameItem, readValue } from "./words.ts";

const TOP = 12, BOTTOM = 26, HEIGHT = 240;
/** With this many dates or fewer, a line on its own gets a dot at each one. */
const FEW = 12;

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
    draw({ answer, format, kept, pick }) {
      const { dates, items, values } = answer, width = items.length, latest = (dates.length - 1) * width, look = chooseLooks(answer);

      lines.hidden = width === 1 && !nameItem(items[0]!);
      for (const key of labels.keys()) if (!items.some(item => (isOthers(item) ? "" : item.name) === key)) labels.delete(key);
      arrange(lines, items.map((item, k) => {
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

      const wide = Math.max(picture.clientWidth, 160), ticks = scale(values, format), high = ticks.at(-1)!, low = ticks[0]!;
      const tickNames = ticks.map(format.short), left = Math.max(...tickNames.map(n => n.length)) * 7.5 + 8, right = wide - 6;
      const times = dates.map(d => Date.parse(d)), span = times.at(-1)! - times[0]!;
      const x = (d: number) => span ? left + (times[d]! - times[0]!) / span * (right - left) : (left + right) / 2;
      const y = (v: number) => TOP + (high - v) / (high - low) * (HEIGHT - TOP - BOTTOM);
      const ends: [number, string][] = span ? [[0, "start"], [dates.length - 1, "end"]] : [[0, "middle"]];
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      // A line on its own is shaded down to zero. More than one would hide each other.
      const shaded = width === 1 ? trace(answer, 0, x, y).area : "";
      const marked = width === 1 && dates.length > 1 ? dates.map((_, d) => d).filter(d => !Number.isNaN(values[d]!) && (dates.length <= FEW || d === dates.length - 1)) : [];
      picture.replaceChildren(
        ...(shaded ? [svg("path", { class: "area", "data-decoration": true, d: shaded })] : []),
        ...ticks.flatMap((t, i) => [
          svg("line", { class: "grid", "data-decoration": true, x1: left, x2: right, y1: y(t), y2: y(t) }),
          svg("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" }, tickNames[i]!)]),
        ...ends.map(([d, anchor]) => svg("text", { x: x(d), y: HEIGHT - 6, "text-anchor": anchor }, readDate(dates[d]!))),
        // The largest line is drawn last, so it's on top.
        ...items.map((_, k) => k).reverse().flatMap(k => {
          const { path, dots } = trace(answer, k, x, y), quiet = kept.size > 0 && !kept.has(nameItem(items[k]!));
          const line = svg("path", { class: "path", d: path });
          paint(line, look[k]!);
          if (quiet) line.style.strokeWidth = "1.25";
          return [...(path ? [line] : []), ...dots.map(([cx, cy]) => {
            const dot = svg("circle", { cx, cy, r: 3.5 });
            dot.style.fill = look[k]!.color;
            return dot;
          })];
        }),
        ...marked.map(d => svg("circle", { class: "mark", cx: x(d), cy: y(values[d]!), r: d === dates.length - 1 ? 4.5 : 3 })));
    },
    summary({ answer: { dates, items, values, largerInOthers }, format, label }) {
      const width = items.length, last = dates.length - 1, start = readDate(dates[0]!), end = readDate(dates[last]!);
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
function trace({ dates, items, values }: Answer, k: number, x: (d: number) => number, y: (v: number) => number) {
  const at = (d: number) => values[d * items.length + k] ?? NaN, dots: [number, number][] = [];
  let path = "", area = "";
  for (let d = 0; d < dates.length; d++) {
    if (Number.isNaN(at(d))) continue;
    const before = d > 0 && !Number.isNaN(at(d - 1)), after = !Number.isNaN(at(d + 1));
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
