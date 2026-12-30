import { readDate } from "../data/format.ts";
import { DASHES } from "../look/theme.ts";
import { arrange, html, svg } from "./dom.ts";
import type { Chart, Shown } from "./view.ts";

const TOP = 12, BOTTOM = 26, HEIGHT = 240;

/** Highest line first, by its latest number, with "All others" at the end. */
const order = ({ answer: { dates, names, values, hasOthers } }: Shown) => {
  const latest = (k: number) => { const v = values[(dates.length - 1) * names.length + k]!; return Number.isNaN(v) ? -Infinity : v; };
  const last = hasOthers ? names.length - 1 : -1;
  return names.map((_, k) => k).sort((a, b) => a === last ? 1 : b === last ? -1 : latest(b) - latest(a) || a - b);
};

export function trend(): Chart {
  // The picture is hidden from screen readers. The summary, the line names and the table say the same thing better.
  const picture = svg("svg", { "aria-hidden": "true" }), lines = html("ul", { class: "lines" });
  const element = html("div", { class: "trend" }, picture, lines), names = new Map<string, HTMLElement>();
  const used = new Map<string, number>();
  return {
    element, order,
    draw(shown) {
      const { answer, format, chosen, pick } = shown, { dates, values } = answer, width = answer.names.length;
      const ranked = order(shown), isOthers = (k: number) => answer.hasOthers && k === width - 1;
      // A line keeps its look for as long as it's on the chart.
      const looks = new Map<number, number>();
      for (const k of ranked) if (!isOthers(k)) looks.set(k, lookFor(answer.names[k]!, answer.names));
      const color = (k: number) => isOthers(k) ? "var(--others)" : `var(--series-${looks.get(k)! + 1})`;
      const dash = (k: number) => isOthers(k) ? "1 4" : DASHES[looks.get(k)!]!;

      lines.hidden = !answer.names[0];
      arrange(lines, ranked.map(k => {
        const name = answer.names[k]!, key = isOthers(k) ? "" : name;
        let item = names.get(key);
        if (!item) {
          const parts = [svg("svg", { "aria-hidden": "true" }, svg("line", { class: "path", "data-shape": true, x1: 1, x2: 27, y1: 6, y2: 6 })), html("span")];
          const body = pick && key ? html("button", { type: "button", class: "line-name" }, ...parts) : html("div", { class: "line-name" }, ...parts);
          if (pick && key) body.addEventListener("click", () => pick(key));
          names.set(key, item = html("li", {}, body));
        }
        const sample = item.querySelector("line")!;
        sample.style.stroke = color(k); sample.style.strokeDasharray = dash(k);
        item.querySelector("span")!.textContent = `${name}: ${format.short(values[(dates.length - 1) * width + k]!)}`;
        if (pick && key) item.firstElementChild!.setAttribute("aria-pressed", String(chosen.has(key)));
        return item;
      }));

      const wide = Math.max(picture.clientWidth, 160), ticks = scale(values), high = ticks.at(-1)!, low = ticks[0]!;
      const tickNames = ticks.map(t => format.short(t)), left = Math.max(...tickNames.map(n => n.length)) * 7.5 + 8, right = wide - 6;
      const x = (d: number) => dates.length === 1 ? (left + right) / 2 : left + d / (dates.length - 1) * (right - left);
      const y = (v: number) => TOP + (high - v) / (high - low || 1) * (HEIGHT - TOP - BOTTOM);
      picture.setAttribute("viewBox", `0 0 ${wide} ${HEIGHT}`);
      const ends = dates.length === 1 ? [0] : [0, dates.length - 1];
      picture.replaceChildren(
        ...ticks.flatMap((t, i) => [
          svg("line", { class: "grid", x1: left, x2: right, y1: y(t), y2: y(t) }),
          svg("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" }, tickNames[i]!)]),
        ...ends.map(d => svg("text", { x: x(d), y: HEIGHT - 6, "text-anchor": ends.length === 1 ? "middle" : d ? "end" : "start" }, readDate(dates[d]!))),
        ...ranked.toReversed().flatMap(k => {
          const { path, dots } = trace(values, k, width, dates.length, x, y);
          const line = svg("path", { class: "path", "data-shape": true, d: path });
          line.style.stroke = color(k); line.style.strokeDasharray = dash(k);
          if (chosen.size && !chosen.has(answer.names[k]!)) line.style.strokeWidth = "1.25";
          return [...(path ? [line] : []), ...dots.map(([cx, cy]) => { const dot = svg("circle", { class: "dot", "data-shape": true, cx, cy, r: 3.5 }); dot.style.fill = color(k); return dot; })];
        }));
    },
    summary({ answer: { dates, names, values, hasOthers }, format, label }) {
      const width = names.length, last = dates.length - 1, at = (d: number, k: number) => values[d * width + k]!;
      const known = names.map((_, k) => k).filter(k => !(hasOthers && k === width - 1) && !Number.isNaN(at(last, k)));
      if (!known.length) return values.every(Number.isNaN) ? "Nothing matches these filters." : `There is no data for ${readDate(dates[last]!)}.`;
      const top = known.reduce((a, b) => at(last, b) > at(last, a) ? b : a), now = at(last, top), before = at(0, top);
      const who = names[top] ? `${names[top]} is highest, with ` : `${label}: `;
      const change = last === 0 || Number.isNaN(before) ? "" : now === before ? `, the same as in ${readDate(dates[0]!)}` : `, ${now > before ? "up" : "down"} from ${format.spoken(before)} in ${readDate(dates[0]!)}`;
      return `${who}${format.spoken(now)} in ${readDate(dates[last]!)}${change}.`;
    },
  };

  /** Gives each name its own color and dashes, and frees them when the name leaves. */
  function lookFor(name: string, present: string[]) {
    for (const old of used.keys()) if (!present.includes(old)) used.delete(old);
    if (!used.has(name)) { const taken = [...used.values()]; used.set(name, DASHES.findIndex((_, i) => !taken.includes(i))); }
    return used.get(name)!;
  }
}

/** The line, broken where data is missing. A number with no neighbors becomes a dot. */
function trace(values: Float64Array, k: number, width: number, dates: number, x: (d: number) => number, y: (v: number) => number) {
  let path = ""; const dots: [number, number][] = [];
  for (let d = 0; d < dates; d++) {
    const v = values[d * width + k]!;
    if (Number.isNaN(v)) continue;
    const before = d > 0 && !Number.isNaN(values[(d - 1) * width + k]!), after = d < dates - 1 && !Number.isNaN(values[(d + 1) * width + k]!);
    if (!before && !after) dots.push([x(d), y(v)]);
    else path += `${before ? "L" : "M"}${x(d).toFixed(1)} ${y(v).toFixed(1)}`;
  }
  return { path, dots };
}

/** Three to six round numbers that always include zero. */
function scale(values: Float64Array): number[] {
  let low = 0, high = 0;
  for (const v of values) { if (v < low) low = v; if (v > high) high = v; }
  if (low === high) return [0, 1];
  const rough = (high - low) / 4, power = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].find(s => s * power >= rough)! * power;
  const first = Math.floor(low / step), last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
