// The overlap donut: how much two or three groups share. The area of every piece matches its number.
import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { arrange, choice, html, measure, newId, remOf, svg, tick } from "./dom.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { textured } from "./texture.ts";
import { spotFor } from "./tip.ts";
import type { Chart } from "./view.ts";
import { nameItem, readValue, upper } from "./words.ts";

const TURN = 2 * Math.PI;
/** Shared pieces reach only this much of the way out, by area. So they look different even without color. */
const SHORT = 0.8;
/** What a group with no piece of its own says: it's only ever found with others, its number is missing, or it's hidden. */
const ALONE = "none alone", NO_DATA = "No data", HIDDEN = "Hidden";
/** Sets are written as bits: 1, 2 and 4 are the groups, 3 is the first two together, and so on. This is their order around the ring. */
const RING = { 2: [1, 2], 3: [1, 3, 2, 6, 4, 5] }, HOME = { 2: [180, 0], 3: [-150, -90, -30, 30, 90, 150] };
const isOne = (set: number) => (set & set - 1) === 0;

/** A piece of the ring, from one angle to another. */
export type Piece = { set: number; from: number; to: number; outer: number };
export type Layout = { hole: number; pieces: Piece[]; /** Where a group's name goes when it has no piece of its own. */ gaps: { set: number; angle: number }[] };

/** Places every piece. `amounts` holds a number for each set, and the largest circle that fits has this radius. */
export function layOut(amounts: number[], groups: 2 | 3, radius: number): Layout {
  const middle = amounts[2 ** groups - 1]!, ring = RING[groups], drawn = ring.filter(set => amounts[set]! > 0);
  // A group found only in the middle leaves its part of the ring open.
  const isBare = (set: number) => middle > 0 && drawn.length > 0 && isOne(set) && !drawn.some(d => d & set);
  const open = 1 - ring.filter(isBare).length / groups, share = (set: number) => amounts[set]! / (isOne(set) ? 1 : SHORT);
  const around = drawn.reduce((sum, set) => sum + share(set), 0) / open;
  const each = radius ** 2 / (middle + around), hole = Math.sqrt(each * middle), depth = each * around;

  let at = 0;
  const places = new Map(ring.map((set, i) => {
    const from = at;
    at += amounts[set]! > 0 ? TURN * share(set) / around : isBare(set) ? TURN / groups : 0;
    return [set, { from, to: at, center: (from + at) / 2, home: HOME[groups][i]! / 360 * TURN }];
  }));
  // Turned so that each piece is as close as it can be to its usual place.
  const pull = drawn.reduce(([x, y], set) => {
    const { center, home } = places.get(set)!;
    return [x + amounts[set]! * Math.cos(home - center), y + amounts[set]! * Math.sin(home - center)] as const;
  }, [0, 0] as readonly [number, number]);
  const turn = Math.atan2(pull[1], pull[0]);
  return {
    hole,
    pieces: drawn.map(set => ({ set, from: places.get(set)!.from + turn, to: places.get(set)!.to + turn, outer: Math.sqrt(hole ** 2 + depth * (isOne(set) ? 1 : SHORT)) })),
    gaps: ring.filter(set => isOne(set) && !(amounts[set]! > 0)).map(set => {
      const { center, home } = places.get(set)!;
      return { set, angle: drawn.length ? center + turn : home };
    }),
  };
}

export type Label = { x: number; y: number; text: string; color: string; size: number; bold: boolean; anchor: "start" | "middle" | "end" };
/** The space for labels, in pixels. `width` says how wide some text is, for a size in rem. */
export type Space = { wide: number; high: number; rem: number; width(text: string, size: number, bold?: boolean): number };
/** Sizes of text, and the height of a line, in rem. */
const SMALL = 0.875, LARGE = 1, LINE = 1.1;

/** How large the ring can be. It gives up some room to long names, but only so much. On a very narrow screen it takes what there is. */
export function ringSize(names: string[], { wide, high, rem, width }: Space) {
  const longest = Math.max(width(ALONE, SMALL), ...names.map(name => width(name, SMALL, true)));
  return Math.max(rem, Math.min(high / 2 - 2.7 * rem, wide / 2 - 1.25 * rem, Math.max(4 * rem, wide / 2 - longest - 1.25 * rem)));
}

/**
 * Chooses the labels and where they go. A number goes inside its piece if it fits, and names go outside.
 * Outside labels never cover each other or leave the picture. One that can't fit is left out, because the buttons have them all.
 */
