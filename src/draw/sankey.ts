// How a total goes from the names in one column to the names in the next. The wider a band, the more it holds.
import { isOthers, STATUS, type Flow, type Link } from "../data/answer.ts";
import { fitted, format as formatOf, LONGEST } from "../data/format.ts";
import { px as n } from "./dial.ts";
import { arrange, choice, html, linesOf, measure, newId, remOf, svg, tick, widthOf } from "./dom.ts";
import type { Cell } from "./export.ts";
import { OTHERS } from "./inks.ts";
import { GROW, moveFrom, REVEAL, SHIFT } from "./motion.ts";
import { textured } from "./texture.ts";
import { edgeOf } from "./place.ts";
import { spotFor, type Words } from "./tip.ts";
import { within } from "./trend.ts";
import type { Chart, Settled, Shown } from "./view.ts";
import { full, keyOf, lower, nameItem, readValue } from "./words.ts";

/** Sizes in rem. `band` is how tall the whole total is, and `flow` is the least room for the bands between two columns. When names can wrap to make space, the bands share `BANDS` of the whole width instead. When three or more columns don't fit, they're drawn as pairs, one under the other. */
const SIZE = { band: 11, bar: 0.5, gap: 0.375, between: 0.5, flow: 3, text: 0.875, line: 1.25, pad: 0.25, rows: 1.5 };
/** Between two columns, a name's box fits closely around the words in its column. */
const BOX = { gap: 0.0625, line: 1.125, pad: 0.125 };
const BANDS = 0.45;
const PERCENT = formatOf(".1%");
/** A column in one row of the picture. */
type Column = { stage: number; left: number; width: number; /** How wide its heading can be. */ headed: number; /** Where its bars start. A column in the middle has one on each side. */ bars: number[]; places: { middle: number; top: number; tall: number; room: number; high: number }[]; top: number };

