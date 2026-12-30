import { isOthers, STATUS } from "../data/answer.ts";
import { arrange, choice, html, measure, remOf, tick } from "./dom.ts";
import { GROW, moveFrom, SHIFT } from "./motion.ts";
import { spotFor } from "./tip.ts";
import type { Chart } from "./view.ts";
import { keyOf, nameItem, readValue } from "./words.ts";

/** `end` is where its bar stops now, and `place` is where the whole of it was last seen. */
type Row = { end?: Keyframe; place?: { x: number; y: number; wide: number }; item: HTMLElement; body: HTMLElement; name: HTMLElement; amount: HTMLElement; bar: HTMLElement; goals: HTMLElement[] };

/** Sizes of an upright bar, in rem: the space between two, the space around its words, and the letters in its name. */
const GAP = 0.5, PAD = 0.5, SMALL = 0.875;
/** How many lines a name can take under an upright bar. */
const LINES = 3;

/** `wantsUpright` asks for bars that stand up. They take the whole row when their names or numbers need it, and lie down when even that isn't enough. */
export function bars({ upright: wantsUpright }: { upright?: boolean } = {}): Chart {
  const element = html("ul", { class: "bars" }), rows = new Map<string, Row>();
  let wasUpright = false;
  /** Whether every name and number has room under its own upright bar. */
  const hasRoom = (names: string[], amounts: string[], width: ReturnType<typeof measure>, rem: number) => {
    // With wider letters, a name can break anywhere and stay readable. A number can't.
    const plain = measure(element, false), wide = (text: string) => plain(text, SMALL * rem, 600);
    const amount = Math.max(...amounts.map(a => width(a, rem, 600))), word = Math.max(...names.flatMap(n => n.split(" ")).map(wide)), name = Math.max(...names.map(wide));
    const fits = () => { const room = (element.clientWidth + GAP * rem) / names.length - (GAP + PAD) * rem; return amount <= room && word <= room && name <= room * (LINES - 0.5); };
    const view = element.closest(".view")!;
    return [false, true].some(isWhole => { view.classList.toggle("whole", isWhole); return fits(); }) || (view.classList.remove("whole"), false);
  };
  return {
    element,
    ...(wantsUpright && { fitsWidth: true as const }),
    pointed: {
      find(target, place) {
        const bar = target.closest(".bar");
        return bar ? spotFor(bar, wasUpright ? undefined : place) : undefined;
      },
    },
    draw({ answer, format, kept, pick, extras, ink }, moves) {
      const { items, values } = answer, marks = [extras.min, extras.max, extras.compare?.at];
      const known = [...values, ...marks.flatMap(m => m ? items.flatMap((item, k) => isOthers(item) ? [] : [m(k)]) : [])].filter(v => !Number.isNaN(v));
      const low = Math.min(0, ...known), size = Math.max(0, ...known) - low || 1;
      const amounts = items.map((_, k) => readValue(answer, k, format));
      // Every amount gets the same room, so the bars line up. Digits are all as wide as a zero here, and a chosen row is bold.
      const width = measure(element), part = (share: number) => `${(share * 100).toFixed(2)}%`, rem = remOf();
      const upright = !!wantsUpright && hasRoom(items.map(nameItem), amounts, width, rem), sides = upright ? ["height", "bottom"] as const : ["width", "marginInlineStart"] as const;
      if (element.classList.toggle("upright", upright) !== wasUpright) for (const row of rows.values()) { row.end = row.place = undefined; row.bar.getAnimations().forEach(a => a.cancel()); row.bar.removeAttribute("style"); for (const goal of row.goals) goal.removeAttribute("style"); }
      wasUpright = upright;
      element.style.setProperty("--room", `${Math.max(...amounts.map(a => width(a.replace(/\d/g, "0"), 16, 600) / 16)).toFixed(2)}rem`);
      for (const key of rows.keys()) if (!items.some(item => keyOf(item) === key)) rows.delete(key);
      arrange(element, items.map((item, k) => {
        const others = isOthers(item), key = keyOf(item), value = values[k]! || 0; // A missing number has no bar, like zero.
        const row = rows.get(key) ?? build(others || !pick ? undefined : () => pick(key)), { bar, item: whole, end } = row;
        rows.set(key, row);
        const { color, texture, isReused } = ink(item);
        bar.style.backgroundColor = `var(--${color})`; bar.dataset.texture = texture; bar.classList.toggle("reused", !!isReused);
        row.name.textContent = nameItem(item);
        row.amount.textContent = amounts[k]!;
        // Bars start at zero, so ones below zero run the other way.
        bar.hidden = !value;
        bar.dataset.grow = value < 0 ? upright ? "down" : "back" : upright ? "up" : "across"; // For moving pictures.
        const [length, start] = sides, goal = { [length]: `max(2px, ${part(Math.abs(value) / size)})`, [start]: part((Math.min(value, 0) - low) / size) }, none = { [length]: "0px", [start]: part(-low / size) };
        // Where it is now, if it's still on its way.
        const from = moves && end ? Object.fromEntries(sides.map(side => [side, moves.midway(bar, side) || end[side]!])) : none;
        Object.assign(bar.style, goal);
        row.end = value ? goal : none;
        if (value && sides.some(side => end?.[side] !== goal[side])) moves?.add(() => () => moveFrom(bar, from, end ? SHIFT : GROW));
        if (!moves) row.place = undefined; // It may be somewhere else by the next time it moves.
        moves?.add(() => {
          const now = { x: whole.offsetLeft - element.offsetLeft, y: whole.offsetTop - element.offsetTop, wide: element.offsetWidth }, was = row.place;
          row.place = now;
          if (was?.wide === now.wide && (was.x !== now.x || was.y !== now.y)) return () => moveFrom(whole, { transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, SHIFT);
        });
        // "All others" adds up many names, so one name's target isn't right for it.
        row.goals.forEach((goal, i) => {
          const at = others ? NaN : marks[i]?.(k) ?? NaN;
          goal.hidden = Number.isNaN(at);
          if (!goal.hidden) goal.style[upright ? "bottom" : "insetInlineStart"] = part((at - low) / size);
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

function build(act?: () => void): Row {
  const name = html("span"), amount = html("span", { class: "amount" });
  const bar = html("span", { class: "fill" });
  const goals = [0, 1, 2].map(() => html("span", { class: "goal", hidden: true }));
  const body = choice("bar", act, html("span", { class: "label" }, tick(), name), html("span", { class: "track", "data-decoration": true }, bar, ...goals), amount);
  return { item: html("li", {}, body), body, name, amount, bar, goals };
}
