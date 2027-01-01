// A process map: a box for each phase, in order, with a line from each one to the next. How tall and how wide a box is are two numbers of its own. When it plays, every box is as wide as the others, and fills and empties from its floor.
import { isOthers, STATUS, type Answer, type Item, type Numbers } from "../data/answer.ts";
import type { Format } from "../data/format.ts";
import { BUBBLE, bubbleIcon, bubbles, fitIn, unitFor, type Route, type Spot, type Way } from "./bubbles.ts";
import { keyList } from "./dial.ts";
import { arrange, choice, html, measure, remOf, reuse, svg, tick, widthOf, write } from "./dom.ts";
import { cornersOf } from "./place.ts";
import { mover, paint, sum, type Piece } from "./rows.ts";
import { RIM } from "./texture.ts";
import type { Column } from "./extras.ts";
import type { Chart } from "./view.ts";
import { lower, nameItem, readValue, sayEnds, sayGaps } from "./words.ts";

/** The start of a column's name for how much a running number changed over the dates showing. */
export const CHANGE = "\0change ";
/** Sizes in rem: the tallest box, the widest one, the space between two for an arrow, the space around words, the tallest box when they're in one column, the least room for one between its name and numbers there, and the letters. When it plays, a box is at most `full` wide, and at least `narrow`. */
const SIZE = { tall: 9, wide: 26, gap: 1.25, pad: 0.5, short: 5, least: 2, small: 0.875, full: 9, narrow: 2.5 };
/** The least a box can be, in pixels. Its numbers say how small it really is. */
const LEAST = 4 * RIM;

type Row = { item: HTMLElement; body: HTMLElement; name: HTMLElement; /** When it plays, what its box fills. */ well: HTMLElement; box: HTMLElement; fill: HTMLElement; /** Where its bubbles go. It's outside the button, because they aren't part of its words. */ sky: HTMLElement; tall: Piece; wide: Piece };

