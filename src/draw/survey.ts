// What people answered, with a row for each question: a small bar for every answer, or bars on both sides of a line.
import { STATUS, type Survey } from "../data/answer.ts";
import { format as formatOf } from "../data/format.ts";
import { keyList } from "./dial.ts";
import { WHOLE } from "./distribution.ts";
import { arrange, choice, html, remOf, svg, tick, write, writePair } from "./dom.ts";
import type { Cell } from "./export.ts";
import { MAIN, OTHERS, type Ink } from "./inks.ts";
import { MOST_MOVING } from "./motion.ts";
import { cornersOf } from "./place.ts";
import { columnsBeside, headBeside, mover, piece, ROOM, steadier, sum, widthsFor, type Piece } from "./rows.ts";
import { inInk, isPale, RIM, type Texture } from "./texture.ts";
import { spotFor, type Words } from "./tip.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { full, keyOf, listAll, lower, nameItem, readValue, readWhole, sayEnds, upper } from "./words.ts";

const PERCENT = formatOf(".0%");
/** The shades of each side, from its end toward the middle, for one answer on a side and up. */
const STEPS = [["series"], ["series", "pale"], ["series", "mid", "pale"]] as const;
/** With more answers than this, a side would run out of shades. */
export const MOST_ANSWERS = 2 * STEPS.length + 1;

