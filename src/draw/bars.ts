import { isOthers, STATUS, type Answer } from "../data/answer.ts";
import { fitted, type Format } from "../data/format.ts";
import { keyList, markIcon } from "./dial.ts";
import { arrange, choice, html, measure, remOf, reuse, tick, write } from "./dom.ts";
import { mover, paint, trader } from "./rows.ts";
import { RIM } from "./texture.ts";
import { spotFor, type MarkName } from "./tip.ts";
import type { Chart, Settled } from "./view.ts";
import { keyOf, nameBefore, nameItem, readValue, sayGaps, sayOthers } from "./words.ts";

type Row = { item: HTMLElement; body: HTMLElement; name: HTMLElement; amount: HTMLElement; bar: HTMLElement; goals: HTMLElement[] };

/** Sizes of an upright bar, in rem: the space between two, the space around its words, and the letters in its name. */
const GAP = 0.5, PAD = 0.5, SMALL = 0.875;
const MARKS: MarkName[] = ["min", "max", "compare"];
/** How long a number can be when upright bars are tight. */
const SHORT = 6;
/** How many lines a name can take under an upright bar. */
const LINES = 3;

/** The longest that a bar for one of these can be. */
const reach = (all: number[]) => Math.max(0, ...all.map(Math.abs).filter(Number.isFinite));

/** The number of every name but "Others", on every date. */
const namedIn = ({ items, values, extent }: Answer) => [...values.filter((_, k) => !isOthers(items[k]!)), ...extent?.named ?? []].filter(Number.isFinite);
/** "Others" can add up many names, and a bar longer than all of theirs would squeeze them. Its number goes in a note, on every date alike. */
function leavesOut(answer: Answer) {
  const { items, values, extent } = answer, rest = items.findIndex(isOthers), most = reach(namedIn(answer));
  return rest >= 0 && most > 0 && reach([values[rest]!, ...[extent?.lows, extent?.highs].map(all => all?.[0] ?? NaN)]) > most;
}

/** What the marks on the bars are. A target that's the same for every bar comes with its number. */
export function wordsOf({ answer: { items }, extras: { min, max, compare, before }, format }: Settled) {
  const names = items.flatMap((item, k) => isOthers(item) ? [] : [k]), limits = ([["Minimum", min], ["Maximum", max]] as const).flatMap(([name, at]) => {
    const found = at ? names.map(at).filter(v => !Number.isNaN(v)) : [];
    return found.length ? [found.every(v => v === found[0]) ? `${name}: ${format.short(found[0]!)}` : name] : [];
  });
  // They look the same, so without numbers they share one place.
  if (limits.join() === "Minimum,Maximum") return ["Minimum and maximum"];
  return [...limits, ...(compare && names.some(k => !Number.isNaN(compare.at(k))) ? [nameBefore(compare, before)] : [])];
}

