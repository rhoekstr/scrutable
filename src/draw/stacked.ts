// One bar for everything, split by category. Each piece is as long as its share of the whole.
import { isOthers, STATUS, type Item } from "../data/answer.ts";
import { arrange, choice, html, newId, picks, reuse, svg, tick, writePair } from "./dom.ts";
import type { Cell } from "./export.ts";
import { cornersOf, middleOf } from "./place.ts";
import type { Ink } from "./inks.ts";
import { mover, paint, sum } from "./rows.ts";
import { inInk, PATTERNS, type Texture } from "./texture.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { cellOf, full, keyOf, listAll, lower, nameItem, readWhole, sayPercent } from "./words.ts";

/** Every share of the whole. Numbers that are missing or hidden aren't in it, and below zero, there's no such thing as a share. */
function read({ answer: { items, values, status } }: Settled) {
  const known = [...values].filter(v => !Number.isNaN(v)), total = sum(known), isNegative = known.some(v => v < 0), canDraw = total > 0 && !isNegative;
  const share = (k: number) => canDraw ? values[k]! / total : NaN;
  return { total, isNegative, canDraw, share, say: (k: number) => status[k] === STATUS.hidden ? "Hidden" : Number.isNaN(values[k]!) ? "No data" : sayPercent(share(k)), unknown: items.filter((_, k) => status[k] === STATUS.hidden || status[k] === STATUS.missing) };
}

/** With six names and five patterns, two would have the same one. The second gets a pattern that's only for this. */
function tellApart(looks: Ink[]) {
  const used = new Set<Texture>();
  for (const look of looks.toSorted((a, b) => Number(!!a.isReused) - Number(!!b.isReused))) { if (used.has(look.texture)) look.texture = PATTERNS.find(name => !used.has(name))!; used.add(look.texture); }
  return looks;
}

type Row = { item: HTMLElement; body: HTMLElement; icon: SVGElement; name: HTMLElement; amount: HTMLElement; slot: HTMLElement; piece: HTMLElement; /** What its icon shows now. */ looked?: string };

export function stacked({ upright }: AnyView): Chart {
  const rod = html("div", { class: "rod" }), list = html("ul", { class: "lines" }), element = html("div", { class: upright ? "whole-bar standing" : "whole-bar" }, rod, list), rows = new Map<string, Row>(), { move } = mover();
  let made: Row[] = [];
  const build = (act?: () => void): Row => {
    const icon = svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }), name = html("span", { class: "text" }), amount = html("strong"), body = choice("line-name", act, tick(), icon, name, amount), piece = html("span", { class: "fill", "data-grow": upright ? "down" : "across" });
    // The same as its name in the list, which is the keyboard's way.
    if (act) { body.id = newId(); piece.dataset.twin = body.id; piece.addEventListener("click", act); }
    // The slot has no border, which would make a short piece longer than its share.
    return { item: html("li", {}, body), body, icon, name, amount, slot: html("span", {}, piece), piece };
  };
  return {
    element,
    pointed: {
      find(target, at, isAll) {
        const k = made.findIndex(({ body, piece }) => body.contains(target) || piece === target);
        if (k < 0) return;
        // From the bar, it goes to the side away from the names, and from a name, to the side away from the bar.
        const { piece, body } = made[k]!, isPiece = piece === target;
        return { d: 0, ...(!isAll && { k }), shape: cornersOf((isPiece ? piece : body).getBoundingClientRect()), at, kind: upright ? "name" : "row", clear: middleOf(cornersOf((isPiece ? list : rod).getBoundingClientRect())) };
      },
      mark(spot) { made.forEach(({ piece }, k) => piece.classList.toggle("pointed", k === spot?.k)); },
    },
    draw(shown, moves) {
      const { answer: { items }, kept, pick, ink } = shown, { canDraw, share, say } = read(shown), looks = tellApart(items.map(item => ({ ...ink(item) })));
      made = reuse(rows, items.map(keyOf), (key, k) => build(isOthers(items[k]!) ? undefined : picks(pick, key)));
      items.forEach((item, k) => {
        const row = made[k]!, { body, icon, name, amount, slot, piece } = row, look = looks[k]!, isChosen = kept.has(keyOf(item)), size = share(k) || 0;
        if (row.looked !== (row.looked = `${look.color} ${look.texture} ${look.isReused}`)) icon.replaceChildren(...inInk(look, "M1 1H13V13H1Z"));
        writePair(name, amount, nameItem(item), say(k));
        if (body.matches("button")) body.setAttribute("aria-pressed", String(isChosen));
        paint(piece, look);
        slot.hidden = !size; piece.classList.toggle("dimmed", kept.size > 0 && !isChosen);
        // The bar shares its length out by these, so one that's too thin to see gets a little more, and the others make room.
        move(slot, { flexGrow: size.toFixed(5) }, { flexGrow: "0" }, moves);
      });
      rod.hidden = !canDraw;
      arrange(rod, made.map(row => row.slot)); arrange(list, made.map(row => row.item));
    },
    summary(shown) {
      const { answer: { items, values }, format } = shown, { total, canDraw, say, unknown } = read(shown);
      if (!canDraw) return "";
      // "Others" are several names, so they aren't the largest one unless nothing else has a number.
      const known = items.filter((_, k) => !Number.isNaN(values[k]!)), named = known.filter(item => !isOthers(item)), all = named.length ? named : known, valueOf = (item: Item) => values[items.indexOf(item)]!;
      const most = Math.max(...all.map(valueOf)), top = all.filter(item => valueOf(item) === most);
      return `Largest${unknown.length ? " shown" : ""}: ${listAll(top.map(nameItem), true)}, with ${say(items.indexOf(top[0]!))}${top.length > 1 ? " each" : ""} of ${format.spoken(total)}.`;
    },
    caveat(shown) {
      const { isNegative, unknown, total } = read(shown);
      return isNegative ? "Some are below zero, so they have no shares. The table has their numbers." : unknown.length ? `Not in the percents: ${listAll(unknown.map(nameItem), true)}.` : total ? "" : "Everything here is zero.";
    },
    own: {
      about: () => `The whole bar is everything here, and each piece is as ${upright ? "tall" : "long"} as its share.`,
      made: ({ label, splits }) => `${label}, added up for each name in ${lower(splits[0]!.label)}, then divided by their total.`,
      many: ({ answer: { items } }) => items.length,
      rows(shown, isFile, most) {
        const { answer, label, format, splits } = shown, { share, say } = read(shown);
        return [[splits[0]!.label, "Share (%)", label], ...answer.items.slice(0, most).map((item, k): Cell[] => [nameItem(item), isFile && answer.status[k] !== STATUS.hidden ? full(share(k) * 100) : say(k), cellOf(answer, k, format, isFile)])];
      },
      read(shown, { k }) {
        const { answer, label, format } = shown, { items } = answer, { say, total, unknown } = read(shown);
        if (k === undefined) return { title: shown.splits[0]!.label, lines: items.map((item, k) => ({ name: nameItem(item), value: say(k), k })), more: [[`${label} ${unknown.length ? "shown" : "in all"}`, format.short(total)]] };
        return { title: nameItem(items[k]!), lines: [{ name: `Share of ${lower(label)}`, value: say(k), k }], more: [[label, readWhole(answer, k, format)]] };
      },
    },
  };
}
