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
  /** Where names that have left used to be, so they get the same look when they come back. */
  private before = new Map<string, number>();
  own: Own = { colors: {}, near: [] };

  /** Each list is the names that one chart tells apart by color, the most important first. */
  update(charts: string[][]) {
    const wanted = [...new Set(charts.flat())], shared = (name: string) => charts.filter(c => c.includes(name)).length;
    // Names that stay choose first, so they keep what they have. If that leaves two alike in one chart, the ones in the most charts choose first.
    const { places } = this, stay = wanted.toSorted((a, b) => Number(places.has(b)) - Number(places.has(a)) || shared(b) - shared(a));
    this.places = this.choose(stay, charts) ?? this.choose(wanted.toSorted((a, b) => shared(b) - shared(a)), charts, true)!;
    for (const [name, place] of this.places) this.before.set(name, place);
  }
  /** Gives each name a place, in this order. Nothing when one has to look like another in its chart, unless `isFinal`. */
  private choose(names: string[], charts: string[][], isFinal = false) {
    const now = new Map<string, number>();
    for (const name of names) {
      const beside = charts.filter(c => c.includes(name) && c.length <= MANY).flat().flatMap(n => now.get(n) ?? []), taken = new Set(now.values());
      const isNew = (place: number) => !taken.has(place), hasPattern = (place: number) => !beside.some(b => patternAt(b) === patternAt(place)), hasColor = (place: number) => !beside.some(b => colorAt(b) === colorAt(place));
      const was = this.before.get(name), all = [...was === undefined ? [] : [was], ...PLACES.filter(p => !this.own.near.includes(colorAt(p))), ...PLACES];
      // In one chart, every name has its own pattern, and its own color too while there are enough. With more names than patterns, no two have the same color and pattern.
      const place = all.find(p => isNew(p) && hasPattern(p) && hasColor(p)) ?? all.find(p => isNew(p) && hasPattern(p)) ?? all.find(hasPattern) ?? (isFinal ? 0 : undefined);
      if (place === undefined) return;
      now.set(name, place);
    }
    return now;
  }

  of(item: Item): Ink {
    if (isOthers(item)) return OTHERS;
    const { colors } = this.own, place = this.places.get(item.name), own = [item.name, ...(item.groups?.length === 1 ? item.groups : [])].find(name => Object.hasOwn(colors, name));
    // When no chart needs colors to tell names apart, one color is enough.
    const ink = place !== undefined ? { color: `series-${colorAt(place) + 1}`, inside: INSIDES[patternAt(place)]!, texture: `series-${patternAt(place) + 1}` as Texture, isReused: place >= MANY } : this.places.size || Object.keys(colors).length ? OTHERS : MAIN;
    return own === undefined ? ink : { ...ink, color: colors[own]! };
  }
}
