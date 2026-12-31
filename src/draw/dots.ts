// A map with a dot for each name, where its latitude and longitude say. A larger number covers more area.
import { STATUS } from "../data/answer.ts";
import type { Place } from "../data/places.ts";
import type { Spots } from "../data/spots.ts";
import { keyList, px } from "./dial.ts";
import { measure, remOf, svg } from "./dom.ts";
import { framesOf, landOf, layout } from "./globe.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./heat.ts";
import { SMALL, splitApart } from "./map.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { edgeOf } from "./place.ts";
import { steadier } from "./rows.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { walker } from "./walk.ts";
import { nameItem, readValue, sayEnds, sayLost } from "./words.ts";

/** The radius of the largest dot, of dots that are all one size, and of dots with no number, in rem. */
const LARGE = 1.5, SAME = 0.5, NONE = 0.25;
/** The smallest radius for a number, and how far from a dot a tap still counts, in pixels. */
const LEAST = 3, NEAR = 12;
/** The most names written on a map, largest numbers first. */
const MOST_LABELS = 40;

type Box = { left: number; right: number; top: number; bottom: number };
const isOver = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** The largest round number that's no more than this one. */
const roundUnder = (n: number) => { const ten = 10 ** Math.floor(Math.log10(n)); return [5, 2, 1].find(m => m * ten <= n * (1 + 1e-9))! * ten; };

