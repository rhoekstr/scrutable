// A map: places filled with a stronger shade for more, as they look from above a globe.
import { STATUS } from "../data/answer.ts";
import { fail, list } from "../data/error.ts";
import { atlasOf, boxOf, cameraFor, isTooWide, middleOf, type Box, type Camera, type Place, type Places } from "../data/places.ts";
import { keyList, px } from "./dial.ts";
import { arrange, html, measure, remOf, svg } from "./dom.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./heat.ts";
import { cornersOf, edgeOf } from "./place.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { listAll, nameItem, readValue, sayEnds } from "./words.ts";

/** How much larger the picture is than the places in it. */
const SPARE = 1.1;
/** The most a map is tall, the least it is, and how wide a small map is, in rem. */
const HEIGHT = 30, LEAST = 10, APART = 7;
/** The size of a label, and the space between two small maps, in rem. */
const SMALL = 0.8125, GAP = 0.5;

type Drawn = { path: string; /** Its largest ring, for its label, and the others, which can be holes in it. */ ring: [number, number][]; others: [number, number][][]; box: Box };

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

/** The places on the main map, and the ones that get small maps. It's refused when one side of the globe can't show the main ones. */
export function splitApart(title: string, all: Place[], places: Places, own = places.apart ?? []) {
  const atlas = atlasOf(places), wanted = new Set(own.map(name => atlas.find(name))), rest = all.filter(p => !wanted.has(p));
  // When everything would be apart, nothing is.
  const main = rest.length ? rest : all, alone = rest.length ? all.filter(p => wanted.has(p)) : [];
  const camera = cameraFor(main);
  if (isTooWide(main, camera)) fail(`"${title}" has places on more of the globe than one side can show. Keep places that are closer together, or name some to go in small maps of their own with apart: ["..."].`);
  return { main, alone, camera };
}

