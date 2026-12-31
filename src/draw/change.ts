// Before and after: two dots for each name, with a line from where it was to where it is now.
import { isOthers, STATUS } from "../data/answer.ts";
import { keyList } from "./dial.ts";
import { arrange, choice, html, measure, remOf, svg, tick, write, writePair } from "./dom.ts";
import { gap, nameIn, PRIOR, showGap } from "./extras.ts";
import { MAIN, OTHERS, type Ink } from "./inks.ts";
import { cornersOf } from "./place.ts";
import { columnsBeside, headBeside, mover, piece, ROOM, steadier, trader, type Piece } from "./rows.ts";
import { spotFor } from "./tip.ts";
import { scale } from "./trend.ts";
import type { Chart, Settled } from "./view.ts";
import { isHidden, keyOf, listAll, nameBefore, nameItem, readValue } from "./words.ts";
import { decider, isOff, sayOff, usedOf, whyOff } from "./zero.ts";

/** When names don't have colors of their own, up and down each have one. Anything else is gray. */
const UP = MAIN, DOWN: Ink = { ...MAIN, color: "series-2" };
/** The least room for a name, in rem. */
const LEAST = 5;
/** With zero, the usual change has to be at least this much of the scale. Otherwise zero stays only when leaving it out would hardly help, because the numbers use most of the scale already. */
const SEEN = 1 / 20, MOST = 3 / 4;
const medianOf = (all: number[]) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)]!;

/** The numbers of one name. Without both, there's no difference. */
export function pairOf({ answer: { values }, extras: { compare } }: Settled, k: number) {
  const now = values[k]!, was = compare?.at(k) ?? NaN;
  return { now, was, difference: gap(now, was) };
}
export function lookOf(shown: Settled, k: number, ink: Ink): Ink { const { difference } = pairOf(shown, k); return shown.splits[0]?.isColored() ? ink : difference > 0 ? UP : difference < 0 ? DOWN : OTHERS; }
/** The names that have a row. "Others" adds up many, and its two numbers would stretch the scale for the rest. */
const placesIn = ({ answer: { items } }: Settled) => items.flatMap((item, k) => isOthers(item) ? [] : [k]);
/** The names that rose and fell the most. There's more than one when they tie. */
export function extremes(shown: Settled) {
  const { items, leftOut } = shown.answer, places = placesIn(shown), known = places.filter(k => !Number.isNaN(pairOf(shown, k).difference)), sizes = known.map(k => pairOf(shown, k).difference);
  const at = (most: number) => most ? known.filter((_, i) => Math.abs(sizes[i]! - most) <= Math.abs(most) * 1e-9) : [];
  return {
    known, rises: at(Math.max(0, ...sizes)), falls: at(Math.min(0, ...sizes)),
    /** Not every name can be compared. */
    isPart: known.length < items.length || !!leftOut,
    /** A number that's hidden or not showing could be larger. One that's missing can't, because there's nothing to know. */
    couldBeLarger: places.some(k => isHidden(shown.answer, k)) || items.some(isOthers) || !!leftOut,
  };
}

type Row = { item: HTMLElement; name: HTMLElement; text: HTMLElement; track: HTMLElement; link: HTMLElement; was: HTMLElement; now: HTMLElement; pieces: Piece[]; /** Where its scale's lines are. */ lines?: string };
/** What stands for each dot in a key. */
export const dotIcon = (isOld: boolean) => svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("circle", { class: isOld ? "dot-was" : "dot-now", cx: 7, cy: 7, r: 5 }));

