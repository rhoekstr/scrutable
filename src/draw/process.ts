// A process map: a box for each phase, in order, with a line from each one to the next. How tall and how wide a box is are two numbers of its own.
import { isOthers, STATUS, type Answer, type Item, type Numbers } from "../data/answer.ts";
import type { Format } from "../data/format.ts";
import { BUBBLE, bubbleIcon, bubbles, fitIn, unitFor, type Way } from "./bubbles.ts";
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
/** Sizes in rem: the tallest box, the widest one, the space between two for an arrow, the space around words, the tallest box when they're in one column, the least room for one between its name and numbers there, and the letters. */
const SIZE = { tall: 9, wide: 26, gap: 1.25, pad: 0.5, short: 5, least: 2, small: 0.875 };
/** The least a box can be, in pixels. Its numbers say how small it really is. */
const LEAST = 4 * RIM;

type Row = { item: HTMLElement; body: HTMLElement; name: HTMLElement; box: HTMLElement; fill: HTMLElement; /** Where its bubbles go. It's outside the button, because they aren't part of its words. */ sky: HTMLElement; tall: Piece; wide: Piece };

/** An arrow with two ends, for the height or the width. */
const wayIcon = (isUp: boolean) => svg("svg", { class: "size", "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("path", { "data-decoration": true, d: isUp ? "M7 1V13M4 4L7 1L10 4M4 10L7 13L10 10" : "M1 7H13M4 4L1 7L4 10M10 4L13 7L10 10" }));
const said = (isUp: boolean): Piece => { const what = html("span", { class: "said" }), amount = html(isUp ? "strong" : "span"); return { element: html("span", { class: "fact" }, wayIcon(isUp), what, amount), what, amount }; };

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
  const build = (act?: () => void): Row => {
    const name = html("span"), way = () => html("span", { class: "way", "data-decoration": true }), fill = html("span", { class: "fill", "data-grow": "out" }), arrow = svg("svg", { class: "tip-of", "aria-hidden": "true", viewBox: "0 0 10 10" }, svg("path", { d: "M0 0L10 5L0 10Z", "data-decoration": true })), box = html("span", { class: "box" }, fill, arrow), tall = said(true), wide = said(false);
    const body = choice("phase", act, html("span", { class: "label" }, tick(), name), html("span", { class: "track", "data-decoration": true }, way(), box), html("span", { class: "numbers" }, tall.element, wide.element));
    const sky = html("span", { class: "sky", "aria-hidden": "true" });
    return { item: html("li", {}, way(), body, sky), body, name, box, fill, sky, tall, wide };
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
      const [heights, widths] = both.map((all, i) => all.map(v => isChange[i] ? 0.5 + v / largest[i]! / 2 : Math.max(0, v) / largest[i]!)) as [number[], number[]];
      // From date to date, each phase keeps the room for its largest numbers and longest words, so the boxes stay on one scale and in one place.
      const eachOf = (k: number) => extent?.each?.get(names[k]!), mostOf = (k: number, i: number) => Math.max(0, eachOf(k)?.highs[i] ?? 0);
      const formats = [format, shade!.format], sayIn = (value: number, format: Format) => isLong ? sayChange(value, format) : format.short(value), read = (all: Pick<Answer, "values" | "status">, k: number, i: number) => isChange[i] && !Number.isNaN(all.values[k]!) ? sayIn(all.values[k]!, formats[i]!) : readValue(all, k, formats[i]!), mostSaid = (k: number, i: number) => isChange[i] ? sayIn(-largest[i]!, formats[i]!) : formats[i]!.short(mostOf(k, i));
      // All the asking comes before any change, or the browser would lay out the page twice.
      const rem = remOf(), pen = measure(element), icon = 1.25 * rem, { more: [moved] = [] } = answer, isMoving = !!moved, gap = (isMoving ? BUBBLE.gap : SIZE.gap) * rem, whole = widthOf(element), isOne = shown.moment !== undefined;
      const pad = SIZE.pad * rem, named = names.map(name => Math.max(...name.split(" ").map(word => pen(word, SIZE.small * rem, 600))) + pad);
      const room = whole - gap * (items.length - (isMoving ? -1 : 1));
      // In one column, a box can be as wide as the space between the names and the numbers.
      const before = Math.ceil(Math.max(...named)) + rem, besideOf = (numbered: number[]) => whole - before - Math.ceil(Math.max(...numbered)) - 2 * rem, isTightFor = (fit: { isStacked: boolean; numbered: number[] }) => fit.isStacked && besideOf(fit.numbered) < SIZE.least * rem;
      // A change goes without its words, because its sign says the same, when that lets the boxes stay side by side, or stay between the names and the numbers.
      let isLong = true;
      // Side by side, a box also has room to say that nothing has left it yet, or they'd all go into one column on that date and come back on the next.
      const besides = names.map((_, k) => { const gaps = eachOf(k)?.gapsBeside; return gaps ? Math.max(...sayGaps({ gaps }, shade!.format).map(words => icon + pen(words, rem, 600))) + pad : 0; });
      const fit = () => { const amounts = items.map((_, k) => [read(answer, k, 0), read(second, k, 1)] as const), numbered = amounts.map((both, k) => Math.max(...[...both, ...(eachOf(k) ? formats.flatMap((f, i) => [mostSaid(k, i), ...sayGaps(eachOf(k)!, f)]) : [])].map(a => icon + pen(a.replace(/\d/g, "0"), rem, 600))) + pad), least = named.map((name, k) => Math.ceil(Math.max(name, numbered[k]!, besides[k]!))); return { amounts, numbered, least, isStacked: sum(least) > room }; };
      let fitted = fit();
      if (fitted.isStacked && isChange.includes(true)) { isLong = false; const short = fit(); if (short.isStacked && isTightFor(short) >= isTightFor(fitted)) isLong = true; else fitted = short; }
      const { amounts, numbered, least, isStacked } = fitted;
      const after = Math.ceil(Math.max(...numbered)), beside = besideOf(numbered), isTight = isTightFor(fitted);
      // With very large words, a phase's numbers go under its name, and all of the boxes are on the left.
      const across = isStacked ? { scale: Math.min(SIZE.wide * rem, isTight ? Math.max(rem, whole - Math.max(before, after) - rem) : beside), widths: [] } : layOut(widths.map((w, k) => Math.max(w, isChange[1] ? 1 : mostOf(k, 1) / largest[1]!)), least, room, SIZE.wide * rem, pad), high = (isStacked ? SIZE.short : SIZE.tall) * tall * rem;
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
      const made = reuse(rows, names, name => build(pick && (() => pick(name))));
      arrange(element, items.map((item, k) => {
        const name = names[k]!, row = made[k]!;
        write(row.name, name);
        if (pick) row.body.setAttribute("aria-pressed", String(kept.has(name)));
        for (const [part, what, amount] of [[row.tall, label, amounts[k]![0]], [row.wide, shade!.label, amounts[k]![1]]] as const) { write(part.what, `${what}: `); write(part.amount, amount); }
        paint(row.fill, ink(item));
        // Without a number, there's an outline in place of a box, so a small one doesn't look like the same thing.
        row.box.classList.toggle("empty", Number.isNaN(values[k]!) || Number.isNaN(second.values[k]!));
        const goal = { width: `${Math.max(LEAST, widths[k]! * (across.scale - (isStacked ? 2 * lane : 0))).toFixed(1)}px`, height: `${Math.max(LEAST, heights[k]! * high).toFixed(1)}px` };
        move(row.box, goal, { ...goal, height: `${LEAST}px` }, moves);
        return row.item;
      }));
      const unit = hasRoom && isOne && highest ? unitFor(highest, Math.min(fitIn(isStacked ? 6 * rem : gap, isStacked ? gap : high, rem), lane ? fitIn(isStacked ? lane : 6 * rem, isStacked ? BUBBLE.row * rem : lane, rem) : Infinity)) : 0;
      if (isMoving) {
        const starts = across.widths.map((_, k) => sum(across.widths.slice(0, k)) + k * gap), middleOf = (k: number) => starts[k]! + across.widths[k]! / 2;
        const placed = unit ? ways.map((way): Way => {
          const { from, to } = way, home = from ?? to!, isUp = from === undefined || to === undefined || to > from, side = isUp ? -1 : 1, inLane = isAside(way), calc = (percent: number, px: number) => `calc(${percent}% + ${px.toFixed(1)}px)`;
          // On its side, the process goes down, so over is on the left and under is on the right.
          if (isStacked) return { ...way, home, ...(inLane ? { left: calc(50 + side * 50, -side * lane / 2), top: "50%", wide: lane, tall: BUBBLE.row * rem } : { left: "50%", top: from === undefined ? calc(0, -gap / 2) : calc(100, gap / 2), wide: 6 * rem, tall: gap }) };
          const beside = inLane ? from === undefined || to === undefined ? 0 : (middleOf(to) - middleOf(from)) / 2 : (across.widths[home]! + gap) / 2 * (from === undefined ? -1 : 1);
          return { ...way, home, left: calc(50, beside), top: calc(50, inLane ? side * (high + lane) / 2 : 0), wide: inLane ? 6 * rem : gap, tall: inLane ? lane : high };
        }) : [];
        flying.draw(placed, unit, made.map(r => r.box), made.map(r => r.sky), rem, unit ? moves : undefined);
      }
      key.draw([{ icon: wayIcon(true), words: `Height: ${lower(label)}` }, { icon: wayIcon(false), words: `Width: ${lower(shade!.label)}` }, ...(unit ? [{ icon: bubbleIcon(), words: `${format.short(unit).replace("+", "")} ${unit === 1 ? "move" : "moves"}` }] : [])]);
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
    about: ({ label, shade }) => `The phases go in order. A box's height is ${lower(label)}, and its width is ${lower(shade!.label)}. Choosing a phase filters the other charts and leaves every box here.`,
  };
}
