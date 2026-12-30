import { arrange, html } from "./dom.ts";
import type { Chart, Shown } from "./view.ts";

type Row = { item: HTMLElement; amount: HTMLElement; bar: HTMLElement; name: string };

/** Largest first, "All others" at the end, and names with no data after that. */
const order = ({ answer: { names, values, hasOthers } }: Shown) => {
  const size = (k: number) => Number.isNaN(values[k]!) ? -Infinity : values[k]!, last = hasOthers ? names.length - 1 : -1;
  return names.map((_, k) => k).sort((a, b) => a === last ? 1 : b === last ? -1 : size(b) - size(a) || a - b);
};

export function bars(): Chart {
  const element = html("ul", { class: "bars" }), rows = new Map<string, Row>();
  return {
    element, order,
    draw(shown) {
      const { answer: { names, values, hasOthers }, format, chosen, pick } = shown;
      const longest = Math.max(...values.map(v => v || 0), 0);
      arrange(element, order(shown).map(k => {
        const isOthers = hasOthers && k === names.length - 1, key = isOthers ? "" : names[k]!;
        let row = rows.get(key);
        if (!row) rows.set(key, row = build(key, isOthers ? undefined : pick));
        const share = longest ? Math.max(0, values[k]! || 0) / longest : 0;
        row.name = names[k]!;
        row.item.querySelector(".label")!.textContent = names[k]!;
        row.amount.textContent = format.short(values[k]!);
        // Leaves room for the amount at the end of the longest bar.
        row.bar.style.width = `calc((100% - 6.5rem) * ${share.toFixed(4)})`;
        row.bar.hidden = Number.isNaN(values[k]!);
        if (!isOthers && pick) row.item.firstElementChild!.setAttribute("aria-pressed", String(chosen.has(key)));
        return row.item;
      }));
    },
    summary(shown) {
      const { answer: { names, values, hasOthers }, format } = shown;
      const known = order(shown).filter(k => !Number.isNaN(values[k]!) && !(hasOthers && k === names.length - 1));
      if (!known.length) return "Nothing matches these filters.";
      const say = (k: number) => `${names[k]}, with ${format.spoken(values[k]!)}`;
      return known.length === 1 ? `Only ${say(known[0]!)}.` : `Highest: ${say(known[0]!)}. ${hasOthers ? "Lowest shown" : "Lowest"}: ${say(known.at(-1)!)}.`;
    },
  };
}

function build(name: string, pick?: (name: string) => void): Row {
  const amount = html("span", { class: "amount" }), bar = html("span", { class: name ? "fill" : "fill others", "data-shape": true });
  const inside = [html("span", { class: "label" }), html("span", { class: "track" }, bar, amount)];
  const body = pick ? html("button", { type: "button", class: "bar" }, ...inside) : html("div", { class: "bar" }, ...inside);
  if (pick) body.addEventListener("click", () => pick(name));
  return { item: html("li", {}, body), amount, bar, name };
}
