// A map of what goes from each place to each other one. Arrows for the largest flows go over a map of places, and each place's color says whether more came in or went out.
import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { areasIn, noneOf } from "../data/areas.ts";
import { fitted, type Format } from "../data/format.ts";
import { px } from "./dial.ts";
import { html, svg, widthOf } from "./dom.ts";
import { dots } from "./dots.ts";
import type { Cell } from "./export.ts";
import { map } from "./map.ts";
import { cornersOf } from "./place.ts";
import { steadier } from "./rows.ts";
import type { Words } from "./tip.ts";
import type { Chart, Made, Settled, Shown } from "./view.ts";
import { full, listAll, readOne } from "./words.ts";

/** The most arrows at a time. With more, people can't follow any of them. */
const MOST_ARROWS = 12;
/** How wide an arrow is, from the smallest to the largest, and the line around it that keeps it clear of the map, in pixels. On a narrow map the largest is this share of its width. */
const THIN = 1.5, WIDE = 7, SHARE = 1 / 120, AROUND = 1.5;
/** How far an arrow bends to its side, next to how long it is. The one that goes back bends the other way, so both can be seen. */
const BEND = 0.18;
/** How close a pointer has to be to an arrow, in pixels, and how many points of it are tried. */
const NEAR = 5, TRIES = 32;
/** The most places in the first table, unless it's in a file, and the most flows in a tooltip. */
const MOST_PLACES = 50, MOST_SAID = 3, MOST_LISTED = 10;

type Flow = { from: string; to: string; value: number; status: number };
/** What went one way, such as into a place. Flows with no number are left out, and `isPart` says so. */
type Side = { sum: number; many: number; isPart: boolean; isHidden: boolean };
/** One place's totals. */
type Total = { name: string; in: Side; out: Side; stay: Side };

const side = (): Side => ({ sum: 0, many: 0, isPart: false, isHidden: false });
function add(to: Side, value: number, status: number) {
  if (Number.isNaN(value)) { to.isPart = true; to.isHidden ||= status === STATUS.hidden; } else { to.sum += value; to.many++; to.isPart ||= status === STATUS.partial; }
}
/** No flows at all is zero, and only flows without a number isn't. */
const valueOf = ({ sum, many, isPart }: Side) => many || !isPart ? sum : NaN;
const statusOf = ({ many, isPart, isHidden }: Side) => !isPart ? STATUS.known : many ? STATUS.partial : isHidden ? STATUS.hidden : STATUS.missing;
const both = (a: Side, b: Side, sum: number): Side => ({ sum, many: a.many + b.many, isPart: a.isPart || b.isPart, isHidden: a.isHidden || b.isHidden });
/** What came in minus what went out. A place where nothing has a number has no net either. */
const netOf = ({ in: a, out: b, stay }: Total) => { const net = both(a, b, a.sum - b.sum); return net.many || net.isPart || valueOf(stay) === stay.sum ? net : stay; };

/** Adds up the flows of each place. Those with the highest net come first, and those without one last. */
export function tally({ items, values, status }: Pick<Answer, "items" | "values" | "status">) {
  const by = new Map<string, Total>(), of = (name: string) => { let total = by.get(name); if (!total) by.set(name, total = { name, in: side(), out: side(), stay: side() }); return total; };
  const flows = items.flatMap((item, k): Flow[] => {
    if (isOthers(item)) return [];
    const [from = item.name, to = from] = item.groups ?? [], value = values[k]!, was = status[k]!;
    if (from === to) add(of(from).stay, value, was); else { add(of(from).out, value, was); add(of(to).in, value, was); }
    return [{ from, to, value, status: was }];
  });
  const places = [...by.values()].map(total => ({ ...total, net: netOf(total) })), rank = ({ net }: { net: Side }) => { const value = valueOf(net); return Number.isNaN(value) ? -Number.MAX_VALUE : value; };
  return { flows, places: places.sort((a, b) => rank(b) - rank(a) || (a.name < b.name ? -1 : 1)) };
}
type Place = ReturnType<typeof tally>["places"][number];
const isMove = ({ from, to }: Flow) => from !== to;
/** The ones that can be arrows, largest first. */
const largest = (flows: Flow[]) => flows.filter(f => isMove(f) && f.value > 0).sort((a, b) => b.value - a.value);

/** A format for a net number, which always has its sign. */
const signed = (format: Format): Format => ({ ...format, short: value => value ? format.gap(value) : format.short(value) });