/** `wantsUpright` asks for bars that stand up. They take the whole row when their names or numbers need it, and lie down when even that isn't enough. */
export function bars({ upright: wantsUpright, width }: { upright?: boolean; width?: string } = {}): Chart {
  const element = html("ul", { class: "bars" }), key = keyList(), rows = new Map<string, Row>(), { trade } = trader(element), { move, forget } = mover();
  let wasUpright = false;
  /** Whether every name and number has room under its own upright bar. */
  const hasRoom = (names: string[], amounts: string[], pen: ReturnType<typeof measure>, rem: number) => {
    // With wider letters, a name can break anywhere and stay readable. A number can't.
    const plain = measure(element, false), wide = (text: string) => plain(text, SMALL * rem, 600);
    const amount = Math.max(...amounts.map(a => pen(a, rem, 600))), word = Math.max(...names.flatMap(n => n.split(" ")).map(wide)), name = Math.max(...names.map(wide));
    const fits = () => { const room = (element.clientWidth + GAP * rem) / names.length - (GAP + PAD) * rem; return amount <= room && word <= room && name <= room * (LINES - 0.5); };
    if (width) return fits(); // Someone chose how wide it is.
    const view = element.closest(".view")!;
    return [false, true].some(isWhole => { view.classList.toggle("whole", isWhole); return fits(); }) || (view.classList.remove("whole"), false);
  };
  return {
    element, key: key.list,
    ...(wantsUpright && { fitsWidth: true as const }),
    pointed: {
      find(target, place) {
        const bar = target.closest(".bar");
        if (!bar) return;
        const mark = target.closest<HTMLElement>(".goal")?.dataset.mark as MarkName | undefined;
        return { ...spotFor(bar, place), kind: "row", ...(mark && { mark }) }; // A bar can be as wide as its card.
      },
    },
    draw(shown, moves) {
      const { answer, kept, pick, extras, ink } = shown;
      let { format } = shown;
      const { values } = answer, isOff = leavesOut(answer), named = namedIn(answer);
      const items = isOff ? answer.items.filter(item => !isOthers(item)) : answer.items, extent = answer.extent && { ...answer.extent, ...(isOff && { low: Math.min(...named), high: Math.max(...named) }) }, marks = [extras.min, extras.max, extras.compare?.at];
      const known = [...items.map((_, k) => values[k]!), ...(extent ? [extent.low, extent.high] : []), ...marks.flatMap(m => m ? items.flatMap((item, k) => isOthers(item) ? [] : [m(k)]) : [])].filter(v => !Number.isNaN(v));
      const low = Math.min(0, ...known), size = Math.max(0, ...known) - low || 1;
      let amounts = items.map((_, k) => readValue(answer, k, format));
      // Room for the longest number on any date, so nothing shifts from one to the next.
      const longest = (format: Format) => extent ? [...[extent.low, extent.high].map(format.short), ...sayGaps(extent, format)] : [];
      // Every amount gets the same room, so the bars line up. Digits are all as wide as a zero here, and a chosen row is bold.
      const width = measure(element), part = (share: number) => `${(share * 100).toFixed(2)}%`, rem = remOf();
      let upright = !!wantsUpright && hasRoom(items.map(nameItem), [...amounts, ...longest(format)], width, rem);
      // Shorter numbers are better than bars that lie down.
      if (wantsUpright && !upright) {
        const shorter = fitted(format, known, SHORT), tries = items.map((_, k) => readValue(answer, k, shorter));
        if (shorter !== format && hasRoom(items.map(nameItem), [...tries, ...longest(shorter)], width, rem)) { upright = true; format = shorter; amounts = tries; }
      }
      const sides = upright ? ["height", "bottom"] as const : ["width", "marginInlineStart"] as const;
      if (element.classList.toggle("upright", upright) !== wasUpright) {
        forget([...rows.values()].map(row => row.bar));
        for (const row of rows.values()) { trade(row.item); for (const goal of row.goals) goal.removeAttribute("style"); }
      }
      wasUpright = upright;
      element.style.setProperty("--room", `${Math.max(...[...amounts, ...longest(format)].map(a => width(a.replace(/\d/g, "0"), 16, 600) / 16)).toFixed(2)}rem`);
      // The names get what the longest one needs, with its check mark, up to a third of the card.
      element.style.setProperty("--named", `${(Math.max(0, ...items.map(item => width(nameItem(item), 16, 600))) / 16 + 1.25).toFixed(2)}rem`);
      const made = reuse(rows, items.map(keyOf), (key, k) => build(isOthers(items[k]!) || !pick ? undefined : () => pick(key)));
      arrange(element, items.map((item, k) => {
        const others = isOthers(item), key = keyOf(item), value = values[k]! || 0; // A missing number has no bar, like zero.
        const row = made[k]!, { bar } = row;
        paint(bar, ink(item));
        write(row.name, nameItem(item));
        write(row.amount, amounts[k]!);
        // Bars start at zero, so ones below zero run the other way.
        bar.hidden = !value;
        bar.dataset.grow = value < 0 ? upright ? "down" : "back" : upright ? "up" : "across"; // For moving pictures.
        const [length, start] = sides, goal = { [length]: `max(${2 * RIM}px, ${part(Math.abs(value) / size)})`, [start]: part((Math.min(value, 0) - low) / size) }, none = { [length]: "0px", [start]: part(-low / size) };
        move(bar, value ? goal : none, none, value ? moves : undefined);
        trade(row.item, moves);
        // "Others" adds up many names, so one name's target isn't right for it.
        row.goals.forEach((goal, i) => {
          const at = others ? NaN : marks[i]?.(k) ?? NaN;
          goal.hidden = Number.isNaN(at);
          if (!goal.hidden) goal.style[upright ? "bottom" : "insetInlineStart"] = part((at - low) / size);
        });
        if (!others && pick) row.body.setAttribute("aria-pressed", String(kept.has(key)));
        return row.item;
      }));
      key.draw(wordsOf({ ...shown, format }).map(words => ({ words, icon: markIcon(false, upright) })));
      return format;
    },
    caveat: ({ answer, format }) => leavesOut(answer) ? sayOthers(answer, format) : "",
    summary({ answer: { items, values, status, largerInOthers, leftOut }, format }) {
      const known = items.map((_, k) => k).filter(k => !isOthers(items[k]!) && !Number.isNaN(values[k]!)).sort((a, b) => values[b]! - values[a]!); // They can be in another order while one date shows at a time.
      const say = (k: number) => `${nameItem(items[k]!)}, with ${format.spoken(values[k]!)}`;
      if (!known.length) return "";
      const isHidden = status.includes(STATUS.hidden), some = items.some(isOthers) || !!leftOut || isHidden;
      if (known.length === 1) return `${some ? "Shown:" : "Only"} ${say(known[0]!)}.`;
      return `${largerInOthers || leftOut || isHidden ? "Highest shown" : "Highest"}: ${say(known[0]!)}. ${some ? "Lowest shown" : "Lowest"}: ${say(known.at(-1)!)}.`;
    },
  };
}

function build(act?: () => void): Row {
  const name = html("span"), amount = html("span", { class: "amount" });
  const bar = html("span", { class: "fill" });
  const goals = MARKS.map(mark => html("span", { class: "goal", "data-mark": mark, hidden: true }));
  const body = choice("bar", act, html("span", { class: "label" }, tick(), name), html("span", { class: "track", "data-decoration": true }, bar, ...goals), amount);
  return { item: html("li", {}, body), body, name, amount, bar, goals };
}
