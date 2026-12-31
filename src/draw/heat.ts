// A heat table: a real table, with a stronger shade for more. The numbers are always there, so nobody has to tell one shade from the next.
import type { GridColumn } from "../data/answer.ts";
import { readSpan } from "../data/format.ts";
import { keyList } from "./dial.ts";
import { arrange, choice, html, remOf, tick, write } from "./dom.ts";
import type { Cell } from "./export.ts";
import { MOST_MOVING, moveFrom, SHIFT } from "./motion.ts";
import { cornersOf } from "./place.ts";
import { ROOM, roomFor, sum, widthsFor, type Piece } from "./rows.ts";
import { ramp, rowOf, sayShades, shadeOf, shader, type Shading } from "./shades.ts";
import { spotFor, WHOLE, type Words } from "./tip.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { full, keyOf, lower, nameItem, readRange, sayEnds } from "./words.ts";

/** What a column is called. */
const nameOf = ({ name, from }: GridColumn) => from ? readSpan(name) : name;

type Row = { item: HTMLElement; name: HTMLElement; text: HTMLElement; cells: Piece[] };
const cell = (): Piece => { const what = html("span", { class: "what" }), amount = html("strong"); return { element: html("td", { role: "cell", "data-decoration": true }, what, amount), what, amount }; };

