// The overlap donut: how much two or three groups share. The area of every piece matches its number.
import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { keyList, px as n } from "./dial.ts";
import { arrange, choice, html, measure, newId, remOf, svg, tick, writePair } from "./dom.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { cornersOf, edgeOf, middleOf } from "./place.ts";
import { RIM, rim, textured } from "./texture.ts";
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

export type Label = { set: number; x: number; y: number; text: string; color: string; bold: boolean; anchor: "start" | "middle" | "end"; /** For the middle's number, when the middle is too small to hold it. */ hasPlate?: boolean };
/** Joins a label to its piece, from the angle where the piece is to the angle where the label is. */
export type Leader = { set: number; from: number; to: number };
/** The space for labels, in pixels. `width` says how wide some text is. */
export type Space = { wide: number; high: number; rem: number; width(text: string, bold?: boolean): number };
type Words = { name(set: number): string; amount(set: number): string; gap(set: number): string; color(set: number): string };
/** Sizes of text, and the height of a line, in rem. */
const SMALL = 0.875, LINE = 1.1;

/** How large the ring can be. It gives up some room to long names, but only so much. On a very narrow screen it takes what there is. */
export function ringSize(names: string[], notes: string[], { wide, high, rem, width }: Space) {
  const longest = Math.max(...notes.map(note => width(note)), ...names.map(name => width(name, true)));
  return Math.max(rem, Math.min(high / 2 - 2.7 * rem, wide / 2 - 1.25 * rem, Math.max(4 * rem, wide / 2 - longest - 1.25 * rem)));
}
/** Room between two labels side by side, in rem, so they never read as one. */
const APART = 0.75;
/** What a group's own piece says. Without "alone", it would look like everyone in the group. */
const alone = (amount: string) => `${amount} alone`;

/**
 * Chooses the labels and where they go. It's always the same: the middle's number is in the middle, and every other one is just outside its piece.
 * Outside labels never cover each other or leave the picture. One with no room there moves along the ring, and a line joins it to its piece.
 */
export function placeLabels({ hole, pieces, gaps }: Layout, words: Words, radius: number, { wide, high, rem, width }: Space): { labels: Label[]; leaders: Leader[] } {
  const labels: Label[] = [], leaders: Leader[] = [], all = words.name(4) ? 7 : 3;
  const outside = [
    ...pieces.map(({ set, from, to }) => ({ set, angle: (from + to) / 2, name: isOne(set) ? words.name(set) : "", note: isOne(set) ? alone(words.amount(set)) : words.amount(set), soft: false, share: to - from })),
    ...gaps.map(({ set, angle }) => ({ set, angle, name: words.name(set), note: words.gap(set), soft: true, share: 0 }))];
  if (hole) {
    const text = words.amount(all), hasRoom = 2 * Math.sqrt(Math.max(0, hole ** 2 - (0.4 * SMALL * rem) ** 2)) > width(text, true) + 0.25 * rem, color = words.color(all);
    labels.push({ set: all, x: 0, y: 0, text, color: !hasRoom ? "ink" : color === "ink" ? "background" : `on-${color}`, bold: true, anchor: "middle", ...(!hasRoom && { hasPlate: true }) });
  }

  // Names matter most, so they choose their places first. Then the largest pieces do.
  const taken: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const label of outside.sort((a, b) => Number(!a.name) - Number(!b.name) || b.share - a.share)) for (const offset of OFFSETS) {
    const angle = label.angle + offset, across = Math.cos(angle), down = Math.sin(angle);
    const x = (radius + (0.8 + Math.abs(across) * 0.3) * rem) * across, anchor = across > 0.35 ? "start" : across < -0.35 ? "end" : "middle";
    const room = anchor === "middle" ? wide - 2 * Math.abs(x) : wide / 2 - Math.abs(x);
    const isBold = !label.soft;
    // A name can be shortened, but a shortened number would be a different number.
    const name = shorten(label.name, text => width(text, isBold) <= room);
    if (label.name && !name || width(label.note) > room) continue;
    const lines = [...(name ? [{ text: name, bold: isBold }] : []), { text: label.note, bold: false }];
    // Labels grow away from the ring.
    const first = (radius + rem) * down - (lines.length - 1) * (down < -0.35 ? 1 : down > 0.35 ? 0 : 0.5) * LINE * rem;
    const most = Math.max(...lines.map(line => width(line.text, line.bold))), left = anchor === "start" ? x : anchor === "end" ? x - most : x - most / 2;
    const box = { left, right: left + most, top: first - LINE / 2 * rem, bottom: first + (lines.length - 0.5) * LINE * rem };
    if (box.top < -high / 2 || box.bottom > high / 2 || taken.some(t => t.left < box.right + APART * rem && box.left < t.right + APART * rem && t.top < box.bottom && box.top < t.bottom)) continue;
    taken.push(box);
    if (Math.abs(offset) > NEAR && !label.soft) leaders.push({ set: label.set, from: label.angle, to: angle });
    lines.forEach(({ text, bold }, i) => labels.push({ set: label.set, x, y: first + i * LINE * rem, text, color: label.soft ? "soft" : "ink", bold, anchor }));
    break;
  }
  return { labels, leaders };
}
/** How far around the ring a label may move to find room, nearest first. Past the second number, a line joins it to its piece. */
const OFFSETS = Array.from({ length: 31 }, (_, i) => Math.ceil(i / 2) * (i % 2 ? 0.1 : -0.1)), NEAR = 0.25;

