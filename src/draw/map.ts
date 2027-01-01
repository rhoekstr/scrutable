// A map: places filled with a stronger shade for more, as they look from above a globe.
import { isOthers, STATUS, type Item } from "../data/answer.ts";
import { fail, list } from "../data/error.ts";
import { areasIn, noneOf } from "../data/areas.ts";
import { around, atlasOf, boxOf, isInside, middleOf, type Box, type Place, type Places } from "../data/places.ts";
import { keyList, px } from "./dial.ts";
import { choice, html, measure, remOf, set, svg, tick, widthOf, write } from "./dom.ts";
import { borderFor, closer, framesOf, isOver, landOf, layout, SMALL, SMALLER, SPACED, splitApart, zoom, type Drawn, type Inset, type Split } from "./globe.ts";
import { coloredIn, leaderOf, leadersOf, LED, sayLeader, sayLeaders, WHY } from "./leaders.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { OTHERS, type Ink } from "./inks.ts";
import { isListed, layoutNames, layoutTiles, LINE, splitFor, type LayTiles } from "./tiles.ts";
import { ramp, sayShades, shadeOf, shader, type Shading } from "./shades.ts";
import { cornersOf, edgeOf } from "./place.ts";
import { retexture, textured, type Texture } from "./texture.ts";
import type { AnyView, Over, Placed, Settled } from "./view.ts";
import { walker } from "./walk.ts";
import { keyOf, listAll, nameItem, readValue, sayEnds, sayLost } from "./words.ts";