export function heat({ title, scale: asked, across }: AnyView): Chart {
  // The roles look like they repeat what a table already is. But some browsers forget that when CSS shows it as blocks, as it does on a narrow screen.
  const caption = html("caption", {}, title), corner = html("th", { scope: "col", role: "columnheader" }), heads = html("tr", { role: "row" }), body = html("tbody", { role: "rowgroup" });
  const element = html("div", { class: "heat" }, html("table", { role: "table" }, caption, html("thead", { role: "rowgroup" }, heads), body)), key = keyList(), rows = new Map<string, Row>(), choices = new Map<string, HTMLElement>(), shade = shader(asked);
  let shown: Settled | undefined, shading: Shading | undefined, marked: number | undefined, last: number | undefined;
  const mark = () => {
    if (marked === undefined && last === undefined) return;
    last = marked;
    for (const row of [heads, ...body.children]) [...row.children].forEach((cell, a) => cell.classList.toggle("now", marked !== undefined && a === marked + 1));
  };
  const build = (act?: () => void): Row => { const text = html("span"), name = choice("ask", act, tick(), text); return { item: html("tr", { role: "row" }, html("th", { scope: "row", role: "rowheader" }, name)), name, text, cells: [] }; };

  return {
    element, key: key.list, fitsWidth: true, hasPages: true,
    pointed: {
      find(target, at, isAll) {
        const item = target.closest("tbody > tr"), k = item ? [...body.children].indexOf(item) : -1, row = shown && k >= 0 ? rows.get(keyOf(shown.answer.items[k]!)) : undefined;
        if (!row) return;
        if (target.closest(".ask")) return { ...spotFor(row.name, at, WHOLE), k };
        const a = row.cells.findIndex(c => c.element.contains(target));
        if (a < 0) return;
        const shape = cornersOf((isAll ? row.item : row.cells[a]!.element).getBoundingClientRect());
        return { d: isAll ? WHOLE : k * row.cells.length + a, k, shape, at, kind: "row" };
      },
      mark(spot) {
        for (const cell of body.querySelectorAll(".pointed")) cell.classList.remove("pointed");
        if (spot && spot.d !== WHOLE) body.children[spot.k!]?.children[spot.d % shown!.answer.grid!.columns.length + 1]?.classList.add("pointed");
      },
    },
    draw(now, moves) {
      shown = now;
      const { activeElement: focused } = element.getRootNode() as ShadowRoot;
      const { answer: { grid, items: all }, format, kept, pick, splits, most = Infinity, tall } = now, { columns, values } = grid!, items = all.slice(0, most), names = columns.map(nameOf), side = across === undefined ? undefined : splits.at(-1)!;
      const read = items.map((_, k) => rowOf(now, k)), amounts = read.map(row => names.map((_, a) => row.say(a)));
      shading = shade(now, values);
      // Only a name that filters needs room for a checkmark.
      const rem = remOf(), heading = widthsFor(element, names, []), least = widthsFor(element, names.map(() => ""), amounts, ROOM.small).map((wide, a) => Math.max(wide, 2 * rem, heading[a]! + (side ? 1.5 * rem : 0))), wide = element.clientWidth, room = roomFor(element, items.map(nameItem), 5), nameWide = Math.max(room, 0.22 * wide), isStacked = wide > 0 && wide < nameWide + sum(least) + names.length * ROOM.gap * rem;
      element.classList.toggle("stacked", isStacked);
      element.style.setProperty("--name", `${room}px`); element.style.setProperty("--least", `${Math.max(0, ...least).toFixed(1)}px`); element.style.setProperty("--tall", String(tall));

      write(corner, splits[0]!.label);
      // In a table that's one block for each row, the names of the columns aren't at the top, so what filters by them goes in the key.
      const buttons = !side ? [] : columns.map(({ name }) => {
        const { pick } = side, button = choices.get(name) ?? choice("mark", pick && (() => pick(name)), tick(), name);
        choices.set(name, button);
        if (pick) button.setAttribute("aria-pressed", String(side.kept.has(name)));
        return button;
      });
      arrange(heads, [corner, ...names.map((name, a) => {
        const head = heads.children[a + 1] ?? html("th", { scope: "col", role: "columnheader" });
        if (side && !isStacked) arrange(head, [buttons[a]!]); else write(head, name);
        return head;
      })]);

      // Columns are the same width, unless one has a word or a number that's too long for that.
      const isTight = Math.max(...least) + ROOM.gap * rem > (wide - nameWide) / names.length;
      [...heads.children].slice(1).forEach((head, a) => { (head as HTMLElement).style.width = isTight ? `${least[a]! + ROOM.gap * rem}px` : ""; });
      const isMoving = moves && items.length * names.length <= MOST_MOVING;
      for (const key of rows.keys()) if (!all.some(item => keyOf(item) === key)) rows.delete(key);
      // All the asking comes before any change, or the browser would work out the styles again for each cell.
      const shades = read.map(row => names.map((_, a) => shadeOf(row.value(a), shading)));
      const befores = isMoving ? items.map((item, k) => rows.get(keyOf(item))?.cells.map(({ element }, a) => a < names.length && element.dataset.shade !== shades[k]![a] ? getComputedStyle(element).backgroundColor : undefined)) : [];
      arrange(body, items.map((item, k) => {
        const key = keyOf(item), row = rows.get(key) ?? build(pick && (() => pick(key)));
        rows.set(key, row);
        write(row.text, nameItem(item));
        if (pick) row.name.setAttribute("aria-pressed", String(kept.has(key)));
        row.cells = names.map((_, a) => row.cells[a] ?? cell());
        row.cells.forEach(({ element, what, amount }, a) => {
          const shade = shades[k]![a]!, before = befores[k]?.[a];
          write(what, names[a]!); write(amount, amounts[k]![a]!);
          if (element.dataset.shade !== shade) { element.dataset.shade = shade; element.style.backgroundColor = shade ? `var(--${shade})` : ""; }
          element.classList.toggle("none", Number.isNaN(read[k]!.value(a)));
          if (before) moves!.add(() => () => moveFrom(element, { backgroundColor: before }, SHIFT));
        });
        arrange(row.item, [row.name.parentElement!, ...row.cells.map(c => c.element)]);
        return row.item;
      }));
      mark();
      key.draw([...(shading ? [ramp(shading, format)] : []), ...(isStacked ? buttons.map(button => html("li", {}, button)) : [])]);
      // A name can go from the top of its column to the key, or back.
      if (buttons.includes(focused as HTMLElement)) (focused as HTMLElement).focus({ preventScroll: true });
    },
    follow(at) { marked = at; mark(); },
    summary({ answer: { items, grid }, format }) {
      const { columns, leftOut } = grid!;
      return sayEnds(grid!, format, at => `${nameItem(items[Math.floor(at / columns.length)]!)}, ${nameOf(columns[at % columns.length]!)}`, !leftOut);
    },
    caveat({ answer: { grid }, splits }) {
      const { columns, leftOut } = grid!;
      return [...columns.filter(c => c.isPart).map(c => `${nameOf(c)} has only ${readRange(c.from!, c.to!)}.`), leftOut > 0 && `${splits.at(-1)!.label}: ${leftOut} more ${leftOut > 1 ? "aren't" : "isn't"} shown.`].filter(Boolean).join(" ");
    },
    own: {
      about({ answer: { grid }, splits }) {
        const { each } = grid!, what = across === undefined ? each : lower(splits.at(-1)!.label);
        return [`Each row is one ${lower(splits[0]!.label)}, and each column is one ${what}.`, sayShades(shading)].filter(Boolean).join(" ");
      },
      many: ({ answer: { items } }) => items.length,
      rows(now, isFile, most) {
        const { answer: { items, grid }, splits } = now, { columns } = grid!;
        return [[splits[0]!.label, ...columns.map(c => isFile ? c.name : nameOf(c))], ...items.slice(0, most).map((item, k): Cell[] => { const row = rowOf(now, k); return [nameItem(item), ...columns.map((_, a): Cell => isFile && !row.isGone(a) ? full(row.value(a)) : row.read(a))]; })];
      },
      read(now, { d, k }): Words {
        const { answer: { items, grid }, label } = now, { columns } = grid!, row = rowOf(now, k!), title = nameItem(items[k!]!);
        if (d === WHOLE) return { title, about: label, lines: columns.map((c, a) => ({ name: nameOf(c), value: row.read(a), k: a })), more: [] };
        const a = d % columns.length;
        return { title, about: nameOf(columns[a]!), lines: [{ name: label, value: row.read(a), k: a }], more: [] };
      },
    },
  };
}