/** Where a label this wide and high fits inside a ring with the most room around it, or nowhere. The middle of a place's box can be in the sea. */
export function roomIn(ring: [number, number][], wide: number, high: number, others: [number, number][][] = []): [x: number, y: number] | undefined {
  const box = boxOf(ring), { left, right, top, bottom } = box, [midX, midY] = middleOf(box);
  if (right - left < wide || bottom - top < high) return;
  // Long straight edges get points along them, so one can't pass through a label without being noticed.
  const rings = [ring, ...others], edge: number[] = [];
  for (const ring of rings) ring.forEach(([x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]!, many = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / 3)); for (let n = 0; n < many; n++) edge.push(x + (u - x) * n / many, y + (v - y) * n / many); });
  let best: [number, number] | undefined, most = -Infinity;
  for (let i = 1; i < TRIES; i++) for (let j = 1; j < TRIES; j++) {
    const x = left + (right - left) * i / TRIES, y = top + (bottom - top) * j / TRIES;
    // Where there's the same room, the nearest to the middle looks best.
    const off = Math.hypot(x - midX, y - midY) / 10;
    let room = Infinity;
    for (let n = 0; n < edge.length; n += 2) if ((room = Math.min(room, Math.max(Math.abs(edge[n]! - x) - wide / 2, Math.abs(edge[n + 1]! - y) - high / 2) - off)) < Math.max(most, -off)) break;
    if (room >= -off && room > most && rings.filter(r => isInside(r, x, y)).length % 2) { most = room; best = [x, y]; }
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
  const atlas = atlasOf(places!), found = findPlaces(title, by!, names, places!);
  const { main, alone, camera } = splitApart(title, [...found.keys()], places!, own), usual = new Set(places!.apart?.map(name => atlas.find(name)));
  // Where a camera goes only depends on the places, so a new size keeps it.
  const cameras = alone.map(place => cameraFor([place]));
  const behind = atlas.places.filter(p => !found.has(p) && !usual.has(p));

  const picture = svg("svg", { role: "group", "data-walk": true, "aria-label": `Map: ${title}. Use the arrow keys, or type the start of a name.` }), back = svg("g", { "aria-hidden": "true" }), rings = ["halo", "focus"].map(name => svg("path", { class: name, "data-decoration": true })), over = svg("g", {}, ...rings);
  const element = html("div", { class: "map" }, picture), key = keyList(), shadesFor = shader(asked);
  /** In order by name, and the name of each group. */
  const parts = new Map<string, { group: SVGGElement; path: SVGPathElement; text: SVGTextElement }>(), named = new Map<Element | null, string>(), sorted = [...found].sort(([, a], [, b]) => a.localeCompare(b, "en"));
  let shown: Settled | undefined, shading: Shading | undefined, laid = "", drawn = new Map<Place, Drawn>(), labels = new Map<Place, [x: number, y: number] | undefined>(), current: string | undefined;

  /** Its code when it has one, because short labels fit in more places, and the same kind everywhere is easier to read. */
  const labelFor = (place: Place) => place.code ?? found.get(place)!;
  /** Only one place is in the Tab order at a time, or getting past a map would take one press for each. Arrow keys go to the others. */
  const goTo = (name: string, isFocused = true) => { parts.get(current ?? name)!.group.setAttribute("tabindex", "-1"); current = name; parts.get(name)!.group.setAttribute("tabindex", "0"); if (isFocused) parts.get(name)!.group.focus(); };
  const nameAt = (target: Element) => named.get(target.closest(".place"));
  /** The nearest place in a direction. One that's more to the side counts as farther. */
  function beside(name: string, dx: number, dy: number) {
    const boxes = [...found].flatMap(([place, key]) => { const made = drawn.get(place); return made ? [[key, middleOf(made.box)] as const] : []; }), [x, y] = boxes.find(([key]) => key === name)![1];
    return boxes.flatMap(([key, [px, py]]) => { const along = (px - x) * dx + (py - y) * dy, side = Math.abs((px - x) * dy + (py - y) * dx); return along > 1 && side < 2 * along ? [{ key, far: along + 2 * side }] : []; }).sort((a, b) => a.far - b.far)[0]?.key;
  }
  /** What has been typed, for a moment. Typing one letter again goes to the next name with it. */
  let typed = "", typedAt = 0;
  // Arrow keys follow the map, so they can miss a place that's inside another. Page Up and Page Down go through every name in order.
  picture.addEventListener("keydown", event => {
    const { key } = event, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (event.altKey || event.ctrlKey || event.metaKey || current === undefined) return;
    const order = [...parts.keys()], at = order.indexOf(current), turn = (n: number) => order[(n + order.length) % order.length]!, isTyping = !!typed && event.timeStamp - typedAt < 800;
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
  picture.addEventListener("focusin", event => { const name = nameAt(event.target as Element); if (name !== undefined && name !== current) goTo(name, false); markFocus(); });
  picture.addEventListener("focusout", markFocus);
  /** The outline of the place with focus goes over its neighbors, or they'd cover half of it. */
  function markFocus() {
    const part = parts.get(current ?? ""), on = part?.group.matches(":focus-visible") && part.path;
    over.toggleAttribute("hidden", !on);
    if (on) for (const ring of rings) ring.setAttribute("d", on.getAttribute("d")!);
  }

  /** Puts the places where they go. It only depends on the room there is, so a filter never moves anything. */
  function lay(wide: number, tall: number, rem: number) {
    const fit = ({ at, box }: Camera, room: Box): Camera => {
      const scale = Math.min(wideOf(room) / wideOf(box), highOf(room) / highOf(box)) / SPARE, x = middleOf(room)[0] - scale * middleOf(box)[0], y = middleOf(room)[1] - scale * middleOf(box)[1];
      return { at: point => { const [px, py, isNear] = at(point); return [x + px * scale, y + py * scale, isNear]; }, box: room };
    };
    const most = HEIGHT * tall * rem, high = Math.max(LEAST * rem, Math.min(most, wide * highOf(camera.box) / wideOf(camera.box))), large = fit(camera, { left: 0, right: wide, top: 0, bottom: high });
    const drawPlace = (place: Place, { at, box }: Camera): Drawn | undefined => {
      const rings = place.rings.map(ring => { const points = ring.map(at), near = points.some(p => p[2]) ? points.map(([x, y]) => [x, y] as [number, number]) : []; return cutTo(box, near); }), main = rings[place.main]!;
      return rings.some(ring => ring.length) ? { path: rings.filter(r => r.length).map(r => `M${r.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}Z`).join(""), ring: main, others: rings.filter(r => r !== main && r.length), box: boxOf(main) } : undefined;
    };
    const result = new Map<Place, Drawn>(), put = (some: Place[], part: Camera) => { for (const place of some) { const made = drawPlace(place, part); if (made) result.set(place, made); } };
    // The land around them is only there to show where they are, so it stops at the edge.
    put(behind, large); put(main, large);
    // Small maps go in a row at the lower left. They start as high as they can without covering the large one.
    const each = Math.min(APART * rem, (wide + GAP * rem) / Math.min(alone.length, Math.max(2, Math.floor(wide / (5 * rem)))) - GAP * rem), low = each * 0.75, inRow = Math.max(1, Math.floor((wide + GAP * rem) / (each + GAP * rem))), rows = Math.ceil(alone.length / inRow);
    const space = rows * (low + GAP * rem), over = Math.min(alone.length, inRow) * (each + GAP * rem);
    let under = 0;
    if (alone.length) for (const place of main) for (const ring of place.rings) for (const point of ring) { const [x, y] = large.at(point); if (x < over) under = Math.max(under, y + GAP * rem); }
    const from = Math.max(under, high - space), frames = alone.map((place, i) => { const left = (i % inRow) * (each + GAP * rem), top = from + Math.floor(i / inRow) * (low + GAP * rem), box = { left, right: left + each, top, bottom: top + low }; put([place], fit(cameras[i]!, box)); return box; });
    return { result, frames, high: alone.length ? Math.max(high, from + space - GAP * rem + 1) : high };
  }

  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        const name = nameAt(target), k = shown?.answer.items.findIndex(item => nameItem(item) === name) ?? -1;
        if (k < 0) return;
        const { path } = parts.get(name!)!;
        // The edge of a detailed place is slow to measure, so that waits until the tooltip needs it. It asks on every move of the pointer.
        return { d: 0, k, at, get shape() { return at ? edgeOf(path) : cornersOf(path.getBoundingClientRect()); } };
      },
    },
    draw(now, moves) {
      shown = now;
      const { answer, format, kept, pick, tall } = now, { items, values, status } = answer, rem = remOf(), wide = Math.max(160, element.clientWidth), size = [wide, tall, rem].join(), pen = measure(element, false), isNew = !parts.size;
      if (size !== laid) {
        laid = size;
        const { result, frames, high } = lay(wide, tall, rem);
        drawn = result;
        labels = new Map([...found.keys()].map(place => { const made = result.get(place); return [place, made && roomIn(made.ring, pen(labelFor(place), SMALL * rem, 700), SMALL * rem, made.others)]; }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...behind.flatMap(p => drawn.has(p) ? [svg("path", { class: "land", "data-decoration": true, d: drawn.get(p)!.path })] : []), ...frames.map(b => svg("rect", { class: "frame", "data-decoration": true, x: px(b.left + 0.5), y: px(b.top + 0.5), width: px(wideOf(b) - 1), height: px(highOf(b) - 1), rx: 6 })));
      }
      shading = shadesFor(now, values);
      const isMoving = moves && !isNew && found.size <= MOST_MOVING, at = new Map(items.map((item, k) => [nameItem(item), k]));
      // All the asking comes before any change, or the browser would work out the styles again for each place.
      const befores = new Map(isMoving ? [...parts].map(([name, { path }]) => [name, path.dataset.shade !== shadeOf(values[at.get(name) ?? -1] ?? NaN, shading) ? getComputedStyle(path).fill : undefined] as const) : []);
      for (const [place, name] of sorted) {
        const made = drawn.get(place);
        if (!made) continue;
        const k = at.get(name) ?? -1, value = values[k] ?? NaN, amount = k < 0 ? "No data" : readValue(answer, k, now.format);
        let part = parts.get(name);
        if (!part) {
          const path = svg("path"), text = svg("text", { "aria-hidden": "true" }), group = svg("g", { class: "place", tabindex: -1, role: pick ? "button" : "img" }, path, text);
          parts.set(name, part = { group, path, text }); named.set(group, name);
          group.addEventListener("click", () => shown?.pick?.(name));
        }
        const { group, path, text } = part, shade = shadeOf(value, shading), before = befores.get(name);
        path.setAttribute("d", made.path); path.dataset.shade = shade; path.setAttribute("class", status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : "");
        path.style.fill = shade ? `var(--${shade})` : "";
        if (before) moves!.add(() => () => moveFrom(path, { fill: before }, SHIFT));
        const isChosen = kept.has(name), spot = labels.get(place), label = spot ? labelFor(place) : "", [x, y] = spot ?? [0, 0];
        group.classList.toggle("chosen", isChosen);
        group.setAttribute("aria-label", `${name}${label && label !== name ? `, ${label}` : ""}: ${amount}`);
        if (pick) group.setAttribute("aria-pressed", String(isChosen));
        text.textContent = label; text.setAttribute("x", String(px(x))); text.setAttribute("y", String(px(y + SMALL * rem * 0.35)));
      }
      const order = [...parts];
      if (current === undefined && order.length) goTo(order[0]![0], false);
      // The chosen ones go last, so their outlines are over their neighbors.
      arrange(picture, [back, ...order.sort(([a], [b]) => Number(kept.has(a)) - Number(kept.has(b))).map(([, p]) => p.group), over]);
      markFocus();
      const has = (names: string) => !!picture.querySelector(names), icon = (name: string) => svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("rect", { class: name, x: 1, y: 1, width: 12, height: 12, rx: 2 }));
      key.draw([...(shading ? [ramp(shading, format)] : []), ...(has(".empty, .land") ? [{ words: "No data", icon: icon("empty") }] : []), ...(has(".gone") ? [{ words: "Hidden", icon: icon("gone") }] : [])]);
    },
    summary: ({ answer, format }) => sayEnds(answer, format, k => nameItem(answer.items[k]!)),
    about: () => sayShades(shading),
    caveat({ answer, format }) {
      const lost = answer.items.flatMap((item, k) => !atlas.find(nameItem(item)) ? [`${nameItem(item)}: ${readValue(answer, k, format)}`] : []);
      return [alone.length && `Not to scale: ${listAll(alone.map(p => found.get(p)!), true)}.`, lost.length && `Not on the map: ${lost.slice(0, 3).join(", ")}${lost.length > 3 ? `, and ${lost.length - 3} more` : ""}.`].filter(Boolean).join(" ");
    },
  };
}