export function placeLabels({ hole, pieces, gaps }: Layout, words: { name(set: number): string; amount(set: number): string; gap(set: number): string; color(set: number): string }, radius: number, { wide, high, rem, width }: Space): Label[] {
  const labels: Label[] = [], all = words.name(4) ? 7 : 3;
  const inside = (x: number, y: number, text: string, color: string, size: number, bold = true) => labels.push({ x, y, text, color, size, bold, anchor: "middle" });
  /** What goes under the name, best first. Each one is a list of lines. */
  type Outside = { angle: number; name: string; notes: string[][]; soft: boolean };
  const outside: Outside[] = [];

  for (const { set, from, to, outer } of pieces.toSorted((a, b) => b.to - b.from - (a.to - a.from))) {
    const angle = (from + to) / 2, middle = (hole + outer) / 2, depth = outer - hole, amount = words.amount(set), long = width(amount, LARGE, true);
    const across = 2 * middle * Math.sin(Math.min(Math.PI, to - from) / 2), upright = Math.abs(Math.cos(angle)) < 0.5;
    // The text's box has to fit across its piece, whichever way the piece points.
    const fits = depth > 1.5 * rem && across > Math.hypot(long, 0.75 * rem) && (depth > long || upright);
    if (fits) inside(middle * Math.cos(angle), middle * Math.sin(angle), amount, `on-${words.color(set)}`, LARGE);
    const name = isOne(set) ? words.name(set) : "";
    // Without "alone", a group's own piece would look like everyone in the group.
    if (name) outside.push({ angle, name, notes: fits ? [["alone"]] : [[`${amount} alone`], [amount, "alone"], ["alone"]], soft: false });
    else if (!fits) outside.push({ angle, name, notes: [[amount]], soft: false });
  }
  if (hole) {
    const word = all === 3 ? "Both" : "All 3", amount = words.amount(all), color = words.color(all) === "ink" ? "background" : `on-${words.color(all)}`;
    if (hole > 1.75 * rem && 1.6 * hole > Math.max(width(amount, 1.125, true), width(word, SMALL))) {
      inside(0, -0.6 * rem, word, color, SMALL, false);
      inside(0, 0.6 * rem, amount, color, 1.125);
    } else {
      const size = [SMALL, 0.75].find(size => hole > 0.75 * rem && 2 * Math.sqrt(hole ** 2 - (0.4 * size * rem) ** 2) > width(amount, size, true));
      if (size) inside(0, 0, amount, color, size);
    }
  }
  for (const { set, angle } of gaps) outside.push({ angle, name: words.name(set), notes: [[words.gap(set)]], soft: true });

  // Names matter most, so they choose their places first.
  const taken: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const label of outside.sort((a, b) => Number(!a.name) - Number(!b.name))) search: for (const note of label.notes) for (const offset of OFFSETS) {
    const angle = label.angle + offset, across = Math.cos(angle), down = Math.sin(angle);
    const x = (radius + (0.8 + Math.abs(across) * 0.3) * rem) * across, anchor = across > 0.35 ? "start" : across < -0.35 ? "end" : "middle";
    const room = anchor === "middle" ? wide - 2 * Math.abs(x) : wide / 2 - Math.abs(x);
    const long = (text: string, bold: boolean) => width(text, SMALL, bold), isBold = !label.soft;
    // A name can be shortened, but a shortened number would be a different number.
    const name = shorten(label.name, text => long(text, isBold) <= room);
    if (label.name && !name || note.some(text => long(text, false) > room)) continue;
    const lines = [...(name ? [{ text: name, bold: isBold }] : []), ...note.map(text => ({ text, bold: false }))];
    // Labels grow away from the ring.
    const first = (radius + rem) * down - (lines.length - 1) * (down < -0.35 ? 1 : down > 0.35 ? 0 : 0.5) * LINE * rem;
    const most = Math.max(...lines.map(line => long(line.text, line.bold))), left = anchor === "start" ? x : anchor === "end" ? x - most : x - most / 2;
    const box = { left, right: left + most, top: first - LINE / 2 * rem, bottom: first + (lines.length - 0.5) * LINE * rem };
    if (box.top < -high / 2 || box.bottom > high / 2 || taken.some(t => t.left < box.right && box.left < t.right && t.top < box.bottom && box.top < t.bottom)) continue;
    taken.push(box);
    lines.forEach(({ text, bold }, i) => labels.push({ x, y: first + i * LINE * rem, text, color: label.soft ? "soft" : "ink", size: SMALL, bold, anchor }));
    break search;
  }
  return labels;
}
/** How far around the ring a label may move to find room, nearest first. */
const OFFSETS = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5];

