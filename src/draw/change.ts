// Before and after: two dots for each name, with a line from where it was to where it is now.
import { isOthers, STATUS } from "../data/answer.ts";
import { keyList } from "./dial.ts";
import { arrange, choice, html, measure, remOf, svg, tick, write, writePair } from "./dom.ts";
import { gap, showGap } from "./extras.ts";
import { MAIN, type Ink } from "./inks.ts";
import { cornersOf } from "./place.ts";
import { columnsBeside, headBeside, mover, piece, ROOM, trader, type Piece } from "./rows.ts";
import { spotFor } from "./tip.ts";
import { scale } from "./trend.ts";
import type { Chart, Settled } from "./view.ts";
import { isHidden, keyOf, lower, nameBefore, nameItem, readValue } from "./words.ts";

/** When names don't have colors of their own, going down gets another one. */
const DOWN: Ink = { ...MAIN, color: "series-2" };
const PRIOR = "Prior Year";
/** The least room for a name and its dots, in rem. */
const LEAST = 14;

/** The numbers of one name. Without both, there's no difference. */
export function pairOf({ answer: { values }, extras: { compare } }: Settled, k: number) {
  const now = values[k]!, was = compare?.at(k) ?? NaN;
  return { now, was, difference: gap(now, was) };
}
export function lookOf(shown: Settled, k: number, ink: Ink): Ink { return shown.splits[0]?.isColored() ? ink : pairOf(shown, k).difference < 0 ? DOWN : MAIN; }
/** The names that have a row. "Others" adds up many, and its two numbers would stretch the scale for the rest. */
const placesIn = ({ answer: { items } }: Settled) => items.flatMap((item, k) => isOthers(item) ? [] : [k]);
/** The names that changed the most, each way. It's nothing when a number that could be one of them is hidden. */
export function extremes(shown: Settled) {
  const known = placesIn(shown).filter(k => !Number.isNaN(pairOf(shown, k).difference)).sort((a, b) => pairOf(shown, b).difference - pairOf(shown, a).difference);
  return { known, isPart: known.length < shown.answer.items.length || !!shown.answer.leftOut, isUnsure: placesIn(shown).some(k => isHidden(shown.answer, k)) || known.length < shown.answer.items.length && shown.answer.items.some(isOthers) || !!shown.answer.leftOut };
}

type Row = { item: HTMLElement; name: HTMLElement; text: HTMLElement; track: HTMLElement; link: HTMLElement; was: HTMLElement; now: HTMLElement; pieces: Piece[] };
/** What stands for each dot in a key. */
export const dotIcon = (isOld: boolean) => svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, svg("circle", { class: isOld ? "open" : "full", cx: 7, cy: 7, r: 5 }));
const mark = (name: string) => html("span", { class: name });

