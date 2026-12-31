// A map with a dot for each name, where its latitude and longitude say. A larger number covers more area.
import { STATUS } from "../data/answer.ts";
import type { Box } from "../data/places.ts";
import { homesOf, type Spots } from "../data/spots.ts";
import { circleAt, keyList, px } from "./dial.ts";
import { measure, remOf, set, svg, write } from "./dom.ts";
import { framesOf, landOf, layout, SMALL, splitApart } from "./globe.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./heat.ts";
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

const isOver = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** The largest round number that's no more than this one. */
const roundUnder = (n: number) => { const ten = 10 ** Math.floor(Math.log10(n)); return [5, 2, 1].find(m => m * ten <= n * (1 + 1e-9))! * ten; };

export function dots({ title, places, scale: asked, apart }: AnyView, spots: Spots): Chart {
  const split = splitApart(title, homesOf(spots), places!, apart), { alone } = split, lay = layout(split);
  const { element, picture, parts, nameAt, mark, show } = walker("circle", {
    title, pick: name => shown?.pick?.(name),
    outline(name) { const { at: [x, y], r } = drawn.get(name)!; return circleAt(x, y, r); },
    middles: () => [...drawn].map(([name, { at }]) => [name, at]),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked), isSteady = steadier(), names = [...spots.keys()].sort((a, b) => a.localeCompare(b, "en"));
  element.classList.add("dots");
  let shown: Settled | undefined, shading: Shading | undefined, most = 0, laid = "", order: string[] | undefined;
  /** Each dot's place, its radius, and the room for its name. */
  let drawn = new Map<string, { at: [x: number, y: number]; r: number; room: Box }>();

  /** What the last pointer found. A filter can move the whole chart, and the tooltip then asks about the same point again. */
  let found: { at: { x: number; y: number }; name: string | undefined } | undefined;
  /** The dot under a pointer, or the closest one that's near it. */
  function nearest(target: Element, at: { x: number; y: number }) {
    const name = nameAt(target), onScreen = picture.getScreenCTM();
    if (name !== undefined || !onScreen || !picture.contains(target)) return name;
    const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(onScreen.inverse()), all = [...drawn].map(([name, { at: [u, v], r }]) => ({ name, far: Math.hypot(u - x, v - y) - r }));
    const best = all.reduce((a, b) => b.far < a.far ? b : a);
    return best.far * onScreen.a <= NEAR ? best.name : undefined;
  }
  // A tap on a dot is already a click on it, so this is for one that's only near it.
  picture.addEventListener("click", event => { const target = event.target as Element, name = nearest(target, { x: event.clientX, y: event.clientY }); if (name !== undefined && nameAt(target) === undefined) shown?.pick?.(name); });

  /** Writes names beside their dots, as long as they're clear of every other dot and name. */
  function label(rem: number, pen: ReturnType<typeof measure>) {
    const taken: Box[] = [], all = [...drawn], high = SMALL * rem, written = new Set<string>();
    for (const name of order!.slice(0, MOST_LABELS)) {
      const { text } = parts.get(name)!, { at: [x, y], r, room } = drawn.get(name)!, wide = pen(name, high, 700), off = r + rem / 4;
      const spot = [[x + off + wide / 2, y], [x - off - wide / 2, y], [x, y - off - high / 2], [x, y + off + high / 2]].find(([mx, my]) => {
        const box = { left: mx! - wide / 2, right: mx! + wide / 2, top: my! - high / 2, bottom: my! + high / 2 };
        if (box.left < room.left || box.right > room.right || box.top < room.top || box.bottom > room.bottom || taken.some(t => isOver(t, box))) return false;
        if (all.some(([other, o]) => other !== name && Math.hypot(Math.max(box.left - o.at[0], 0, o.at[0] - box.right), Math.max(box.top - o.at[1], 0, o.at[1] - box.bottom)) < o.r + 1)) return false;
        taken.push(box);
        return true;
      });
      if (!spot) continue;
      written.add(name); write(text, name); set(text, "x", px(spot[0]!)); set(text, "y", px(spot[1]! + high * 0.35));
    }
    for (const [name, { text }] of parts) if (!written.has(name)) write(text, "");
  }

  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        if (at && found?.at !== at) found = { at, name: nearest(target, at) };
        const name = at ? found!.name : nameAt(target), k = shown?.answer.items.findIndex(item => nameItem(item) === name) ?? -1;
        return k < 0 ? undefined : { d: 0, k, at, shape: edgeOf(parts.get(name!)!.shape, 16) };
      },
    },
    draw(now, moves) {
      shown = now;
      const { answer, format, tall, isRate } = now, { items, values, status } = answer, rem = remOf(), wide = Math.max(160, element.clientWidth), size = [wide, tall, rem].join(), pen = measure(element, false), isLaid = size === laid;
      if (!isLaid) {
        laid = size;
        const { drawn: land, large, small, frames, high } = lay(wide, tall, rem);
        drawn = new Map(names.map(name => { const { at, home } = spots.get(name)!, own = small.get(home), [x, y] = (own ?? large).at(at); return [name, { at: [x, y], r: 0, room: own?.box ?? { left: 0, right: wide, top: 0, bottom: high } }]; }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...framesOf(frames), ...[...land.values()].map(d => landOf(d.path)));
      }
      const known = values.reduce((a, v) => Math.max(a, Math.abs(v) || 0), 0), biggest = Math.min(LARGE * rem, wide / 14);
      if (isRate) shading = shadesFor(now, values); else most = isSteady(now) ? Math.max(most, known) : known;
      const radiusOf = (value: number) => Number.isNaN(value) ? NONE * rem : isRate ? SAME * rem : Math.max(LEAST, most ? biggest * Math.sqrt(Math.abs(value) / most) : 0);
      const isMoving = moves && isLaid && spots.size <= MOST_MOVING, at = new Map(items.map((item, k) => [nameItem(item), k])), valueAt = (name: string) => values[at.get(name) ?? -1] ?? NaN;
      // The order stays, so the same names are written when it can be helped.
      order ??= names.toSorted((a, b) => (Math.abs(valueAt(b)) || 0) - (Math.abs(valueAt(a)) || 0));
      const befores = new Map(isMoving ? [...parts].map(([name, { shape }]) => { const { r, fill } = getComputedStyle(shape); return [name, { r, fill }] as const; }) : []);
      for (const name of names) {
        const k = at.get(name) ?? -1, value = valueAt(name), dot = drawn.get(name)!, { at: [x, y] } = dot, r = dot.r = radiusOf(value), shade = isRate ? shadeOf(value, shading) : "";
        const { shape } = mark(name, `${name}: ${k < 0 ? "No data" : readValue(answer, k, format)}`, now), before = befores.get(name);
        for (const [key, n] of [["cx", x], ["cy", y], ["r", r]] as const) set(shape, key, px(n));
        set(shape, "class", status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : isRate ? "shaded" : value < 0 ? "under" : "sized");
        shape.style.fill = shade ? `var(--${shade})` : "";
        if (before) moves!.add(() => () => moveFrom(shape, before, SHIFT));
      }
      label(rem, pen);
      // Small dots go over large ones, so none of them is covered.
      show(back, name => -drawn.get(name)!.r);
      const icon = (name: string, r: number) => { const made = svg("svg", { "aria-hidden": "true", viewBox: `${-r - 1} ${-r - 1} ${2 * r + 2} ${2 * r + 2}` }, svg("circle", { class: name, r: px(r) })); made.style.width = made.style.height = `${px(2 * r + 2)}px`; return made; };
      const top = !isRate && known > 0 ? roundUnder(most) : 0, sizes = top ? [top, roundUnder(top / 4)].filter(n => format.short(n) !== format.short(0)) : [];
      key.draw([...(isRate && shading ? [ramp(shading, format)] : []), ...sizes.map(n => ({ words: format.short(n), icon: icon("sized", radiusOf(n)) })), ...([["under", "Below zero", 6], ["empty", "No data", NONE * rem], ["gone", "Hidden", NONE * rem]] as const).flatMap(([name, words, r]) => picture.querySelector(`circle.${name}`) ? [{ words, icon: icon(name, r) }] : [])]);
    },
    summary: ({ answer, format }) => sayEnds(answer, format, k => nameItem(answer.items[k]!)),
    about: () => shown?.isRate ? sayShades(shading) : `A dot covers more area for a larger number.${picture.querySelector("circle.under") ? " Hollow dots are below zero." : ""}`,
    caveat: ({ answer, format }) => sayLost(alone.map(p => p.name), answer, format, name => spots.has(name)),
  };
}