export function sankey({ title, tooltip }: { title: string; tooltip?: "one" | "all" | "none" }): Chart {
  const flows = svg("g"), bars = svg("g"), all = svg("g", { "data-grow": "across" }, flows, bars), rings = svg("g"), picture = svg("svg", { "aria-hidden": "true" }, all, rings);
  const slider = html("input", { type: "range", class: "slide", min: 0, value: 0, "aria-label": `Flows: ${title}` }), stages = html("div", { class: "stages" }), element = html("div", { class: "sankey" }, picture, stages, slider);
  /** Shapes and names by what they stand for. They stay the same elements, so focus stays, and shapes can move from where they are. */
  const shapes = new Map<string, SVGPathElement>(), names = new Map<string, HTMLElement>();
  let shown: Shown | undefined, bands = new Map<number, { d: string; x: number; top: number; bottom: number }>();

  return {
    element,
    fitsWidth: true,
    pointed: {
      slider,
      find(target, place) {
        if (!shown) return;
        const { links } = shown.answer.flow!, name = target.closest<HTMLElement>("[data-name]"), band = target === slider ? bands.get(Number(slider.value)) && slider : target.closest<SVGElement>("[data-link]");
        if (name) return spotFor(name, place, links.length + Number(name.dataset.name));
        if (!band) return;
        const d = target === slider ? Number(slider.value) : Number((band as SVGElement).dataset.link), { x, top, bottom } = bands.get(d)!, path = picture.querySelector<SVGPathElement>(`path[data-link="${d}"]`);
        return path?.getTotalLength() ? { d, at: place, shape: edgeOf(path) } : within(picture, picture.clientWidth, place).spotAt(d, x, x, top, bottom);
      },
      /** One band, or every band of a name. */
      mark(spot) {
        const { links } = shown!.answer.flow!, name = spot && spot.d >= links.length ? nameAt(shown!.answer.flow!, spot.d - links.length) : undefined;
        rings.replaceChildren(...!spot ? [] : links.flatMap((link, i) => (name ? touches(link, name) : i === spot.d) && bands.get(i)?.d ? [svg("path", { class: "ring", "data-decoration": true, d: bands.get(i)!.d })] : []));
      },
    },
    draw(now, moves) {
      const { answer, splits } = shown = now, flow = answer.flow!, isFirst = !shapes.size, canDraw = !isNegative(flow) && answer.values[0]! > 0;
      const looks = looksIn(now), used = new Set<string>(), sum = answer.values[0]!;
      const rem = remOf(), wide = Math.max(widthOf(element), 160), pen = measure(element), plain = measure(element, false), size = (name: keyof typeof SIZE) => SIZE[name] * rem, read = (stage: number, k: number) => readValue(flow.stages[stage]!, k, format);
      let format = now.format;
      const width = (text: string, weight = 400) => pen(text, size("text"), weight), pad = 2 * size("pad") + 2, side = size("bar") + size("gap");
      const longest = (texts: string[], pen: typeof plain) => pad + Math.max(...texts.map(text => pen(text, size("text"), 600)));
      /** Digits are all as wide as a zero here, so a number with ones in it needs more room than the letters say. */
      const zeros = (stage: number, k: number) => read(stage, k).replace(/\d/g, "0");
      /** In a box, the check mark goes beside the number, which is usually shorter, and the heading can be wider than the box. */
      const namesIn = (stage: number, isBox: boolean) => [...isBox ? [] : [splits[stage]!.label], ...flow.stages[stage]!.items.map(item => isBox ? nameItem(item) : `✓ ${nameItem(item)}`)];
      const numbersIn = (stage: number, isBox: boolean) => flow.stages[stage]!.items.map((_, k) => `${isBox ? "✓ " : ""}${zeros(stage, k)}`);
      const end = flow.stages.length - 1;
      const add = (all: number[]) => all.reduce((a, b) => a + b, 0), roomFor = (row: number[], flows: number) => wide - 2 * side - (row.length - 2) * 2 * boxed - (row.length - 1) * flows;
      const boxed = size("bar") + BOX.gap * rem, mostFor = (row: number[]) => roomFor(row, Math.min(size("flow"), wide * 0.2));
      const plan = () => {
        /** The least room for each column, which is its longest word or number, and the least for its numbers alone. */
        const sizesFor = (boxes: boolean) => flow.stages.map((_, stage) => { const isBox = boxes && stage > 0 && stage < end, names = namesIn(stage, isBox), numbers = numbersIn(stage, isBox); return { texts: [...names, ...numbers], word: longest([...names.flatMap(name => name.split(" ")), ...numbers], pen), number: longest(numbers, pen) }; });
        const inBoxes = sizesFor(true), isStacked = end > 1 && add(inBoxes.map(c => c.word)) > roomFor(inBoxes.map(c => c.word), size("flow"));
        const columns = isStacked ? sizesFor(false) : inBoxes, rows = isStacked ? flow.stages.slice(1).map((_, i) => [i, i + 1]) : [flow.stages.map((_, i) => i)];
        const over = (which: "word" | "number") => Math.max(0, ...rows.map(row => add(row.map(stage => columns[stage]![which])) - mostFor(row)));
        return { columns, rows, over: over("word"), cut: over("number") };
      };
      let planned = plan(), best = format;
      // A number can't wrap, so where one doesn't fit, they're all shortened, by no more than it helps. A name that doesn't fit can break.
      for (let longest = LONGEST - 1; planned.over && longest > 3; longest--) {
        format = fitted(now.format, flow.stages.flatMap(s => [...s.values]), longest);
        const next = plan();
        if (next.cut < planned.cut || next.cut === planned.cut && next.over < planned.over) { planned = next; best = format; }
      }
      format = best;
      const { columns: sized, rows } = planned;
      const parts: HTMLElement[] = [];
      let y = 0;
      bands = new Map();
      const drawn = { flows: [] as SVGElement[], bars: [] as SVGElement[] };
      rows.forEach((row, r) => {
        const heads = row.map(stage => splits[stage]!.label), most = mostFor(row), some = roomFor(row, wide * BANDS / (row.length - 1)) / row.length;
        // A name can wrap to leave more room for the bands, and only breaks in the middle of a word when nothing else fits.
        const least = row.map(stage => sized[stage]!.word), more = row.map((stage, i) => Math.max(0, Math.min(some, longest(sized[stage]!.texts, plain)) - least[i]!)), spare = most - add(least);
        // Numbers can't break at all, so they get their room first.
        const firm = row.map(stage => sized[stage]!.number), after = most - add(firm);
        const needs = least.map((need, i) => spare < 0 ? after < 0 ? firm[i]! * most / add(firm) : firm[i]! + (need - firm[i]!) * after / (add(least) - add(firm)) : need + more[i]! * Math.min(1, spare / (add(more) || 1)));
        const flows = roomFor(row, 0) / (row.length - 1) - add(needs) / (row.length - 1);
        const isBox = row.map((_, i) => i > 0 && i < row.length - 1), headed = row.map((_, i) => isBox[i] ? Math.max(needs[i]!, Math.min(needs[i]! + 2 * boxed + flows, longest([heads[i]!], pen))) : needs[i]!);
        const top = y + Math.max(...heads.map((head, i) => linesOf(head, headed[i]! - pad, text => width(text, 600)).length)) * size("line") + size("between");
        const rooms = row.map((stage, i) => flow.stages[stage]!.items.map(item => {
          const lines = linesOf(isBox[i] ? nameItem(item) : `✓ ${nameItem(item)}`, needs[i]! - pad, text => width(text, 600)).length + 1;
          return Math.max(24, isBox[i] ? (lines * BOX.line + 2 * BOX.pad) * rem : lines * size("line") + pad);
        }));
        const slotsAt = (scale: number) => row.map((stage, i) => rooms[i]!.map((room, k) => { const tall = Math.max(0, flow.stages[stage]!.values[k]! * scale || 0); return { room, tall, high: Math.max(room, tall) }; }));
        const highsOf = (slots: ReturnType<typeof slotsAt>) => slots.map(slot => slot.reduce((total, { high }) => total + high, 0) + size("between") * (slot.length - 1));
        let scale = canDraw ? size("band") * Math.min(1, now.tall) / sum : 0;
        // Names often need more room than their bars, so the bars grow until the whole chart is that much taller.
        if (canDraw && now.tall > 1) { const wanted = Math.max(...highsOf(slotsAt(scale))) * now.tall; let most = wanted / sum; for (let i = 0; i < 16; i++) { const next = (scale + most) / 2; if (Math.max(...highsOf(slotsAt(next))) > wanted) most = next; else scale = next; } }
        const slots = slotsAt(scale), highs = highsOf(slots), high = Math.max(...highs);
        let left = 0;
        const columns = row.map((stage, i): Column => {
          const isStart = !i, isEnd = i === row.length - 1, start = left, side = size("bar") + (isBox[i] ? BOX.gap * rem : size("gap")), spare = (high - highs[i]!) / slots[i]!.length;
          let at = top + spare / 2;
          left += (isStart ? 0 : side) + needs[i]! + side + flows;
          return { stage, left: start + (isStart ? 0 : side), width: needs[i]!, headed: headed[i]!, top: y, bars: [...(isStart ? [] : [start]), ...(isEnd ? [] : [start + (isStart ? 0 : side) + needs[i]! + side - size("bar")])],
            places: slots[i]!.map(({ room, tall, high }) => { const place = { middle: at + high / 2, top: at + (high - tall) / 2, tall, room, high }; at += high + size("between") + spare; return place; }) };
        });
        columns.slice(1).forEach((to, i) => {
          const from = columns[i]!, x1 = from.bars.at(-1)! + size("bar"), x2 = to.bars[0]!, down = from.places.map(p => p.top), up = to.places.map(p => p.top);
          flow.links.forEach((link, place) => {
            if (link.stage !== from.stage) return;
            // Without a band, the slider still has a place to stop.
            if (!canDraw || !(link.value > 0)) { const middle = (from.places[link.from]!.middle + to.places[link.to]!.middle) / 2; bands.set(place, { d: "", x: (x1 + x2) / 2, top: middle, bottom: middle }); return; }
            const tall = link.value * scale, y1 = down[link.from]!, y2 = up[link.to]!, key = `${r} ${link.stage} ${JSON.stringify([link.from, link.to].map((k, end) => keyOf(flow.stages[link.stage + end]!.items[k]!)))}`, d = ribbon(x1, y1, x2, y2, tall), data = { "data-link": place };
            down[link.from]! += tall; up[link.to]! += tall;
            const { color } = splits[link.stage]!.isColored() ? looks[link.stage]![link.from]! : looks[link.stage + 1]![link.to]!;
            bands.set(place, { d, x: (x1 + x2) / 2, top: Math.min(y1, y2), bottom: Math.max(y1, y2) + tall });
            drawn.flows.push(shapeFor(key, d, "flow", color, data));
          });
        });
        columns.forEach(({ stage, left, width, headed, top, bars: starts, places }, i) => {
          const { items } = flow.stages[stage]!, { label, kept, pick } = splits[stage]!, before = flow.stages.slice(0, stage).reduce((many, s) => many + s.items.length, 0), headId = `${stage} ${r && !i ? "again" : "first"}`;
          places.forEach(({ middle, top, tall, high }, k) => {
            if (!canDraw) return;
            // In between, bands touch both sides of a name. A box in its color holds the name and both bars together.
            const [start, end] = starts;
            if (end !== undefined) drawn.bars.push(shapeFor(`box ${stage} ${JSON.stringify(keyOf(items[k]!))}`, block(start!, middle - high / 2, end + size("bar") - start!, high), "between", looks[stage]![k]!.color, { "data-name": before + k }));
            if (!(tall > 0)) return;
            const { color, texture, isReused } = looks[stage]![k]!;
            for (const [i, x] of starts.entries()) {
              const key = `bar ${r} ${stage} ${i} ${JSON.stringify(keyOf(items[k]!))}`, d = block(x, top, size("bar"), Math.max(1.5, tall));
              drawn.bars.push(shapeFor(key, d, "stop", color, { "data-name": before + k }), textured(texture, d, false, isReused), shapeFor(`${key} rim`, d, "rim", color, {}));
            }
          });
          const head = part(`head ${headId}`, () => html("p", { class: "axis", id: newId() })), group = part(`group ${headId}`, () => html("div", { role: "group", "aria-labelledby": head.id }, head));
          head.textContent = label; head.style.width = `${n(headed)}px`; head.style.left = `${n((width - headed) / 2)}px`; head.classList.toggle("between", starts.length > 1);
          group.style.left = `${n(left)}px`; group.style.top = `${n(top)}px`; group.style.width = `${n(width)}px`;
          const labels = items.map((item, k) => {
            const name = nameItem(item), key = `name ${headId} ${JSON.stringify(keyOf(item))}`, canPick = pick && !isOthers(item), isNew = !names.has(key), box = part(key, () => choice("stage-name", canPick ? () => pick(name) : undefined, html("span", { class: "text" }), " ", html("strong"))), { middle, room } = places[k]!, at = n(middle - top - room / 2);
            const was = parseFloat(box.style.top);
            box.firstElementChild!.replaceChildren(...starts.length > 1 ? [] : [tick()], name); box.querySelector("strong")!.replaceChildren(...starts.length > 1 ? [tick()] : [], read(stage, k));
            box.style.top = `${at}px`; box.style.height = `${n(room)}px`; box.dataset.name = String(before + k);
            box.classList.toggle("between", canDraw && starts.length > 1);
            if (canPick) box.setAttribute("aria-pressed", String(kept.has(name)));
            if (!isNew && was !== at) moves?.add(() => () => moveFrom(box, { transform: `translateY(${n(was - at)}px)` }, SHIFT));
            return box;
          });
          arrange(group, [head, ...labels]);
          parts.push(group);
        });
        y = top + high + size("rows");
      });
      /** Puts a shape in its place, and moves it there from where it was. */
      function shapeFor(key: string, d: string, kind: string, color: string, data: Record<string, number>) {
        const old = shapes.get(key), shape = old ?? svg("path"), was = old && (moves?.midway(old, "d") || `path("${old.getAttribute("d")}")`);
        used.add(key); shapes.set(key, shape);
        for (const [name, value] of Object.entries({ d, class: kind, ...data })) shape.setAttribute(name, String(value));
        if (kind === "rim") shape.style.stroke = `var(--rim-${color})`;
        else { shape.style.fill = `var(--${color})`; if (kind !== "stop") shape.style.stroke = shape.style.fill; }
        if (old ? was !== `path("${d}")` : !isFirst) moves?.add(() => () => moveFrom(shape, old ? { d: was! } : { opacity: 0 }, SHIFT));
        return shape;
      }
      function part(key: string, make: () => HTMLElement) { used.add(key); let found = names.get(key); if (!found) names.set(key, found = make()); return found; }
      const height = y - size("rows");
      picture.style.height = `${n(height)}px`; picture.setAttribute("viewBox", `0 0 ${n(wide)} ${n(height)}`);
      const active = (stages.getRootNode() as ShadowRoot).activeElement, focused = [...names].find(([, name]) => name === active)?.[0];
      for (const [key, shape] of shapes) if (!used.has(key)) { shape.remove(); shapes.delete(key); }
      for (const key of names.keys()) if (!used.has(key)) names.delete(key);
      arrange(flows, drawn.flows); arrange(bars, drawn.bars); arrange(stages, parts);
      // A column that was there twice can be there once now.
      if (focused && !used.has(focused)) names.get(focused.replace(" again ", " first "))?.focus({ preventScroll: true });
      slider.hidden = !flow.links.length;
      slider.max = String(Math.max(0, flow.links.length - 1));
      slider.style.height = `${n(height)}px`;
      if (isFirst && canDraw) moves?.add(() => () => moveFrom(all, REVEAL, GROW));
      return format;
    },
    summary({ answer, format, splits }) {
      const flow = answer.flow!, say = format.spoken;
      if (isNegative(flow) || !(answer.values[0]! > 0)) return "";
      return flow.stages.slice(1).flatMap((_, stage) => {
        const mine = flow.links.filter(l => l.stage === stage && l.value > 0).sort((a, b) => b.value - a.value)[0];
        return mine ? [`Largest flow${flow.stages.length > 2 ? ` from "${splits[stage]!.label}" to "${splits[stage + 1]!.label}"` : ""}: ${between(flow, mine)}, with ${say(mine.value)} of ${say(answer.values[0]!)}.`] : [];
      }).join(" ");
    },
    caveat({ answer }) { return isNegative(answer.flow!) ? "Some are below zero, so they can't be drawn. The table has them all." : answer.values[0] === 0 ? "Everything here is zero." : ""; },
    own: {
      about(now) {
        const { splits, answer } = now, others = answer.flow!.stages.flatMap(({ items }, i) => { const rest = items.find(isOthers); return rest ? [`${rest.others} in ${lower(splits[i]!.label)}`] : []; });
        return `Every column has the same total, split another way. The wider a band, the more goes from one name to the next.${others.length ? ` The smallest names are added up as "Others": ${others.join(", ")}.` : ""}`;
      },
      made: ({ label }) => `${label}, added up for each name, and for each pair of names next to each other.`,
      many: ({ answer: { flow } }) => flow!.links.length + flow!.stages.reduce((many, { items }) => many + items.length, 0),
      rows(now, isFile, most) {
        const { answer, label, splits } = now, flow = answer.flow!, end = flow.stages.length - 1, named = (stage: number, k: number) => `${end > 1 ? `${splits[stage]!.label}: ` : ""}${nameItem(flow.stages[stage]!.items[k]!)}`;
        const cell = (value: number, status: number): Cell => isFile && status !== STATUS.hidden ? full(value) : write(value, status, now);
        const total = (stage: number, k: number): Cell => cell(flow.stages[stage]!.values[k]!, flow.stages[stage]!.status[k]!);
        const rows = flow.stages.flatMap(({ items }, stage) => items.flatMap((_, k): Cell[][] => stage === end ? [["Total", named(stage, k), total(stage, k)]]
          : [[named(stage, k), "Total", total(stage, k)], ...flow.links.filter(l => l.stage === stage && l.from === k).map((l): Cell[] => [named(stage, k), named(stage + 1, l.to), cell(l.value, l.status)])]));
        return [[...(end > 1 ? ["From", "To"] : splits.map(s => s.label)), label], ...rows.slice(0, most)];
      },
      read(now, { d }): Words {
        const { answer, label, splits } = now, flow = answer.flow!, { links } = flow;
        const shares = (value: number, of: number, name: string): [string, string][] => value > 0 && of > 0 ? [[`Share of ${name}`, PERCENT.short(value / of)]] : [];
        const link = links[d];
        if (link) {
          const ends = [link.from, link.to].map((k, i) => ({ name: nameItem(flow.stages[link.stage + i]!.items[k]!), value: flow.stages[link.stage + i]!.values[k]! }));
          return { title: between(flow, link), lines: [{ name: label, value: write(link.value, link.status, now), k: 0 }], more: ends.flatMap(({ name, value }) => shares(link.value, value, name)) };
        }
        const at = nameAt(flow, d - links.length);
        if (!at) return { title: label, lines: [], more: [] };
        const { items, values, status } = flow.stages[at.stage]!, mine = links.filter(l => touches(l, at));
        return { title: nameItem(items[at.k]!), about: splits[at.stage]!.label, lines: [{ name: label, value: write(values[at.k]!, status[at.k]!, now), k: 0 }],
          more: [...shares(values[at.k]!, answer.values[0]!, "the total"),
            ...(tooltip === "all" ? mine.map((l): [string, string] => [l.stage < at.stage ? `From ${nameItem(flow.stages[l.stage]!.items[l.from]!)}` : `To ${nameItem(flow.stages[l.stage + 1]!.items[l.to]!)}`, write(l.value, l.status, now)]) : [])] };
      },
    },
  };
}

