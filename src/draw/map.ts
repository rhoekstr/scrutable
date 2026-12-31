// A map: places filled with a stronger shade for more, as they look from above a globe.
import { isOthers, STATUS, type Item } from "../data/answer.ts";
import { fail, list } from "../data/error.ts";
import { atlasOf, boxOf, middleOf, type Box, type Place, type Places } from "../data/places.ts";
import { keyList, px } from "./dial.ts";
import { choice, html, measure, remOf, set, svg, tick, write } from "./dom.ts";
import { framesOf, isOver, landOf, layout, SMALL, SPACED, splitApart, type Drawn } from "./globe.ts";
import { coloredIn, leaderOf, leadersOf, LED, sayLeader, sayLeaders, WHY } from "./leaders.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { OTHERS, type Ink } from "./inks.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./heat.ts";
import { cornersOf, edgeOf } from "./place.ts";
import { retexture, textured } from "./texture.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { walker } from "./walk.ts";
import { keyOf, nameItem, readValue, sayEnds, sayLost } from "./words.ts";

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
export const isInside = (ring: [number, number][], x: number, y: number) => ring.reduce((isIn, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]!; return ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay) ? !isIn : isIn; }, false);

export function map(view: AnyView & { names: string[] }): Chart {
  const { title, by, places, scale: asked, names, across } = view, atlas = atlasOf(places!), found = findPlaces(title, by!, names, places!);
  const split = splitApart(view, [...found.keys()]), { alone, behind, regionFor, regionOf, regions } = split, lay = layout(split);

  const { element, picture, parts, nameAt, mark, show } = walker("path", {
    title, outline: (name): string => parts.get(name)!.shape.getAttribute("d")!, pick: name => shown?.pick?.(name),
    middles: () => [...found].flatMap(([place, name]) => { const made = drawn.get(place); return made ? [[name, middleOf(made.box)] as const] : []; }),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked);
  const sorted = [...found].sort(([, a], [, b]) => a.localeCompare(b, "en"));
  let shown: Settled | undefined, shading: Shading | undefined, laid = "", drawn = new Map<Place, Drawn>(), labels = new Map<Place, [x: number, y: number] | undefined>();

  /** Its code when it has one, because short labels fit in more places, and the same kind everywhere is easier to read. */
  const labelFor = (place: Place) => place.code ?? found.get(place)!;

  const isLed = across !== undefined, choices = new Map<string, HTMLElement>();
  /** Puts a category's color and pattern on a place, and takes away the last one's. Nothing can be told by color alone. */
  function paint(name: string, d: string, ink: Ink | undefined, hasLabel: boolean) {
    const { group, shape, text } = parts.get(name)!, was = group.querySelector(".texture"), color = ink ? `var(--${ink.color})` : "";
    shape.style.fill = color;
    if (hasLabel) { text.style.fill = ink ? `var(--on-${ink.color})` : ""; text.style.setProperty("--halo", color); }
    if (was && ink) retexture(was, ink.texture, d); else if (ink) shape.after(textured(ink.texture, d, false, true)); else was?.remove();
  }
  /** Each category that has a color, which filters every chart, and one entry for the rest. One that's chosen stays, so people can take it back. */
  function drawCategories(now: Settled, wins: Set<string>, inkOf: (item: Item) => Ink) {
    const { kept, pick } = now.splits[1]!, all = now.answer.grid!.columns.filter(c => wins.has(c.name) || kept.has(c.name)), own = all.filter(c => inkOf(c) !== OTHERS || kept.has(c.name)), others = all.length - own.length;
    return [...own, ...(others ? [{ others }] : [])].map((item: Item) => {
      const name = keyOf(item), { color, texture } = inkOf(item), act = name && pick ? () => pick(name) : undefined, button = choices.get(name) ?? choice("mark", act), box = "M1 1H13V13H1Z", fill = svg("path", { d: box, class: "led" });
      choices.set(name, button);
      fill.style.fill = `var(--${color})`;
      button.replaceChildren(tick(), svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, fill, textured(texture, box, false, true)), html("span", {}, nameItem(item)));
      if (act) button.setAttribute("aria-pressed", String(kept.has(name)));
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
        const taken: Box[] = [], letter = SMALL * rem;
        labels = new Map([...found.keys()].map(place => {
          const made = drawn.get(place), words = labelFor(place), wide = pen(words, letter, 700), spot = made && roomIn(made.ring, wide, letter, made.others);
          if (!spot) return [place, undefined];
          // Each fits its own place, and could still reach the next one's when people space their letters out.
          const [x, y] = spot, half = wide / 2 + letter * SPACED * words.length / 2, box = { left: x - half, right: x + half, top: y - letter / 3, bottom: y + letter / 3 };
          if (taken.some(t => isOver(t, box))) return [place, undefined];
          taken.push(box);
          return [place, spot];
        }));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(high)}`); picture.style.height = `${px(high)}px`;
        back.replaceChildren(...behind.flatMap(p => drawn.has(p) ? [landOf(drawn.get(p)!.path)] : []), ...framesOf(frames));
      }
      if (!isLed) shading = shadesFor(now, values);
      const wins = new Set<string>(), leaders = isLed ? leadersOf(now) : [], colored = isLed ? coloredIn(now, atlas) : [], inkOf = (item: Item) => isOthers(item) || !colored.includes(item.name) ? OTHERS : now.splits[1]!.ink(item);
      const isMoving = moves && !isNew && found.size <= MOST_MOVING, at = new Map(items.map((item, k) => [nameItem(item), k]));
      // All the asking comes before any change, or the browser would work out the styles again for each place.
      const befores = new Map(isMoving ? [...parts].map(([name, { shape: path }]) => [name, path.dataset.shade !== shadeOf(values[at.get(name) ?? -1] ?? NaN, shading) ? getComputedStyle(path).fill : undefined] as const) : []);
      for (const [place, name] of sorted) {
        const made = drawn.get(place);
        if (!made) continue;
        const k = at.get(name) ?? -1, isOut = k < 0 && (isLed && now.splits[1]!.kept.size > 0 || kept.size > 0 && !kept.has(name)), value = values[k] ?? NaN, leader = leaders[k], spot = labels.get(place), label = spot ? labelFor(place) : "", [x, y] = spot ?? [0, 0];
        const { shape: path, text } = mark(name, `${name}${label && label !== name ? `, ${label}` : ""}${regionFor(place)}: ${k < 0 ? isOut ? WHY.out : WHY.empty : leader ? sayLeader(now, leader) : readValue(answer, k, format)}`, now), shade = shadeOf(value, shading), before = befores.get(name);
        set(path, "d", made.path); set(path, "data-shade", shade); set(path, "class", isOut ? "out" : leader ? leader.why ?? "led" : status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : "");
        const isWon = leader && !leader.why;
        if (isWon) wins.add(leader.name);
        if (isLed) paint(name, made.path, isWon ? inkOf(leader) : undefined, !!label); else path.style.fill = shade ? `var(--${shade})` : "";
        if (before) moves!.add(() => () => moveFrom(path, { fill: before }, SHIFT));
        write(text, label); set(text, "x", px(x)); set(text, "y", px(y + SMALL * rem * 0.35));
      }
      show(back, name => Number(kept.has(name)));
      key.draw([...(isLed ? drawCategories(now, wins, inkOf) : []), ...(shading ? [ramp(shading, format)] : []), ...Object.entries(WHY).flatMap(([name, words]) => picture.querySelector(name === "empty" ? ".empty, .land" : `.${name}`) ? [{ words, icon: svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("rect", { class: name, x: 1, y: 1, width: 12, height: 12, rx: 2 })) }] : [])]);
    },
    summary: now => isLed ? sayLeaders(now) : sayEnds(now.answer, now.format, k => nameItem(now.answer.items[k]!)),
    ...(isLed && { own: LED }),
    about: () => sayShades(shading),
    ...(view.regions && { regions, regionOf: (name: string) => { const place = atlas.find(name); return place && regionOf(place); } }),
    // The largest category has a comma in it.
    caveat: now => sayLost(alone.map(p => found.get(p)!), now.answer, name => !!atlas.find(name), k => isLed ? sayLeader(now, leaderOf(now, k)) : readValue(now.answer, k, now.format), isLed ? "; " : undefined),
  };
}