/** `isEach` is for small charts, with one for each name. */
export function change({ zero, isEach }: { zero?: boolean; isEach: boolean }): Chart {
  const floats = decider(zero, now => {
    // Names that stayed the same have no change to see, so they don't count.
    const pairs = placesIn(now).map(k => pairOf(now, k)).filter(p => Math.abs(p.difference) > 1e-9 * Math.abs(p.now)), all = pairs.flatMap(p => [p.now, p.was]), far = Math.max(...all.map(Math.abs));
    if (!pairs.length) return;
    return (isEach || usedOf(all) < MOST) && medianOf(pairs.map(p => isEach ? usedOf([p.now, p.was]) : Math.abs(p.difference) / far)) < SEEN;
  });
  /** The lowest and highest numbers the scale has room for. The words and the drawing both ask, so it looks once for each set of numbers. */
  let known: number[] = [], seen: Settled["extras"] | undefined;
  const knownIn = (now: Settled) => {
    const { answer: { extent, items }, extras } = now;
    if (extras === seen) return known;
    seen = extras;
    // From date to date, the scale only gets longer, so the dots can be followed.
    const all = [...placesIn(now).flatMap(k => { const p = pairOf(now, k); return [p.now, p.was]; }), ...(extent && !items.some(isOthers) ? [extent.low, extent.high] : []), ...(isSteady(now) ? known : [])].filter(Number.isFinite);
    return known = all.length ? [Math.min(...all), Math.max(...all)] : [];
  };
  const scaleFor = (now: Settled) => scale(Float64Array.from(knownIn(now)), now.format, !floats(now));
  /** What it says about zero. Small charts share scales, so the grid they're in says it for them. */
  let off = "";
  const heads = html("div", { class: "heads" }), list = html("ul", { class: "asked" }), axis = html("div", { class: "axis", "aria-hidden": "true" }, html("div", { class: "track" }));
  const element = html("div", { class: "rowed pairs two" }, heads, list, axis), key = keyList(), rows = new Map<string, Row>(), { move, forget } = mover(), { trade } = trader(list), isSteady = steadier();
  const build = (act?: () => void): Row => {
    const text = html("span"), name = choice("ask", act, tick(), text), link = html("span", { class: "link" }), was = html("span", { class: "dot was", "data-mark": "compare" }), now = html("span", { class: "dot" }), track = html("span", { class: "track", "data-decoration": true }, link, was, now), pieces = [piece(), piece(), piece()];
    return { item: html("li", {}, name, track, ...pieces.map(p => p.element)), name, text, track, link, was, now, pieces };
  };
  return {
    element, key: key.list, fitsWidth: true,
    pointed: {
      find(target, at) {
        const item = target.closest(".asked > li"), k = item ? [...list.children].indexOf(item) : -1, name = target.closest(".ask"), dot = target.closest(".dot");
        if (k < 0) return;
        if (name) return { ...spotFor(name, at), k };
        return { d: 0, k, ...(dot?.matches(".was") && { mark: "compare" as const }), shape: cornersOf((dot ?? item!).getBoundingClientRect()), at, kind: "row" };
      },
    },
    draw(shown, moves) {
      const { answer, extras: { compare, before }, format, kept, pick, ink, label, isRate } = shown, { items, covers } = answer, places = placesIn(shown), pairs = places.map(k => pairOf(shown, k)), isEarlier = compare === before, isAmount = isRate || !isEarlier;
      const titles = [compare?.label ?? PRIOR, label, isAmount ? "Difference" : "Change"], isGone = places.map(k => isHidden(answer, k)), say = (n: number, i: number) => Number.isNaN(n) && isGone[i] ? "Hidden" : format.short(n);
      const amounts = pairs.map(({ now, was, difference }, i) => [say(was, i), readValue(answer, places[i]!, format), Number.isNaN(difference) ? say(NaN, i) : showGap(now, was, format, isAmount)]);
      // All the asking comes before any change, or the browser would lay out the page twice for each chart.
      const rem = remOf(), pen = measure(element), { isStacked, columns, marks } = columnsBeside(element, places.map(k => nameItem(items[k]!)), titles, amounts, LEAST);
      element.classList.toggle("stacked", isStacked); element.style.setProperty("--columns", columns);
      headBeside(heads, titles);

      const ticks = scaleFor(shown), first = ticks[0]!, last = ticks.at(-1)!;
      const part = (v: number) => `${((v - first) / (last - first) * 100).toFixed(2)}%`;
      const lines = ticks.map(part).join();
      for (const key of rows.keys()) if (!places.some(k => keyOf(items[k]!) === key)) rows.delete(key);
      const drawn = places.map((k, i) => {
        const key = keyOf(items[k]!), row = rows.get(key) ?? build(pick && (() => pick(key))), { now, was } = pairs[i]!, { color } = lookOf(shown, k, ink(items[k]!)), hasBoth = !Number.isNaN(now + was);
        rows.set(key, row);
        write(row.text, nameItem(items[k]!));
        if (pick) row.name.setAttribute("aria-pressed", String(kept.has(key)));
        row.pieces.forEach(({ what, amount }, n) => writePair(what, amount, titles[n]!, amounts[i]![n]!));
        row.track.style.setProperty("--color", `var(--${color})`); row.track.style.setProperty("--rim", `var(--rim-${color})`);
        if (row.lines !== lines) row.track.replaceChildren(...ticks.map(t => { const line = html("span", { class: "tick-line", "data-decoration": true }); line.style.insetInlineStart = part(t); return line; }), row.link, row.was, row.now);
        row.lines = lines;
        row.link.hidden = !hasBoth; row.was.hidden = Number.isNaN(was); row.now.hidden = Number.isNaN(now);
        // What changed goes from the old number to the new one. Before that, everything is where it started.
        const from = part(Number.isNaN(was) ? now : was);
        const gone = [row.link, row.was, row.now].filter(part => part.hidden);
        if (gone.length) forget(gone);
        if (hasBoth) move(row.link, { insetInlineStart: part(Math.min(was, now)), width: part(first + Math.abs(now - was)) }, { insetInlineStart: from, width: "0%" }, moves);
        if (!row.was.hidden) move(row.was, { insetInlineStart: from }, { insetInlineStart: from }, moves);
        if (!row.now.hidden) move(row.now, { insetInlineStart: part(now) }, { insetInlineStart: from }, moves);
        trade(row.item, moves);
        return row.item;
      });
      arrange(list, drawn);

      // Its labels stay apart, whatever the width. When some are left out, zero stays.
      const track = axis.firstElementChild!, wide = marks - (isStacked ? 2 : 1) * rem, longest = Math.max(...ticks.map(t => pen(format.short(t), ROOM.small * rem))) + 0.5 * rem, every = Math.max(1, Math.ceil(longest * (ticks.length - 1) / (wide || longest)));
      track.replaceChildren(...ticks.filter((_, i) => (i - Math.max(0, ticks.indexOf(0))) % every === 0).map(t => { const text = html("span", {}, format.short(t)); text.style.insetInlineStart = part(t); return text; }));
      axis.hidden = !known.length;
      // For moving pictures: the line grows from the old number, and the dot goes along with it.
      pairs.forEach(({ now, was, difference }, i) => {
        const { link, now: dot } = rows.get(keyOf(items[places[i]!]!))!;
        if (!difference) { delete link.dataset.grow; delete dot.dataset.grow; return; }
        link.dataset.grow = now < was ? "back" : "across"; dot.dataset.grow = "slide"; dot.dataset.by = ((was - now) / (last - first) * wide).toFixed(1);
      });

      const line = (color: string) => { const icon = svg("line", { class: "way", x1: 0, y1: 7, x2: 14, y2: 7 }); icon.style.stroke = `var(--${color})`; return svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, icon); };
      const ways = shown.splits[0]?.isColored() ? [] : [[UP.color, isEarlier ? "Up" : "Above", 1], [DOWN.color, isEarlier ? "Down" : "Below", -1]] as const, { from, to } = covers.at(-1)!, today = { label, from, to, isMoment: !!before?.isMoment };
      key.draw([...(compare ? [{ icon: dotIcon(true), words: nameBefore(compare, before) }] : []), { icon: dotIcon(false), words: before && isEarlier ? nameBefore(today, today) : label }, ...ways.filter(([, , way]) => pairs.some(p => p.difference * way > 0)).map(([color, words]) => ({ icon: line(color), words }))]);
    },
    summary(shown) {
      const { extras: { compare, before }, answer: { items }, format } = shown, { known, rises, falls, isPart } = extremes(shown), isEarlier = compare === before, name = (k: number) => nameItem(items[k]!);
      if (!known.length) return "";
      const other = isEarlier ? "" : nameIn(compare!), but = isPart ? " shown" : "";
      if (!rises.length && !falls.length) return known.length > 1 ? isEarlier ? `None${but} changed.` : `All${but} are the same as ${other}.` : isEarlier ? `${name(known[0]!)} didn't change.` : `${name(known[0]!)} is the same as ${other}.`;
      const say = (most: number[], change: string, side: string, way: string) => {
        if (!most.length) return "";
        const { now, difference } = pairOf(shown, most[0]!), by = format.gap(difference, true), isTie = most.length > 1, names = most.length > 3 ? `${name(most[0]!)} and ${most.length - 1} more` : listAll(most.map(name), true);
        return isEarlier ? `Largest ${change}${but}: ${names}, ${way} ${by}${isTie ? " each" : ` to ${format.spoken(now)}`}.` : `Farthest ${side} ${other}${but}: ${names}, by ${by}${isTie ? " each" : `, at ${format.spoken(now)}`}.`;
      };
      return [say(rises, "rise", "above", "up"), say(falls, "fall", "below", "down")].filter(Boolean).join(" ");
    },
    floats,
    caveat(now, drawn) {
      const { answer, format } = now, at = answer.items.findIndex(isOthers);
      off = sayOff(!isEach && isOff(scaleFor(drawn)) ? 1 : 0);
      return [at < 0 || answer.status[at] === STATUS.noRows ? "" : `${nameItem(answer.items[at]!)}, not drawn: ${readValue(answer, at, format)}.`, off].filter(Boolean).join(" ");
    },
    about: () => whyOff(off),
  };
}
