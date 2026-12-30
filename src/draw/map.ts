// A map: places filled with a stronger shade for more, as they look from above a globe.
import { isOthers, STATUS } from "../data/answer.ts";
import { fail, list } from "../data/error.ts";
import { atlasOf, cameraFor, isTooWide, type Box, type Place, type Places, type Vector } from "../data/places.ts";
import { keyList, px } from "./dial.ts";
import { arrange, html, measure, remOf, svg } from "./dom.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { ramp, shadeOf, shader } from "./heat.ts";
import { cornersOf, edgeOf } from "./place.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { listAll, nameItem, readValue } from "./words.ts";

/** How much larger the picture is than the places in it. */
const SPARE = 1.1;
/** The most a map is tall, the least it is, and how wide a small map is, in rem. */
const HEIGHT = 30, LEAST = 10, APART = 7;
/** The size of a label, and the space between two small maps, in rem. */
const SMALL = 0.8125, GAP = 0.5;

/** One picture: a camera above some places, and the box it fills. */
type Part = { box: Box; at(point: Vector): [x: number, y: number, isNear: boolean] };
type Drawn = { path: string; /** Its largest ring, for its label. */ ring: [number, number][]; box: Box };

/** The names that are on the map, and those that aren't. Two ways to write one place would need one color for two numbers. */
export function findPlaces(title: string, by: string, names: string[], places: Places) {
  const atlas = atlasOf(places), found = new Map<Place, string>();
  for (const name of names) {
    const place = atlas.find(name);
    if (!place) continue;
    if (found.has(place)) fail(`"${title}" has "${found.get(place)}" and "${name}" in "${by}", which are the same ${places.what}. Write it one way in the data.`);
    found.set(place, name);
  }
  if (!found.size) fail(`"${title}" can't find any names from "${by}" on its map, such as ${list(names.slice(0, 3))}. Its places have names like ${list(atlas.places.slice(0, 3).map(p => p.name))}.`);
  return found;
}

const inBox = (rings: [number, number][][]): Box => rings.flat().reduce((b, [x, y]) => ({ left: Math.min(b.left, x), right: Math.max(b.right, x), top: Math.min(b.top, y), bottom: Math.max(b.bottom, y) }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
/** Where a label this wide and high fits inside a ring with the most room around it, or nowhere. The middle of a place's box can be in the sea. */
export function roomIn(ring: [number, number][], wide: number, high: number): [x: number, y: number] | undefined {
  const { left, right, top, bottom } = inBox([ring]);
  if (right - left < wide || bottom - top < high) return;
  // Long straight edges get points along them, so one can't pass through a label without being noticed.
  const edge = ring.flatMap(([x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]!, many = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / 3)); return Array.from({ length: many }, (_, n) => [x + (u - x) * n / many, y + (v - y) * n / many] as const); });
  let best: [number, number] | undefined, most = -Infinity;
  for (let i = 1; i < TRIES; i++) for (let j = 1; j < TRIES; j++) {
    const x = left + (right - left) * i / TRIES, y = top + (bottom - top) * j / TRIES;
    // Where there's the same room, the nearest to the middle looks best.
    const off = Math.hypot(x - (left + right) / 2, y - (top + bottom) / 2) / 10;
    let room = Infinity;
    for (const [u, v] of edge) if ((room = Math.min(room, Math.max(Math.abs(u - x) - wide / 2, Math.abs(v - y) - high / 2) - off)) < Math.max(most, -off)) break;
    if (room >= -off && room > most && isInside(ring, x, y)) { most = room; best = [x, y]; }
  }
  return best;
}
/** How many places it tries for a label, each way. */
const TRIES = 16;
const isInside = (ring: [number, number][], x: number, y: number) => ring.reduce((isIn, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]!; return ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay) ? !isIn : isIn; }, false);
/** Cuts off what's outside a box, one side at a time. */
function cutTo({ left, right, top, bottom }: Box, ring: [number, number][]) {
  for (const [axis, edge, way] of [[0, left, 1], [0, right, -1], [1, top, 1], [1, bottom, -1]] as const) {
    const isIn = (p: [number, number]) => (p[axis] - edge) * way >= 0;
    ring = ring.flatMap((p, i) => {
      const before = ring.at(i - 1)!, share = (edge - before[axis]) / (p[axis] - before[axis]), across: [number, number][] = isIn(before) === isIn(p) ? [] : [[before[0] + (p[0] - before[0]) * share, before[1] + (p[1] - before[1]) * share]];
      return isIn(p) ? [...across, p] : across;
    });
  }
  return ring;
}
const wideOf = (b: Box) => b.right - b.left, highOf = (b: Box) => b.bottom - b.top;