type At = { stage: number; k: number };
/** Names are counted from the first in the first column to the last in the last. */
function nameAt({ stages }: Flow, i: number): At | undefined {
  for (const [stage, { items }] of stages.entries()) { if (i < items.length) return i < 0 ? undefined : { stage, k: i }; i -= items.length; }
  return;
}
const touches = (l: Link, { stage, k }: At) => l.stage === stage && l.from === k || l.stage + 1 === stage && l.to === k;
const between = ({ stages }: Flow, l: Link) => `${nameItem(stages[l.stage]!.items[l.from]!)} to ${nameItem(stages[l.stage + 1]!.items[l.to]!)}`;
const isNegative = ({ stages, links }: Flow) => links.some(l => l.value < 0) || stages.some(s => s.values.some(v => v < 0));
const write = (value: number, status: number, { format }: Settled) => status === STATUS.hidden ? "Hidden" : format.short(value) + (status === STATUS.partial ? " (some missing)" : "");

/** The names in a column without colors are gray, or two columns would seem to share names. */
const looksIn = ({ answer: { flow }, splits }: Settled) => flow!.stages.map(({ items }, stage) => items.map(item => splits[stage]!.isColored() ? splits[stage]!.ink(item) : OTHERS));

/** A band as tall at both ends, with a bend on the way. */
function ribbon(x1: number, y1: number, x2: number, y2: number, tall: number) {
  const x = n((x1 + x2) / 2), [a, b, c, d] = [y1, y2, y2 + tall, y1 + tall].map(n);
  return `M${n(x1)} ${a}C${x} ${a} ${x} ${b} ${n(x2)} ${b}L${n(x2)} ${c}C${x} ${c} ${x} ${d} ${n(x1)} ${d}Z`;
}
/** A bar with corners as round as it has room for. */
function block(x: number, y: number, wide: number, tall: number) {
  const r = Math.min(3, wide / 2, tall / 2), turn = (a: number, b: number) => `a${n(r)} ${n(r)} 0 0 1 ${n(a)} ${n(b)}`;
  return `M${n(x + r)} ${n(y)}h${n(wide - 2 * r)}${turn(r, r)}v${n(tall - 2 * r)}${turn(-r, r)}h${n(2 * r - wide)}${turn(-r, -r)}v${n(2 * r - tall)}${turn(r, -r)}Z`;
}
