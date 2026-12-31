// A map: places filled with a stronger shade for more, as they look from above a globe.
import { STATUS } from "../data/answer.ts";
import { fail, list } from "../data/error.ts";
import { atlasOf, boxOf, middleOf, type Place, type Places } from "../data/places.ts";
import { keyList, px } from "./dial.ts";
import { choice, html, measure, remOf, set, svg, tick, write } from "./dom.ts";
import { framesOf, landOf, layout, SMALL, splitApart, type Drawn } from "./globe.ts";
import { hasLeaders, leaderOf, LED, sayLeader, sayLeaders, WHY } from "./leaders.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { OTHERS, type Ink } from "./inks.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./heat.ts";
import { cornersOf, edgeOf } from "./place.ts";
import { textured } from "./texture.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { walker } from "./walk.ts";
import { nameItem, readValue, sayEnds, sayLost } from "./words.ts";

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

export function map({ title, kind, by, places, scale: asked, names, apart: own, across }: AnyView & { names: string[] }): Chart {
  const atlas = atlasOf(places!), found = findPlaces(title, by!, names, places!);
  const split = splitApart(title, [...found.keys()], places!, own), { alone, behind } = split, lay = layout(split);

  const { element, picture, parts, nameAt, mark, show } = walker("path", {
    title, outline: (name): string => parts.get(name)!.shape.getAttribute("d")!, pick: name => shown?.pick?.(name),
    middles: () => [...found].flatMap(([place, name]) => { const made = drawn.get(place); return made ? [[name, middleOf(made.box)] as const] : []; }),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked);
  const sorted = [...found].sort(([, a], [, b]) => a.localeCompare(b, "en"));
  let shown: Settled | undefined, shading: Shading | undefined, laid = "", drawn = new Map<Place, Drawn>(), labels = new Map<Place, [x: number, y: number] | undefined>();

  /** Its code when it has one, because short labels fit in more places, and the same kind everywhere is easier to read. */
  const labelFor = (place: Place) => place.code ?? found.get(place)!;

  const isLed = hasLeaders({ kind, across }), textures = new Map<string, SVGElement>(), choices = new Map<string, HTMLElement>();
  /** Puts a category's color and pattern on a place, and takes away the last one's. Nothing can be told by color alone. */
  function paint(name: string, d: string, ink: Ink | undefined) {
    const { shape, text } = parts.get(name)!;
    set(shape, "data-ink", ink?.color ?? "");
    shape.style.fill = ink ? `var(--${ink.color})` : ""; text.style.fill = ink ? `var(--on-${ink.color})` : ""; text.style.setProperty("--halo", ink ? `var(--${ink.color})` : "none");
    const was = textures.get(name);
    if (was?.dataset.texture === ink?.texture && was?.getAttribute("d") === (ink && d)) return;
    was?.remove(); textures.delete(name);
    if (ink) { const now = textured(ink.texture, d, false, true); textures.set(name, now); shape.after(now); }
  }
  /** Each category that has a color, which filters the other charts, and one entry for the rest. One that's chosen stays, so people can take it back. */
  function drawCategories(now: Settled, wins: Set<string>) {
    const { kept, ink, pick } = now.splits[1]!, looks = now.answer.grid!.columns.filter(c => wins.has(c.name) || kept.has(c.name)).map(({ name }) => ({ name, ink: ink({ name }) })), isOwn = (l: { name: string; ink: Ink }) => l.ink !== OTHERS || kept.has(l.name), others = looks.filter(l => !isOwn(l)).length;
    return [...looks.filter(isOwn), ...(others ? [{ name: "", ink: OTHERS }] : [])].map(({ name, ink }) => {
      const words = name || `Others (${others})`, button = choices.get(name) ?? choice("mark", name && pick ? () => pick(name) : undefined, tick(), svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }), html("span"));
      choices.set(name, button);
      const box = "M1 1H13V13H1Z", fill = svg("path", { d: box, class: "led" });
      fill.style.fill = `var(--${ink.color})`;
      button.querySelector("svg:last-of-type")!.replaceChildren(fill, textured(ink.texture, box, false, true)); write(button.lastElementChild!, words);
      if (name && pick) set(button, "aria-pressed", String(kept.has(name)));
      return button.parentElement as HTMLLIElement | null ?? html("li", {}, button);
    });
  }

  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        const name = nameAt(target), k = shown?.answer.items.findIndex(item => nameItem(item) === name) ?? -1;
        if (k < 0) return;
        const { shape: path } = parts.get(name!)!;
        // The edge of a detailed place is slow to measure, so that waits until the tooltip needs it. It asks on every move of the pointer.
        return { d: 0, k, at, get shape() { return at ? edgeOf(path) : cornersOf(path.getBoundingClientRect()); } };
      },
    },
    draw(now, moves) {
      shown = now;
      const { answer, format, kept, tall } = now, { items, values, status } = answer, rem = remOf(), wide = Math.max(160, element.clientWidth), size = [wide, tall, rem].join(), pen = measure(element, false), isNew = !parts.size;
      if (size !== laid) {
        laid = size;
        const { frames, high, ...made } = lay(wide, tall, rem);
        drawn = made.drawn;
        labels = new Map([...found.keys()].map(place => { const made = drawn.get(place); return [place, made && roomIn(made.ring, pen(labelFor(place), SMALL * rem, 700), SMALL * rem, made.others)]; }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...behind.flatMap(p => drawn.has(p) ? [landOf(drawn.get(p)!.path)] : []), ...framesOf(frames));
      }
      if (!isLed) shading = shadesFor(now, values);
      const wins = new Set<string>();
      const isMoving = moves && !isNew && !isLed && found.size <= MOST_MOVING, at = new Map(items.map((item, k) => [nameItem(item), k]));
      // All the asking comes before any change, or the browser would work out the styles again for each place.
      const befores = new Map(isMoving ? [...parts].map(([name, { shape: path }]) => [name, path.dataset.shade !== shadeOf(values[at.get(name) ?? -1] ?? NaN, shading) ? getComputedStyle(path).fill : undefined] as const) : []);
      for (const [place, name] of sorted) {
        const made = drawn.get(place);
        if (!made) continue;
        const k = at.get(name) ?? -1, value = values[k] ?? NaN, leader = isLed && k >= 0 ? leaderOf(now, k) : undefined, spot = labels.get(place), label = spot ? labelFor(place) : "", [x, y] = spot ?? [0, 0];
        const { shape: path, text } = mark(name, `${name}${label && label !== name ? `, ${label}` : ""}: ${k < 0 ? "No data" : isLed ? sayLeader(now, k) : readValue(answer, k, format)}`, now), shade = isLed ? "" : shadeOf(value, shading), before = befores.get(name);
        path.setAttribute("d", made.path); path.dataset.shade = shade; path.setAttribute("class", leader ? "why" in leader ? { tied: "tied", hidden: "gone", none: "empty" }[leader.why] : "led" : status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : "");
        if (leader && "name" in leader) wins.add(leader.name);
        if (isLed) paint(name, made.path, leader && "name" in leader ? now.splits[1]!.ink(leader) : undefined); else path.style.fill = shade ? `var(--${shade})` : "";
        if (before) moves!.add(() => () => moveFrom(path, { fill: before }, SHIFT));
        text.textContent = label; text.setAttribute("x", String(px(x))); text.setAttribute("y", String(px(y + SMALL * rem * 0.35)));
      }
      show(back, name => Number(kept.has(name)));
      const has = (names: string) => !!picture.querySelector(names), icon = (name: string) => svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("rect", { class: name, x: 1, y: 1, width: 12, height: 12, rx: 2 }));
      key.draw([...(isLed ? drawCategories(now, wins) : []), ...(shading ? [ramp(shading, format)] : []), ...(has(".empty, .land") ? [{ words: "No data", icon: icon("empty") }] : []), ...(has(".tied") ? [{ words: WHY.tied, icon: icon("tied") }] : []), ...(has(".gone") ? [{ words: "Hidden", icon: icon("gone") }] : [])]);
    },
    summary: now => isLed ? sayLeaders(now) : sayEnds(now.answer, now.format, k => nameItem(now.answer.items[k]!)),
    ...(isLed && { own: LED }),
    about: () => sayShades(shading),
    caveat: ({ answer, format }) => sayLost(alone.map(p => found.get(p)!), answer, format, name => !!atlas.find(name)),
  };
}
