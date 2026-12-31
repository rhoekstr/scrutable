// Which category has the largest number in each place, for a map colored by category.
import { STATUS, type Answer, type Numbers } from "../data/answer.ts";
import type { Atlas } from "../data/places.ts";
import { INSIDES } from "../look/theme.ts";
import type { Cell } from "./export.ts";
import { rowOf } from "./heat.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { full, lower, nameItem, readValue } from "./words.ts";

/** Whether a map is colored by category. */
export const hasLeaders = ({ kind, across }: Pick<AnyView, "kind" | "across">) => kind === "map" && across !== undefined;

/** Why a place has no largest category, by its class on the map. With `gone`, one that's too small to show could be the largest. */
export const WHY = { empty: "No data", tied: "Tied", gone: "Hidden", out: "Filtered out" };
/** The largest category in a place, or `why` there isn't one, and then its name says so. */
export type Leader = { name: string; why?: keyof typeof WHY; at?: number; /** How much of the place's total it is, unless that has no meaning, as with a rate or a number below zero. */ share?: number | undefined };
const without = (why: keyof typeof WHY): Leader => ({ name: WHY[why], why });
/** Adding up decimals leaves a little noise, so two numbers that are this close are the same. */
const NOISE = 1e-12;
type Given = Pick<Settled, "answer" | "isRate">;

export function leaderOf({ answer: { grid, values: totals, status: known }, isRate }: Given, k: number): Leader {
  const { columns, values, status, isSigned } = grid!, many = columns.length, start = k * many;
  let most = -Infinity, at = -1, isTied = false, sum = 0, isAdded = !isRate, isHidden = known[k] === STATUS.hidden;
  for (let i = start; i < start + many; i++) {
    const value = values[i]!;
    isHidden ||= status[i] === STATUS.hidden;
    if (Number.isNaN(value)) continue;
    sum += value; isAdded &&= value >= 0;
    const gap = value - most, noise = at < 0 ? 0 : NOISE * Math.abs(most);
    if (gap > noise) { most = value; at = i; isTied = false; } else if (gap >= -noise) isTied = true;
  }
  // The place's total is on the map too, so anyone can work out what the hidden ones add up to. When that's less than the largest, none of them can be larger, and saying so gives nothing away.
  if (isHidden && (isRate || isSigned || !(totals[k]! - sum < most - NOISE * Math.abs(totals[k]!)))) return without("gone");
  return at < 0 ? without("empty") : isTied ? without("tied") : { name: columns[at - start]!.name, at, share: isAdded && totals[k]! > 0 ? most / totals[k]! : undefined };
}
/** Only the places where a chosen category is the largest, or where a hidden one could be, because then nobody can say it isn't. Its share is still of everything there. */
export function onlyLed(now: Given, chosen: ReadonlySet<string>): Answer {
  const { answer } = now, { grid } = answer, many = grid!.columns.length, places = leadersOf(now).flatMap(({ name, why }, k) => why === "gone" || !why && chosen.has(name) ? [k] : []), cells = places.flatMap(k => grid!.columns.map((_, a) => k * many + a));
  const take = <N extends Numbers>(all: N, from: number[]): N => ({ ...all, values: Float64Array.from(from, at => all.values[at]!), status: Uint8Array.from(from, at => all.status[at]!) });
  return { ...take(answer, places), items: places.map(k => answer.items[k]!), grid: take(grid!, cells) };
}
export const leadersOf = (now: Given) => now.answer.items.map((_, k) => leaderOf(now, k));
/** Every category that's the largest somewhere, with how many places that is. The ones with the most places are first. */
export function winsIn(leaders: Leader[]): [name: string, many: number][] {
  const wins = new Map<string, number>();
  for (const { name, why } of leaders) if (!why) wins.set(name, (wins.get(name) ?? 0) + 1);
  return [...wins].sort(([a, m], [b, n]) => n - m || a.localeCompare(b, "en"));
}
/** The categories with a color of their own. The rest are "Others", because there are only this many patterns to tell them apart by. A place that isn't on the map doesn't count. */
export const coloredIn = (now: Given, { find }: Pick<Atlas, "find">) => winsIn(leadersOf(now).filter((_, k) => find(nameItem(now.answer.items[k]!)))).slice(0, INSIDES.length).map(([name]) => name);
/** Such as "Pine, 12,000". */
export const sayLeader = ({ answer, format }: Settled, { name, at }: Leader) => at === undefined ? name : `${name}, ${readValue(answer.grid!, at, format)}`;

