// A map with a dot for each name, where its latitude and longitude say. A larger number covers more area.
import { STATUS } from "../data/answer.ts";
import { fail } from "../data/error.ts";
import { around, boxOf, cameraFor, type Box, type Place } from "../data/places.ts";
import { homesOf, MOST, type Spot, type Spots } from "../data/spots.ts";
import { circleAt, keyList, px } from "./dial.ts";
import { measure, remOf, set, svg, widthOf, write } from "./dom.ts";
import { borderFor, closer, framesOf, isOver, landOf, layout, SMALL, SPACED, splitApart, zoom, type Drawn } from "./globe.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./shades.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { cornersOf, edgeOf } from "./place.ts";
import { steadier } from "./rows.ts";
import type { AnyView, Over, Placed, Settled } from "./view.ts";
import { walker } from "./walk.ts";
import { lower, nameItem, readValue, sayEnds, sayLost } from "./words.ts";

/** The radius of the largest dot, of dots that are all one size, and of dots with no number, in rem. */
const LARGE = 1.5, SAME = 0.5, NONE = 0.25;
/** The smallest radius for a number, and how far from a dot a tap still counts, in pixels. */
const LEAST = 3, NEAR = 12;
/** Room for the line around a dot, and the outline when it has focus, in pixels. */
const EDGE = 3;
/** The most names written on a map, largest numbers first. */
const MOST_LABELS = 40;

/** The largest round number that's no more than this one. */
const roundUnder = (n: number) => { const ten = 10 ** Math.floor(Math.log10(n)); return [5, 2, 1].find(m => m * ten <= n * (1 + 1e-9))! * ten; };

/** Which dots can be shown, and how their places are laid out. */
export function settle(view: AnyView, all: Spots) {
  const split = splitApart(view, homesOf(all)), { alone, atFor } = split, cameras = new Map(alone.flatMap(({ places }) => { const { at } = cameraFor(places); return places.map(p => [p, at] as const); })), at = (s: Spot) => (cameras.get(s.home) ?? atFor(s.home))(s.at);
  // One place can have parts on both sides of the globe, such as a country and its islands. A dot on the far side has nowhere to go.
  const spots: Spots = new Map([...all].filter(([, spot]) => at(spot)[2]));
  if (!spots.size) fail(`"${view.title}" can't show any of its dots, because they're on the far side of the globe from the rest of their places. Give each part of those places an entry of its own.`);
  // A dot just off a coast can be outside the box around the places, so the box grows to hold it.
  const { left, right, top, bottom } = split.box, box = boxOf([[left, top], [right, bottom], ...[...spots.values()].flatMap(s => cameras.has(s.home) ? [] : [at(s)])]);
  return { spots, alone, regionFor: split.regionFor, regionOf: split.regionOf, regions: split.regions, lay: layout({ ...split, box }) };
}

type Settling = ReturnType<typeof settle>;

