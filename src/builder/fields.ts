// The settings of one chart, as things to fill in.
import { type Any } from "../data/error.ts";
import { HERE } from "../data/own.ts";
import { KINDS } from "../draw/kinds.ts";
import type { ViewSpec } from "../draw/view.ts";
import { lower, several, upper } from "../draw/words.ts";
import { choicesFor, FIELDS, hasKind, labelOf, retitled, USUAL, type Field, type Known } from "./charts.ts";
import { chartsIn, type Draft, type Shapes } from "./saved.ts";
import { box, check, menu, together, type Choice, type Control } from "./controls.ts";
import { at, put } from "./inside.ts";

/** Settings that can't have the same column. */
const SWAPS = [["by", "across"], ["by", "to"], ["value", "along"], ["value", "compare"]];
/** A chart with one setting changed, and whatever goes along with it. A title that the builder wrote is written again. */
export function changed(view: Draft, key: string, value: unknown, known: Known): Draft {
  let next = put(view, key, value);
  if (value !== undefined && key === "earlier") next = put(next, "compare", undefined);
  if (value !== undefined && key === "compare") next = put(next, "earlier", undefined);
  // A level is against a target or another number, and never both.
  if (view.kind === "level" && value !== undefined) {
    if (key.startsWith("target.")) next = put(put(next, "compare", undefined), "earlier", undefined);
    if (key === "compare" || key === "earlier") next = put(next, "target", undefined);
  }
  // Choosing what the other one has is how people swap them.
  for (const pair of SWAPS) if (pair.includes(key) && value !== undefined) { const other = pair.find(name => name !== key)!; if (view[other] === value && view[key] !== undefined) next = put(put(next, other, view[key]), "order", undefined); }
  // The order and the shapes were for the names in the other column.
  if (key === "by") { next = put(put(next, "questions", undefined), "order", view.kind === "stacked" ? undefined : view.order); if (view.places && known.placesIn[String(value)]) next.places = known.placesIn[String(value)]; }
  if (next.places !== view.places) { next = put(next, "regions", undefined); if (!known.fewShapes.includes(String(next.places))) next = put(next, "tiles", undefined); }
  if (key === "across") next = put(put(next, "order", undefined), "each", undefined);
  if (key === "answers.column") next = { ...next, answers: { column: value, order: known.names[String(value)] ?? [] } };
  if (view.kind === "process") {
    if (key === "by") next = put(next, "order", known.listed[String(value)]);
    // Choosing what the other one shows swaps them.
    const used = (of: Draft, name: "value" | "wide") => of[name] ?? (known.waiting && USUAL[name]), other = key === "value" ? "wide" : key === "wide" ? "value" : undefined;
    if (other && used(next, "value") === used(next, "wide")) next = put(next, other, used(view, key as "value" | "wide"));
    if (next.value && next.value !== HERE) next = put(next, "valueAs", undefined);
  }
  if (view.kind === "expand" && key === "by") next = value === undefined ? oneRow(next) : rowFor(next, known);
  return key === "title" ? next : retitled(view, known, next, known);
}

const compares = (kind: unknown) => KINDS[kind as ViewSpec["kind"]].by === "always";
/** An Expanding Card with one row has no names in it, so nothing there can compare them. */
const oneRow = ({ scales: _, ...card }: Draft): Draft => { const columns = (card.columns as Draft[] | undefined)?.filter(({ kind }) => !compares(kind)); return put(card, "columns", columns?.length ? columns : undefined); };
/** A chart as it can be in a card. In one with a row for each name, every chart is about one of them, so it can't be split by that column too. Without another one, there's nothing for it to show. */
export function fitIn(card: Draft, view: Draft, known: Known): Draft | undefined {
  const { by, kind } = card.by ? view : {} as Draft, others = (key: string) => { const field = FIELDS[kind]!.find(field => field.key === key); return field?.ask !== "column" ? [] : choicesFor(field.takes, known).filter(name => ![card.by, view.by, view.across, view.to, at(view, "answers.column")].includes(name) && (kind !== "map" || known.placesIn[name])); };
  if (card.by && by === card.by) { const other = compares(kind) ? kind === "process" && known.waiting ? undefined : others("by")[0] : ""; return other === undefined ? undefined : fitIn(card, changed(view, "by", other || undefined, known), known); }
  if (card.by && view.across === card.by) { const other = kind === "heat" && !known.date ? others("across")[0] : ""; return other === undefined ? undefined : changed(view, "across", other || undefined, known); }
  return view;
}
/** An Expanding Card with a row for each name, which needs something in each. */
function rowFor(card: Draft, known: Known): Draft {
  const columns = card.columns as Draft[] | undefined, value = choicesFor("total", known)[0], all = chartsIn(card), fits = all.flatMap(view => fitIn(card, view, known) ?? []);
  return { ...card, columns: columns?.length ? columns : [{ kind: "number", value }], views: fits.length ? fits : [retitled(all[0]!, known, { kind: "number", title: all[0]!.title, value }, known)] };
}