/** The longest start of a name that fits, or nothing when only a few letters would. */
export function shorten(name: string, fits: (text: string) => boolean) {
  if (!name || fits(name)) return name;
  let end = 0, over = name.length;
  while (over - end > 1) { const half = (end + over) >> 1; if (fits(`${name.slice(0, half).trimEnd()}…`)) end = half; else over = half; }
  if (/[\uD800-\uDBFF]/.test(name[end - 1] ?? "")) end--; // An emoji is two of these, and half of one is an empty box.
  return end < 4 ? "" : `${name.slice(0, end).trimEnd()}…`;
}

const point = (r: number, angle: number) => `${n(r * Math.cos(angle))} ${n(r * Math.sin(angle))}`;
/** Covers a label, so all of it can be pressed. WCAG 2.5.8 asks for 24 pixels each way. */
function pressable(labels: Label[], { rem, width }: Space) {
  const wide = Math.max(24, ...labels.map(l => width(l.text, l.bold))), { x, anchor } = labels[0]!, high = Math.max(24, labels.length * LINE * rem), middle = (labels[0]!.y + labels.at(-1)!.y) / 2;
  return svg("rect", { class: "press", "data-decoration": true, x: n(anchor === "start" ? x : anchor === "end" ? x - wide : x - wide / 2), y: n(middle - high / 2), width: n(wide), height: n(high) });
}
/** The space between two pieces, in pixels. It's the thickness of their edges in the background color, and each is half inside its piece. */
const GAP = 2;
/** How far the middle of a border is from the real edge of its piece, in pixels. A piece's own area is exact, and its edge is drawn in the background color, for a gap between two pieces. */
const INSET = (GAP + RIM) / 2;
const circle = (r: number, way: 0 | 1) => `M${n(r)} 0A${n(r)} ${n(r)} 0 1 ${way} ${n(-r)} 0A${n(r)} ${n(r)} 0 1 ${way} ${n(r)} 0Z`;
function outline(piece: Piece, hole: number, inset: number) {
  const half = (piece.to - piece.from) / 2, middle = piece.from + half, outer = Math.max(piece.outer - inset, 0);
  if (2 * half > TURN - 0.0005) return circle(outer, 1) + (hole ? circle(hole + inset, 0) : "");
  // The straight sides move in by the same distance all along, so they turn more near the middle.
  const inner = Math.min(outer, hole ? hole + inset : inset / Math.sin(Math.min(half, Math.PI / 2))), turn = (r: number) => Math.max(0, half - (r > inset ? Math.asin(inset / r) : Math.PI / 2));
  const at = (r: number, side: 1 | -1) => point(r, middle + side * turn(r)), large = (r: number) => 2 * turn(r) > Math.PI ? 1 : 0;
  return `M${at(inner, -1)}L${at(outer, -1)}A${n(outer)} ${n(outer)} 0 ${large(outer)} 1 ${at(outer, 1)}L${at(inner, 1)}A${n(inner)} ${n(inner)} 0 ${large(inner)} 0 ${at(inner, -1)}Z`;
}
/** Every piece that's drawn, the middle included. */
const outlines = ({ hole, pieces }: Layout, all: number, inset = 0) => [
  ...pieces.map(piece => ({ set: piece.set, path: outline(piece, hole, inset) })), ...(hole ? [{ set: all, path: circle(Math.max(hole - inset, 0), 1) }] : [])];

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
const HEIGHT = 19;