/** The names that are on the map, and those that aren't. Two ways to write one place would need one color for two numbers. */
export function findPlaces(title: string, by: string, names: string[], places: Places, isTiled = false) {
  const atlas = atlasOf(places), found = new Map<Place, string>();
  for (const name of names) {
    const place = atlas.find(name);
    if (!place) continue;
    if (found.has(place)) fail(`"${title}" has "${found.get(place)}" and "${name}" in "${by}", which are the same ${places.what}. Write it one way in the data.`);
    found.set(place, name);
  }
  if (!found.size) fail(`"${title}" can't find any names from "${by}" on its map, such as ${list(names.slice(0, 3))}. Its places have names like ${list(atlas.places.slice(0, 3).map(p => p.name))}. ${isTiled ? "If they aren't places, leave out places, and their tiles go in order by name." : `To put a dot at each name, add at: { latitude: "...", longitude: "..." }.`}`);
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

/** With more places than this, the map changes at once and doesn't move there. */
const MOST_ZOOMING = 300;
/** Where everything goes in one view of the map. */
type Laid = { drawn: Map<Place, Drawn>; frames: Box[]; high: number; /** How tall the letters are, in pixels. */ letter: number; /** The lines of each place's label, or one that's empty when nothing fits. */ words: Map<Place, string[]>; labels: Map<Place, [x: number, y: number] | undefined> };

export function map(view: AnyView & { names: string[] }, over?: Over): Placed {
  const { title, by, places, scale: asked, names, across, tiles } = view, atlas = atlasOf(places!), isNames = isListed(places!);
  // Names that aren't places are never looked up, so two that differ only in capitals are two tiles, as they're two bars.
  const found = isNames ? new Map(atlas.places.map(place => [place, place.name])) : findPlaces(title, by!, names, places!, !!tiles);
  // A layer under the first one only ever shows a part, and all of it could be more than one side of the globe.
  const stack = view.zoom, isPart = !!stack?.layer, split = isNames || isPart ? undefined : splitFor(view, [...found.keys()]), { alone = [], regionFor = () => "", regionOf = () => undefined, regions = [] } = split ?? {}, onGlobe = split && !tiles ? layout(split) : undefined;
  const lay: LayTiles = onGlobe ? (wide, tall, rem) => onGlobe(wide, tall, rem) : split ? layoutTiles(tiles!, places!, split) : layoutNames(tiles!, atlas.places);
  if (stack && split) stack.frame.high = (wide, tall, rem) => whole && room === JSON.stringify([wide, tall, rem]) ? whole.high : lay(wide, tall, rem, () => 0).high;

  const { element, picture, stage, parts, nameAt, mark, show, focusOn, clear } = walker("path", {
    title, top: over?.arrows, outline: (name): string => parts.get(name)!.shape.getAttribute("d")!, pick: name => shown?.pick?.(name),
    // The land around a closer look can have names too, and nobody can go there.
    middles: (): (readonly [string, readonly [number, number]])[] => [...found].flatMap(([place, name]) => { const made = drawn.get(place); return made && parts.get(name)?.group.isConnected ? [[name, middleOf(made.box)]] : []; }),
  }), back = svg("g", { "aria-hidden": "true" });
  const key = keyList(), shadesFor = shader(asked);
  /** The order for the keyboard and screen readers. Tiles of names are already in the order they're drawn in, with "Team 2" before "Team 10". */
  const sorted = isNames ? [...found] : [...found].sort(([, a], [, b]) => a.localeCompare(b, "en"));
  let shown: Settled | undefined, shading: Shading | undefined, laid = "", room = "", drawn = new Map<Place, Drawn>();
  /** The whole map in the room there is now, to go back to. */
  let whole: Laid | undefined;
  /** How it's laid out now, and the first place that a closer look is of. */
  let at: Laid | undefined, near: Place | undefined;

  const isLed = across !== undefined, choices = new Map<string, HTMLElement>();
  /** Puts a color and its pattern on a place, and takes away the last ones. Nothing can be told by color alone. A category always has its pattern, and a shade has dots when patterns are on. */
  function paint(name: string, d: string, { color, texture }: { color?: string; texture?: Texture }, hasLabel: boolean) {
    const { group, shape, text } = parts.get(name)!, was = group.querySelector(".texture"), fill = color ? `var(--${color})` : "";
    shape.style.fill = fill;
    if (hasLabel) { text.style.fill = isLed && color ? `var(--on-${color})` : ""; text.style.setProperty("--halo", fill); }
    if (was && texture) retexture(was, texture, d); else if (texture) shape.after(textured(texture, d, false, isLed)); else was?.remove();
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

  /** Lays it all out. A place has its code when there is one, because short labels fit in more places, and the same kind everywhere is easier to read. */
  function layOut(lay: LayTiles, wide: number, tall: number, rem: number): Laid {
    const pen = measure(element, false);
    let letter = 0, words = new Map<Place, string[]>(), here: Place[] = [];
    const wideOf = (text: string) => pen(text, letter, 700), layAt = (large: number) => {
      letter = large * rem;
      const made = lay(wide, tall, rem, text => wideOf(text) + SPACED * letter * (text.length - 1)), linesFor = made.linesFor ?? (text => [text]);
      // Every place on a map of tiles has one, and a shape can be past the edge.
      here = [...found.keys()].filter(place => made.drawn.has(place));
      words = new Map(here.map(place => [place, linesFor(place.code ?? found.get(place)!)]));
      return made;
    };
    let made = layAt(SMALL);
    // On the narrowest screens the letters are a little smaller, so every tile still has its code.
    if (!isNames && tiles && [...words.values()].some(lines => /^…?$/.test(lines.join("")))) made = layAt(SMALLER);
    const { drawn, frames, high } = made, taken: Box[] = [];
    return { drawn, frames, high, letter, words, labels: new Map(here.map(place => {
      const made = drawn.get(place)!, label = words.get(place)!.join(" "), wide = wideOf(label), spot = tiles ? label ? [...middleOf(made.box)] as [number, number] : undefined : roomIn(made.ring, wide, letter, made.others);
      if (!spot || tiles) return [place, spot];
      // Each fits its own place, and could still reach the next one's when people space their letters out.
      const [x, y] = spot, half = wide / 2 + letter * SPACED * label.length / 2, box = { left: x - half, right: x + half, top: y - letter / 3, bottom: y + letter / 3 };
      if (taken.some(t => isOver(t, box))) return [place, undefined];
      taken.push(box);
      return [place, spot];
    })) };
  }
  /** For a layer under the first one: the places in some larger areas, such as the counties in a state. */
  function partIn(areas: ReadonlySet<string>) {
    const id = JSON.stringify([...areas]);
    if (part?.id === id) return part;
    const inside = areasIn(stack!.areas, stack!.layer, areas), all = atlas.places.filter(p => inside.has(p.name));
    return part = { id, inside, split: closer(() => splitFor(view, all, true)), chosen: all };
  }
  let part: { id: string; inside: Set<string>; chosen: Place[]; split: Split | undefined } | undefined;
  /** The places people chose, and how to look closer at them. A tile is as easy to read at any size, so a map of them stays whole. */
  function closeTo(kept: ReadonlySet<string>, areas?: ReadonlySet<string>) {
    // The other end of an arrow can be anywhere, so a map of flows stays whole.
    const part = areas && partIn(areas), chosen = !over && !tiles && kept.size ? sorted.flatMap(([place, name]) => kept.has(name) && (!part || part.inside.has(place.name)) ? [place] : []) : [];
    // The chosen ones can all be somewhere else, or be the locations that aren't in any place.
    if (part && !chosen.length) return part;
    const id = JSON.stringify([[...areas ?? []], chosen.map(p => p.name)]);
    return close.id === id ? close : close = { id, chosen, split: chosen.length ? closer(() => splitApart(view, chosen)) ?? part?.split : undefined };
  }
  /** The places that the names in the picture are from. */
  let parted: Set<string> | undefined;
  let close: { id: string; chosen: Place[]; split?: Split | undefined } = { id: "", chosen: [] };
  /** A closer look at some places. It's as tall as the whole map, so the card doesn't change its size. */
  const layNear = (high: number, split: Split): LayTiles => { if (tiles) return layoutTiles(tiles, places!, split, high); const onGlobe = layout(split); return (wide, tall, rem) => onGlobe(wide, tall, rem, 0, high); };

  const spots = new Map<string, ReturnType<Placed["spotOf"]>>();
  function spotOf(name: string): ReturnType<Placed["spotOf"]> {
    const place = atlas.find(name), made = place && parts.get(name)?.group.isConnected ? drawn.get(place) : undefined;
    if (!made) return;
    if (!spots.has(name)) { const label = at!.labels.get(place!); spots.set(name, { at: label ?? roomIn(made.ring, 0, 0, made.others) ?? [...middleOf(made.box)], r: label ? at!.letter * 0.8 : 2 }); }
    return spots.get(name);
  }
  /** What a small map is called: its place, as the data writes it, or its group. */
  const nameOf = ({ name, places }: Inset) => Object.hasOwn(view.places!.groups ?? {}, name) ? name : found.get(places[0]!) ?? name;
  const caveat = (now: Settled) => {
    const { where, answer, kept, format } = now, none = stack && noneOf(places!), read = (k: number) => isLed ? sayLeader(now, leaderOf(now, k)) : readValue(answer, k, format), k = none ? answer.items.findIndex(item => nameItem(item) === none) : -1;
    const lost = where?.lost ?? [], small = tiles ? [] : (closeTo(kept, where?.inside[stack?.layer ?? 0]).split?.alone ?? alone).map(nameOf);
    // The largest category has a comma in it.
    return [sayLost(small, answer, name => name === none || !!atlas.find(name), read, isLed ? "; " : undefined), lost.length && k >= 0 && `${none}: ${listAll(lost.length > 3 ? [...lost.slice(0, 2), `${lost.length - 2} more`] : lost, true)}, at ${read(k)}.`].filter(Boolean).join(" ");
  };
  return {
    element, key: key.list, fitsWidth: true, spotOf,
    ...(stack && { zoom: {
      boxOf: names => around([...drawn].flatMap(([place, { box }]) => (names ? names.has(place.name) : !parted || parted.has(place.name)) ? [box] : [])),
      move: (moves, was, now) => zoom(moves, stage, was, now), focus: focusOn, canShow: areas => !!partIn(areas).split,
    } }),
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
      const { answer, format, kept, tall } = now, { items, values, status } = answer, rem = remOf(), wide = Math.max(160, widthOf(element)), isNew = !parts.size;
      const areas = now.where?.inside[stack?.layer ?? 0], { inside } = areas ? partIn(areas) : {}, { chosen, id, split: close } = closeTo(kept, areas), size = JSON.stringify([wide, tall, rem]), next = size + id, isLaid = next !== laid;
      const isHere = (place: Place) => !inside || inside.has(place.name);
      if (isLaid) {
        const was = drawn, isSame = size === room;
        laid = next; room = size;
        if (isPart) {
          if (inside !== parted) { parted = inside; clear(); }
          at = layOut(layNear(stack.frame.high(wide, tall, rem), close!), wide, tall, rem);
        } else {
          if (!isSame || !whole) whole = layOut(lay, wide, tall, rem);
          at = close ? layOut(layNear(whole.high, close), wide, tall, rem) : whole;
        }
        ({ drawn } = at); spots.clear();
        picture.style.setProperty("--letters", `${px(at.letter)}px`);
        picture.style.setProperty("--border", borderFor([...drawn].flatMap(([place, made]) => isHere(place) && !made.border ? [made] : [])));
        picture.setAttribute("viewBox", `0 0 ${px(wide)} ${px(at.high)}`); picture.style.height = `${px(at.high)}px`;
        back.replaceChildren(...[...drawn].flatMap(([place, made]) => found.has(place) && isHere(place) ? [] : [landOf(made.path, !isHere(place), made.border)]), ...framesOf(at.frames));
        const same = close ? chosen.find(p => was.has(p)) : near;
        if (moves && isSame && same && drawn.has(same) && drawn.size <= MOST_ZOOMING) zoom(moves, stage, was.get(same)!.box, drawn.get(same)!.box);
        near = close && chosen[0];
      }
      const { labels, words, letter } = at!;
      // Thousands of places are slow enough without a pattern that nobody sees. The look draws them again when it changes.
      const isDotted = !!element.closest("[data-textures]");
      // A chosen place's own number is far larger than what each of the others exchanged with it.
      const toned = over && kept.size ? values.map((value, k) => kept.has(nameItem(items[k]!)) ? NaN : value) : values;
      if (!isLed) shading = shadesFor(now, toned);
      const wins = new Set<string>(), leaders = isLed ? leadersOf(now) : [], colored = isLed ? coloredIn(now, atlas) : [], inkOf = (item: Item) => isOthers(item) || !colored.includes(item.name) ? OTHERS : now.splits[1]!.ink(item);
      const isMoving = moves && !isNew && found.size <= MOST_MOVING, placeOf = new Map(items.map((item, k) => [nameItem(item), k]));
      // All the asking comes before any change, or the browser would work out the styles again for each place.
      const befores = new Map(isMoving ? [...parts].map(([name, { shape: path }]) => [name, path.dataset.shade !== shadeOf(toned[placeOf.get(name) ?? -1] ?? NaN, shading) ? getComputedStyle(path).fill : undefined] as const) : []);
      /** The names in view. */
      const shows = new Set<string>();
      for (const [place, name] of sorted) {
        const made = drawn.get(place);
        if (!made || !isHere(place)) continue;
        shows.add(name);
        const k = placeOf.get(name) ?? -1, isOut = k < 0 && (isLed && now.splits[1]!.kept.size > 0 || kept.size > 0 && !kept.has(name)), value = values[k] ?? NaN, leader = leaders[k], spot = labels.get(place), lines = spot ? words.get(place)! : [], label = lines.join(" "), [x, y] = spot ?? [0, 0];
        const { shape: path, text } = mark(name, `${name}${label && place.code !== undefined && !name.startsWith(place.code) ? `, ${place.code}` : ""}${regionFor(place)}: ${k < 0 ? isOut ? WHY.out : WHY.empty : leader ? sayLeader(now, leader) : `${over ? `${over.name} ` : ""}${readValue(answer, k, format)}`}`, now, !!stack), shade = shadeOf(toned[k] ?? NaN, shading), before = befores.get(name);
        if (isLaid && path.style.getPropertyValue("--border") !== (made.border ?? "")) path.style.setProperty("--border", made.border ?? "");
        set(path, "d", made.path); set(path, "data-shade", shade); set(path, "class", isOut ? "out" : leader ? leader.why ?? "led" : status[k] === STATUS.hidden ? "gone" : Number.isNaN(value) ? "empty" : over && kept.has(name) ? "own" : "");
        const isWon = leader && !leader.why;
        if (isWon) wins.add(leader.name);
        paint(name, made.path, isWon ? inkOf(leader) : shade ? { color: shade, ...(isDotted && { texture: shade }) } : {}, !!label);
        if (before) moves!.add(() => () => moveFrom(path, { fill: before }, SHIFT));
        const middle = y + letter * 0.35;
        // A space between two lines has a place of its own, so it doesn't push either of them to the side.
        const put = (line: string, i: number) => svg("tspan", { x: px(x), y: px(middle + (i - (lines.length - 1) / 2) * LINE * rem) }, line);
        // Lines only move when the room does, and making them again for every filter would be slow. A name that had lines can be on one now.
        if (lines.length < 2 && !text.childElementCount) write(text, label);
        else if (isLaid || text.textContent !== label) text.replaceChildren(...lines.length < 2 ? [label] : lines.flatMap((line, i) => i ? [put(" ", i), put(line, i)] : [put(line, i)]));
        set(text, "x", px(x)); set(text, "y", px(middle));
      }
      show(back, name => Number(kept.has(name)), name => shows.has(name));
      key.draw([...(isLed ? drawCategories(now, wins, inkOf) : []), ...(shading ? [ramp(shading, format, over?.name, isDotted)] : []), ...Object.entries(WHY).flatMap(([name, words]) => picture.querySelector(name === "empty" ? ".empty, .land:not(.around)" : `.${name}`) ? [{ words, icon: svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("rect", { class: name, x: 1, y: 1, width: 12, height: 12, rx: 2 })) }] : [])]);
    },
    summary(now) {
      if (isLed) return sayLeaders(now);
      const { answer, format } = now, none = stack && noneOf(places!), all = [...answer.items.keys()].filter(k => nameItem(answer.items[k]!) !== none);
      return sayEnds({ values: Float64Array.from(all, k => answer.values[k]!), status: Uint8Array.from(all, k => answer.status[k]!) }, format, k => nameItem(answer.items[all[k]!]!));
    },
    ...(isLed && { own: LED }),
    about: () => [tiles && (isNames ? "Every tile is the same size, and they're in order by name." : `Every ${places!.what} is a tile of the same size, about where it is on a map.${alone.length ? ` ${listAll(alone.map(nameOf), true)} ${alone.length === 1 ? "is" : "are"} at the lower left instead.` : ""}`), sayShades(shading)].filter(Boolean).join(" "),
    ...(view.regions && { regions, regionOf: (name: string) => { const place = atlas.find(name); return place && regionOf(place); } }),
    caveat,
  };
}