export function dots(view: AnyView, given: Spots, over?: Over): Placed {
  // The dots of a map stack are only ever shown a part at a time, and all of them could be more than one side of the globe.
  const { title, scale: asked, zoom: stack } = view, whole = stack ? undefined : settle(view, given), { spots = given, regionFor = () => "", regionOf = () => undefined, regions = [] } = whole ?? {};
  const { element, picture, stage, parts, nameAt, mark, show, focusOn, clear } = walker("circle", {
    title, top: over?.arrows, pick: name => shown?.pick?.(name),
    outline(name) { const { at: [x, y], r } = drawn.get(name)!; return circleAt(x, y, r); },
    middles: () => here.map(name => [name, drawn.get(name)!.at]),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked), isSteady = steadier(), names = [...spots.keys()].sort((a, b) => a.localeCompare(b, "en"));
  element.classList.add("dots");
  /** The names that aren't filtered out. */
  let here = names;
  /** For a map stack: the areas it's a closer look at. */
  let areas: ReadonlySet<string> | undefined;
  const isInside = (name: string, inside = areas) => !inside || inside.has(spots.get(name)!.home.name), isIn = (name: string) => isInside(name) && (!!over || !shown!.kept.size || shown!.kept.has(name));
  /** The part of the map that shows: all of it, or a closer look at the places of the chosen dots. */
  function partFor(here: string[], inside = areas) {
    const id = stack || here.length < names.length ? JSON.stringify([[...inside ?? []], here]) : "";
    // Another filter can leave none of a layer's dots, and then it shows where they'd be.
    if (close.id !== id) close = { id, part: lookAt(here) ?? whole ?? lookAt(names.filter(name => isInside(name, inside))) };
    return close.part!;
  }
  /** A closer look at some dots, when it can show every one of them. */
  function lookAt(some: string[]) {
    const part = closer(() => settle(view, new Map(some.map(name => [name, spots.get(name)!]))));
    return part?.spots.size === some.length ? part : undefined;
  }
  let close: { id: string; part: Settling | undefined } = { id: "", part: whole };
  /** The first place that a closer look is of. */
  let near: Place | undefined, land = new Map<Place, Drawn>(), room = "", all: { high: number } | undefined;
  let shown: Settled | undefined, shading: Shading | undefined, most = 0, laid = "", order: string[] | undefined;
  /** Each dot's place, its radius, and the room for its name. */
  let drawn = new Map<string, { at: [x: number, y: number]; r: number; room: Box }>(), framed: Box[] = [];

  /** What the last pointer found. A filter can move the whole chart, and the tooltip then asks about the same point again. */
  let found: { at: { x: number; y: number }; name: string | undefined } | undefined;
  /** The dot under a pointer, or the closest one that's near it. */
  function nearest(target: Element, at: { x: number; y: number }) {
    const name = nameAt(target), onScreen = picture.getScreenCTM();
    if (name !== undefined || !onScreen || !picture.contains(target)) return name;
    const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(onScreen.inverse()), all = here.map(name => { const { at: [u, v], r } = drawn.get(name)!; return { name, far: Math.hypot(u - x, v - y) - r }; });
    const best = all.reduce<{ name?: string; far: number }>((a, b) => b.far < a.far ? b : a, { far: Infinity });
    return best.far * onScreen.a <= NEAR ? best.name : undefined;
  }
  // A press near a dot gives it focus, as one on it does. Focus would go to the page otherwise, and close the tooltip.
  picture.addEventListener("mousedown", event => {
    const target = event.target as Element, name = nameAt(target) === undefined ? nearest(target, { x: event.clientX, y: event.clientY }) : undefined;
    if (name !== undefined) { event.preventDefault(); parts.get(name)!.group.focus({ preventScroll: true }); }
  });
  // A tap on a dot is already a click on it, so this is for one that's only near it.
  picture.addEventListener("click", event => { const target = event.target as Element, name = nearest(target, { x: event.clientX, y: event.clientY }); if (name !== undefined && nameAt(target) === undefined) shown?.pick?.(name); });

  /** Writes names beside their dots, as long as they're clear of every other dot and name. */
  function label(rem: number, pen: ReturnType<typeof measure>) {
    const taken: Box[] = [], all = here.map(name => [name, drawn.get(name)!] as const), high = SMALL * rem, written = new Set<string>();
    for (const name of order!.filter(isIn).slice(0, MOST_LABELS)) {
      const { text } = parts.get(name)!, { at: [x, y], r, room } = drawn.get(name)!, wide = pen(name, high, 700), spread = high * SPACED * name.length / 2, off = r + rem / 4;
      const spot = [[x + off + wide / 2, y], [x - off - wide / 2, y], [x, y - off - high / 2], [x, y + off + high / 2]].find(([mx, my]) => {
        const box = { left: mx! - wide / 2, right: mx! + wide / 2, top: my! - high / 2, bottom: my! + high / 2 }, spaced = { ...box, left: box.left - spread, right: box.right + spread };
        if (box.left < room.left || box.right > room.right || box.top < room.top || box.bottom > room.bottom || taken.some(t => isOver(t, spaced))) return false;
        // A name from the large map would look like it's about a small one.
        if (framed.some(f => f !== room && isOver(f, box))) return false;
        if (all.some(([other, o]) => other !== name && Math.hypot(Math.max(box.left - o.at[0], 0, o.at[0] - box.right), Math.max(box.top - o.at[1], 0, o.at[1] - box.bottom)) < o.r + 1)) return false;
        taken.push(spaced);
        return true;
      });
      if (!spot) continue;
      written.add(name); write(text, name); set(text, "x", px(spot[0]!)); set(text, "y", px(spot[1]! + high * 0.35));
    }
    for (const [name, { text }] of parts) if (!written.has(name)) write(text, "");
  }

  return {
    element, key: key.list, fitsWidth: true,
    spotOf: name => { const dot = drawn.get(name); return dot && { at: dot.at, r: dot.r + 2 }; },
    ...(stack && { zoom: {
      boxOf: names => around([...land].flatMap(([place, { box }]) => (names ?? areas)?.has(place.name) ? [box] : [])),
      move: (moves, was, now) => zoom(moves, stage, was, now), focus: focusOn,
      canShow(inside) { const all = names.filter(name => isInside(name, inside)); return all.length <= MOST && !!lookAt(all); },
    } }),
    pointed: {
      find(target, at) {
        if (at && found?.at !== at) found = { at, name: nearest(target, at) };
        const name = at ? found!.name : nameAt(target), k = shown?.answer.items.findIndex(item => nameItem(item) === name) ?? -1;
        if (k < 0) return;
        // Its name is part of it, so the tooltip doesn't cover that either.
        const { shape, text } = parts.get(name!)!;
        return { d: 0, k, at, shape: [...edgeOf(shape, 16), ...(text.textContent ? cornersOf(text.getBoundingClientRect()) : [])] };
      },
    },
    draw(now, moves) {
      shown = now;
      const inside = now.where?.inside.at(-1);
      if (inside !== areas) { areas = inside; clear(); order = undefined; most = 0; }
      here = names.filter(isIn);
      const { answer, format, tall, isRate, shade: second } = now, { items, values, status, also } = answer, tones = second ? also[0]!.values : isRate ? values : undefined, tone = second?.format ?? format, rem = remOf(), wide = Math.max(160, widthOf(element)), toned = over && now.kept.size ? tones?.map((value, k) => now.kept.has(nameItem(items[k]!)) ? NaN : value) : tones, biggest = isRate ? SAME * rem : Math.min(LARGE * rem, wide / 14), pen = measure(element, false), part = partFor(here), size = [wide, tall, rem].join(), laying = size + close.id, isLaid = laying === laid;
      if (!isLaid) {
        const was = land, isSame = size === room;
        laid = laying; room = size;
        all = isSame && all ? all : whole ? whole.lay(wide, tall, rem, biggest + EDGE) : { high: stack!.frame.high(wide, tall, rem) };
        // A closer look is as tall as the whole map, so the card doesn't change its size.
        const { high } = all, made = part === whole ? all as ReturnType<Settling["lay"]> : part.lay(wide, tall, rem, biggest + EDGE, high), { cameraOf, small, frames } = made;
        land = made.drawn; framed = frames;
        element.classList.toggle("close", part !== whole);
        drawn = new Map(names.filter(name => isInside(name)).map(name => { const { at, home } = spots.get(name)!, [x, y] = cameraOf(home).at(at); return [name, { at: [x, y], r: 0, room: small.get(home)?.box ?? { left: 0, right: wide, top: 0, bottom: high } }]; }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`; picture.style.setProperty("--border", borderFor([...land.values()]));
        back.replaceChildren(...framesOf(frames), ...[...land].map(([place, d]) => landOf(d.path, !!areas && !areas.has(place.name))));
        const home = part === whole ? undefined : spots.get(here[0]!)?.home, same = home ?? near;
        if (moves && isSame && same && was.has(same) && land.has(same)) zoom(moves, stage, was.get(same)!.box, land.get(same)!.box);
        near = home;
      }
      const known = values.reduce((a, v) => Math.max(a, Math.abs(v) || 0), 0);
      if (toned) shading = shadesFor({ ...now, format: tone }, toned); // A chosen place's own number is far larger than what each of the others exchanged with it.
      if (!isRate) most = isSteady(now) ? Math.max(most, known) : known;
      const radiusOf = (value: number) => Number.isNaN(value) ? NONE * rem : isRate ? biggest : Math.max(LEAST, most ? biggest * Math.sqrt(Math.abs(value) / most) : 0);
      const isMoving = moves && isLaid && spots.size <= MOST_MOVING, at = new Map(items.map((item, k) => [nameItem(item), k])), valueAt = (name: string) => values[at.get(name) ?? -1] ?? NaN;
      // The order stays, so the same names are written when it can be helped.
      order ??= [...drawn.keys()].toSorted((a, b) => (Math.abs(valueAt(b)) || 0) - (Math.abs(valueAt(a)) || 0));
      const befores = new Map(isMoving ? [...parts].filter(([, { group }]) => group.isConnected).map(([name, { shape }]) => { const { r, fill } = getComputedStyle(shape); return [name, { r, fill }] as const; }) : []);
      for (const name of here) {
        const k = at.get(name) ?? -1, value = valueAt(name), dot = drawn.get(name)!, { at: [x, y] } = dot, r = dot.r = radiusOf(value), color = tones?.[k] ?? NaN, shade = Number.isNaN(value) ? "" : shadeOf(toned?.[k] ?? NaN, shading);
        const { shape } = mark(name, `${name}${regionFor(spots.get(name)!.home)}: ${k < 0 ? "No data" : readValue(answer, k, format)}${second && k >= 0 ? `, ${second.label}: ${readValue(also[0]!, k, tone)}` : ""}`, now), before = befores.get(name);
        for (const [key, n] of [["cx", x], ["cy", y], ["r", r]] as const) set(shape, key, px(n));
        set(shape, "class", status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : tones ? `${Number.isNaN(color) ? "blank" : "shaded"}${second && value < 0 ? " under" : ""}` : value < 0 ? "under" : "sized");
        shape.style.fill = shade ? `var(--${shade})` : "";
        if (before) moves!.add(() => () => moveFrom(shape, before, SHIFT));
      }
      label(rem, pen);
      // Small dots go over large ones, so none of them is covered.
      show(back, name => -drawn.get(name)!.r, isIn);
      const icon = (name: string, r: number) => { const made = svg("svg", { "aria-hidden": "true", viewBox: `${-r - 1} ${-r - 1} ${2 * r + 2} ${2 * r + 2}` }, svg("circle", { class: name, r: px(r) })); made.style.width = made.style.height = `${px(2 * r + 2)}px`; return made; };
      // Only sizes that this format writes exactly, or a dot would be next to a number it doesn't have the size of.
      const top = !isRate && known > 0 ? roundUnder(most) : 0, next = roundUnder(Math.max(top / 4, format.step)), sizes = [top, next].filter((n, i) => n >= format.step * (1 - 1e-9) && (!i || n < top));
      const dot = second ? "blank" : "sized";
      key.draw([...(second && sizes.length ? [{ words: `${now.label}:` }] : []), ...sizes.map(n => ({ words: format.short(n), icon: icon(dot, radiusOf(n)) })), ...(shading ? [ramp(shading, tone, second?.label)] : []), ...([["under", "Below zero", 6], ["blank", `No ${second && lower(second.label)}`, 6], ["empty", "No data", NONE * rem], ["gone", "Hidden", NONE * rem]] as const).flatMap(([name, words, r]) => picture.querySelector(`circle.${name}`) ? [{ words, icon: icon(name === "under" && second ? "under blank" : name, r) }] : [])]);
    },
    summary({ answer, format, shade }) { const name = (k: number) => nameItem(answer.items[k]!), more = shade && sayEnds(answer.also[0]!, shade.format, name); return sayEnds(answer, format, name) + (more ? ` ${shade.label}. ${more}` : ""); },
    about: () => shown?.isRate ? sayShades(shading) : `A dot covers more area for a larger number.${shown?.shade ? ` Its shade is ${lower(shown.shade.label)}. ${sayShades(shading)}` : ""}${picture.querySelector("circle.under") ? shown?.shade ? " Dots with a dashed edge are below zero." : " Hollow dots are below zero." : ""}`,
    ...(view.regions && { regions, regionOf: (name: string) => { const spot = spots.get(name); return spot && regionOf(spot.home); } }),
    caveat: ({ answer, format, kept, where }) => sayLost(partFor(names.filter(name => isInside(name, where?.inside.at(-1)) && (!!over || !kept.size || kept.has(name))), where?.inside.at(-1)).alone.map(a => a.name), answer, name => spots.has(name), k => readValue(answer, k, format)),
  };
}
