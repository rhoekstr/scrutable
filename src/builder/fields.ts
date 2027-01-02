// The settings of one chart, as things to fill in.
import { isAny, type Any } from "../data/error.ts";
import { KINDS } from "../draw/kinds.ts";
import type { ViewSpec } from "../draw/view.ts";
import { lower, several, upper } from "../draw/words.ts";
import { choicesFor, FIELDS, labelOf, retitled, type Field, type Known } from "./charts.ts";
import type { Draft, Shapes } from "./saved.ts";
import { box, check, menu, together, type Choice, type Control } from "./controls.ts";
import { hasKind } from "./setup.ts";

/** What's at a place inside some settings, such as "target.min". */
export const at = (view: Any, key: string) => key.split(".").reduce<unknown>((inside, part) => isAny(inside) ? inside[part] : undefined, view);
/** The same settings with one changed. Without a value, it's gone, and so is what it was in when nothing else is there. */
export function put<T extends Any>(view: T, key: string, value: unknown): T {
  const [first, ...rest] = key.split("."), inside = rest.length ? put(isAny(view[first!]) ? view[first!] as Any : {}, rest.join("."), value) : value, { [first!]: _, ...others } = view;
  const isGone = inside === undefined || rest.length && !Object.keys(inside as object).length;
  return (isGone ? others : { ...view, [first!]: inside }) as T;
}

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
  return key === "title" ? next : retitled(view, known, next, known);
}

/** What each set of shapes is called, such as "States". */
export const shapeName = (name: string, shapes: Shapes) => upper(several(shapes[name]?.what ?? name));
/** What a kind is called, such as "Chart Table". */
export const kindName = (kind: string) => upper(KINDS[kind as ViewSpec["kind"]].name.replace(/^an? /, ""));
const PLACE = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"], NONE: Choice = ["", "None"];
/** The kinds that can go in a cell and only need a number. */
const SMALL = ["number", "trend", "bars", "gauge", "pill", "distribution"] as const;
const takesOf = (kind: string) => { const field = FIELDS[kind]![0]!; return field.ask === "column" ? field.takes : "total"; };

/** What a chart can have now, with this data. A map's settings depend on what kind of map it is. */
export const fieldsOf = ({ kind, layers, at, to, shade, places, tiles, across }: Draft, known: Known, shapes: Shapes) => (FIELDS[kind] ?? []).filter(({ key }) => {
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
}).map(field => /* Without dates, the choice that stands for them isn't there. */ !known.date && (kind === "heat" && field.key === "across" || kind === "change" && field.key === "compare") ? { ...field, none: undefined } as unknown as Field : field);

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
        const isPercent = () => { const { columns, rates } = known(), name = String(view()[key.startsWith("alongScale.") ? "along" : "value"]), column = columns[name]; return key !== "reach" && (column?.type === "yesno" || (column?.type === "number" ? column.format : rates[name]?.format ?? "").endsWith("%")); };
        const show = () => { const now = at(view(), key); return typeof now !== "number" ? "" : isPercent() ? `${Number((now * 100).toPrecision(12))}%` : String(now); };
        return box({ ...asked, mode: "decimal" }, show, (typed, from) => {
          const bare = typed.replace(/[$,%\s]/g, ""), number = Number(bare);
          if (Number.isNaN(number)) refuse(from, "Type a number, such as 90."); else set(key, bare ? isPercent() ? Number((number / 100).toPrecision(12)) : number : undefined, from);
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
        const isOne = key === "chart", of = (now = view()) => isOne ? [now[key] as Draft] : now[key] as Draft[] ?? [], keep = (make: (all: Draft[]) => Draft[], from: Control) => set(key, (now: Draft) => {
          const all = make(of(now)), seen: string[] = []; if (isOne) return all[0];
          // Two columns can't have one name.
          return all.map(small => {
            const { title: _, ...rest } = small, plain = labelOf(small.value, known()), isAgain = all.some(other => other !== small && other.value === small.value), first = small.kind === "trend" && isAgain ? `${plain} over time` : plain;
            let title = first; for (let n = 2; seen.includes(title); n++) title = `${first} (${n})`;
            seen.push(title); return title === plain ? rest : { ...rest, title };
          });
        }, from);
        const kinds = () => SMALL.filter(kind => hasKind(kind) && (kind !== "trend" || known().date) && choicesFor(takesOf(kind), known()).length && !(isOne && ["number", "gauge", "pill"].includes(kind))).map((kind): Choice => [kind, kindName(kind)]);
        return together(label, ...Array.from({ length: field.most }, (_, i) => [
          menu({ key: `${key}.${i}.kind`, label: isOne ? "Kind" : `${PLACE[i]} column` }, () => [...(i < 1 ? [] : [NONE]), ...kinds()], () => of()[i]?.kind ?? "", (kind, from) => {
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