/** An arrow from one point to another, and the points along it. Its line stops where its head starts, so its tip stays sharp. */
export function arrowFor([ax, ay]: [number, number], [bx, by]: [number, number], before: number, after: number, wide: number) {
  const long = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / long, uy = (by - ay) / long, bend = long * BEND * 2, mx = (ax + bx) / 2 + uy * bend, my = (ay + by) / 2 - ux * bend;
  const at = (t: number): [number, number] => [(1 - t) ** 2 * ax + 2 * t * (1 - t) * mx + t * t * bx, (1 - t) ** 2 * ay + 2 * t * (1 - t) * my + t * t * by];
  // Between two places that are close, there's less room for the space around their names.
  const spare = Math.min(1, long / 3 / Math.max(before, after, 1)), head = Math.min(5 + wide * 1.7, long / 2), start = before * spare / long, end = 1 - after * spare / long, tip = at(end);
  let neck = end;
  while (neck > start && Math.hypot(at(neck)[0] - tip[0], at(neck)[1] - tip[1]) < head * 0.85) neck -= 0.01;
  const points = Array.from({ length: TRIES + 1 }, (_, i) => at(start + (neck - start) * i / TRIES)), [nx, ny] = at(neck), far = Math.hypot(tip[0] - nx, tip[1] - ny) || 1, vx = (tip[0] - nx) / far, vy = (tip[1] - ny) / far, side = head * 0.5;
  const line = `M${points.map(([x, y]) => `${px(x)} ${px(y)}`).join("L")}`, bx1 = nx - vx * head * 0.15, by1 = ny - vy * head * 0.15;
  return { line, head: `M${px(tip[0])} ${px(tip[1])}L${px(bx1 - vy * side)} ${px(by1 + vx * side)}L${px(bx1 + vy * side)} ${px(by1 - vx * side)}Z`, points: [...points, tip] };
}