/** What each set of shapes is called, such as "States". */
export const shapeName = (name: string, shapes: Shapes) => upper(several(shapes[name]?.what ?? name));
/** What a kind is called, such as "Chart Table". */
export const kindName = (kind: string) => upper(KINDS[kind as ViewSpec["kind"]].name.replace(/^an? /, ""));
const PLACE = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"], NONE: Choice = ["", "None"];
/** The kinds that can go in a cell and only need a number. */
const SMALL = ["number", "trend", "bars", "gauge", "pill", "distribution"] as const;
const takesOf = (kind: string) => { const field = FIELDS[kind]![0]!; return field.ask === "column" ? field.takes : "total"; };

/** Whether one of a chart's numbers is typed as a percent. */
export function isPercent(view: Draft, key: string, { columns, rates }: Known) {
  const name = String(view[key.startsWith("alongScale.") ? "along" : "value"]), column = columns[name];
  return key !== "reach" && (column?.type === "yesno" || (column?.type === "number" ? column.format : rates[name]?.format ?? "").endsWith("%"));
}
/** What a chart can have now, with this data. A map's settings depend on what kind of map it is. */
export const fieldsOf = ({ kind, layers, at, to, shade, places, tiles, across, by, value }: Draft, known: Known, shapes: Shapes) => (FIELDS[kind] ?? []).filter(({ key }) => {
  if (kind === "process" && key === "by") return !known.waiting;
  if (key === "valueAs") return !!known.waiting && (!value || value === HERE);
  if (key === "scales" && kind === "expand") return !!by;
  if (key === "earlier" && !known.date || key === "each" && (!known.date || across)) return false;
  if (kind !== "map") return true;
  if (layers) return !["places", "tiles", "across", "to", "regions", "shade"].includes(key) && !key.startsWith("scale.");
  switch (key) {
    case "layers": return false;
    case "shade": return !!at;
    case "to": return !!to;
    case "across": return !at && !to;
    case "tiles": return !at && !to && known.fewShapes.includes(String(places));
    case "regions": return !tiles && !!shapes[String(places)]?.regions;
    default: return !key.startsWith("scale.") || !across && (!at || !!shade);
  }
}).map(field => {
  // What an empty choice stands for needs dates, or a log of steps.
  const isBare = kind === "process" ? !known.waiting && ["value", "wide"].includes(field.key) : !known.date && (kind === "heat" && field.key === "across" || kind === "change" && field.key === "compare");
  return isBare ? { ...field, none: undefined, ...(field.key === "wide" && { label: "Width" }) } as unknown as Field : field;
});