export function map({ title, by, places, scale: asked, names, apart: own }: AnyView & { names: string[] }): Chart {
  const atlas = atlasOf(places!), found = findPlaces(title, by!, names, places!), nameOf = (place: Place) => found.get(place);
  const wanted = new Set((own ?? places!.apart ?? []).map(name => atlas.find(name))), all = [...found.keys()], rest = all.filter(p => !wanted.has(p));
  // When everything would be apart, nothing is.
  const main = rest.length ? rest : all, alone = rest.length ? all.filter(p => wanted.has(p)) : [];
  if (isTooWide(main)) fail(`"${title}" has places on more of the globe than one side can show. Keep places that are closer together, or name some to go in small maps of their own with apart: ["..."].`);
  const behind = atlas.places.filter(p => !found.has(p) && !(places!.apart ?? []).some(name => atlas.find(name) === p));

  const picture = svg("svg", { role: "group", "data-walk": true, "aria-label": `Map: ${title}. Use the arrow keys, or type the start of a name.` }), back = svg("g", { "aria-hidden": "true" }), rings = ["halo", "focus"].map(name => svg("path", { class: name, "data-decoration": true })), over = svg("g", {}, ...rings);
  const element = html("div", { class: "map" }, picture), key = keyList(), shadesFor = shader(asked);
  const parts = new Map<string, { group: SVGGElement; path: SVGPathElement; text: SVGTextElement }>();
  const codes = new Map(places!.places.map(({ name, also }) => [name, also?.find(word => /^[A-Z]{2,3}$/.test(word))]));
  let shown: Settled | undefined, laid = "", drawn = new Map<Place, Drawn>(), labels = new Map<Place, [x: number, y: number]>(), current: string | undefined;

  /** Its code when it has one, because short labels fit in more places, and the same kind everywhere is easier to read. */
  const labelFor = (place: Place) => codes.get(place.name) ?? nameOf(place)!;
  /** Only one place is in the Tab order at a time, or getting past a map would take one press for each. Arrow keys go to the others. */
  const goTo = (name: string, isFocused = true) => { current = name; for (const [key, { group }] of parts) group.setAttribute("tabindex", key === name ? "0" : "-1"); if (isFocused) parts.get(name)!.group.focus(); };
  const middle = (b: Box) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2] as const;
  /** The nearest place in a direction. One that's more to the side counts as farther. */
  function beside(name: string, dx: number, dy: number) {
    const boxes = [...drawn].flatMap(([place, { box }]) => { const key = nameOf(place); return key !== undefined && parts.has(key) ? [[key, middle(box)] as const] : []; }), [x, y] = boxes.find(([key]) => key === name)![1];
    return boxes.flatMap(([key, [px, py]]) => { const along = (px - x) * dx + (py - y) * dy, side = Math.abs((px - x) * dy + (py - y) * dx); return along > 1 && side < 2 * along ? [{ key, far: along + 2 * side }] : []; }).sort((a, b) => a.far - b.far)[0]?.key;
  }
  /** What has been typed, for a moment. Typing one letter again goes to the next name with it. */
  let typed = "", typedAt = 0;
  // Arrow keys follow the map, so they can miss a place that's inside another. Page Up and Page Down go through every name in order.
  picture.addEventListener("keydown", event => {
    const { key } = event, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (event.altKey || event.ctrlKey || event.metaKey || current === undefined) return;
    const order = [...parts.keys()].sort((a, b) => a.localeCompare(b, "en")), at = order.indexOf(current), turn = (n: number) => order[(n + order.length) % order.length]!, isTyping = !!typed && event.timeStamp - typedAt < 800;
    if (key === "Enter" || key === " " && !isTyping) { event.preventDefault(); if (!event.repeat) shown?.pick?.(current); return; }
    let to = way ? beside(current, way[0]!, way[1]!) : key === "Home" ? order[0] : key === "End" ? order.at(-1) : key === "PageDown" ? turn(at + 1) : key === "PageUp" ? turn(at - 1) : undefined;
    if (key.length === 1) {
      const letter = key.toLowerCase();
      typed = isTyping && typed !== letter ? typed + letter : letter; typedAt = event.timeStamp;
      // A longer start can still be the name that's there now.
      to = order.map((_, i) => turn(at + i + (typed.length > 1 ? 0 : 1))).find(name => name.toLowerCase().startsWith(typed));
    }
    if (way || to || key === " ") event.preventDefault();
    if (to) goTo(to);
  });
  picture.addEventListener("focusin", event => { const group = (event.target as Element).closest(".place"), name = [...parts].find(([, p]) => p.group === group)?.[0]; if (name !== undefined && name !== current) goTo(name, false); markFocus(); });
  picture.addEventListener("focusout", () => markFocus());
  /** The outline of the place with focus goes over its neighbors, or they'd cover half of it. */
  function markFocus() {
    const on = picture.querySelector(".place:focus-visible path");
    over.toggleAttribute("hidden", !on);
    if (on) for (const ring of rings) ring.setAttribute("d", on.getAttribute("d")!);
  }

  /** Puts the places where they go. It only depends on the room there is, so a filter never moves anything. */
  function lay(wide: number, tall: number, rem: number) {
    const fit = (some: Place[], room: { left: number; top: number; wide: number; high: number }): Part => {
      const { at, box } = cameraFor(some), scale = Math.min(room.wide / wideOf(box), room.high / highOf(box)) / SPARE, x = room.left + room.wide / 2 - scale * middle(box)[0], y = room.top + room.high / 2 - scale * middle(box)[1];
      return { at: point => { const [px, py, isNear] = at(point); return [x + px * scale, y + py * scale, isNear]; }, box: { left: room.left, right: room.left + room.wide, top: room.top, bottom: room.top + room.high } };
    };
    const { box } = cameraFor(main), most = HEIGHT * tall * rem, high = Math.max(LEAST * rem, Math.min(most, wide * highOf(box) / wideOf(box))), large = fit(main, { left: 0, top: 0, wide, high });
    const drawPlace = (place: Place, { at, box }: Part, isCut = false): Drawn | undefined => {
      const rings = place.rings.map(ring => { const points = ring.map(at); return points.some(p => p[2]) ? points.map(([x, y]) => [x, y] as [number, number]) : []; }).map(ring => isCut ? cutTo(box, ring) : ring), main = rings[place.main]!;
      return rings.some(ring => ring.length) ? { path: rings.filter(r => r.length).map(r => `M${r.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}Z`).join(""), ring: main, box: inBox([main]) } : undefined;
    };
    const result = new Map<Place, Drawn>(), put = (some: Place[], part: Part, isCut?: boolean) => { for (const place of some) { const made = drawPlace(place, part, isCut); if (made) result.set(place, made); } };
    // The land around them is only there to show where they are, so it stops at the edge.
    put(behind, large, true); put(main, large);
    // Small maps go in a row at the lower left. They start as high as they can without covering the large one.
    const each = Math.min(APART * rem, (wide + GAP * rem) / Math.min(alone.length, Math.max(2, Math.floor(wide / (5 * rem)))) - GAP * rem), low = each * 0.75, inRow = Math.max(1, Math.floor((wide + GAP * rem) / (each + GAP * rem))), rows = Math.ceil(alone.length / inRow);
    const space = rows * (low + GAP * rem), over = Math.min(alone.length, inRow) * (each + GAP * rem);
    let under = 0;
    if (alone.length) for (const place of main) for (const ring of place.rings) for (const point of ring) { const [x, y] = large.at(point); if (x < over) under = Math.max(under, y + GAP * rem); }
    const from = Math.max(under, high - space), frames = alone.map((place, i) => { const box = { left: (i % inRow) * (each + GAP * rem), top: from + Math.floor(i / inRow) * (low + GAP * rem), wide: each, high: low }; put([place], fit([place], box)); return box; });
    return { result, frames, high: alone.length ? Math.max(high, from + space - GAP * rem + 1) : high };
  }

  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        const group = target.closest(".place"), name = [...parts].find(([, p]) => p.group === group)?.[0], k = name === undefined || !shown ? -1 : shown.answer.items.findIndex(item => nameItem(item) === name);
        if (k < 0) return;
        const path = parts.get(name!)!.path, corners = cornersOf(path.getBoundingClientRect());
        return { d: 0, k, at, shape: at ? edgeOf(path) : corners };
      },
    },
    draw(now, moves) {
      shown = now;
      const { answer, format, kept, pick, tall } = now, { items, values, status } = answer, rem = remOf(), wide = Math.max(160, element.clientWidth), size = [wide, tall, rem].join(), pen = measure(element, false), isNew = !parts.size;
      if (size !== laid) {
        laid = size;
        const { result, frames, high } = lay(wide, tall, rem);
        drawn = result;
        labels = new Map([...found.keys()].flatMap(place => { const made = result.get(place), spot = made && roomIn(made.ring, pen(labelFor(place), SMALL * rem, 700), SMALL * rem); return spot ? [[place, spot] as const] : []; }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...behind.flatMap(p => drawn.has(p) ? [svg("path", { class: "land", "data-decoration": true, d: drawn.get(p)!.path })] : []), ...frames.map(({ left, top, wide, high }) => svg("rect", { class: "frame", "data-decoration": true, x: px(left + 0.5), y: px(top + 0.5), width: px(wide - 1), height: px(high - 1), rx: 6 })));
      }
      const shading = shadesFor(now, values.filter((_, k) => !isOthers(items[k]!)));
      const isMoving = moves && !isNew && found.size <= MOST_MOVING, seen = new Set<string>(), at = new Map(items.flatMap((item, k) => isOthers(item) ? [] : [[nameItem(item), k] as const]));
      // All the asking comes before any change, or the browser would work out the styles again for each place.
      const befores = new Map(isMoving ? [...parts].map(([name, { path }]) => [name, path.dataset.shade !== shadeOf(values[at.get(name) ?? -1] ?? NaN, shading) ? getComputedStyle(path).fill : undefined] as const) : []);
      for (const [place, name] of found) {
        const made = drawn.get(place);
        if (!made) continue;
        const k = at.get(name) ?? -1, value = values[k] ?? NaN, amount = k < 0 ? "No data" : readValue(answer, k, now.format);
        let part = parts.get(name);
        if (!part) {
          const path = svg("path"), text = svg("text", { "aria-hidden": "true" }), group = svg("g", { class: "place", ...(pick ? { role: "button" } : { role: "img" }) }, path, text);
          parts.set(name, part = { group, path, text });
          group.addEventListener("click", () => shown?.pick?.(name));
        }
        seen.add(name);
        const { group, path, text } = part, isGone = k >= 0 && status[k] === STATUS.hidden, shade = shadeOf(value, shading), before = befores.get(name);
        path.setAttribute("d", made.path); path.dataset.shade = shade; path.setAttribute("class", shade ? "" : isGone ? "gone" : Number.isNaN(value) ? "empty" : "");
        path.style.fill = shade ? `var(--${shade})` : "";
        if (before) moves!.add(() => () => moveFrom(path, { fill: before }, SHIFT));
        const isChosen = kept.has(name), spot = labels.get(place), label = spot ? labelFor(place) : "", [x, y] = spot ?? [0, 0];
        group.classList.toggle("chosen", isChosen);
        group.setAttribute("aria-label", `${name}${label && label !== name ? `, ${label}` : ""}: ${amount}`);
        if (pick) group.setAttribute("aria-pressed", String(isChosen));
        text.textContent = label; text.setAttribute("x", String(px(x))); text.setAttribute("y", String(px(y + SMALL * rem * 0.35)));
      }
      const order = [...parts].filter(([name]) => seen.has(name)).sort(([a], [b]) => a.localeCompare(b, "en"));
      if (current === undefined && order.length) goTo(order[0]![0], false);
      // The chosen ones go last, so their outlines are over their neighbors.
      arrange(picture, [back, ...order.filter(([name]) => !kept.has(name)).map(([, p]) => p.group), ...order.filter(([name]) => kept.has(name)).map(([, p]) => p.group), over]);
      markFocus();
      const has = (name: string) => order.some(([, { path }]) => path.classList.contains(name)), icon = (name: string) => svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("rect", { class: name, x: 1, y: 1, width: 12, height: 12, rx: 2 }));
      key.draw([...(shading ? [ramp(shading, format)] : []), ...(has("empty") || back.querySelector(".land") ? [{ words: "No data", icon: icon("empty") }] : []), ...(has("gone") ? [{ words: "Hidden", icon: icon("gone") }] : [])]);
    },
    summary(now) {
      const { answer: { items, values }, format } = now, known = items.flatMap((item, k) => !isOthers(item) && !Number.isNaN(values[k]!) ? [k] : []), isAll = known.length === items.length;
      if (!known.length) return "";
      const high = known.reduce((best, k) => values[k]! > values[best]! ? k : best), low = known.reduce((best, k) => values[k]! < values[best]! ? k : best), say = (k: number) => { const ties = known.filter(o => values[o] === values[k]).length - 1; return `${nameItem(items[k]!)}, at ${readValue(now.answer, k, format)}${ties ? ` (and ${ties} more the same)` : ""}`; }, shown = isAll ? "" : " shown";
      if (known.length === 1) return `Only one number${shown}: ${say(high)}.`;
      return values[high] === values[low] ? `Every number${shown} is ${readValue(now.answer, high, format)}.` : `Highest${shown}: ${say(high)}. Lowest${shown}: ${say(low)}.`;
    },
    caveat({ answer, format }) {
      const lost = answer.items.flatMap((item, k) => !isOthers(item) && !atlas.find(nameItem(item)) ? [`${nameItem(item)}: ${readValue(answer, k, format)}`] : []);
      return [alone.length && `Not to scale: ${listAll(alone.map(p => nameOf(p)!), true)}.`, lost.length && `Not on the map: ${lost.slice(0, 3).join(", ")}${lost.length > 3 ? `, and ${lost.length - 3} more` : ""}.`].filter(Boolean).join(" ");
    },
  };
}
