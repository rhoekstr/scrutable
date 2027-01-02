// A file where each row is something arriving in a step: finding one, the order its steps go in, and what changes on a dashboard when it becomes one.
import { put, uses } from "./inside.ts";
import { labelFor, type Row } from "./read.ts";
import { MOST_STEPS, namesIn, rowsFor, TAKEN, withOrder, type Setup } from "./saved.ts";

type Steps = NonNullable<Setup["steps"]>;
/** Whether a column's name says that it has steps. */
export const isCalled = (name: string) => /\b(step|stage|phase|status|milestone|activity)\b/i.test(name.replace(/_/g, " "));

/** Every step, in the order that things usually get to them, and the ones that nothing has left. */
export function stepsIn(log: Row[], { steps, date: time }: Setup) {
  const { item, phase } = steps!;
  const own = new Map<unknown, [at: string, step: string][]>(), ranks = new Map<string, { sum: number; many: number; first: string }>(), left = new Set<string>(), by = (a: string, b: string) => a < b ? -1 : Number(a > b);
  // Sorting each thing's few rows takes a quarter of the time that sorting them all does.
  for (const row of log) { const now: [string, string] = [String(row[time!]), String(row[phase])], list = own.get(row[item]); if (list) list.push(now); else own.set(row[item], [now]); }
  let visits = 0;
  for (const list of own.values()) {
    const seen = new Set<string>(); let last: string | undefined, many = 0;
    for (const [at, step] of list.sort(([a], [b]) => by(a, b))) {
      if (step === last) continue;
      if (last !== undefined) left.add(last);
      if (!seen.has(step)) { const rank = ranks.get(step) ?? { sum: 0, many: 0, first: at }; ranks.set(step, { sum: rank.sum + many, many: rank.many + 1, first: at < rank.first ? at : rank.first }); }
      seen.add(step); last = step; many++;
    }
    visits += seen.size;
  }
  const order = [...ranks].sort(([, a], [, b]) => a.sum / a.many - b.sum / b.many || by(a.first, b.first)).map(([name]) => name);
  // One thing that just got somewhere doesn't make that the end.
  return { order, done: left.size ? order.filter((name, i) => !left.has(name) && (ranks.get(name)!.many > 1 || i === order.length - 1)) : [], visits, things: own.size };
}
/** The steps that things wait in, from all of them. */
export const waitingIn = (order: string[], { done = [] }: Steps) => order.filter(name => !done.includes(name));
/** These two columns as a log of steps, with the steps that seem to end it. */
export function stepsFrom(setup: Setup, raw: Row[], item: string, phase: string, unit?: Steps["unit"]): Steps {
  const log = { ...setup, steps: { item, phase } }, { done } = stepsIn(rowsFor(log, raw), log);
  return { item, phase, ...(done.length && { done }), ...(unit && { unit }) };
}
/** The columns that are most likely to be what moves, which has the most names, and its step: one that's called that, or has the fewest. */
export function likely({ columns }: Setup, rows: Row[]) {
  const many = new Map(Object.keys(columns).filter(name => columns[name]!.type === "category").map(name => [name, new Set(rows.map(row => row[name])).size])), all = [...many.keys()].sort((a, b) => many.get(a)! - many.get(b)!);
  const few = all.filter(name => many.get(name)! <= MOST_STEPS), itemFor = (phase: string | undefined) => all.findLast(name => name !== phase);
  /** In how many different ones things have been. A status that never changes isn't a step. */
  const visits = (phase: string) => { const item = itemFor(phase); return item === undefined ? 0 : new Set(rows.map(row => JSON.stringify([row[item], row[phase]]))).size; };
  const named = few.filter(isCalled), called = named.length > 1 ? named.reduce((best, name) => visits(name) > visits(best) ? name : best) : named[0], phase = called ?? few.find(name => many.get(name)! > 1) ?? all[0];
  return { item: itemFor(phase), phase, isCalled: !!called };
}
/** The steps in a file that can only be a log of them: it has a column called that, and things that go through several. */
export function findSteps(setup: Setup, raw: Row[]): Steps | undefined {
  const { columns, date, count } = setup;
  // With numbers of its own, it can be about those.
  if (!date || Object.entries(columns).some(([name, { type }]) => type === "number" && name !== count) || !Object.keys(columns).some(name => columns[name]!.type === "category" && isCalled(name))) return;
  const { item, phase, isCalled: isSure } = likely(setup, rowsFor(setup, raw)); if (!isSure || !item || !phase) return;
  // A list with everyone's status each month has the same few again and again.
  const log = { ...setup, steps: { item, phase } }, rows = rowsFor(log, raw), { done, visits, things } = stepsIn(rows, log);
  return visits >= 1.5 * things && visits >= 0.6 * rows.length ? { item, phase, ...(done.length && { done }) } : undefined;
}
/** The same dashboard with its rows as a log of steps, or not anymore. What used a column that's gone goes too, and `gone` says how many charts that was. `order` is every step in order, when that's known. */
export function withSteps(setup: Setup, raw: Row[], steps: Steps | undefined, order?: string[]): { setup: Setup; gone: number } {
  const { steps: was, rates = {}, ...rest } = setup, next: Setup = { ...rest, ...(steps && { steps }) }, now = new Set(namesIn(next));
  // The same name can be something else in the file, such as a column called "item" that isn't what moves.
  const log = steps ?? was, isOther = (name: string) => !was !== !steps && TAKEN.includes(name) && log?.item !== name && log?.phase !== name;
  const gone = new Set(namesIn({ ...setup, rates: {} }).filter(name => !now.has(name) || isOther(name))), kept = Object.entries(rates).filter(([, { divide }]) => !divide.some(name => gone.has(name)));
  const lost = [...gone, ...Object.keys(rates).filter(name => !kept.some(([key]) => key === name))], names = steps && waitingIn(order ?? stepsIn(rowsFor(next, raw), next).order, steps);
  // A tag for a column that's gone becomes what the column was called.
  const title = setup.title.replace(/\{(\w+)\}/g, (tag, name: string) => lost.includes(name) ? setup.columns[was && name === "phase" ? was.phase : was && name === "item" ? was.item : name]?.label ?? labelFor(name) : tag);
  const views = setup.views.filter(view => !lost.some(name => uses(view, name)));
  return {
    gone: setup.views.length - views.length,
    setup: {
      ...put(put(next, "rates", kept.length ? Object.fromEntries(kept) : undefined), "filters", setup.filters?.filter(name => !lost.includes(name))), title,
      views: names ? views.map(view => withOrder(view, names)) : views,
    },
  };
}
/** The same dashboard for new data with the same columns, which can have other steps. When none of the steps that ended it are there, they're looked for again. */
export function withData(setup: Setup, raw: Row[]): Setup {
  const { steps } = setup; if (!steps) return setup;
  const names = new Set(rowsFor(setup, raw).map(row => row[steps.phase])), isSame = !steps.done || steps.done.some(name => names.has(name));
  return withSteps(setup, raw, isSame ? steps : stepsFrom(setup, raw, steps.item, steps.phase, steps.unit)).setup;
}