export function change(): Chart {
  const heads = html("div", { class: "heads" }), list = html("ul", { class: "asked" }), axis = html("div", { class: "axis", "aria-hidden": "true" }, html("div", { class: "track" }));
  const element = html("div", { class: "rowed pairs two" }, heads, list, axis), key = keyList(), rows = new Map<string, Row>(), { move } = mover(), trade = trader(list);
  let ends: [number, number] | undefined;
  const build = (act?: () => void): Row => {
    const text = html("span"), name = choice("ask", act, tick(), text), link = mark("link"), was = html("span", { class: "dot was", "data-mark": "compare" }), now = mark("dot"), track = html("span", { class: "track", "data-decoration": true }, link, was, now), pieces = [piece(), piece(), piece()];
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
      const { answer, extras: { compare, before }, format, kept, pick, ink, label, isRate, moment } = shown, { items, extent, covers } = answer, places = placesIn(shown), pairs = places.map(k => pairOf(shown, k)), isEarlier = !compare || compare === before, isAmount = isRate || !isEarlier;
      const titles = [compare?.label ?? PRIOR, label, isAmount ? "Difference" : "Change"], isGone = places.map(k => isHidden(answer, k)), say = (n: number, i: number) => Number.isNaN(n) && isGone[i] ? "Hidden" : format.short(n);
      const amounts = pairs.map(({ now, was, difference }, i) => [say(was, i), readValue(answer, places[i]!, format), Number.isNaN(difference) ? say(NaN, i) : showGap(now, was, format, isAmount)]);
      const { isStacked, columns } = columnsBeside(element, titles, amounts, LEAST);
      element.classList.toggle("stacked", isStacked); element.style.setProperty("--columns", columns);
      headBeside(heads, titles);

      // From date to date, the scale only gets longer, so the dots can be followed.
      const known = [...pairs.flatMap(p => [p.now, p.was]), ...(extent && !items.some(isOthers) ? [extent.low, extent.high] : []), ...(moment && ends || [])].filter(Number.isFinite), ticks = scale(Float64Array.from(known), format, false), first = ticks[0]!, last = ticks.at(-1)!;
      ends = known.length ? [Math.min(...known), Math.max(...known)] : undefined;
      const part = (v: number) => `${((v - first) / (last - first) * 100).toFixed(2)}%`;
      for (const key of rows.keys()) if (!places.some(k => keyOf(items[k]!) === key)) rows.delete(key);
      const drawn = places.map((k, i) => {
        const key = keyOf(items[k]!), row = rows.get(key) ?? build(pick && (() => pick(key))), { now, was } = pairs[i]!, { color } = lookOf(shown, k, ink(items[k]!)), hasBoth = !Number.isNaN(now + was);
        rows.set(key, row);
        write(row.text, nameItem(items[k]!));
        if (pick) row.name.setAttribute("aria-pressed", String(kept.has(key)));
        row.pieces.forEach(({ what, amount }, n) => writePair(what, amount, titles[n]!, amounts[i]![n]!));
        row.track.style.setProperty("--color", `var(--${color})`); row.track.style.setProperty("--rim", `var(--rim-${color})`);
        row.track.replaceChildren(...ticks.map(t => { const line = html("span", { class: "tick-line", "data-decoration": true }); line.style.insetInlineStart = part(t); return line; }), row.link, row.was, row.now);
        row.link.hidden = !hasBoth; row.was.hidden = Number.isNaN(was); row.now.hidden = Number.isNaN(now);
        // What changed goes from the old number to the new one. Before that, everything is where it started.
        const from = part(Number.isNaN(was) ? now : was);
        if (hasBoth) move(row.link, { insetInlineStart: part(Math.min(was, now)), width: part(first + Math.abs(now - was)) }, { insetInlineStart: from, width: "0%" }, moves);
        if (!row.was.hidden) move(row.was, { insetInlineStart: from }, { insetInlineStart: from }, moves);
        if (!row.now.hidden) move(row.now, { insetInlineStart: part(now) }, { insetInlineStart: from }, moves);
        trade(row.item, moves);
        return row.item;
      });
      arrange(list, drawn);

      // Its labels stay apart, whatever the width.
      const track = axis.firstElementChild!, wide = track.clientWidth, pen = measure(element), rem = remOf(), longest = Math.max(...ticks.map(t => pen(format.short(t), ROOM.small * rem))) + 0.5 * rem, every = Math.max(1, Math.ceil(longest * (ticks.length - 1) / (wide || longest)));
      track.replaceChildren(...ticks.filter((_, i) => i % every === 0).map(t => { const text = html("span", {}, format.short(t)); text.style.insetInlineStart = part(t); return text; }));
      axis.hidden = !known.length;

      const line = (color: string) => { const icon = svg("line", { class: "way", x1: 0, y1: 7, x2: 14, y2: 7 }); icon.style.stroke = `var(--${color})`; return svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, icon); };
      const ways = shown.splits[0]?.isColored() ? [] : [[MAIN.color, isEarlier ? "Up" : "Above", 1], [DOWN.color, isEarlier ? "Down" : "Below", -1]] as const, { from, to } = covers.at(-1)!, today = { label, from, to, isMoment: from === to };
      key.draw([...(compare ? [{ icon: dotIcon(true), words: nameBefore(compare, before) }] : []), { icon: dotIcon(false), words: before && compare === before ? nameBefore(today, today) : label }, ...ways.filter(([, , way]) => pairs.some(p => p.difference * way > 0)).map(([color, words]) => ({ icon: line(color), words }))]);
    },
    summary(shown) {
      const { extras: { compare, before }, answer: { items }, format } = shown, { known, isPart } = extremes(shown), rise = known[0], fall = known.at(-1), isEarlier = compare === before;
      if (rise === undefined || fall === undefined) return "";
      const other = isEarlier ? "" : lower(compare!.label), but = isPart ? " shown" : "", at = (k: number) => { const { now, difference } = pairOf(shown, k); return { name: nameItem(items[k]!), by: format.gap(difference, true), now: format.spoken(now), way: Math.sign(difference) }; };
      const up = at(rise), down = at(fall);
      if (!up.way && !down.way) return known.length > 1 ? isEarlier ? `None${but} changed.` : `All${but} are the same as ${other}.` : isEarlier ? `${up.name} didn't change.` : `${up.name} is the same as ${other}.`;
      const say = ({ name, by, now, way }: typeof up) => isEarlier ? `Largest ${way > 0 ? "rise" : "fall"}${but}: ${name}, ${way > 0 ? "up" : "down"} ${by} to ${now}.` : `Farthest ${way > 0 ? "above" : "below"} ${other}${but}: ${name}, by ${by}, at ${now}.`;
      return [up.way > 0 && say(up), down.way < 0 && say(down)].filter(Boolean).join(" ");
    },
    caveat({ answer, format }) {
      const at = answer.items.findIndex(isOthers);
      return at < 0 || answer.status[at] === STATUS.noRows ? "" : `${nameItem(answer.items[at]!)}, not drawn: ${readValue(answer, at, format)}.`;
    },
  };
}