export function flows(view: Made): Chart {
  const { places, zoom: stack, tooltip } = view, arrows = svg("g", { class: "arrows", "aria-hidden": "true" }), over = { arrows, name: "Net" }, isDots = !!view.spots;
  // Its names are the places, and not the pairs that the data is split by.
  const own = { ...view, names: view.groups, ...(!stack?.layer && isDots && { zoom: undefined }) }, inner = view.spots ? dots(own, view.spots, over) : map(own, over), what = isDots ? "place" : places!.what;
  const isSteady = steadier(), legend = html("li", {});
  let most = 0, shapes: { flow: Flow; points: [number, number][]; group: SVGGElement }[] = [];

  /** The part of the map that shows, and whether a place is in it. */
  let part: { inside: ReadonlySet<string> | undefined; isIn(name: string): boolean } = { inside: undefined, isIn: () => true };
  function partOf({ where }: Settled) {
    const inside = stack?.layer ? where?.inside[stack.layer] : undefined;
    if (inside === part.inside) return part;
    const names = inside && !isDots && areasIn(stack!.areas, stack!.layer, inside);
    return part = { inside, isIn: name => !inside || (names ? names.has(name) : inside.has(view.spots!.get(name)?.home.name ?? "")) };
  }
  let made: { answer: Answer; inside: ReadonlySet<string> | undefined; flows: Flow[]; placed: Answer; here: Place[] } | undefined;
  /** The numbers of each place that shows. */
  function read(now: Settled) {
    const { answer } = now, { inside, isIn } = partOf(now);
    if (made?.answer === answer && made.inside === inside) return made;
    const { flows, places } = tally(answer), here = places.filter(p => isIn(p.name)), status = Uint8Array.from(here, p => statusOf(p.net)), net = Float64Array.from(here, p => valueOf(p.net)), items = here.map(({ name }) => ({ name }));
    // A dot is as large as everything that came in and went out.
    const placed: Answer = isDots ? { ...answer, items, values: Float64Array.from(here, (p, k) => Number.isNaN(net[k]) ? NaN : p.in.sum + p.out.sum), status, also: [{ values: net, status }] } : { ...answer, items, values: net, status };
    return made = { answer, inside, flows, placed, here };
  }
  /** What the map of places gets. */
  function forPlaces<T extends Settled>(now: T): T {
    const { placed } = read(now), format = fitted(now.format, placed.values);
    return isDots ? { ...now, answer: placed, format, shade: { label: over.name, format: signed(fitted(now.format, placed.also[0]!.values)) } } : { ...now, answer: placed, format: signed(format) };
  }
  /** The flows that can be arrows: between two places in view, largest first. */
  const drawable = (now: Settled) => largest(read(now).flows).filter(f => inner.spotOf(f.from) && inner.spotOf(f.to));

  /** Names on the map that are written over an arrow instead. */
  let under: SVGTextElement[] = [];
  function draw(now: Shown, moves?: Parameters<Chart["draw"]>[1]) {
    const across = widthOf(inner.element); // Asking after the map is drawn would lay out the page again.
    inner.draw(forPlaces(now), moves);
    for (const text of under) text.style.display = "";
    under = [];
    const all = drawable(now), shown = all.slice(0, MOST_ARROWS), top = shown[0]?.value ?? 0;
    most = isSteady(now) ? Math.max(most, top) : top;
    const widest = Math.min(WIDE, Math.max(2 * THIN, across * SHARE));
    shapes = shown.map(flow => {
      const wide = Math.max(THIN, widest * flow.value / most), a = inner.spotOf(flow.from)!, b = inner.spotOf(flow.to)!, { line, head, points } = arrowFor(a.at, b.at, a.r, b.r, wide);
      const back = [svg("path", { class: "beside", d: line, "stroke-width": px(wide + 2 * AROUND), "data-decoration": true }), svg("path", { class: "beside", d: head, "stroke-width": 2 * AROUND, "data-decoration": true })];
      return { flow, points, group: svg("g", { class: "arrow" }, ...back, svg("path", { class: "line", d: line, "stroke-width": px(wide) }), svg("path", { class: "head", d: head })) };
    });
    // The largest is on top, and a name that one goes over is written over it instead of under it.
    arrows.replaceChildren(...shapes.map(s => s.group).reverse(), ...[...arrows.parentElement!.querySelectorAll<SVGTextElement>(".place text")].flatMap(lifted));
    const key = inner.key!;
    if (!shown.length) { legend.remove(); return; }
    legend.replaceChildren(svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("path", { class: "line", d: "M1 7H8", "stroke-width": 3 }), svg("path", { class: "head", d: "M13 7L7 2.5V11.5Z" })), `${all.length > shown.length ? `Largest ${shown.length} of ${all.length.toLocaleString("en-US")}` : shown.length} flow${all.length === 1 ? "" : "s"}, up to ${now.format.short(top)}`);
    key.prepend(legend); key.hidden = false;
  }

  function lifted(text: SVGTextElement) {
    const { length } = text.textContent!, x = Number(text.getAttribute("x")), y = Number(text.getAttribute("y"));
    if (!length || !shapes.some(({ points }) => points.some(([px, py]) => Math.abs(px - x) < 8 + length * 4 && Math.abs(py - y + 4) < 12))) return [];
    const copy = text.cloneNode(true) as SVGTextElement;
    under.push(text); text.style.display = "none";
    return [copy];
  }

  const cell = (format: Format, value: number, status: number, isFile: boolean): Cell => isFile && status !== STATUS.hidden ? full(value) : readOne(value, status, format);
  const sayOne = (one: Side, format: Format) => readOne(valueOf(one), statusOf(one), format);
  const withWhom = ({ kept }: Settled) => kept.size && kept.size < 4 ? listAll([...kept], true) : kept.size ? `the ${kept.size} chosen` : "";
  /** What came into the part that shows from anywhere else, and what left it. */
  function outside(now: Settled) {
    const { isIn, inside } = partOf(now), into = side(), away = side();
    if (inside) for (const f of read(now).flows) if (isMove(f) && isIn(f.from) !== isIn(f.to)) add(isIn(f.to) ? into : away, f.value, f.status);
    return into.sum || away.sum || into.isPart || away.isPart ? `From outside ${listAll([...inside!], true)}: ${sayOne(into, now.format)}. To outside: ${sayOne(away, now.format)}.` : "";
  }
  /** The arrow under a pointer. */
  function arrowAt(at: { x: number; y: number }) {
    const screen = shapes.length && (arrows.ownerSVGElement?.getScreenCTM());
    if (!screen) return;
    const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(screen.inverse());
    let best: number | undefined, least = NEAR / screen.a;
    shapes.forEach(({ points }, i) => { for (let n = 1; n < points.length; n++) { const [ax, ay] = points[n - 1]!, [bx, by] = points[n]!, dx = bx - ax, dy = by - ay, share = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), far = Math.hypot(ax + dx * share - x, ay + dy * share - y); if (far < least) { least = far; best = i; } } });
    return best;
  }

  return {
    ...inner,
    draw,
    pointed: {
      find(target, at, isAll) {
        const i = at && arrowAt(at);
        // The arrow is thin, so the box only keeps clear of what's right under the pointer.
        return i === undefined ? inner.pointed!.find(target, at, isAll) : { d: i + 1, k: 0, at, shape: cornersOf({ left: at!.x - 8, right: at!.x + 8, top: at!.y - 8, bottom: at!.y + 8 }) };
      },
      mark(spot) { shapes.forEach(({ group }, i) => group.classList.toggle("near", spot?.d === i + 1)); },
    },
    summary(now) {
      const { flows, here } = read(now), { isIn } = partOf(now), isHere = (name: string) => isIn(name) && name !== noneOf(places!), shown = largest(flows.filter(f => isHere(f.from) && isHere(f.to))), [first] = shown, others = here.filter(p => !Number.isNaN(valueOf(p.net)) && !now.kept.has(p.name) && p.name !== noneOf(places!)), gained = others[0], lost = others.findLast(p => p.net.sum === others.at(-1)!.net.sum), whom = withWhom(now), format = signed(now.format);
      const more = (many: number) => many > 1 ? ` (and ${many - 1} more the same)` : "", tied = ({ net }: Place) => more(others.filter(p => p.net.sum === net.sum).length);
      return [first && `Largest flow: ${first.from} to ${first.to}, ${now.format.spoken(first.value)}${more(shown.filter(f => f.value === first.value).length)}.`, gained && gained.net.sum > 0 && `Gained the most${whom && ` from ${whom}`}: ${gained.name}, ${format.short(gained.net.sum)}${tied(gained)}.`, lost && lost.net.sum < 0 && `Lost the most${whom && ` to ${whom}`}: ${lost.name}, ${format.short(lost.net.sum)}${tied(lost)}.`].filter(Boolean).join(" ") || (flows.some(isMove) ? "" : `Nothing went from one ${what} to another.`);
    },
    caveat(now, drawn) {
      const under = read(now).flows.filter(f => isMove(f) && f.value < 0).length;
      return [inner.caveat!(forPlaces(now), forPlaces(drawn)), outside(now), under && `Below zero, so not drawn: ${under} flow${under === 1 ? "" : "s"}.`].filter(Boolean).join(" ");
    },
    own: {
      about: now => `An arrow goes from where something starts to where it ends, and a wider one is a larger number. ${isDots ? "A dot covers more area when more came in and went out, and its shade is its net" : `Each ${what} is shaded by its net`}: what came in, minus what went out. What stayed in the same ${what} isn't in its net. ${inner.about!(forPlaces(now))}`,
      made: ({ label }) => `${label}, added up for each pair of places.`,
      many: now => read(now).flows.length,
      rows(now, isFile, most) {
        const flows = [...read(now).flows].sort((a, b) => (Number.isNaN(b.value) ? -Infinity : b.value) - (Number.isNaN(a.value) ? -Infinity : a.value) || 0);
        return [["From", "To", now.label], ...flows.slice(0, most).map((f): Cell[] => [f.from, f.to, cell(now.format, f.value, f.status, isFile)])];
      },
      first(now, isFile) {
        const { here } = read(now), shown = isFile || here.length <= MOST_PLACES ? here : [...here.slice(0, MOST_PLACES / 2), ...here.slice(-MOST_PLACES / 2)], { splits: [split] } = now;
        return { name: `Net for each ${isDots ? "location" : what}${shown.length < here.length ? `, with the ${MOST_PLACES / 2} highest and ${MOST_PLACES / 2} lowest of ${here.length}` : ""}`, rows: [[split!.label, "In", "Out", "Net", "Stayed"], ...shown.map((p): Cell[] => { const read = (one: Side, format = now.format) => cell(format, valueOf(one), statusOf(one), isFile); return [p.name, read(p.in), read(p.out), read(p.net, signed(now.format)), p.name === noneOf(places!) ? "" /* Two places outside the map can be far apart. */ : read(p.stay)]; })] };
      },
      read(now, { d, k = 0 }): Words {
        const arrow = d ? shapes[d - 1] : undefined;
        if (arrow) { const { from, to, value, status } = arrow.flow; return { title: `${from} to ${to}`, lines: [{ name: now.label, value: readOne(value, status, now.format), k: 0 }], more: [] }; }
        const { flows, here } = read(now), place = here[k];
        if (!place) return { title: now.label, lines: [], more: [] };
        const { name, stay } = place, mine = largest(flows.filter(f => f.from === name || f.to === name)), shown = mine.slice(0, tooltip === "all" ? MOST_LISTED : MOST_SAID), whom = now.kept.has(name) ? "" : withWhom(now);
        return { title: name, about: `${now.label}${whom && `, with ${whom}`}`, lines: [{ name: "Net", value: sayOne(place.net, signed(now.format)), k: 0 }],
          more: [["In", sayOne(place.in, now.format)], ["Out", sayOne(place.out, now.format)], ...(stay.sum || stay.isPart ? [["Stayed", sayOne(stay, now.format)] as [string, string]] : []), ...(mine.length > 1 ? shown.map((f): [string, string] => [f.from === name ? `To ${f.to}` : `From ${f.from}`, readOne(f.value, f.status, now.format)]) : [])] };
      },
    },
  };
}