/** The longest start of a name that fits, or nothing when only a few letters would. */
function shorten(name: string, fits: (text: string) => boolean) {
  if (!name || fits(name)) return name;
  let end = 0, over = name.length;
  while (over - end > 1) { const half = (end + over) >> 1; if (fits(`${name.slice(0, half).trimEnd()}…`)) end = half; else over = half; }
  return end < 4 ? "" : `${name.slice(0, end).trimEnd()}…`;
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

/** The answer, sorted into sets. The picture and the summary both use this, so they always agree. */
function read({ items, values, status }: Answer, groups: string[]) {
  const sets = items.map(item => isOthers(item) ? 0 : (item.groups ?? []).reduce((set, group) => set | 1 << groups.indexOf(group), 0));
  const amounts = Array.from({ length: 2 ** groups.length }, () => 0), missing = new Set<number>(), hidden = new Set<number>();
  sets.forEach((set, k) => { if (status[k] === STATUS.hidden) hidden.add(set); if (Number.isNaN(values[k]!)) missing.add(set); else amounts[set] = values[k]!; });
  // Set 0 is in none of the groups, so it's never drawn.
  const [none, ...inside] = amounts as [number, ...number[]], total = inside.reduce((sum, v) => sum + v, 0), isNegative = inside.some(v => v < 0);
  return { sets, amounts, missing, hidden, none, total, isNegative, canDraw: !isNegative && total > 0 };
}

/** How many steps a donut takes to its new shape. */
const STEPS = 12;
/** The picture's height, in rem. */
const HEIGHT = 17;

export function overlap({ groups }: { groups: string[] }): Chart {
  const count = groups.length as 2 | 3, all = 2 ** count - 1; // questionFor() refuses any other number.
  // The picture is hidden from screen readers. The buttons, the summary and the table say the same thing better.
  const picture = svg("svg", { "aria-hidden": "true", "data-grow": "out" }), list = html("ul", { class: "lines" }), element = html("div", { class: "overlap" }, picture, list);
  picture.style.height = `${HEIGHT}rem`;
  /** The amounts that are drawn now, to move from. */
  let drawnNow: number[] | undefined;
  const rows = new Map<string, { item: HTMLElement; words: HTMLElement; id: string; piece: SVGElement | null }>();

  /** A small donut with one piece filled in, so a name can be matched to its piece without color. It's too small for a pattern. */
  function icon(set: number) {
    const parts = outlines(layOut(Array.from({ length: all + 1 }, () => 1), count, 11), all).sort((a, b) => Number(a.set === set) - Number(b.set === set));
    return svg("svg", { "aria-hidden": "true", viewBox: "-12 -12 24 24" }, ...parts.map(part => {
      const isOn = part.set === set, path = svg("path", { d: part.path, class: isOn && "on", "data-decoration": !isOn });
      path.style.fill = "var(--line)"; path.style.stroke = "var(--background)";
      return path;
    }));
  }

  return {
    element,
    fitsWidth: true,
    pointed: {
      find(target, place) {
        const button = target.closest(".line-name") ?? list.querySelector(`#${CSS.escape(target.closest<SVGElement>("[data-twin]")?.dataset.twin ?? "none")}`);
        return button ? { ...spotFor(button, place), ...(place && { top: place.y, bottom: place.y }) } : undefined;
      },
    },
    draw({ answer, format, kept, pick, ink }, moves) {
      const { sets, amounts, missing, hidden, canDraw } = read(answer, groups), keys = answer.items.map(nameItem);
      /** The middle is black unless another chart gave it a color. */
      const look = (set: number) => { const found = ink(answer.items[sets.indexOf(set)]!); return set === all && found.color === "others" ? undefined : found; }, color = (set: number) => look(set)?.color ?? "ink";
      for (const key of rows.keys()) if (!keys.includes(key)) rows.delete(key);
      arrange(list, keys.map((key, k) => {
        let row = rows.get(key);
        if (!row) {
          const words = html("span", { class: "text" }), id = newId(), small = icon(sets[k]!), body = choice("line-name", pick && (() => pick(key)), tick(), small, words);
          body.id = id;
          rows.set(key, row = { item: html("li", {}, body), words, id, piece: small.querySelector(".on") });
        }
        if (row.piece) row.piece.style.fill = `var(--${color(sets[k]!)})`;
        row.words.textContent = `${key}: ${readValue(answer, k, format)}`;
        if (pick) row.item.firstElementChild!.setAttribute("aria-pressed", String(kept.has(key)));
        return row.item;
      }));
      picture.toggleAttribute("hidden", !canDraw);
      const from = drawnNow;
      drawnNow = canDraw ? amounts : undefined;
      if (!canDraw) return;

      // Everything follows the reader's text size, so labels never outgrow the space they're given.
      const rem = remOf(), wide = Math.max(picture.clientWidth, 160), high = HEIGHT * rem, pen = measure(picture);
      const space: Space = { wide, high, rem, width: (text, size, bold) => pen(text, size * rem, bold ? 700 : 400) }, radius = ringSize(groups, space);
      const layout = layOut(amounts, count, radius), amount = (set: number) => format.short(amounts[set]!);
      const labels = placeLabels(layout, {
        name: set => groups[Math.log2(set)] ?? "", amount, color,
        gap: set => hidden.has(set) ? HIDDEN : missing.has(set) ? NO_DATA : amounts.some((v, s) => v > 0 && s & set) ? ALONE : [...missing].some(s => s & set) ? NO_DATA : "none",
      }, radius, space);

      const paths = outlines(layout, all).map(({ set, path }) => {
        const key = keys[sets.indexOf(set)]!, chosen = kept.has(key);
        const piece = svg("path", { d: path, class: chosen ? "piece chosen" : "piece" });
        piece.style.fill = `var(--${color(set)})`;
        // For people who point. Everyone else has the button of the same name.
        if (pick) { piece.dataset.twin = rows.get(key)!.id; piece.addEventListener("click", () => pick(key)); }
        return { set, shapes: [piece, ...look(set) ? [textured(look(set)!.texture, path, chosen, look(set)!.isReused)] : []], chosen };
      });
      picture.setAttribute("viewBox", `${n(-wide / 2)} ${n(-high / 2)} ${n(wide)} ${n(high)}`);
      // Chosen pieces are drawn last, so their outline is on top.
      picture.replaceChildren(...paths.sort((a, b) => Number(a.chosen) - Number(b.chosen)).flatMap(p => p.shapes), ...labels.map(({ x, y, text, color, size, bold, anchor }) => {
        const label = svg("text", { x: n(x), y: n(y + size * rem * 0.35), "text-anchor": anchor }, text);
        // Keeps a number clear of the pattern under it.
        if (color.startsWith("on-")) label.style.setProperty("--halo", `var(--${color.slice(3)})`);
        label.style.fill = `var(--${color})`; label.style.fontSize = `${size}rem`; label.style.fontWeight = bold ? "700" : "400";
        return label;
      }));

      if (!moves) return;
      if (!from) { moves.add(() => () => { for (const part of picture.children) moveFrom(part, { transform: "scale(0)" }, GROW); }); return; }
      if (from.every((amount, set) => amount === amounts[set])) return;
      // Every step is a real donut, so the pieces always fit together on the way.
      const total = amounts.reduce((sum, v) => sum + v, 0), frames = Array.from({ length: STEPS }, (_, i) => new Map(outlines(layOut(amounts.map((to, set) => to && Math.max(total / 1e4, from[set]! + (to - from[set]!) * i / STEPS)), count, radius), all).map(({ set, path }) => [set, path])));
      for (const { set, shapes } of paths) {
        const steps = frames.map((frame, i) => ({ offset: i / STEPS, d: `path("${frame.get(set)}")` }));
        if (frames.every(frame => frame.has(set))) moves.add(() => () => { for (const shape of shapes) moveFrom(shape, steps, SHIFT); });
      }
    },
    summary({ answer, format }) {
      const { sets, amounts, missing, none, total, isNegative } = read(answer, groups), say = format.spoken;
      if (isNegative) return "Some of these are below zero, so they can't be drawn as pieces. The table has them all.";
      if (!total) return none ? `${upper(say(none))} is in none of them, so there's nothing to draw.` : missing.size ? "There's nothing to draw." : "Everything here is zero.";
      const top = amounts.indexOf(Math.max(...amounts.slice(1)), 1), isShared = (set: number) => set > 0 && !isOne(set);
      const shared = amounts.reduce((sum, v, set) => isShared(set) ? sum + v : sum, 0);
      return [`Largest: ${nameItem(answer.items[sets.indexOf(top)]!)}, with ${say(amounts[top]!)} of ${say(total)}.`,
        shared ? `${upper(say(shared))} is in ${count === 2 ? "both" : "more than one"}.` : ![...missing].some(isShared) && "Nothing is in more than one.",
        none && `${none > 0 ? `Another ${say(none)}` : upper(say(none))} is in none of them, so it isn't drawn.`].filter(Boolean).join(" ");
    },
  };
}
