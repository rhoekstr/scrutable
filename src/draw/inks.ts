// How each name looks. A name has the same color, marks and pattern in every chart on the dashboard.
import { isOthers, type Item } from "../data/answer.ts";
import { INSIDES } from "../look/theme.ts";
import type { Texture } from "./texture.ts";

/** `color` is the name of a color in the theme, such as "series-2". With `isReused`, another name has that color too, so its pattern always shows. */
export type Ink = { color: string; inside: string; texture: Texture; isReused?: boolean };
export const MAIN: Ink = { color: "series-1", inside: INSIDES[0]!, texture: "series-1" };
export const OTHERS: Ink = { color: "others", inside: "2 8", texture: "others" };
/** The first five places each have their own color and pattern. The next five have the same colors with the next pattern, and so on. */
const MANY = INSIDES.length, colorAt = (place: number) => place % MANY, patternAt = (place: number) => (place + Math.floor(place / MANY)) % MANY;
const PLACES = Array.from({ length: MANY ** 2 }, (_, place) => place);
/** The colors an app chose for one column, and the places in the palette that look too much like them. */
export type Own = { colors: Record<string, string>; near: number[] };

/** The looks for one column. There are only as many as people can tell apart, so they go to the names in charts that need them. */
export class Inks {
  private places = new Map<string, number>();
  /** The first place each name had, so it gets the same look when it comes back. No two names have the same one here, so a name that a filter brings in doesn't keep another's. */
  private homes = new Map<string, number>();
  /** Other places for a few names in one chart, by the chart's number, where theirs would look like another name's. */
  private moved = new Map<number, Map<string, number>>();
  own: Own = { colors: {}, near: [] };

  /** Each list is the names that one chart tells apart by color, the most important first. It's empty for a chart that doesn't use these. */
  update(all: string[][]) {
    const charts = all.filter(chart => chart.length);
    const wanted = [...new Set(charts.flat())], shared = (name: string) => charts.filter(c => c.includes(name)).length;
    // Names that stay choose first, so they keep what they have. If that leaves two alike in one chart, the ones in the most charts choose first.
    const { places } = this, stay = wanted.toSorted((a, b) => Number(places.has(b)) - Number(places.has(a)) || shared(b) - shared(a));
    this.places = this.choose(stay, charts) ?? this.choose(wanted.toSorted((a, b) => shared(b) - shared(a)), charts, true)!;
    for (const [name, place] of this.places) if (!this.homes.has(name) && ![...this.homes.values()].includes(place)) this.homes.set(name, place);
    // Telling names apart in one chart matters more than having the same look in all of them.
    this.moved = new Map(all.map((chart, i) => {
      const patterns = new Set<number>(), moved = new Map<string, number>();
      if (chart.length <= MANY) for (const name of chart.filter(name => { const at = patternAt(this.places.get(name)!), isTaken = patterns.has(at); patterns.add(at); return isTaken; })) {
        const colors = new Set(chart.map(n => colorAt(moved.get(n) ?? this.places.get(n)!))), free = PLACES.filter(place => !patterns.has(patternAt(place))), place = free.find(place => !colors.has(colorAt(place))) ?? free[0]!;
        moved.set(name, place); patterns.add(patternAt(place));
      }
      return [i, moved];
    }));
  }
  /** Gives each name a place, in this order. Nothing when one has to look like another in its chart, unless `isFinal`. */
  private choose(names: string[], charts: string[][], isFinal = false) {
    // A new name takes a color that nobody had, while there is one. Then a name that left can come back to its own beside it.
    const now = new Map<string, number>(), had = new Set([...this.homes.values()].map(colorAt)), isMore = names.some(name => !this.places.has(name)), open = PLACES.filter(p => !this.own.near.includes(colorAt(p)));
    for (const name of names) {
      const beside = charts.filter(c => c.includes(name) && c.length <= MANY).flat().flatMap(n => now.get(n) ?? []), taken = new Set(now.values());
      const isNew = (place: number) => !taken.has(place), hasPattern = (place: number) => !beside.some(b => patternAt(b) === patternAt(place)), hasColor = (place: number) => !beside.some(b => colorAt(b) === colorAt(place));
      // Another name can be in its place, and then it waits until more names come. So the names that are left after a choice don't change.
      const home = this.homes.get(name), isFree = !names.some(n => n !== name && this.places.get(n) === home), was = isMore && isFree ? home : this.places.get(name) ?? home, all = [...was === undefined ? [] : [was], ...open.filter(p => !had.has(colorAt(p))), ...open, ...PLACES];
      // In one chart, every name has its own pattern, and its own color too while there are enough. With more names than patterns, no two have the same color and pattern.
      const place = all.find(p => isNew(p) && hasPattern(p) && hasColor(p)) ?? all.find(p => isNew(p) && hasPattern(p)) ?? all.find(hasPattern) ?? (isFinal ? all.find(isNew) ?? 0 : undefined);
      if (place === undefined) return;
      now.set(name, place);
    }
    return now;
  }

  /** How a name looks, in this chart if it has a number. */
  of(item: Item, chart = -1): Ink {
    if (isOthers(item)) return OTHERS;
    const { colors } = this.own, place = this.moved.get(chart)?.get(item.name) ?? this.places.get(item.name), own = [item.name, ...(item.groups?.length === 1 ? item.groups : [])].find(name => Object.hasOwn(colors, name));
    // When no chart needs colors to tell names apart, one color is enough.
    const ink = place !== undefined ? { color: `series-${colorAt(place) + 1}`, inside: INSIDES[patternAt(place)]!, texture: `series-${patternAt(place) + 1}` as Texture, isReused: place >= MANY } : this.places.size || Object.keys(colors).length ? OTHERS : MAIN;
    return own === undefined ? ink : { ...ink, color: colors[own]! };
  }
}
