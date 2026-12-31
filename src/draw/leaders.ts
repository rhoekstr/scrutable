// Which category has the largest number in each place, for a map colored by category.
import { STATUS } from "../data/answer.ts";
import { WHOLE } from "./distribution.ts";
import type { Cell } from "./export.ts";
import type { AnyView, Chart, Settled } from "./view.ts";
import { full, lower, nameItem, readValue } from "./words.ts";

/** Whether a map is colored by category. */
export const hasLeaders = ({ kind, across }: Pick<AnyView, "kind" | "across">) => kind === "map" && across !== undefined;

/** The largest category in a place, or why there isn't one. With `hidden`, one that's too small to show could be the largest. */
export type Leader = { name: string; at: number; /** How much of the place's total it is, unless that has no meaning, as with a rate or a number below zero. */ share: number | undefined } | { why: "tied" | "hidden" | "none" };
export const WHY = { tied: "Tied", hidden: "Hidden", none: "No data" };
type Given = Pick<Settled, "answer" | "isRate">;

export function leaderOf({ answer: { grid, values: totals, status: known }, isRate }: Given, k: number): Leader {
  const { columns, values, status, isSigned } = grid!, many = columns.length, start = k * many;
  let most = -Infinity, at = -1, isTied = false, sum = 0, isAdded = !isRate, isHidden = known[k] === STATUS.hidden;
  for (let i = start; i < start + many; i++) {
    const value = values[i]!;
    isHidden ||= status[i] === STATUS.hidden;
    if (Number.isNaN(value)) continue;
    sum += value; isAdded &&= value >= 0;
    if (value === most) isTied = true; else if (value > most) { most = value; at = i; isTied = false; }
  }
  // The place's total is on the map too, so anyone can work out what the hidden ones add up to. When that's less than the largest, none of them can be larger, and saying so gives nothing away.
  if (isHidden && (isRate || isSigned || !(totals[k]! - sum < most))) return { why: "hidden" };
  return at < 0 ? { why: "none" } : isTied ? { why: "tied" } : { name: columns[at - start]!.name, at, share: isAdded && totals[k]! > 0 ? most / totals[k]! : undefined };
}
/** Every category that's the largest somewhere, with how many places that is. The ones with the most places are first. */
export function winsIn(now: Given): [name: string, many: number][] {
  const wins = new Map<string, number>();
  now.answer.items.forEach((_, k) => { const leader = leaderOf(now, k); if ("name" in leader) wins.set(leader.name, (wins.get(leader.name) ?? 0) + 1); });
  return [...wins].sort(([a, m], [b, n]) => n - m || a.localeCompare(b, "en"));
}
/** Such as "Pine, 12,000". */
export function sayLeader(now: Settled, k: number) {
  const leader = leaderOf(now, k);
  return "name" in leader ? `${leader.name}, ${readValue(now.answer.grid!, leader.at, now.format)}` : WHY[leader.why];
}

/** Such as "39%". A share just under all of it doesn't say 100%. */
const readShare = (share: number) => `${share < 1 ? Math.min(99, Math.round(share * 100)) : 100}%`;

/** The most that a sentence names, and the most numbers in a tooltip. */
const MOST_SAID = 4, MOST_SHOWN = 6;
export function sayLeaders(now: Settled) {
  const [first, ...rest] = winsIn(now), { items } = now.answer, tied = items.filter((_, k) => { const leader = leaderOf(now, k); return "why" in leader && leader.why === "tied"; }).length;
  const others = rest.slice(0, MOST_SAID).map(([name, many]) => `${name}, in ${many}`), more = rest.length - others.length;
  return [first && `Largest in the most places: ${first[0]}, in ${first[1]} of ${items.length}.`, others.length > 0 && `Then ${others.join("; ")}${more ? `; and ${more} more` : ""}.`, tied > 0 && `Tied in ${tied}.`].filter(Boolean).join(" ");
}

/** The table and the tooltip have every category, because the largest can have far less than half. */
export const LED: NonNullable<Chart["own"]> = {
  about: ({ splits, label }) => `Each place has the color and pattern of the ${lower(splits[1]!.label)} with the largest number there, by ${lower(label)}. It can lead with 30% or with 90% and look the same, so the tooltip and the table have the other numbers too.`,
  many: ({ answer: { items } }) => items.length,
  rows(now, isFile, most) {
    const { answer: { items, grid }, splits, format } = now, { columns, values, status } = grid!;
    const leaders = items.map((_, k) => leaderOf(now, k)), hasShare = leaders.some(l => "name" in l && l.share !== undefined);
    return [[splits[0]!.label, "Largest", ...(hasShare ? ["Its share"] : []), ...columns.map(c => c.name)], ...items.slice(0, most).map((item, k): Cell[] => {
      const leader = leaders[k]!, start = k * columns.length;
      return [nameItem(item), "name" in leader ? leader.name : WHY[leader.why], ...(hasShare ? ["name" in leader && leader.share !== undefined ? isFile ? full(leader.share) : readShare(leader.share) : ""] : []), ...columns.map((_, a): Cell => isFile && status[start + a] !== STATUS.hidden ? full(values[start + a]!) : readValue(grid!, start + a, format))];
    })];
  },
  read(now, { d, k }) {
    const { answer: { items, grid }, label, format } = now, { columns, values } = grid!, start = k! * columns.length, leader = leaderOf(now, k!), size = (a: number) => Number.isNaN(values[start + a]!) ? -Infinity : values[start + a]!;
    const all = columns.map((_, a) => a).sort((a, b) => size(b) - size(a) || a - b), shown = d === WHOLE ? all : all.slice(0, MOST_SHOWN), left = all.length - shown.length;
    return { title: nameItem(items[k!]!), about: "why" in leader ? `${label}. Largest: ${WHY[leader.why]}` : label, lines: shown.map(a => ({ name: columns[a]!.name, value: readValue(grid!, start + a, format), k: a })), more: [..."name" in leader && leader.share !== undefined ? [[`${leader.name}'s share`, readShare(leader.share)] as [string, string]] : [], ...left ? [[`${left} more`, "In the table"] as [string, string]] : []] };
  },
};
