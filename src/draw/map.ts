// A map: places filled with a stronger shade for more, as they look from above a globe.
import { STATUS } from "../data/answer.ts";
import { fail, list } from "../data/error.ts";
import { atlasOf, boxOf, cameraFor, isTooWide, middleOf, type Place, type Places } from "../data/places.ts";
import { keyList, px } from "./dial.ts";
import { measure, remOf, svg } from "./dom.ts";
import { framesOf, highOf, landOf, layout, wideOf, type Drawn } from "./globe.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./heat.ts";
import { cornersOf, edgeOf } from "./place.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { walker } from "./walk.ts";
import { nameItem, readValue, sayEnds, sayLost } from "./words.ts";

/** The size of a label, in rem. */
export const SMALL = 0.8125;

/** The names that are on the map, and those that aren't. Two ways to write one place would need one color for two numbers. */
export function findPlaces(title: string, by: string, names: string[], places: Places) {
  const atlas = atlasOf(places), found = new Map<Place, string>();
  for (const name of names) {
    const place = atlas.find(name);
    if (!place) continue;
    if (found.has(place)) fail(`"${title}" has "${found.get(place)}" and "${name}" in "${by}", which are the same ${places.what}. Write it one way in the data.`);
    found.set(place, name);
  }
  if (!found.size) fail(`"${title}" can't find any names from "${by}" on its map, such as ${list(names.slice(0, 3))}. Its places have names like ${list(atlas.places.slice(0, 3).map(p => p.name))}. To put a dot at each name, add at: { latitude: "...", longitude: "..." }.`);
  return found;
}

/** The places on the main map, the ones that get small maps, and the land around them. It's refused when one side of the globe can't show the main ones. */
export function splitApart(title: string, all: Place[], places: Places, own = places.apart ?? []) {
  const atlas = atlasOf(places), wanted = new Set(own.map(name => atlas.find(name))), rest = all.filter(p => !wanted.has(p));
  // When everything would be apart, nothing is.
  const main = rest.length ? rest : all, alone = rest.length ? all.filter(p => wanted.has(p)) : [];
  const camera = cameraFor(main);
  if (isTooWide(main, camera)) fail(`"${title}" has places on more of the globe than one side can show. Keep places that are closer together, or name some to go in small maps of their own with apart: ["..."].`);
  // Data for most of the land shows all of it, or the few places without any would be cut off at the edge.
  const usual = new Set([...main, ...alone, ...(places.apart ?? []).map(name => atlas.find(name))]), behind = atlas.places.filter(p => !usual.has(p)), whole = cameraFor([...main, ...behind]);
  const isMost = wideOf(camera.box) > wideOf(whole.box) / 2 && highOf(camera.box) > highOf(whole.box) / 2 && !isTooWide([...main, ...behind], whole);
  return { main, alone, behind, camera: isMost ? whole : camera };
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

export function map({ title, by, places, scale: asked, names, apart: own }: AnyView & { names: string[] }): Chart {
  const atlas = atlasOf(places!), found = findPlaces(title, by!, names, places!);
  const split = splitApart(title, [...found.keys()], places!, own), { alone, behind } = split, lay = layout(split);

  const { element, picture, parts, nameAt, add, show } = walker<{ group: SVGGElement; path: SVGPathElement; text: SVGTextElement }>({
    title, outline: (name): string => parts.get(name)!.path.getAttribute("d")!, pick: name => shown?.pick?.(name),
    middles: () => [...found].flatMap(([place, name]) => { const made = drawn.get(place); return made ? [[name, middleOf(made.box)] as const] : []; }),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked);
  const sorted = [...found].sort(([, a], [, b]) => a.localeCompare(b, "en"));
  let shown: Settled | undefined, shading: Shading | undefined, laid = "", drawn = new Map<Place, Drawn>(), labels = new Map<Place, [x: number, y: number] | undefined>();

  /** Its code when it has one, because short labels fit in more places, and the same kind everywhere is easier to read. */
  const labelFor = (place: Place) => place.code ?? found.get(place)!;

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
        const { frames, high, ...made } = lay(wide, tall, rem);
        drawn = made.drawn;
        labels = new Map([...found.keys()].map(place => { const made = drawn.get(place); return [place, made && roomIn(made.ring, pen(labelFor(place), SMALL * rem, 700), SMALL * rem, made.others)]; }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...behind.flatMap(p => drawn.has(p) ? [landOf(drawn.get(p)!.path)] : []), ...framesOf(frames));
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
          part = add(name, { group, path, text });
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
      show(back, name => Number(kept.has(name)));
      const has = (names: string) => !!picture.querySelector(names), icon = (name: string) => svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("rect", { class: name, x: 1, y: 1, width: 12, height: 12, rx: 2 }));
      key.draw([...(shading ? [ramp(shading, format)] : []), ...(has(".empty, .land") ? [{ words: "No data", icon: icon("empty") }] : []), ...(has(".gone") ? [{ words: "Hidden", icon: icon("gone") }] : [])]);
    },
    summary: ({ answer, format }) => sayEnds(answer, format, k => nameItem(answer.items[k]!)),
    about: () => sayShades(shading),
    caveat: ({ answer, format }) => sayLost(alone.map(p => found.get(p)!), answer, format, name => !!atlas.find(name)),
  };
}
