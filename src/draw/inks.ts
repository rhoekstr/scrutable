// How each name looks. A name has the same color, dashes and pattern in every chart on the dashboard.
import { isOthers, type Item } from "../data/answer.ts";
import { DASHES } from "../look/theme.ts";
import type { Texture } from "./texture.ts";

/** `color` is the name of a color in the theme, such as "series-2". */
export type Ink = { color: string; dash: string; texture: Texture };
export const MAIN: Ink = { color: "series-1", dash: DASHES[0]!, texture: "series-1" };
const OTHERS: Ink = { color: "others", dash: "1 4", texture: "others" };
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
    const wanted = [...new Set(charts.flat())], old = this.places, now = this.places = new Map(wanted.flatMap(name => old.has(name) ? [[name, old.get(name)!]] : []));
    for (const name of wanted) if (!now.has(name)) {
      const beside = new Set(charts.filter(c => c.includes(name)).flat()), isFree = (place: number, among = [...now.keys()]) => !among.some(n => now.get(n) === place);
      const was = this.before.get(name), all = DASHES.map((_, i) => i), best = [...was === undefined ? [] : [was], ...all.filter(i => !this.own.near.includes(i)), ...all];
      // Two charts can show more names than there are looks. Then only names in the same chart have to differ.
      now.set(name, best.find(place => isFree(place)) ?? best.find(place => isFree(place, [...beside])) ?? 0);
    }
    for (const [name, place] of now) this.before.set(name, place);
  }

  of(item: Item): Ink {
    if (isOthers(item)) return OTHERS;
    const { colors } = this.own, place = this.places.get(item.name), own = [item.name, ...(item.groups?.length === 1 ? item.groups : [])].find(name => Object.hasOwn(colors, name));
    // When no chart needs colors to tell names apart, one color is enough.
    const ink = place !== undefined ? { color: `series-${place + 1}`, dash: DASHES[place]!, texture: `series-${place + 1}` as Texture } : this.places.size || Object.keys(colors).length ? OTHERS : MAIN;
    return own === undefined ? ink : { ...ink, color: colors[own]! };
  }
}