/** A part of the people who answered, such as 47%. One that isn't zero never reads "0%". */
function percent(share: number) { return Number.isNaN(share) ? "–" : share > 0 && share < 0.005 ? "<1%" : PERCENT.short(share); }
/** What the numbers of one question are. `a` is the place of an answer. */
export function rowOf({ answer, format }: Settled, k: number) {
  const { names, many, values, status, answered, among } = answer.survey!, at = (a: number) => k * names.length + a, isGone = (a: number) => status[at(a)] === STATUS.hidden, all = answered[k]!;
  // Below zero, there's no such thing as a share.
  const scale = [...Array(many).keys()], isWhole = all > 0 && !scale.some(a => values[at(a)]! < 0), share = (a: number) => isWhole ? values[at(a)]! / all : NaN, sum = (list: number[]) => list.reduce((total, a) => total + share(a), 0);
  const isKnown = isWhole && !Number.isNaN(sum(scale)), isNobody = !among && scale.every(a => values[at(a)] === 0);
  return {
    share, sum, isGone, isWhole, isKnown, isNobody, value: (a: number) => values[at(a)]!, status: (a: number) => status[at(a)]!,
    say: (list: number[]) => list.some(isGone) ? "Hidden" : percent(sum(list)),
    count: (a: number) => readWhole({ values, status }, at(a), format),
    /** The answer the most people gave, or every one of them when there's a tie. None when a number is hidden or missing, because it could be the largest. */
    top() { const most = Math.max(...scale.map(a => share(a) || 0)); return isKnown ? scale.filter(a => share(a) === most) : []; },
  };
}
/** The places of the answers before the middle, in the middle and after it. An answer keeps its side when a filter leaves others out. */
export function sidesOf({ many: shown, among }: Pick<Survey, "many" | "among">) {
  const all = [...Array(shown).keys()], { places, many } = among ?? { places: all, many: shown }, half = Math.floor(many / 2), isIn = (from: number, to: number) => all.filter(a => places[a]! >= from && places[a]! < to);
  return { all, low: isIn(0, half), middle: isIn(half, many - half), high: isIn(many - half, many) };
}
/** The words that are in every name, side by side. Without any, or when they're apart, it's nothing. */
function sharedWords(names: string[]) {
  if (!names.length) return ""; // A filter can leave a side without answers.
  const [first, ...rest] = names.map(n => n.split(" ").filter(word => /\p{L}/u.test(word))) as [string[], ...string[][]], has = (words: string[], word: string) => words.some(w => w.toLowerCase() === word.toLowerCase());
  const words = first.filter(word => rest.every(other => has(other, word))).join(" ");
  return names.every(n => ` ${n} `.toLowerCase().includes(` ${words} `.toLowerCase())) ? upper(words) : "";
}
/** Such as "Agree or strongly agree". */
const eitherOf = (names: string[]) => names.map((n, i) => i ? lower(n) : n).join(" or ");
/** What to call each side: the words that all of its answers share, or the answers themselves. */
export function sideNames(survey: Survey, sides: AnyView["sides"]): [string, string] {
  if (Array.isArray(sides)) return sides;
  const { low, high } = sidesOf(survey), both = [low, high].map(side => side.map(a => survey.names[a]!)), shared = both.map(sharedWords);
  return (shared.every(Boolean) && shared[0] !== shared[1] ? shared : both.map(eitherOf)) as [string, string];
}
/** The answers one number is about, and what to call them: the ones a filter leaves, or the second side. Without either, there are none, and the most common answer says the most. */
export function mainOf(survey: Survey, sides: AnyView["sides"]): { answers: number[]; name: string } | undefined {
  const { all, high } = sidesOf(survey);
  return survey.among ? { answers: all, name: eitherOf(survey.names.slice(0, survey.many)) } : sides ? { answers: high, name: sideNames(survey, sides)[1] } : undefined;
}
/** How each answer on the scale looks. The two ends have their own colors, and get paler toward the middle. An answer that has a color in another chart keeps it here. */
export function looksOf({ answer: { survey }, splits }: Settled): Ink[] {
  const { names, many, among } = survey!, split = splits.at(-1)!, { low, middle } = sidesOf(survey!), whole = among?.many ?? many, steps = STEPS[Math.floor(whole / 2) - 1]!;
  const textures: Record<string, [Texture, Texture]> = { series: ["series-2", "series-1"], mid: ["series-4", "series-4"], pale: ["series-3", "series-5"] };
  return names.slice(0, many).map((name, a) => {
    const shared = split.isColored() ? split.ink({ name }) : OTHERS, isLow = low.includes(a), place = among?.places[a] ?? a, step = steps[isLow ? place : whole - 1 - place] ?? "pale", texture = middle.includes(a) ? OTHERS.texture : textures[step]![isLow ? 0 : 1];
    if (shared.color !== OTHERS.color) return shared.texture === OTHERS.texture ? { ...shared, texture } : shared;
    if (middle.includes(a)) return { ...OTHERS, color: "pale-0" };
    // When only some have a color elsewhere, the others are gray there too.
    return { color: !split.isColored() ? `${step}-${isLow ? 2 : 1}` : step === "series" ? OTHERS.color : "mid-0", inside: "", texture };
  });
}
/** With a bar for each answer, the one most people gave stands out. */
export const inkAt = (shown: Settled, looks: Ink[], top: number[], a: number) => shown.splits.at(-1)!.isColored() ? looks[a]! : top.includes(a) ? MAIN : { ...OTHERS, color: "pale-0" };
/** Where each answer's bar starts and ends, as shares to the right of the line. A side with a number that's hidden or missing has none, because the rest would be in the wrong place. Without sides, they all start from the line. */
export function spansOf(row: ReturnType<typeof rowOf>, survey: Survey, sides: AnyView["sides"]) {
  const { all, low, middle, high } = sidesOf(survey), spans = all.map((a): [number, number] => [0, sides ? 0 : row.share(a) || 0]), across = row.sum(middle) / 2 || 0;
  if (!sides || !row.isWhole) return spans;
  for (const a of middle) spans[a] = [-across, across];
  for (const [side, way] of [[[...low].reverse(), -1], [high, 1]] as const) {
    if (Number.isNaN(row.sum(side))) continue;
    let at = across;
    for (const a of side) { const next = at + row.share(a); spans[a] = way < 0 ? [-next, -at] : [at, next]; at = next; }
  }
  return spans;
}
/** How far a question's bars go to the left and right of the line, or how long its longest bar is. */
export function reachOf(row: ReturnType<typeof rowOf>, survey: Survey, sides: AnyView["sides"]): [number, number] {
  const spans = spansOf(row, survey, sides);
  return [Math.min(0, ...spans.map(s => s[0])), Math.max(0, ...spans.map(s => s[1]))];
}
/** The one number that says the most about a question: how many gave its main answers, or the most common one. */
export function headline(shown: Settled, k: number, { sides }: AnyView) {
  const row = rowOf(shown, k), survey = shown.answer.survey!, main = mainOf(survey, sides);
  if (main?.answers.length) return row.say(main.answers);
  const [top] = row.top();
  return sidesOf(survey).all.some(row.isGone) ? "Hidden" : percent(top === undefined ? NaN : row.share(top));
}