export function overlap({ title, groups, list: hasList }: { title: string; groups: string[]; list?: boolean }): Chart {
  const count = groups.length as 2 | 3, all = 2 ** count - 1; // questionFor() refuses any other number.
  // Each piece is a button, together with its label. With a list, the buttons are there, and the picture is hidden from screen readers.
  const picture = svg("svg", { ...(hasList ? { "aria-hidden": "true" } : { role: "group", "aria-label": `Pieces: ${title}` }), "data-grow": "out" }), list = html("ul", { class: "lines" }), element = html("div", { class: "overlap" }, picture, hasList && list), key = keyList();
  /** The amounts that are drawn now, to move from. */
  let drawnNow: number[] | undefined;
  /** Each piece with its label, by its name. They stay the same elements, so focus does too. */
  const slices = new Map<string, SVGGElement>();
  /** Shows which piece has focus, with a ring around its label. A box around the whole piece would cover the numbers beside it. */
  const rings = ["halo", "focus"].map(name => svg("rect", { class: name, "data-decoration": true })), focus = svg("g", {}, ...rings);
  function markFocus() {
    const slice = picture.querySelector<SVGGElement>(".slice:focus-visible");
    focus.toggleAttribute("hidden", !slice);
    if (!slice) return;
    const { x, y, width, height } = (slice.querySelector<SVGGraphicsElement>(".press") ?? slice).getBBox();
    for (const ring of rings) for (const [name, value] of Object.entries({ x: x - 4, y: y - 1, width: width + 8, height: height + 2, rx: 4 })) ring.setAttribute(name, String(n(value)));
  }
  // The picture can't listen for focus itself, or Chromium would let a click on the space in it take focus.
  element.addEventListener("focusin", markFocus); element.addEventListener("focusout", markFocus);
  /** Layers of their own. If pieces moved to make room for these, focus would leave them for a moment, and close the tooltip. */
  const [gaps, around, within] = [svg("g"), svg("g"), svg("g")];
  let shown: { sets: number[]; keys: string[] } = { sets: [], keys: [] };
  const rows = new Map<string, { item: HTMLElement; words: HTMLElement; amount: HTMLElement; id: string; piece: SVGElement | null }>();

  /** A small donut with one piece filled in, so a name can be matched to its piece without color. It's too small for a pattern. */
  function icon(...sets: number[]) {
    const parts = outlines(layOut(Array.from({ length: all + 1 }, () => 1), count, 11), all).sort((a, b) => Number(sets.includes(a.set)) - Number(sets.includes(b.set)));
    return svg("svg", { "aria-hidden": "true", viewBox: "-12 -12 24 24" }, ...parts.map(part => {
      const isOn = sets.includes(part.set), path = svg("path", { d: part.path, class: isOn && "on", "data-decoration": !isOn });
      path.style.fill = "var(--line)"; path.style.stroke = "var(--background)";
      return path;
    }));
  }

  /** How many are in none of the groups. They have no piece, so this is where people choose them. */
  let none: { item: HTMLLIElement; words: HTMLElement } | undefined;
  function noneRow(amount: string, isChosen: boolean, act?: () => void) {
    if (!none) { const words = html("span"); none = { item: html("li", {}, choice("mark", act, tick(), icon(), words)), words }; }
    none.words.textContent = `None: ${amount}`;
    if (act) none.item.firstElementChild!.setAttribute("aria-pressed", String(isChosen));
    return none.item;
  }
  /** What the pieces without a name are. With a list, every piece has a name. */
  function drawKey(sets: number[], color: (set: number) => string, rest: HTMLLIElement[]) {
    const pairs = sets.filter(set => set !== all && !isOne(set)), painted = (icon: SVGElement, name: string) => { for (const on of icon.querySelectorAll<SVGElement>(".on")) on.style.fill = `var(--${name})`; return icon; };
    key.draw([...!hasList && sets.includes(all) ? [{ words: count === 2 ? "Both" : "All three", icon: painted(icon(all), color(all)) }] : [], ...!hasList && pairs.length ? [{ words: "Two groups", icon: painted(icon(...[3, 5, 6]), "others") }] : [], ...rest]);
  }

  return {
    element, key: key.list,
    fitsWidth: true,
    pointed: {
      find(target, place) {
        const row = target.closest(".line-name"), slice = target.closest<SVGElement>("[data-set]"), k = row ? [...list.children].indexOf(row.parentElement!) : slice ? shown.sets.indexOf(Number(slice.dataset.set)) : -1;
        if (k < 0) return;
        if (row) return { ...spotFor(row, place), k };
        // The piece and its label, because a pointer can be on either.
        const label = slice!.querySelector(".press"), clear = middleOf(cornersOf(picture.getBoundingClientRect()));
        return { d: 0, k, at: place, ...(shown.sets[k] !== all && { clear }), shape: [...edgeOf(slice!.querySelector<SVGPathElement>(".piece")!), ...(label ? cornersOf(label.getBoundingClientRect()) : [])] };
      },
    },
    draw({ answer, format, kept, pick, ink, tall }, moves) {
      const { sets, amounts, missing, hidden, canDraw } = read(answer, groups), keys = answer.items.map(nameItem);
      // It stays while it's chosen, even at zero, so it can be turned off again.
      const noneAt = sets.indexOf(0), noneKey = keys[noneAt], rest = noneKey !== undefined && (amounts[0] || hidden.has(0) || kept.has(noneKey)) ? [noneRow(readValue(answer, noneAt, format), kept.has(noneKey), pick && (() => pick(noneKey)))] : [];
      /** The middle is black unless another chart gave it a color. */
      const look = (set: number) => { const found = ink(answer.items[sets.indexOf(set)]!); return set === all && found.color === "others" ? undefined : found; }, color = (set: number) => look(set)?.color ?? "ink";
      shown = { sets, keys };
      for (const key of rows.keys()) if (!keys.includes(key)) rows.delete(key);
      if (hasList) arrange(list, keys.map((key, k) => {
        let row = rows.get(key);
        if (!row) {
          const words = html("span", { class: "text" }), amount = html("strong"), id = newId(), small = icon(sets[k]!), body = choice("line-name", pick && (() => pick(key)), tick(), small, words, amount);
          body.id = id;
          rows.set(key, row = { item: html("li", {}, body), words, amount, id, piece: small.querySelector(".on") });
        }
        if (row.piece) row.piece.style.fill = `var(--${color(sets[k]!)})`;
        writePair(row.words, row.amount, key, readValue(answer, k, format));
        if (pick) row.item.firstElementChild!.setAttribute("aria-pressed", String(kept.has(key)));
        return row.item;
      }));
      picture.toggleAttribute("hidden", !canDraw);
      const from = drawnNow;
      drawnNow = canDraw ? amounts : undefined;
      if (!canDraw) { drawKey([], color, rest); return; }

      picture.style.height = `${HEIGHT * tall}rem`;
      // Everything follows the reader's text size, so labels never outgrow the space they're given.
      const rem = remOf(), wide = Math.max(picture.clientWidth, 160), high = HEIGHT * tall * rem, pen = measure(picture);
      const space: Space = { wide, high, rem, width: (text, bold) => pen(text, SMALL * rem, bold ? 700 : 400) }, amount = (set: number) => format.short(amounts[set]!), radius = ringSize(groups, [ALONE, ...groups.map((_, i) => alone(amount(1 << i)))], space);
      const layout = layOut(amounts, count, radius), { labels, leaders } = placeLabels(layout, {
        name: set => groups[Math.log2(set)] ?? "", amount, color,
        gap: set => hidden.has(set) ? HIDDEN : missing.has(set) ? NO_DATA : amounts.some((v, s) => v > 0 && s & set) ? ALONE : [...missing].some(s => s & set) ? NO_DATA : "none",
      }, radius, space);

      const written = (set: number) => labels.filter(l => l.set === set).flatMap(({ x, y, text, color, bold, anchor, hasPlate }) => {
        const label = svg("text", { x: n(x), y: n(y + SMALL * rem * 0.35), "text-anchor": anchor }, text), half = space.width(text, bold) / 2 + 0.3 * rem;
        // Keeps a number clear of the pattern under it.
        if (color.startsWith("on-")) label.style.setProperty("--halo", `var(--${color.slice(3)})`);
        label.style.fill = `var(--${color})`; label.style.fontSize = `${SMALL}rem`; label.style.fontWeight = bold ? "700" : "400";
        return hasPlate ? [svg("rect", { class: "plate", "data-decoration": true, x: n(-half), y: n(-0.7 * rem), width: n(2 * half), height: n(1.4 * rem), rx: n(0.3 * rem) }), label] : [label];
      });
      drawKey(layout.pieces.map(p => p.set).concat(layout.hole ? all : []), color, rest);
      const rims = new Map(outlines(layout, all, INSET).map(({ set, path }) => [set, path]));
      const edge = radius + 0.2 * rem, paths = outlines(layout, all).map(({ set, path }) => {
        const key = keys[sets.indexOf(set)]!, chosen = kept.has(key), piece = svg("path", { d: path, class: chosen ? "piece chosen" : "piece" }), joins = leaders.filter(l => l.set === set);
        piece.style.fill = `var(--${color(set)})`;
        const shapes = [piece, ...look(set) ? [textured(look(set)!.texture, path, chosen, look(set)!.isReused)] : [], rim(color(set), rims.get(set)!)], words = written(set), outer = layout.pieces.find(p => p.set === set)?.outer ?? 0;
        let slice = slices.get(key);
        if (!slice) {
          slices.set(key, slice = svg("g", { class: "slice", "data-set": set }));
          if (pick) slice.addEventListener("click", () => pick(key));
          if (pick && !hasList) {
            slice.setAttribute("role", "button"); slice.setAttribute("tabindex", "0");
            slice.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (!event.repeat) pick(key); } });
          }
        }
        if (pick && !hasList) { slice.setAttribute("aria-pressed", String(chosen)); slice.setAttribute("aria-label", isOne(set) ? `${groups[Math.log2(set)]!}, ${alone(format.short(amounts[set]!))}` : `${key}: ${format.short(amounts[set]!)}`); }
        else if (pick) slice.dataset.twin = rows.get(key)!.id;
        // Room to press a label, or a piece too thin to hit.
        const press = words.length ? [pressable(labels.filter(l => l.set === set), space)] : [];
        slice.replaceChildren(...press, ...shapes, ...joins.map(({ from, to }) => svg("path", { class: "leader", "data-decoration": true, d: `M${point(outer, from)}L${point(edge, from)}A${n(edge)} ${n(edge)} 0 0 ${to > from ? 1 : 0} ${point(edge, to)}L${point(radius + 0.5 * rem, to)}` })), ...words.flatMap(word => [" ", word])); // The space keeps a name and its number apart in what's read.
        return { set, key, shapes, slice, path, chosen };
      });
      for (const key of slices.keys()) if (!paths.some(p => p.key === key)) slices.delete(key);
      picture.setAttribute("viewBox", `${n(-wide / 2)} ${n(-high / 2)} ${n(wide)} ${n(high)}`);
      // The largest numbers' order changes with every filter, so pieces stay in the order of their sets. Outlines of the chosen ones go on top.
      const inOrder = paths.toSorted((a, b) => a.set - b.set), [ring, middle] = [inOrder.filter(p => p.set !== all), inOrder.filter(p => p.set === all)];
      const outlined = (some: typeof paths) => some.filter(p => p.chosen).map(p => { const line = svg("path", { class: "outlined", d: p.path, "data-decoration": true }); p.shapes.push(line); return line; });
      // The middle goes last, so nothing covers its number.
      gaps.replaceChildren(...layout.gaps.flatMap(({ set }) => written(set))); around.replaceChildren(...outlined(ring)); within.replaceChildren(...outlined(middle));
      arrange(picture, [...ring.map(p => p.slice), gaps, around, ...middle.map(p => p.slice), within, focus]);
      markFocus();

      if (!moves) return;
      if (!from) { moves.add(() => () => { for (const part of picture.children) moveFrom(part, { transform: "scale(0)" }, GROW); }); return; }
      if (from.every((amount, set) => amount === amounts[set])) return;
      // Every step is a real donut, so the pieces always fit together on the way.
      const total = amounts.reduce((sum, v) => sum + v, 0), on = Array.from({ length: STEPS }, (_, i) => layOut(amounts.map((to, set) => to && Math.max(total / 1e4, from[set]! + (to - from[set]!) * i / STEPS)), count, radius)), [frames, edges] = [0, INSET].map(inset => on.map(layout => new Map(outlines(layout, all, inset).map(({ set, path }) => [set, path])))) as [Map<number, string>[], Map<number, string>[]];
      for (const { set, shapes } of paths) {
        if (!frames.every(frame => frame.has(set))) continue;
        for (const shape of shapes) { const steps = (shape.matches(".rim") ? edges : frames).map((frame, i) => ({ offset: i / STEPS, d: `path("${frame.get(set)}")` })); moves.add(() => () => moveFrom(shape, steps, SHIFT)); }
      }
    },
    summary({ answer, format }) {
      const { sets, amounts, missing, none, total, isNegative } = read(answer, groups), say = format.spoken;
      if (isNegative || !total) return "";
      const top = amounts.indexOf(Math.max(...amounts.slice(1)), 1), isShared = (set: number) => set > 0 && !isOne(set);
      const shared = amounts.reduce((sum, v, set) => isShared(set) ? sum + v : sum, 0);
      return [`Largest: ${nameItem(answer.items[sets.indexOf(top)]!)}, with ${say(amounts[top]!)} of ${say(total)}.`,
        shared ? `${upper(say(shared))} is in ${count === 2 ? "both" : "more than one"}.` : ![...missing].some(isShared) && "Nothing is in more than one.", none && `${upper(say(none))} is in none, so it isn't drawn.`].filter(Boolean).join(" ");
    },
    caveat({ answer, format }) {
      const { missing, none, total, isNegative } = read(answer, groups), say = format.spoken;
      if (isNegative) return "Some are below zero, so they can't be drawn. The table has them all.";
      if (!total) return none ? `${upper(say(none))} is in none of them, so there's nothing to draw.` : missing.size ? "There's nothing to draw." : "Everything here is zero.";
      return "";
    },
  };
}