type Asked = { view(): Draft; known(): Known; shapes: Shapes; set(key: string, value: unknown, from: Control): void; refuse(from: Control, why: string): void };
/** The controls for a chart, with the ones that few people need on their own. */
export function fieldsFor({ view, known, shapes, set, refuse }: Asked): { first: Control[]; more: Control[] } {
  const all = fieldsOf(view(), known(), shapes), choose = (takes: Parameters<typeof choicesFor>[0]) => choicesFor(takes, known()).map((name): Choice => [name, labelOf(name, known())]);
  const text = (key: string) => { const now = at(view(), key); return now === undefined ? "" : String(now); };
  const list = (key: string, now = view()) => at(now, key) as string[] | undefined ?? [];
  const make = (field: Field): Control => {
    const { key, label, help } = field, asked = { key, label, help }, change = (value: string, from: Control) => set(key, value || undefined, from);
    /** A menu for each place in a list. Past the first `least`, one can be empty. */
    const menus = (most: number, least: number, choices: () => Choice[], now: (i: number) => string, put: (i: number, value: string, from: Control) => void) => together(label, ...Array.from({ length: most }, (_, i) => menu({ key: `${key}.${i}`, label: PLACE[i]!, help: i ? undefined : help }, () => [...(i < least ? [] : [NONE]), ...choices()], () => now(i), (value, from) => put(i, value, from))));
    switch (field.ask) {
      case "column": return menu(asked, () => [...(field.none ? [["", field.none] as Choice] : []), ...choose(field.takes)], () => text(key), change);
      case "columns": return menus(field.most, field.least, () => choose(field.takes), i => list(key)[i] ?? "", (i, value, from) => set(key, (now: Draft) => { const all = [...list(key, now)], other = value ? all.indexOf(value) : -1; if (other >= 0 && i < all.length) all[other] = all[i]!; all[i] = value; return all.filter(Boolean); }, from));
      case "choice": return menu(asked, () => field.choices, () => text(key), change);
      case "maybe": return menu(asked, () => [["", field.auto], ["true", "Yes"], ["false", "No"]], () => text(key), (value, from) => set(key, value ? value === "true" : undefined, from));
      case "check": return check(asked, () => !!at(view(), key), (on, from) => set(key, on || undefined, from));
      case "number": {
        // A target for a percent is typed as one.
        const asPercent = () => isPercent(view(), key, known());
        const show = () => { const now = at(view(), key); return typeof now !== "number" ? "" : asPercent() ? `${Number((now * 100).toPrecision(12))}%` : String(now); };
        return box({ ...asked, help: asPercent() ? "Type 70 for 70%." : help, mode: "decimal" }, show, (typed, from) => {
          const bare = typed.replace(/[$,%\s]/g, ""), number = Number(bare);
          if (Number.isNaN(number)) refuse(from, "Type a number, such as 90."); else set(key, bare ? asPercent() ? Number((number / 100).toPrecision(12)) : number : undefined, from);
        });
      }
      case "words": return box(asked, () => text(key), change);
      case "names": return box({ ...asked, lines: 4, hint: () => (known().names[text(field.from)] ?? []).slice(0, 3).join("\n") }, () => list(key).join("\n"), (typed, from) => { const names = typed.split("\n").map(name => name.trim()).filter(Boolean); set(key, names.length ? names : undefined, from); });
      case "shapes": return menu(asked, () => [NONE, ...known().shapes.map((name): Choice => [name, shapeName(name, shapes)])], () => text(key), change);
      case "layers": {
        const of = (now = view()) => now.layers as Any[] ?? [], say = (layer: Any | undefined) => !layer ? "" : layer.dots ? "dots" : layer.bars ? `bars:${layer.bars}` : String(layer.places);
        const choices = (): Choice[] => [...known().shapes.map((name): Choice => [name, shapeName(name, shapes)]), ...(known().at ? [["dots", "A dot for each place"] as Choice] : []), ...choose("category").map(([name, label]): Choice => [`bars:${name}`, `Bars for each ${lower(label)}`])];
        const layerFor = (value: string) => value === "dots" ? { dots: true } : value.startsWith("bars:") ? { bars: value.slice(5) } : { places: value };
        return menus(5, 1, choices, i => say(of()[i]), (i, value, from) => set(key, (now: Draft) => of(now).toSpliced(i, 1, ...(value ? [layerFor(value)] : [])), from));
      }
      case "small": {
        // An Expanding Card with one row can have only words in it.
        const isOne = key === "chart", isRow = () => view().kind === "expand" && !view().by, of = (now = view()) => isOne ? [now[key] as Draft] : now[key] as Draft[] ?? [], keep = (make: (all: Draft[]) => Draft[], from: Control) => set(key, (now: Draft) => {
          const all = make(of(now)), seen: string[] = []; if (isOne) return all[0];
          if (!all.length) return undefined;
          // Two columns can't have one name.
          return all.map(small => {
            const { title: _, ...rest } = small, plain = labelOf(small.value, known()), isAgain = all.some(other => other !== small && other.value === small.value), first = small.kind === "trend" && isAgain ? `${plain} over time` : plain;
            let title = first; for (let n = 2; seen.includes(title); n++) title = `${first} (${n})`;
            seen.push(title); return title === plain ? rest : { ...rest, title };
          });
        }, from);
        const kinds = () => SMALL.filter(kind => hasKind(kind) && (kind !== "trend" || known().date) && choicesFor(takesOf(kind), known()).length && !(isOne && ["number", "gauge", "pill"].includes(kind)) && !(isRow() && compares(kind))).map((kind): Choice => [kind, kindName(kind)]);
        return together(label, ...Array.from({ length: field.most }, (_, i) => [
          menu({ key: `${key}.${i}.kind`, label: isOne ? "Kind" : `${PLACE[i]} column` }, () => [...(i < 1 && !isRow() ? [] : [NONE]), ...kinds()], () => of()[i]?.kind ?? "", (kind, from) => {
            const values = kind ? choicesFor(takesOf(kind), known()) : [];
            keep(all => { const was = String(all[i]?.value); return kind ? all.toSpliced(i, 1, { kind, value: values.includes(was) ? was : values[0] } as unknown as Draft) : all.toSpliced(i, 1); }, from);
          }),
          menu({ key: `${key}.${i}.value`, label: isOne ? "Number" : "Its number" }, () => of()[i] ? choose(takesOf(of()[i]!.kind)) : [NONE], () => String(of()[i]?.value ?? ""), (value, from) => { if (value) keep(all => all.toSpliced(i, 1, { ...all[i]!, value }), from); }),
        ]).flat());
      }
    }
  };
  return { first: all.filter(field => !field.more).map(make), more: all.filter(field => field.more).map(make) };
}
