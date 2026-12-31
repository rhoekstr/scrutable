// A process map: a box for each phase, in order, with a line from each one to the next. How tall and how wide a box is are two numbers of its own.
import { keyList } from "./dial.ts";
import { arrange, choice, html, measure, remOf, svg, tick, widthOf, write } from "./dom.ts";
import { cornersOf } from "./place.ts";
import { mover, paint, sum, type Piece } from "./rows.ts";
import { RIM } from "./texture.ts";
import type { Chart } from "./view.ts";
import { lower, nameItem, readValue, sayEnds, sayGaps } from "./words.ts";

/** Sizes in rem: the tallest box, the widest one, the space between two for an arrow, the space around words, the tallest box when they're in one column, the least room for one between its name and numbers there, and the letters. */
const SIZE = { tall: 9, wide: 26, gap: 1.25, pad: 0.5, short: 5, least: 2, small: 0.875 };
/** The least a box can be, in pixels. Its numbers say how small it really is. */
const LEAST = 4 * RIM;

type Row = { item: HTMLElement; body: HTMLElement; name: HTMLElement; box: HTMLElement; fill: HTMLElement; tall: Piece; wide: Piece };

/** An arrow with two ends, for the height or the width. */
const wayIcon = (isUp: boolean) => svg("svg", { class: "size", "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("path", { "data-decoration": true, d: isUp ? "M7 1V13M4 4L7 1L10 4M4 10L7 13L10 10" : "M1 7H13M4 4L1 7L4 10M10 4L13 7L10 10" }));
const said = (isUp: boolean): Piece => { const what = html("span", { class: "said" }), amount = html(isUp ? "strong" : "span"); return { element: html("span", { class: "fact" }, wayIcon(isUp), what, amount), what, amount }; };

/** How wide each phase is, in pixels, so that boxes on one scale fit side by side, and each has room for its own words. It gives back that scale too. */
export function layOut(shares: number[], least: number[], room: number, most: number, pad = 0): { scale: number; widths: number[] } {
  const widthsAt = (scale: number) => shares.map((share, i) => Math.max(least[i]!, share * scale + pad)), fits = (scale: number) => sum(widthsAt(scale)) <= room;
  // The scale can't be worked out at once, because which ones need more than their box depends on it.
  let low = fits(most) ? most : 0, high = most;
  for (let i = 0; i < 40; i++) { const middle = (low + high) / 2; if (fits(middle)) low = middle; else high = middle; }
  return { scale: low, widths: widthsAt(low) };
}

export function process({ title }: { title: string }): Chart {
  const element = html("ol", { class: "process", "aria-label": `Phases: ${title}` }), key = keyList(), rows = new Map<string, Row>(), { move } = mover();
  const build = (act?: () => void): Row => {
    const name = html("span"), way = () => html("span", { class: "way", "data-decoration": true }), fill = html("span", { class: "fill", "data-grow": "out" }), arrow = svg("svg", { class: "tip-of", "aria-hidden": "true", viewBox: "0 0 10 10" }, svg("path", { d: "M0 0L10 5L0 10Z", "data-decoration": true })), box = html("span", { class: "box" }, fill, arrow), tall = said(true), wide = said(false);
    const body = choice("phase", act, html("span", { class: "label" }, tick(), name), html("span", { class: "track", "data-decoration": true }, way(), box), html("span", { class: "numbers" }, tall.element, wide.element));
    return { item: html("li", {}, way(), body), body, name, box, fill, tall, wide };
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
      const { answer, format, shade, kept, pick, ink, label, tall } = shown, { items, values, extent } = answer, second = answer.also[0]!, names = items.map(nameItem);
      const known = (all: ArrayLike<number>) => Array.from(all, v => v > 0 ? v : 0), heights = known(values), widths = known(second.values), [top, widest] = [heights, widths].map((all, i) => Math.max(...all, extent?.highs[i] ?? 0) || 1) as [number, number];
      // From date to date, each phase keeps the room for its largest numbers and longest words, so the boxes stay on one scale and in one place.
      const eachOf = (k: number) => extent?.each?.get(names[k]!), mostOf = (k: number, i: number) => Math.max(0, eachOf(k)?.highs[i] ?? 0);
      const formats = [format, shade!.format], amounts = items.map((_, k) => [readValue(answer, k, format), readValue(second, k, shade!.format)] as const);
      // All the asking comes before any change, or the browser would lay out the page twice.
      const rem = remOf(), pen = measure(element), icon = 1.25 * rem, wide = widthOf(element), gap = SIZE.gap * rem;
      const pad = SIZE.pad * rem, named = names.map(name => Math.max(...name.split(" ").map(word => pen(word, SIZE.small * rem, 600))) + pad), numbered = amounts.map((both, k) => Math.max(...[...both, ...(eachOf(k) ? formats.flatMap((f, i) => [f.short(mostOf(k, i)), ...sayGaps(eachOf(k)!, f)]) : [])].map(a => icon + pen(a.replace(/\d/g, "0"), rem, 600))) + pad);
      const least = named.map((name, k) => Math.ceil(Math.max(name, numbered[k]!)));
      const room = wide - gap * (items.length - 1), isStacked = sum(least) > room;
      // In one column, a box can be as wide as the space between the names and the numbers.
      const before = Math.ceil(Math.max(...named)) + rem, after = Math.ceil(Math.max(...numbered)), beside = wide - before - after - 2 * rem, isTight = isStacked && beside < SIZE.least * rem;
      // With very large words, a phase's numbers go under its name, and all of the boxes are on the left.
      const across = isStacked ? { scale: Math.min(SIZE.wide * rem, isTight ? Math.max(rem, wide - Math.max(before, after) - rem) : beside), widths: [] } : layOut(widths.map((w, k) => Math.max(w, mostOf(k, 1)) / widest), least, room, SIZE.wide * rem, pad), high = (isStacked ? SIZE.short : SIZE.tall) * tall * rem;
      element.classList.toggle("stacked", isStacked); element.classList.toggle("tight", isTight);
      element.style.gridTemplateColumns = isTight ? `${across.scale}px minmax(0, 1fr)` : isStacked ? `${before}px minmax(0, 1fr) ${after}px` : across.widths.map(w => `${w.toFixed(1)}px`).join(" ");
      element.style.setProperty("--high", `${high}px`);
      for (const name of rows.keys()) if (!names.includes(name)) rows.delete(name);
      arrange(element, items.map((item, k) => {
        const name = names[k]!, row = rows.get(name) ?? build(pick && (() => pick(name)));
        rows.set(name, row);
        write(row.name, name);
        if (pick) row.body.setAttribute("aria-pressed", String(kept.has(name)));
        for (const [part, what, amount] of [[row.tall, label, amounts[k]![0]], [row.wide, shade!.label, amounts[k]![1]]] as const) { write(part.what, `${what}: `); write(part.amount, amount); }
        paint(row.fill, ink(item));
        // Without a number, there's an outline in place of a box, so a small one doesn't look like the same thing.
        row.box.classList.toggle("empty", Number.isNaN(values[k]!) || Number.isNaN(second.values[k]!));
        const goal = { width: `${Math.max(LEAST, widths[k]! / widest * across.scale).toFixed(1)}px`, height: `${Math.max(LEAST, heights[k]! / top * high).toFixed(1)}px` };
        move(row.box, goal, { ...goal, height: `${LEAST}px` }, moves);
        return row.item;
      }));
      key.draw([{ icon: wayIcon(true), words: `Height: ${lower(label)}` }, { icon: wayIcon(false), words: `Width: ${lower(shade!.label)}` }]);
    },
    summary({ answer, format, label, shade }) {
      const name = (k: number) => nameItem(answer.items[k]!), say = (what: string, said: string) => said && `${what}. ${said}`;
      return [say(label, sayEnds(answer, format, name)), say(shade!.label, sayEnds(answer.also[0]!, shade!.format, name))].filter(Boolean).join(" ");
    },
    about: ({ label, shade }) => `The phases go in order. A box's height is ${lower(label)}, and its width is ${lower(shade!.label)}. Choosing a phase filters the other charts and leaves every box here.`,
  };
}