type Row = { item: HTMLElement; name: HTMLElement; text: HTMLElement; line?: HTMLElement; bars: HTMLElement[]; pieces: Piece[] };

export function survey({ title, sides }: AnyView): Chart {
  const heads = html("div", { class: "heads" }), list = html("ul", { class: "asked" }), slider = html("input", { type: "range", class: "slide", min: 0, value: 0, "aria-label": `Answers: ${title}` });
  const element = html("div", { class: `rowed survey ${sides ? "two" : "each"}` }, heads, list, slider), key = keyList(), rows = new Map<string, Row>(), choices = new Map<string, HTMLElement>(), { move, forget } = mover(), isSteady = steadier();
  let shown: Settled | undefined, scale: [number, number] = [0, 0], wasStacked: boolean | undefined, wasNamed = "";
  const build = (names: string[], many: number, others: number, act?: () => void): Row => {
    const text = html("span"), name = choice("ask", act, tick(), text), bars = names.slice(0, many).map(() => html("span", { class: "fill" }));
    if (!sides) {
      const pieces = names.map((_, a) => a < many ? piece(html("span", { class: "track", "data-decoration": true }, bars[a]!)) : piece());
      return { item: html("li", {}, name, ...pieces.map(p => p.element)), name, text, bars, pieces };
    }
    // Both sides, the middle one if there is one, and then the answers that aren't on the scale.
    const line = html("span", { class: "line", "data-decoration": true }), track = html("span", { class: "track", "data-decoration": true }, ...bars, line), pieces = Array.from({ length: others }, () => piece());
    return { item: html("li", {}, name, track, ...pieces.map(p => p.element)), name, text, line, bars, pieces };
  };
  /** The sides that get a number in all. One with a single answer has it already, and a filter can leave part of one. */
  const sumsOf = (survey: Survey) => { const { low, high } = sidesOf(survey); return sides && !survey.among && low.length > 1 ? [low, high] : []; };
  /** Whether each answer's column has room for its words, and how wide every column is. */
  const columnsFor = (names: string[], heads: string[], amounts: string[][], many: number) => {
    if (sides) return columnsBeside(element, names, heads, amounts);
    const rem = remOf(), wide = element.clientWidth, least = widthsFor(element, heads, amounts), name = Math.max(ROOM.name * rem, wide * 0.24), px = (n: number) => `${n.toFixed(1)}px`;
    const each = Math.max(...least.slice(0, many), 2.5 * rem), apart = least.slice(many);
    return { isStacked: wide < name + many * each + sum(apart) + heads.length * ROOM.gap * rem, columns: `${px(name)} repeat(${many}, minmax(0, 1fr)) ${apart.map(px).join(" ")}` };
  };

  return {
    element, key: key.list, fitsWidth: true, hasPages: true,
    pointed: {
      slider,
      find(target, at, isAll) {
        if (!shown) return;
        const { items, survey } = shown.answer, { names } = survey!, item = target === slider ? undefined : target.closest(".asked > li"), k = target === slider ? Math.floor(Number(slider.value) / names.length) : item ? [...list.children].indexOf(item) : -1, row = rows.get(items[k] ? keyOf(items[k]) : "");
        if (!row) return;
        if (target.closest(".ask") || isAll && target !== slider) return target.closest(".ask") ? { ...spotFor(row.name, at, WHOLE), k } : { d: WHOLE, k, shape: cornersOf(row.item.getBoundingClientRect()), at, kind: "row" };
        const part = target.closest(".fill"), cell = target.closest(".part"), a = target === slider ? Number(slider.value) % names.length : part ? row.bars.indexOf(part as HTMLElement) : sides ? -1 : row.pieces.findIndex(p => p.element === cell);
        if (a < 0) return;
        const bar = row.bars[a], shape = !bar ? row.pieces.at(a - names.length)!.element : bar.hidden ? bar.parentElement! : bar;
        return { d: k * names.length + a, k, shape: cornersOf(shape.getBoundingClientRect()), at, kind: "row" };
      },
      mark(spot) {
        const wide = shown?.answer.survey!.names.length ?? 1;
        for (const bar of list.querySelectorAll(".pointed")) bar.classList.remove("pointed");
        if (spot && spot.d !== WHOLE) rows.get(keyOf(shown!.answer.items[Math.floor(spot.d / wide)]!))?.bars[spot.d % wide]?.classList.add("pointed");
      },
    },
    draw(now, allMoves) {
      shown = now;
      const { answer, kept, pick, splits, most = Infinity } = now, { names, many } = answer.survey!, items = answer.items.slice(0, most), read = items.map((_, k) => rowOf(now, k)), looks = looksOf(now), split = splits.at(-1)!, { all, low, middle, high } = sidesOf(answer.survey!), apart = names.slice(many), isBySide = sides && !answer.survey!.among;
      const moves = items.length > MOST_MOVING ? undefined : allMoves, titles = isBySide ? [...sideNames(answer.survey!, sides), ...middle.map(a => names[a]!), ...apart] : names;
      const amounts = read.map(row => [...isBySide ? [row.say(low), row.say(high), ...middle.map(a => row.say([a]))] : all.map(a => row.say([a])), ...apart.map((_, i) => row.count(many + i))]);
      const { isStacked, columns } = columnsFor(items.map(nameItem), titles, amounts, many);
      element.classList.toggle("stacked", isStacked); element.style.setProperty("--columns", columns);
      // A row has a place for each answer, so it's made again when a filter leaves others.
      const named = JSON.stringify(names);
      if (wasNamed !== named) rows.clear();
      wasNamed = named;
      // Bars that lie down and ones that stand up can't turn into each other.
      if (wasStacked !== isStacked) forget([...rows.values()].flatMap(row => row.bars));
      wasStacked = isStacked;

      // Choosing an answer is the same in every size: its name is a button.
      const buttons = names.map((name, a) => {
        const { pick } = split, button = choices.get(name) ?? choice("mark", pick && (() => pick(name)));
        choices.set(name, button);
        const words = html("span", {}, name), icon = sides && looks[a] ? svg("svg", { "aria-hidden": "true", viewBox: "0 0 14 14" }, ...inInk(looks[a], "M1 1H13V13H1Z")) : undefined;
        button.replaceChildren(tick(), ...(icon ? [icon] : []), words);
        if (pick) button.setAttribute("aria-pressed", String(split.kept.has(name)));
        return button;
      });
      const label = sides ? key.list : heads;
      label.setAttribute("role", sides ? "list" : "group"); label.setAttribute("aria-label", split.label);
      if (sides) {
        key.draw(buttons.map(button => button.parentElement as HTMLLIElement ?? html("li", {}, button)));
        headBeside(heads, titles);
      } else arrange(heads, buttons);

      const spans = read.map(row => spansOf(row, answer.survey!, sides)), tops = read.map(row => row.top());
      const reaches = read.map(row => reachOf(row, answer.survey!, sides)), far = [Math.max(0, ...reaches.map(r => -r[0])), Math.max(0, ...reaches.map(r => r[1]))] as const;
      // From date to date, the scale only gets longer, so bars can be followed.
      scale = isSteady(now) && scale[1] ? [Math.max(scale[0], far[0]), Math.max(scale[1], far[1])] : [...far];
      const size = scale[0] + scale[1] || 1, part = (share: number) => `${(share * 100).toFixed(2)}%`, long = (share: number) => `max(${2 * RIM}px, ${part(share / size)})`;
      for (const key of rows.keys()) if (!items.some(item => keyOf(item) === key)) rows.delete(key);
      arrange(list, items.map((item, k) => {
        const key = keyOf(item), row = rows.get(key) ?? build(names, many, titles.length, pick && (() => pick(key)));
        rows.set(key, row);
        write(row.text, nameItem(item));
        if (pick) row.name.setAttribute("aria-pressed", String(kept.has(key)));
        row.pieces.forEach(({ what, amount }, i) => writePair(what, amount, titles[i]!, amounts[k]![i]!));
        if (row.line) row.line.style.insetInlineStart = part(scale[0] / size);
        row.bars.forEach((bar, a) => {
          const { color, texture, isReused } = sides ? looks[a]! : inkAt(now, looks, tops[k]!, a), [from, to] = spans[k]![a]!;
          bar.style.setProperty("--color", `var(--${color})`); bar.style.setProperty("--rim", `var(--rim-${color})`); bar.dataset.texture = texture; bar.classList.toggle("pale", isPale(color)); bar.classList.toggle("reused", !!isReused);
          bar.hidden = !(to > from);
          const isUp = !sides && !isStacked, sideways = sides && low.includes(a);
          bar.dataset.grow = isUp ? "up" : sideways ? "back" : "across";
          if (isUp) move(bar, { height: long(to) }, { height: "0px" }, moves);
          else move(bar, { width: long(to - from), insetInlineStart: part((scale[0] + from) / size) }, { width: "0px", insetInlineStart: part(scale[0] / size) }, moves);
        });
        return row.item;
      }));
      slider.max = String(Math.max(0, items.length * names.length - 1)); slider.hidden = !items.length;
    },
    summary(now) {
      const { answer: { items, survey }, format } = now, { names, many } = survey!, read = items.map((_, k) => rowOf(now, k)), known = read.flatMap((row, k) => row.isKnown ? [k] : []), isAll = known.length === items.length, name = (k: number) => nameItem(items[k]!);
      // A filter can leave only answers that aren't on the scale. They have counts and no shares.
      if (!many) return sayEnds(survey!, format, at => `${name(Math.floor(at / names.length))}, ${names[at % names.length]}`);
      if (!known.length) return "";
      const { all, low, middle, high } = sidesOf(survey!), [left, right] = sideNames(survey!, sides), main = mainOf(survey!, sides), isPart = !!survey!.among;
      if (known.length === 1) {
        const row = read[known[0]!]!;
        return `${name(known[0]!)}: ${(isPart ? all.map(a => `${names[a]} ${row.say([a])}`) : sides ? [`${right} ${row.say(high)}`, ...middle.map(a => `${names[a]} ${row.say([a])}`), `${left} ${row.say(low)}`] : row.top().map(a => `most common answer ${names[a]}, ${row.say([a])}`)).join(", ")}.`;
      }
      if (!main) {
        const tops = known.flatMap(k => read[k]!.top()), times = names.slice(0, many).map((_, a) => tops.filter(t => t === a).length), most = Math.max(...times);
        return `Most common answer: ${times.flatMap((n, a) => n === most ? [`${names[a]}`] : []).join(" and ")}, for ${most} of ${known.length}.`;
      }
      const { answers, name: called } = main, order = known.toSorted((a, b) => read[b]!.sum(answers) - read[a]!.sum(answers)), say = (k: number) => `${name(k)}, ${read[k]!.say(answers)}`;
      if (say(order[0]!).endsWith(` ${read[order.at(-1)!]!.say(answers)}`)) return `"${called}" has the same share in every row${isAll ? "" : " that can be compared"}: ${read[order[0]!]!.say(answers)}.`;
      return `Highest${isAll ? "" : " shown"} for "${called}": ${say(order[0]!)}. Lowest${isAll ? "" : " shown"}: ${say(order.at(-1)!)}.`;
    },
    caveat(now) {
      const { answer: { items, survey } } = now, { names, many, values } = survey!, bad = items.filter((_, k) => values.subarray(k * names.length, k * names.length + many).some(v => v < 0)), none = items.filter((_, k) => rowOf(now, k).isNobody);
      return [bad.length && `Some numbers are below zero, so these can't be drawn: ${listAll(bad.map(nameItem), true)}.`, none.length && `Nobody answered: ${listAll(none.map(nameItem), true)}.`].filter(Boolean).join(" ");
    },
    own: {
      about(now) {
        const { names, many, among } = now.answer.survey!, apart = names.slice(many), [low, high] = sideNames(now.answer.survey!, sides), { middle } = sidesOf(now.answer.survey!);
        if (among) return "Only the answers someone chose are drawn. Each percent is still a share of everyone who answered.";
        return [sides ? `Each row is everyone who answered. "${low}" goes left of the line and "${high}" goes right, with the strongest answers at the ends.${middle.map(a => ` "${names[a]}" goes across the line, half on each side.`).join("")}`
          : "Each row is everyone who answered. Its bars all start from the same line, and the most common answer has the strongest color.",
          apart.length && `Percents leave out ${listAll(apart.map(a => `"${a}"`))}, which ${apart.length > 1 ? "have their own numbers" : "has its own number"}.`].filter(Boolean).join(" ");
      },
      made: ({ label }) => `${label}, added up for each answer, then divided by everyone who gave an answer on the scale.`,
      many: ({ answer: { items } }) => items.length,
      rows(now, isFile, most) {
        const { answer: { items, survey, values, status }, label, format, splits } = now, { names, many } = survey!, { all } = sidesOf(survey!), titles = sideNames(survey!, sides), sums = sumsOf(survey!);
        return [[splits.length > 1 ? splits[0]!.label : "", ...names.slice(0, many).map(n => `${n} (%)`), ...sums.map((_, i) => `${titles[i]} in all (%)`), ...names, `${label} in all`],
          ...items.slice(0, most).map((item, k): Cell[] => {
            const row = rowOf(now, k), share = (list: number[]): Cell => isFile && !list.some(row.isGone) ? full(row.sum(list)) : row.say(list);
            return [nameItem(item), ...all.map(a => share([a])), ...sums.map(share), ...names.map((_, a): Cell => isFile && !row.isGone(a) ? full(row.value(a)) : row.count(a)), isFile && status[k] !== STATUS.hidden ? full(values[k]!) : readValue(now.answer, k, format)];
          })];
      },
      read(now, { d, k }): Words {
        const { answer: { items, survey }, label } = now, { names, many } = survey!;
        if (d === WHOLE) {
          const row = rowOf(now, k!), titles = sideNames(survey!, sides);
          return { title: nameItem(items[k!]!), lines: names.slice(0, many).map((name, a) => ({ name, value: row.say([a]), k: a })), more: [...sumsOf(survey!).map((side, i): [string, string] => [`${titles[i]} in all`, row.say(side)]), ...names.slice(many).map((name, i): [string, string] => [name, row.count(many + i)])] };
        }
        const a = d % names.length, at = Math.floor(d / names.length), row = rowOf(now, at), title = nameItem(items[at]!);
        if (a >= many) return { title, about: names[a]!, lines: [{ name: label, value: row.count(a), k: a }], more: [] };
        return { title, about: names[a]!, lines: [{ name: `Share of ${lower(label)}`, value: row.say([a]), k: a }], more: [[label, row.count(a)]] };
      },
    },
  };
}