/** An arrow with two ends, for the height or the width. */
const wayIcon = (isUp: boolean) => svg("svg", { class: "size", "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("path", { "data-decoration": true, d: isUp ? "M7 1V13M4 4L7 1L10 4M4 10L7 13L10 10" : "M1 7H13M4 4L1 7L4 10M10 4L13 7L10 10" }));
/** For a number that no size shows. */
const plainIcon = () => svg("svg", { class: "size", "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("path", { "data-decoration": true, d: "M7 3.5L10.5 7L7 10.5L3.5 7Z" }));
const said = (isMain: boolean, icon: SVGElement): Piece => { const what = html("span", { class: "said" }), amount = html(isMain ? "strong" : "span"); return { element: html("span", { class: "fact" }, icon, what, amount), what, amount }; };

/** How much a phase filled or emptied, in words, because a height can't say which way. */
const sayChange = (value: number, format: Format) => value ? `${format.short(value)} ${value > 0 ? "filling" : "emptying"}` : "No change";

/** How wide each phase is, in pixels, so that boxes on one scale fit side by side, and each has room for its own words. It gives back that scale too. */
export function layOut(shares: number[], least: number[], room: number, most: number, pad = 0): { scale: number; widths: number[] } {
  const widthsAt = (scale: number) => shares.map((share, i) => Math.max(least[i]!, share * scale + pad)), fits = (scale: number) => sum(widthsAt(scale)) <= room;
  // The scale can't be worked out at once, because which ones need more than their box depends on it.
  let low = fits(most) ? most : 0, high = most;
  for (let i = 0; i < 40; i++) { const middle = (low + high) / 2; if (fits(middle)) low = middle; else high = middle; }
  return { scale: low, widths: widthsAt(low) };
}

type Ends = Pick<Way, "from" | "to">;
/** Every way that anything went. What arrived without coming from another phase is new, and what went to something else, such as "Done", left for good. */
export function waysOf({ stages, links }: NonNullable<Answer["flow"]>, names: string[], arrived?: ArrayLike<number>): (Ends & { many: number })[] {
  const [from, to] = stages.map(({ items }) => items.map(item => isOthers(item) ? -1 : names.indexOf(item.name))) as [number[], number[]], came = names.map(() => 0), left = names.map(() => 0), isUnsure = names.map(() => false);
  const between = links.flatMap(link => {
    const [a, b] = [from[link.from]!, to[link.to]!];
    if (link.status === STATUS.hidden && b >= 0) isUnsure[b] = true; // Then the rest that arrived there would say how many.
    if (!(link.value > 0) || a < 0 || a === b) return [];
    if (b < 0) { left[a]! += link.value; return []; }
    came[b]! += link.value;
    return [{ from: a, to: b, many: link.value }];
  });
  return [...between, ...left.flatMap((many, from) => many ? [{ from, to: undefined, many }] : []), ...names.flatMap((_, to) => { const many = (arrived?.[to] ?? 0) - came[to]!; return many > 0 && !isUnsure[to] ? [{ from: undefined, to, many }] : []; })];
}

/** The way each bubble goes while the dates play: up out of one box's level, over to the next box, and down onto its level. What skips a phase goes through the room over the boxes, and what goes back through the room under them. In one column, that's the room on the left and on the right. */
function routesFor(ways: (Ends & { many: number })[], { rem, isStacked, lane, gap, was, now, wells, colors, isAside }: { rem: number; isStacked: boolean; lane: number; gap: number; /** Each level before and after, from its floor. */ was: number[]; now: number[]; wells: HTMLElement[]; colors: string[]; isAside(way: Ends): boolean }): Route[] {
  const home = wells[0]!.closest("ol")!, { left, top, width } = home.getBoundingClientRect(), scale = width / home.offsetWidth || 1, r = BUBBLE.r * rem;
  const boxes = wells.map(well => { const box = well.getBoundingClientRect(); return { x: (box.left - left + box.width / 2) / scale, top: (box.top - top) / scale, floor: (box.bottom - top) / scale, half: box.width / scale / 2 }; });
  return ways.map(({ from, to, many }): Route => {
    const a = from === undefined ? undefined : boxes[from]!, b = to === undefined ? undefined : boxes[to]!, one = a ?? b!, isBack = !!a && !!b && from! > to!, isOver = isAside({ from, to });
    // They start and end inside the color, so they come out of it and go into it.
    const out = a && a.floor - was[from!]! + r, into = b && b.floor - now[to!]! + r, spread: Spot = isStacked ? [isOver ? lane / 3 : one.half, r] : [one.half, isOver ? lane / 3 : r], path = (...all: Spot[]) => ({ isNew: !a, isGone: !b, many, color: colors[from ?? to!]!, path: all, spread });
    if (isStacked) {
      const beside = one.x + (isBack ? 1 : -1) * (one.half + lane / 2);
      if (!a) return isOver ? path([beside, b!.top], [b!.x, b!.top], [b!.x, into!]) : path([b!.x, b!.top - gap], [b!.x, into!]);
      if (!b) return path([a.x, out!], isOver ? [beside, a.top] : [a.x, a.floor + gap]);
      return isOver ? path([a.x, out!], [beside, out!], [beside, b.top], [b.x, into!]) : path([a.x, a.floor - r], [b.x, b.top], [b.x, into!]);
    }
    // Under the boxes they come out of one floor and go in through the other.
    if (isBack) { const under = one.floor + lane / 2; return path([a!.x, a!.floor - r], [a!.x, under], [b!.x, under], [b!.x, b!.floor - r]); }
    const over = isOver ? one.top - lane / 2 : Math.max(one.top + r, Math.min(out ?? Infinity, into ?? Infinity) - 4 * r);
    if (!a) return isOver ? path([b!.x, over], [b!.x, into!]) : path([b!.x - b!.half - gap, over], [b!.x, over], [b!.x, into!]);
    if (!b) return isOver ? path([a.x, out!], [a.x, over]) : path([a.x, out!], [a.x, over], [a.x + a.half + gap, over]);
    return path([a.x, out!], [a.x, over], [b.x, over], [b.x, into!]);
  });
}

/** Where each number is, after its height. */
const WIDE = 0, WENT = 1, CAME = 2;

/** How many left each phase, and how many arrived. With small counts hidden, both are hidden when either is small, because how many are there now gives away the other. So are the ones that show how few arrived from outside. */
export function leftAndCame({ items, also, more }: Pick<Answer, "items" | "also" | "more">): [left: Numbers, came?: Numbers] {
  const left = also[WENT]!, came = also[CAME], { below, stages: [from, to], links } = more![0]!.flow!;
  if (below === undefined) return [left, came];
  const isSmall = (n: number) => n > 0 && n < below, gone = items.map((item, k) => {
    const name = nameItem(item), isIt = (other: Item) => nameItem(other) === name, inside = sum(links.map(link => isIt(to!.items[link.to]!) && !isIt(from!.items[link.from]!) && link.value || 0)), place = from!.items.findIndex(isIt);
    return isSmall(left.values[k]!) || from!.status[place] === STATUS.hidden || !!came && (isSmall(came.values[k]!) || isSmall(came.values[k]! - inside));
  });
  const without = ({ values, status }: Numbers): Numbers => ({ values: values.map((n, k) => gone[k] ? NaN : n), status: status.map((s, k) => gone[k] ? STATUS.hidden : s) });
  return [without(left), came && without(came)];
}

export function process({ title, value, wide: across, moves, arrivals }: { title: string; value: string; wide?: string; moves?: string; arrivals?: string }): Chart {
  const isChange = [value, across!].map(name => name.startsWith(CHANGE)), flying = bubbles();
  /** While dates play, the room over and under the boxes stays, and so does what a bubble stands for. Both come from every date showing, except for what only turns up on the way. */
  let isEarly = false, highest = 0;
  const element = html("ol", { class: "process", "aria-label": `Phases: ${title}` }), key = keyList(), rows = new Map<string, Row>(), { move } = mover();
  /** Where each box's level is, in pixels from its floor. */
  let levels = new Map<string, number>();
  const build = (isMoving: boolean, act?: () => void): Row => {
    const name = html("span"), way = () => html("span", { class: "way", "data-decoration": true }), fill = html("span", { class: "fill", "data-grow": "out" }), arrow = svg("svg", { class: "tip-of", "aria-hidden": "true", viewBox: "0 0 10 10" }, svg("path", { d: "M0 0L10 5L0 10Z", "data-decoration": true })), box = html("span", { class: "box" }, fill, ...(isMoving ? [] : [arrow])), well = html("span", { class: "well", "data-decoration": true }, box, ...(isMoving ? [arrow] : [])), tall = said(true, wayIcon(true)), wide = said(false, isMoving ? plainIcon() : wayIcon(false));
    const body = choice("phase", act, html("span", { class: "label" }, tick(), name), html("span", { class: "track", "data-decoration": true }, way(), well), html("span", { class: "numbers" }, tall.element, wide.element));
    const sky = html("span", { class: "sky", "aria-hidden": "true" });
    return { item: html("li", {}, way(), body, sky), body, name, well, box, fill, sky, tall, wide };
  };
  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        const item = target.closest(".process > li");
        if (!item) return;
        const box = item.querySelector(".box")!, k = [...element.children].indexOf(item);
        return { d: 0, k, shape: cornersOf((at && !target.closest(".label, .numbers") ? box : item).getBoundingClientRect()), at, kind: "name" };
      },
    },
    draw(shown, moves) {
      const { answer, format, shade, kept, pick, ink, label, tall } = shown, { items, values, extent } = answer, second = answer.also[WIDE]!, names = items.map(nameItem);
      const both = [values, second.values].map(all => Array.from(all, v => Number.isNaN(v) ? 0 : v)), largest = both.map((all, i) => Math.max(...all.map(v => isChange[i] ? Math.abs(v) : v), extent?.highs[i] ?? 0, isChange[i] ? -(extent?.lows[i] ?? 0) : 0) || 1);
      // A change starts from half: taller is filling, and shorter is emptying.
      const isMoving = !!answer.more, [heights, widths] = both.map((all, i) => all.map(v => i && isMoving ? 1 : isChange[i] ? 0.5 + v / largest[i]! / 2 : Math.max(0, v) / largest[i]!)) as [number[], number[]];
      // From date to date, each phase keeps the room for its largest numbers and longest words, so the boxes stay on one scale and in one place.
      const eachOf = (k: number) => extent?.each?.get(names[k]!), mostOf = (k: number, i: number) => Math.max(0, eachOf(k)?.highs[i] ?? 0);
      const formats = [format, shade!.format], sayIn = (value: number, format: Format) => isLong ? sayChange(value, format) : format.short(value), read = (all: Pick<Answer, "values" | "status">, k: number, i: number) => isChange[i] && !Number.isNaN(all.values[k]!) ? sayIn(all.values[k]!, formats[i]!) : readValue(all, k, formats[i]!), mostSaid = (k: number, i: number) => isChange[i] ? sayIn(-largest[i]!, formats[i]!) : formats[i]!.short(mostOf(k, i));
      // All the asking comes before any change, or the browser would lay out the page twice.
      const rem = remOf(), pen = measure(element), icon = 1.25 * rem, { more: [moved] = [] } = answer, gap = (isMoving ? BUBBLE.gap : SIZE.gap) * rem, whole = widthOf(element), isOne = shown.moment !== undefined;
      const pad = SIZE.pad * rem, named = names.map(name => Math.max(...name.split(" ").map(word => pen(word, SIZE.small * rem, 600))) + pad);
      const room = whole - gap * (items.length - (isMoving ? -1 : 1));
      // In one column, a box can be as wide as the space between the names and the numbers.
      const before = Math.ceil(Math.max(...named)) + rem, besideOf = (numbered: number[]) => whole - before - Math.ceil(Math.max(...numbered)) - 2 * rem, isTightFor = (fit: { isStacked: boolean; numbered: number[] }) => fit.isStacked && besideOf(fit.numbered) < SIZE.least * rem;
      // A change goes without its words, because its sign says the same, when that lets the boxes stay side by side, or stay between the names and the numbers.
      let isLong = true;
      // Side by side, a box also has room to say that nothing has left it yet, or they'd all go into one column on that date and come back on the next.
      const besides = names.map((_, k) => { const gaps = eachOf(k)?.gapsBeside; return gaps ? Math.max(...sayGaps({ gaps }, shade!.format).map(words => icon + pen(words, rem, 600))) + pad : 0; });
      const fit = () => { const amounts = items.map((_, k) => [read(answer, k, 0), read(second, k, 1)] as const), numbered = amounts.map((both, k) => Math.max(...[...both, ...(eachOf(k) ? formats.flatMap((f, i) => [mostSaid(k, i), ...sayGaps(eachOf(k)!, f)]) : [])].map(a => icon + pen(a.replace(/\d/g, "0"), rem, 600))) + pad), least = named.map((name, k) => Math.ceil(Math.max(name, numbered[k]!, besides[k]!, isMoving ? SIZE.narrow * rem + pad : 0))); return { amounts, numbered, least, isStacked: sum(least) > room }; };
      let fitted = fit();
      if (fitted.isStacked && isChange.includes(true)) { isLong = false; const short = fit(); if (short.isStacked && isTightFor(short) >= isTightFor(fitted)) isLong = true; else fitted = short; }
      const { amounts, numbered, least, isStacked } = fitted;
      const after = Math.ceil(Math.max(...numbered)), beside = besideOf(numbered), isTight = isTightFor(fitted);
      // With very large words, a phase's numbers go under its name, and all of the boxes are on the left.
      const most = (isMoving ? SIZE.full : SIZE.wide) * rem, across = isStacked ? { scale: Math.min(most, isTight ? Math.max(rem, whole - Math.max(before, after) - rem) : beside), widths: [] } : layOut(isMoving ? widths : widths.map((w, k) => Math.max(w, isChange[1] ? 1 : mostOf(k, 1) / largest[1]!)), least, room, most, pad), high = (isStacked ? SIZE.short : SIZE.tall) * tall * rem;
      const ways = moved?.flow ? waysOf(moved.flow, names, leftAndCame(answer)[1]?.values) : [], isAside = ({ from, to }: Ends) => from === undefined ? to !== 0 : to === undefined ? from !== names.length - 1 : to !== from + 1;
      const seen = moved?.extent?.ways, comesAside = ways.some(way => way.from === undefined && isAside(way));
      isEarly = comesAside || isOne && isEarly;
      const lanes = isEarly || ways.some(isAside) || [...seen?.values() ?? []].some(([a, b]) => { const [from, to] = [names.indexOf(a), names.indexOf(b)]; return isAside({ from, to: to < 0 ? undefined : to }); });
      highest = !isOne ? 0 : Math.max(seen ? 0 : highest, moved?.extent?.high ?? 0, extent?.highs[1 + CAME] ?? 0, ...ways.map(w => w.many));
      const side = (isStacked ? BUBBLE.side : BUBBLE.lane) * rem, hasRoom = isMoving && (!isStacked || !isTight && beside - (lanes ? 2 * side : 0) >= SIZE.least / 2 * rem), lane = hasRoom && lanes ? side : 0;
      element.classList.toggle("moving", isMoving); element.style.setProperty("--between", `${gap}px`);
      element.classList.toggle("stacked", isStacked); element.classList.toggle("tight", isTight);
      element.style.gridTemplateColumns = isTight ? `${across.scale}px minmax(0, 1fr)` : isStacked ? `${before}px minmax(0, 1fr) ${after}px` : across.widths.map(w => `${w.toFixed(1)}px`).join(" ");
      element.style.setProperty("--high", `${high + (isStacked ? 0 : 2 * lane)}px`);
      const made = reuse(rows, names, name => build(isMoving, pick && (() => pick(name))));
      const wells = across.scale - (isStacked ? 2 * lane : 0), levelsWere = levels;
      levels = new Map(names.map((name, k) => [name, Math.max(LEAST, heights[k]! * high)]));
      arrange(element, items.map((item, k) => {
        const name = names[k]!, row = made[k]!;
        write(row.name, name);
        if (pick) row.body.setAttribute("aria-pressed", String(kept.has(name)));
        for (const [part, what, amount] of [[row.tall, label, amounts[k]![0]], [row.wide, shade!.label, amounts[k]![1]]] as const) { write(part.what, `${what}: `); write(part.amount, amount); }
        paint(row.fill, ink(item));
        // Without a number, there's an outline in place of a box, so a small one doesn't look like the same thing.
        row.box.classList.toggle("empty", Number.isNaN(values[k]!) || Number.isNaN(second.values[k]!));
        const goal = { width: `${Math.max(LEAST, widths[k]! * wells).toFixed(1)}px`, height: `${levels.get(name)!.toFixed(1)}px` };
        if (isMoving) { row.well.style.width = goal.width; row.well.style.height = `${high}px`; }
        move(row.box, goal, { ...goal, height: `${LEAST}px` }, moves, isMoving);
        return row.item;
      }));
      const unit = hasRoom && isOne && highest ? unitFor(highest, Math.min(fitIn(isStacked ? 6 * rem : gap, isStacked ? gap : high, rem), lane ? fitIn(isStacked ? lane : 6 * rem, isStacked ? BUBBLE.row * rem : lane, rem) : Infinity)) : 0;
      if (isMoving) {
        const colors = items.map(item => `var(--${ink(item).color})`);
        const starts = across.widths.map((_, k) => sum(across.widths.slice(0, k)) + k * gap), middleOf = (k: number) => starts[k]! + across.widths[k]! / 2;
        const placed = unit ? ways.map((way): Way => {
          const { from, to } = way, home = from ?? to!, color = colors[home]!, isUp = from === undefined || to === undefined || to > from, side = isUp ? -1 : 1, inLane = isAside(way), calc = (percent: number, px: number) => `calc(${percent}% + ${px.toFixed(1)}px)`;
          // On its side, the process goes down, so over is on the left and under is on the right.
          if (isStacked) return { ...way, home, color, ...(inLane ? { left: calc(50 + side * 50, -side * lane / 2), top: "50%", wide: lane, tall: BUBBLE.row * rem } : { left: "50%", top: from === undefined ? calc(0, -gap / 2) : calc(100, gap / 2), wide: 6 * rem, tall: gap }) };
          const beside = inLane ? from === undefined || to === undefined ? 0 : (middleOf(to) - middleOf(from)) / 2 : (across.widths[home]! + gap) / 2 * (from === undefined ? -1 : 1);
          return { ...way, home, color, left: calc(50, beside), top: calc(50, inLane ? side * (high + lane) / 2 : 0), wide: inLane ? 6 * rem : gap, tall: inLane ? lane : high };
        }) : [];
        if (unit && moves?.pace) flying.fly(() => routesFor(ways, { rem, isStacked, lane, gap, was: names.map(name => levelsWere.get(name) ?? LEAST), now: names.map(name => levels.get(name)!), wells: made.map(r => r.well), colors, isAside }), unit, element, rem, moves, moves.pace);
        else flying.wait(placed, unit, made.map(r => r.sky), rem);
      }
      key.draw([{ icon: wayIcon(true), words: `Height: ${lower(label)}` }, isMoving ? { icon: plainIcon(), words: shade!.label } : { icon: wayIcon(false), words: `Width: ${lower(shade!.label)}` }, ...(unit ? [{ icon: bubbleIcon(), words: `${format.short(unit).replace("+", "")} ${unit === 1 ? "move" : "moves"}` }] : [])]);
    },
    columns({ answer }, read) {
      const { items, more } = answer;
      if (!more) return [];
      const [left, came] = leftAndCame(answer), { stages: [from, to], links } = more[0]!.flow!, own = (name: string, numbers: Numbers): Column => { const { label, format } = read(name); return { label, own: { numbers, format }, cell: k => numbers.values[k]! }; }, { format } = read(moves!);
      /** Where what left a phase went next, with the most first. */
      const wentTo = (k: number) => links.flatMap(({ from: a, to: b, value, status }) => {
        const [name, next] = [nameItem(from!.items[a]!), nameItem(to!.items[b]!)];
        return name === nameItem(items[k]!) && next !== name && value !== 0 ? [{ value, words: `${next}: ${readValue({ values: Float64Array.of(value), status: Uint8Array.of(status) }, 0, format)}` }] : [];
      }).sort((a, b) => (b.value || 0) - (a.value || 0)).map(way => way.words).join(", ");
      return [...(came ? [own(arrivals!, came)] : []), own(moves!, left), { label: "Went to", cell: wentTo }];
    },
    caveat: ({ answer: { more } }) => more?.[0]?.flow?.links.some(link => link.status === STATUS.hidden) ? "Small numbers of moves are hidden." : "",
    summary({ answer, format, label, shade }) {
      const name = (k: number) => nameItem(answer.items[k]!), say = (what: string, said: string) => said && `${what}. ${said}`;
      return [say(label, sayEnds(answer, format, name)), say(shade!.label, sayEnds(answer.also[WIDE]!, shade!.format, name))].filter(Boolean).join(" ");
    },
    about: ({ answer, label, shade }) => `The phases go in order. A box's height is ${lower(label)}${answer.more ? `. The other number is ${lower(shade!.label)}` : `, and its width is ${lower(shade!.label)}`}. Choosing a phase filters the other charts and leaves every box here.`,
  };
}
