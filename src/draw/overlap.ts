// The overlap donut: how much two or three groups share. The area of every piece matches its number.
import { arrange, choice, html, newId, svg, tick } from "./dom.ts";
import type { Chart } from "./view.ts";
import { nameItem, readValue } from "./words.ts";

const TURN = 2 * Math.PI;
/** Shared pieces reach only this much of the way out, by area. So they look different even without color. */
const SHORT = 0.8;
/** Said of a group that is only ever found with others. */
const ALONE = "none alone";
/** Sets are written as bits: 1, 2 and 4 are the groups, 3 is the first two together, and so on. This is their order around the ring. */
const RING = { 2: [1, 2], 3: [1, 3, 2, 6, 4, 5] }, HOME = { 2: [180, 0], 3: [-150, -90, -30, 30, 90, 150] };
const isOne = (set: number) => (set & set - 1) === 0;

/** A piece of the ring, from one angle to another. */
export type Piece = { set: number; from: number; to: number; outer: number };
export type Layout = { hole: number; pieces: Piece[]; /** Where a group's name goes when it has no piece of its own. */ gaps: { set: number; angle: number; radius: number }[] };

/** Places every piece. `amounts` holds a number for each set, and the largest circle that fits has this radius. */
export function layOut(amounts: number[], groups: 2 | 3, radius: number): Layout {
  const all = 2 ** groups - 1, middle = amounts[all] ?? 0, ring = RING[groups], drawn = ring.filter(set => amounts[set]! > 0);
  // A group found only in the middle leaves its part of the ring open.
  const isBare = (set: number) => middle > 0 && drawn.length > 0 && isOne(set) && !drawn.some(d => d & set);
  const open = 1 - ring.filter(isBare).length / groups, share = (set: number) => amounts[set]! / (isOne(set) ? 1 : SHORT);
  const total = drawn.reduce((sum, set) => sum + share(set), 0);
  const each = radius ** 2 / (middle + (total && total / open)), hole = Math.sqrt(each * middle), depth = total && each * total / open;

  let at = 0;
  const places = new Map(ring.map(set => {
    const from = at;
    at += amounts[set]! > 0 ? TURN * open * share(set) / total : isBare(set) ? TURN / groups : 0;
    return [set, { from, to: at }];
  }));
  // Turned so that each piece is as close as it can be to its usual place.
  const pull = drawn.reduce(([x, y], set) => {
    const { from, to } = places.get(set)!, off = HOME[groups][ring.indexOf(set)]! / 360 * TURN - (from + to) / 2;
    return [x + amounts[set]! * Math.cos(off), y + amounts[set]! * Math.sin(off)] as const;
  }, [0, 0] as readonly [number, number]);
  const turn = Math.atan2(pull[1], pull[0]);
  return {
    hole,
    pieces: drawn.map(set => ({ set, from: places.get(set)!.from + turn, to: places.get(set)!.to + turn, outer: Math.sqrt(hole ** 2 + depth * (isOne(set) ? 1 : SHORT)) })),
    gaps: ring.filter(set => isOne(set) && !(amounts[set]! > 0)).map(set => ({
      set, angle: drawn.length ? (places.get(set)!.from + places.get(set)!.to) / 2 + turn : HOME[groups][ring.indexOf(set)]! / 360 * TURN,
      radius: isBare(set) || !drawn.length ? hole : radius,
    })),
  };
}

const n = (value: number) => +value.toFixed(2);
const circle = (r: number, way: 0 | 1) => `M${n(r)} 0A${n(r)} ${n(r)} 0 1 ${way} ${n(-r)} 0A${n(r)} ${n(r)} 0 1 ${way} ${n(r)} 0Z`;
function outline({ from, to, outer }: Piece, hole: number) {
  if (to - from > TURN - 0.0005) return circle(outer, 1) + (hole ? circle(hole, 0) : "");
  const at = (r: number, angle: number) => `${n(r * Math.cos(angle))} ${n(r * Math.sin(angle))}`, large = to - from > Math.PI ? 1 : 0;
  return `M${at(hole, from)}L${at(outer, from)}A${n(outer)} ${n(outer)} 0 ${large} 1 ${at(outer, to)}L${at(hole, to)}A${n(hole)} ${n(hole)} 0 ${large} 0 ${at(hole, from)}Z`;
}
/** Every piece that's drawn, the middle included. */
const outlines = ({ hole, pieces }: Layout, all: number) => [
  ...pieces.map(piece => ({ set: piece.set, path: outline(piece, hole) })), ...(hole ? [{ set: all, path: circle(hole, 1) }] : [])];