export function dots({ title, places, scale: asked, apart, spots: given }: AnyView): Chart {
  const spots = given as Spots, homes = new Set([...spots.values()].map(s => s.home)), split = splitApart(title, [...homes], places!, apart), { alone } = split, lay = layout(split);
  type Part = { group: SVGGElement; dot: SVGCircleElement; text: SVGTextElement; at: [x: number, y: number]; r: number };
  const { element, picture, parts, nameAt, add, show } = walker<Part>({
    title, pick: name => shown?.pick?.(name),
    outline(name): string { const { at: [x, y], r } = parts.get(name)!; return `M${px(x - r)} ${px(y)}a${px(r)} ${px(r)} 0 1 0 ${px(2 * r)} 0a${px(r)} ${px(r)} 0 1 0 ${px(-2 * r)} 0Z`; },
    middles: (): [string, [number, number]][] => [...parts].map(([name, { at }]) => [name, at]),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked), isSteady = steadier(), sorted = [...spots].sort(([a], [b]) => a.localeCompare(b, "en"));
  element.classList.add("dots");
  let shown: Settled | undefined, shading: Shading | undefined, most = 0, laid = "", middles = new Map<string, [x: number, y: number]>(), rooms = new Map<Place | undefined, Box>(), order: string[] | undefined;

  /** What the last pointer found. A filter can move the whole chart, and the tooltip then asks about the same point again. */
  let found: { at: { x: number; y: number }; name: string | undefined } | undefined;
  /** The dot under a pointer, or the closest one that's near it. */
  function nearest(target: Element, at: { x: number; y: number }) {
    const name = nameAt(target), onScreen = picture.getScreenCTM();
    if (name !== undefined || !onScreen || !picture.contains(target)) return name;
    const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(onScreen.inverse()), all = [...parts].map(([name, { at: [u, v], r }]) => ({ name, far: Math.hypot(u - x, v - y) - r }));
    const best = all.reduce((a, b) => b.far < a.far ? b : a);
    return best.far * onScreen.a <= NEAR ? best.name : undefined;
  }
  picture.addEventListener("click", event => { const name = nearest(event.target as Element, { x: event.clientX, y: event.clientY }); if (name !== undefined) shown?.pick?.(name); });

  /** Writes names beside their dots, as long as they're clear of every other dot and name. */
  function label(rem: number) {
    const pen = measure(element, false), taken: Box[] = [], all = [...parts], high = SMALL * rem;
    for (const [, { text }] of all) text.textContent = "";
    for (const name of order!.slice(0, MOST_LABELS)) {
      const { text, at: [x, y], r } = parts.get(name)!, wide = pen(name, high, 700), room = rooms.get(alone.find(p => p === spots.get(name)!.home))!, off = r + rem / 4;
      const spot = [[x + off + wide / 2, y], [x - off - wide / 2, y], [x, y - off - high / 2], [x, y + off + high / 2]].find(([mx, my]) => {
        const box = { left: mx! - wide / 2, right: mx! + wide / 2, top: my! - high / 2, bottom: my! + high / 2 };
        if (box.left < room.left || box.right > room.right || box.top < room.top || box.bottom > room.bottom || taken.some(t => isOver(t, box))) return false;
        if (all.some(([other, o]) => other !== name && Math.hypot(Math.max(box.left - o.at[0], 0, o.at[0] - box.right), Math.max(box.top - o.at[1], 0, o.at[1] - box.bottom)) < o.r + 1)) return false;
        taken.push(box);
        return true;
      });
      if (!spot) continue;
      text.textContent = name; text.setAttribute("x", String(px(spot[0]!))); text.setAttribute("y", String(px(spot[1]! + high * 0.35)));
    }
  }

  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        if (at && found?.at !== at) found = { at, name: nearest(target, at) };
        const name = at ? found!.name : nameAt(target), k = shown?.answer.items.findIndex(item => nameItem(item) === name) ?? -1;
        return k < 0 ? undefined : { d: 0, k, at, shape: edgeOf(parts.get(name!)!.dot, 16) };
      },
    },
    draw(now, moves) {
      shown = now;
      const { answer, format, kept, pick, tall, isRate } = now, { items, values, status } = answer, rem = remOf(), wide = Math.max(160, element.clientWidth), size = [wide, tall, rem].join(), isNew = !parts.size;
      if (size !== laid) {
        laid = size;
        const { drawn, large, small, frames, high } = lay(wide, tall, rem);
        middles = new Map([...spots].map(([name, { at, home }]) => { const [x, y] = (small.get(home) ?? large).at(at); return [name, [x, y]]; }));
        rooms = new Map<Place | undefined, Box>([[undefined, { left: 0, right: wide, top: 0, bottom: high }], ...alone.map((p, i) => [p, frames[i]!] as const)]);
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...framesOf(frames), ...[...drawn.values()].map(d => landOf(d.path)));
      }
      const known = values.reduce((a, v) => Math.max(a, Math.abs(v) || 0), 0), biggest = Math.min(LARGE * rem, wide / 14);
      if (isRate) shading = shadesFor(now, values); else most = isSteady(now) ? Math.max(most, known) : known;
      const radiusOf = (value: number) => Number.isNaN(value) ? NONE * rem : isRate ? SAME * rem : Math.max(LEAST, most ? biggest * Math.sqrt(Math.abs(value) / most) : 0);
      const isMoving = moves && !isNew && spots.size <= MOST_MOVING, at = new Map(items.map((item, k) => [nameItem(item), k])), valueAt = (name: string) => values[at.get(name) ?? -1] ?? NaN;
      // The order stays, so the same names are written when it can be helped.
      order ??= sorted.map(([name]) => name).sort((a, b) => (Math.abs(valueAt(b)) || 0) - (Math.abs(valueAt(a)) || 0));
      const befores = new Map(isMoving ? [...parts].map(([name, { dot }]) => { const { r, fill } = getComputedStyle(dot); return [name, { r, fill }] as const; }) : []);
      for (const [name] of sorted) {
        const k = at.get(name) ?? -1, value = valueAt(name), middle = middles.get(name)!, r = radiusOf(value), shade = isRate ? shadeOf(value, shading) : "";
        let part = parts.get(name);
        if (!part) {
          const dot = svg("circle"), text = svg("text", { "aria-hidden": "true" });
          part = add(name, { group: svg("g", { class: "place", tabindex: -1, role: pick ? "button" : "img" }, dot, text), dot, text, at: middle, r });
        }
        const { group, dot } = part, isStill = part.at[0] === middle[0] && part.at[1] === middle[1], isChosen = kept.has(name), before = befores.get(name);
        part.at = middle; part.r = r;
        for (const [key, n] of [["cx", middle[0]], ["cy", middle[1]], ["r", r]] as const) dot.setAttribute(key, String(px(n)));
        dot.setAttribute("class", status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : isRate ? "shaded" : value < 0 ? "under" : "sized");
        dot.style.fill = shade ? `var(--${shade})` : "";
        if (before && isStill) moves!.add(() => () => moveFrom(dot, before, SHIFT));
        group.classList.toggle("chosen", isChosen);
        group.setAttribute("aria-label", `${name}: ${k < 0 ? "No data" : readValue(answer, k, format)}`);
        if (pick) group.setAttribute("aria-pressed", String(isChosen));
      }
      label(rem);
      // Small dots go over large ones, so none of them is covered.
      show(back, name => -parts.get(name)!.r);
      const has = (name: string) => !!picture.querySelector(`circle.${name}`), icon = (name: string, r = 6) => { const made = svg("svg", { "aria-hidden": "true", viewBox: `${-r - 1} ${-r - 1} ${2 * r + 2} ${2 * r + 2}` }, svg("circle", { class: name, r: px(r) })); made.style.width = made.style.height = `${px(2 * r + 2)}px`; return made; };
      const top = !isRate && known > 0 ? roundUnder(most) : 0, sizes = top ? [top, roundUnder(top / 4)].filter(n => format.short(n) !== format.short(0)) : [];
      key.draw([...(isRate && shading ? [ramp(shading, format)] : []), ...sizes.map(n => ({ words: format.short(n), icon: icon("sized", radiusOf(n)) })), ...(has("under") ? [{ words: "Below zero", icon: icon("under") }] : []), ...(has("empty") ? [{ words: "No data", icon: icon("empty", NONE * rem) }] : []), ...(has("gone") ? [{ words: "Hidden", icon: icon("gone", NONE * rem) }] : [])]);
    },
    summary: ({ answer, format }) => sayEnds(answer, format, k => nameItem(answer.items[k]!)),
    about: () => shown?.isRate ? sayShades(shading) : `A dot covers more area for a larger number.${picture.querySelector("circle.under") ? " Hollow dots are below zero." : ""}`,
    caveat: ({ answer, format }) => sayLost(alone.map(p => p.name), answer, format, name => spots.has(name)),
  };
}
