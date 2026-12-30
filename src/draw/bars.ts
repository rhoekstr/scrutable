import { isOthers, STATUS } from "../data/answer.ts";
import { arrange, choice, html, measure, tick } from "./dom.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import type { Chart } from "./view.ts";
import { keyOf, nameItem, readValue } from "./words.ts";

/** `end` is where its bar stops now, and `top` is where the row was last seen. */
type Row = { end?: Keyframe; top?: number; item: HTMLElement; body: HTMLElement; name: HTMLElement; amount: HTMLElement; bar: HTMLElement; goals: HTMLElement[] };

export function bars(): Chart {
  const element = html("ul", { class: "bars" }), rows = new Map<string, Row>();
  return {
    element,
    draw({ answer, format, kept, pick, extras }, moves) {
      const { items, values } = answer, marks = [extras.min, extras.max, extras.compare?.at];
      const known = [...values, ...marks.flatMap(m => m ? items.flatMap((item, k) => isOthers(item) ? [] : [m(k)]) : [])].filter(v => !Number.isNaN(v));
      const low = Math.min(0, ...known), size = Math.max(0, ...known) - low || 1;
      const amounts = items.map((_, k) => readValue(answer, k, format));
      // Every amount gets the same room, so the bars line up. Digits are all as wide as a zero here, and a chosen row is bold.
      const width = measure(element), part = (share: number) => `${(share * 100).toFixed(2)}%`;
      element.style.setProperty("--room", `${Math.max(...amounts.map(a => width(a.replace(/\d/g, "0"), 16, 600) / 16)).toFixed(2)}rem`);
      for (const key of rows.keys()) if (!items.some(item => keyOf(item) === key)) rows.delete(key);
      arrange(element, items.map((item, k) => {
        const others = isOthers(item), key = keyOf(item), value = values[k]! || 0; // A missing number has no bar, like zero.
        let row = rows.get(key);
        if (!row) rows.set(key, row = build(others, others || !pick ? undefined : () => pick(key)));
        row.name.textContent = nameItem(item);
        row.amount.textContent = amounts[k]!;
        // Bars start at zero, so ones below zero run the other way.
        row.bar.hidden = !value;
        row.bar.dataset.grow = value < 0 ? "back" : "across"; // For moving pictures.
        const width = `max(2px, ${part(Math.abs(value) / size)})`, zero = part(-low / size), start = low < 0 ? part((Math.min(value, 0) - low) / size) : "";
        // Where it is now, if it's still on its way.
        const from = moves && row.end ? { width: moves.midway(row.bar, "width") || row.end.width!, marginInlineStart: moves.midway(row.bar, "marginInlineStart") || row.end.marginInlineStart! } : { width: "0px", marginInlineStart: zero };
        row.bar.style.width = width;
        row.bar.style.marginInlineStart = start;
        const isFirst = !row.end, isSame = row.end?.width === width && row.end.marginInlineStart === (start || "0%"), { bar, item: whole } = row;
        row.end = value ? { width, marginInlineStart: start || "0%" } : { width: "0px", marginInlineStart: zero };
        const mine = row;
        if (value && !isSame) moves?.add(() => () => moveFrom(bar, from, isFirst ? GROW : SHIFT));
        moves?.add(() => {
          const top = whole.offsetTop - element.offsetTop, was = mine.top;
          mine.top = top;
          if (was !== undefined && was !== top) return () => moveFrom(whole, { transform: `translateY(${was - top}px)` }, SHIFT);
        });
        // "All others" adds up many names, so one name's target isn't right for it.
        row.goals.forEach((goal, i) => {
          const at = others ? NaN : marks[i]?.(k) ?? NaN;
          goal.hidden = Number.isNaN(at);
          if (!goal.hidden) goal.style.insetInlineStart = part((at - low) / size);
        });
        if (!others && pick) row.body.setAttribute("aria-pressed", String(kept.has(key)));
        return row.item;
      }));
    },
    summary({ answer: { items, values, status, largerInOthers }, format }) {
      const known = items.map((_, k) => k).filter(k => !isOthers(items[k]!) && !Number.isNaN(values[k]!));
      const say = (k: number) => `${nameItem(items[k]!)}, with ${format.spoken(values[k]!)}`;
      if (!known.length) return "";
      const some = items.some(isOthers) || status.includes(STATUS.hidden);
      if (known.length === 1) return `${some ? "Shown:" : "Only"} ${say(known[0]!)}.`;
      return `${largerInOthers ? "Highest shown" : "Highest"}: ${say(known[0]!)}. ${some ? "Lowest shown" : "Lowest"}: ${say(known.at(-1)!)}.`;
    },
  };
}

function build(others: boolean, act?: () => void): Row {
  const name = html("span"), amount = html("span", { class: "amount" });
  const bar = html("span", { class: others ? "fill others" : "fill", "data-texture": others ? "others" : "series-1" });
  const goals = [0, 1, 2].map(() => html("span", { class: "goal", hidden: true }));
  const body = choice("bar", act, html("span", { class: "label" }, tick(), name), html("span", { class: "track", "data-decoration": true }, bar, ...goals), amount);
  return { item: html("li", {}, body), body, name, amount, bar, goals };
}