/** Such as "39%". A share just under all of it doesn't say 100%. */
const readShare = (share: number) => `${share < 1 ? Math.min(99, Math.round(share * 100)) : 100}%`;

/** The most that a sentence names, and the most numbers in a tooltip. */
const MOST_SAID = 4, MOST_SHOWN = 6;
export function sayLeaders(now: Settled) {
  const leaders = leadersOf(now), [first, ...rest] = winsIn(leaders), tied = leaders.filter(l => l.why === "tied").length;
  const others = rest.slice(0, MOST_SAID).map(([name, many]) => `${name}, in ${many}`), more = rest.length - others.length;
  // With a filter on, the places where another one is larger aren't here to compare with.
  return [first && (now.splits[1]!.kept.size ? `Largest in ${first[1]} place${first[1] === 1 ? "" : "s"}: ${first[0]}.` : `Largest in the most places: ${first[0]}, in ${first[1]} of ${leaders.length}.`), others.length > 0 && `Then ${others.join("; ")}${more ? `; and ${more} more` : ""}.`, tied > 0 && `Tied in ${tied}.`].filter(Boolean).join(" ");
}

/** The categories to give numbers for: the chosen ones, or all of them. */
const columnsIn = ({ answer: { grid }, splits }: Settled) => grid!.columns.flatMap(({ name }, a) => !splits[1]!.kept.size || splits[1]!.kept.has(name) ? [a] : []);

/** The table has every category, and the tooltip has the largest few, because the largest one can have far less than half. */
export const LED: NonNullable<Chart["own"]> = {
  about: ({ splits, label }) => `Each place has the color and pattern of the ${lower(splits[1]!.label)} with the largest number there, by ${lower(label)}. It can lead with 30% or with 90% and look the same, so the tooltip and the table have the other numbers too.`,
  many: ({ answer: { items } }) => items.length,
  rows(now, isFile, most) {
    const { answer: { items, grid }, splits } = now, columns = columnsIn(now), leaders = leadersOf(now), hasShare = leaders.some(l => l.share !== undefined);
    return [[splits[0]!.label, "Largest", ...(hasShare ? ["Its share"] : []), ...columns.map(a => grid!.columns[a]!.name)], ...items.slice(0, most).map((item, k): Cell[] => {
      const { name, share } = leaders[k]!, row = rowOf(now, k);
      return [nameItem(item), name, ...(hasShare ? [share === undefined ? "" : isFile ? full(share) : readShare(share)] : []), ...columns.map((a): Cell => isFile && !row.isGone(a) ? full(row.value(a)) : row.read(a))];
    })];
  },
  read(now, { k }) {
    const { answer: { items, grid }, label } = now, { columns } = grid!, { name, why, share } = leaderOf(now, k!), row = rowOf(now, k!), size = (a: number) => Number.isNaN(row.value(a)) ? -Infinity : row.value(a);
    const all = columnsIn(now).sort((a, b) => size(b) - size(a) || a - b), shown = all.slice(0, MOST_SHOWN), left = all.length - shown.length, more: [string, string][] = [];
    if (share !== undefined) more.push([`${name}'s share`, readShare(share)]);
    if (left) more.push([`${left} more`, "In the table"]);
    return { title: nameItem(items[k!]!), about: why ? `${label}. Largest: ${name}` : label, lines: shown.map(a => ({ name: columns[a]!.name, value: row.read(a), k: a })), more };
  },
};