export function overlap(groups: string[]): Chart {
  const count = groups.length as 2 | 3, all = 2 ** count - 1;
  const paint = (set: number) => set === all ? "ink" : isOne(set) ? `series-${Math.log2(set) + 1}` : "others";
  // The picture is hidden from screen readers. The buttons, the summary and the table say the same thing better.
  const picture = svg("svg", { "aria-hidden": "true" }), list = html("ul", { class: "lines" }), element = html("div", { class: "overlap" }, picture, list);
  const rows = new Map<string, { item: HTMLElement; words: HTMLElement; id: string }>();

  /** A small donut with one piece filled in, so a name can be matched to its piece without color. */
  function icon(set: number) {
    const parts = outlines(layOut(Array.from({ length: all + 1 }, () => 1), count, 11), all).sort((a, b) => Number(a.set === set) - Number(b.set === set));
    return svg("svg", { "aria-hidden": "true", viewBox: "-12 -12 24 24" }, ...parts.map(part => {
      const path = svg("path", { d: part.path, "data-decoration": part.set !== set });
      path.style.fill = `var(--${part.set === set ? paint(set) : "line"})`; path.style.stroke = "var(--background)";
      return path;
    }));
  }

  const chart: Chart = {
    element,
    resize: shown => chart.draw(shown),
    draw({ answer, format, kept, pick }) {
      const { items, values } = answer, sets = items.map(item => setOf(item, groups));
      const keys = items.map(nameItem);
      for (const key of rows.keys()) if (!keys.includes(key)) rows.delete(key);
      arrange(list, keys.map((key, k) => {
        let row = rows.get(key);
        if (!row) {
          const words = html("span", { class: "text" }), id = newId(), body = choice("line-name", pick && (() => pick(key)), tick(), icon(sets[k]!), words);
          body.id = id;
          rows.set(key, row = { item: html("li", {}, body), words, id });
        }
        row.words.textContent = `${key}: ${readValue(answer, k, format)}`;
        if (pick) row.item.firstElementChild!.setAttribute("aria-pressed", String(kept.has(key)));
        return row.item;
      }));

      const amounts = Array.from({ length: all + 1 }, () => 0);
      sets.forEach((set, k) => { if (set) amounts[set] = values[k]! || 0; });
      const canDraw = amounts.every(v => v >= 0) && amounts.some(v => v > 0);
      picture.toggleAttribute("hidden", !canDraw);
      if (!canDraw) return;

      // Everything follows the reader's text size, so labels never outgrow the space they're given.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), wide = Math.max(picture.clientWidth, 160), high = 17 * rem;
      const width = measure(getComputedStyle(picture).fontFamily, rem), names = Math.max(...[...groups, ALONE].map(name => width(name, 0.875)));
      // The ring gives up some room to long names, but only so much.
      const radius = Math.max(4.5 * rem, Math.min(high / 2 - 2.5 * rem, wide / 2 - names - 1.25 * rem)), layout = layOut(amounts, count, radius), { hole, pieces, gaps } = layout;
      const say = (set: number) => { const k = sets.indexOf(set); return k < 0 ? "" : format.short(values[k]!); };
      const labels: SVGElement[] = [], outside: { angle: number; radius: number; lines: string[]; soft?: boolean }[] = [];
      const write = (x: number, y: number, text: string, color: string, { size = 0.875, bold = false, anchor = "middle" } = {}) => {
        const label = svg("text", { x: n(x), y: n(y + size * rem * 0.35), "text-anchor": anchor }, text);
        label.style.fill = `var(--${color})`; label.style.fontSize = `${size}rem`; label.style.fontWeight = bold ? "700" : "400";
        labels.push(label);
      };

      for (const { set, from, to, outer } of pieces) {
        const angle = (from + to) / 2, middle = (hole + outer) / 2, text = say(set), fits = outer - hole > 1.5 * rem && 2 * middle * Math.sin(Math.min(Math.PI / 2, (to - from) / 2)) > width(text, 1) && (outer - hole > width(text, 1) || Math.abs(Math.cos(angle)) < 0.5);
        if (fits) write(middle * Math.cos(angle), middle * Math.sin(angle), text, `on-${paint(set)}`, { size: 1, bold: true });
        const name = isOne(set) ? groups[Math.log2(set)]! : "";
        if (name || !fits) outside.push({ angle, radius: outer, lines: [name, fits ? "" : text].filter(Boolean) });
      }
      for (const { set, angle, radius } of gaps) outside.push({ angle, radius, lines: [groups[Math.log2(set)]!, amounts.some((v, s) => v > 0 && s & set) ? ALONE : "none"], soft: true });
      if (hole) {
        const word = count === 2 ? "Both" : "All 3", text = say(all);
        if (hole > 1.75 * rem && 2 * hole * 0.8 > Math.max(width(text, 1.125), width(word, 0.875))) { write(0, -0.6 * rem, word, "background"); write(0, 0.6 * rem, text, "background", { size: 1.125, bold: true }); }
        else if (hole > 0.75 * rem && 2 * hole * 0.9 > width(text, 0.875)) write(0, 0, text, "background", { bold: true });
      }
      spread(outside, 2.4 * rem / (radius + rem));
      for (const { angle, radius, lines, soft } of outside) {
        const across = Math.cos(angle), x = (radius + (0.8 + Math.abs(across) * 0.3) * rem) * across, y = (radius + rem) * Math.sin(angle), anchor = across > 0.35 ? "start" : across < -0.35 ? "end" : "middle";
        const room = anchor === "middle" ? wide - 2 * Math.abs(x) : wide / 2 - Math.abs(x);
        // Labels grow away from the ring.
        const top = y + (Math.sin(angle) < -0.35 ? -(lines.length - 1) : Math.sin(angle) > 0.35 ? 0 : -(lines.length - 1) / 2) * 1.1 * rem;
        lines.forEach((line, i) => write(x, top + i * 1.1 * rem, shorten(line, text => width(text, 0.875) <= room), soft ? "soft" : "ink", { bold: !soft && i === 0, anchor }));
      }

      const paths = outlines(layout, all).map(({ set, path }) => {
        const key = keys[sets.indexOf(set)]!, chosen = kept.has(key);
        const piece = svg("path", { d: path, class: chosen ? "piece chosen" : "piece" }, svg("title", {}, `${key}: ${say(set)}`));
        piece.style.fill = `var(--${paint(set)})`;
        // For people who point. Everyone else has the button of the same name.
        if (pick) { piece.dataset.twin = rows.get(key)!.id; piece.addEventListener("click", () => pick(key)); }
        return { piece, chosen };
      });
      picture.setAttribute("viewBox", `${n(-wide / 2)} ${n(-high / 2)} ${n(wide)} ${n(high)}`);
      // Chosen pieces are drawn last, so their outline is on top.
      picture.replaceChildren(...paths.sort((a, b) => Number(a.chosen) - Number(b.chosen)).map(p => p.piece), ...labels);
    },
    summary({ answer: { items, values }, format }) {
      const known = items.map((item, k) => ({ name: nameItem(item), set: setOf(item, groups), value: values[k]! })).filter(i => !Number.isNaN(i.value));
      if (known.some(i => i.value < 0)) return "Some of these are below zero, so they can't be drawn as pieces. The table has them all.";
      const inside = known.filter(i => i.set), add = (some: typeof known) => some.reduce((sum, i) => sum + i.value, 0), total = add(inside), none = known.find(i => !i.set);
      if (!total) return "Everything here is zero.";
      const top = inside.reduce((a, b) => b.value > a.value ? b : a), shared = add(inside.filter(i => !isOne(i.set)));
      return [`Largest: ${top.name}, with ${format.spoken(top.value)} of ${format.spoken(total)}.`,
        shared ? `${upper(format.spoken(shared))} ${count === 2 ? "is in both" : "is in more than one"}.` : "Nothing is in more than one.",
        none && none.value > 0 && `Another ${format.spoken(none.value)} is in none of them, so it isn't drawn.`].filter(Boolean).join(" ");
    },
  };
  return chart;
}

const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** Which groups a name stands for, as bits. */
const setOf = (item: { groups?: string[] } | { others: number }, groups: string[]) => "others" in item ? 0 : (item.groups ?? []).reduce((set, group) => set | 1 << groups.indexOf(group), 0);

/** Says how wide some bold text will be, in pixels, for a size in rem. */
function measure(font: string, rem: number) {
  const pen = document.createElement("canvas").getContext("2d")!;
  return (text: string, size: number) => { pen.font = `700 ${size * rem}px ${font}`; return pen.measureText(text).width * 1.03; };
}
function shorten(text: string, fits: (text: string) => boolean) {
  if (fits(text)) return text;
  let end = text.length - 1;
  while (end > 1 && !fits(`${text.slice(0, end)}…`)) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Moves labels apart until none are closer than this angle. */
function spread(labels: { angle: number }[], least: number) {
  for (let i = 0; i < 60; i++) for (const [k, a] of labels.entries()) for (const b of labels.slice(k + 1)) {
    const apart = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
    if (Math.abs(apart) >= least) continue;
    const step = (least - Math.abs(apart)) / 2 * (apart < 0 ? -1 : 1);
    a.angle -= step; b.angle += step;
  }
}
