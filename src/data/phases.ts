// Turns a list of actions, such as "application 12 arrived in review on March 3", into how long each item was in each phase.
import { fail, list, onlyThese } from "./error.ts";
import { ARRIVED, AVERAGE, HERE, LEFT, NEXT } from "./own.ts";
import { isDate, type ColumnSpec, type Input, type RateSpec } from "./table.ts";

/** One value for each action, in any order. */
export type Actions = {
  /** What moves through the process, such as an application's number. */
  item: ArrayLike<string>;
  /** The phase it arrived in. */
  phase: ArrayLike<string>;
  /** When it arrived, such as "2026-03-14" or "2026-03-14T09:30". A time without a zone is read as UTC. */
  time: ArrayLike<string>;
};
/** For actions that come as rows: the name in each row for what moves, the phase and the time. */
export type RowNames = { item: string; phase: string; time: string };
export type PhaseSpec = {
  /** The day the data describes. Anything that hasn't left a phase by then is still in it. */
  asOf: string;
  /** Phases that end the process, such as "Closed". Nothing waits in them, so they get no time of their own. */
  done?: string[];
  /** Without this, it's days. */
  unit?: "days" | "hours";
  /** What people read for each column. Without them, they're "Item" and "Phase". */
  labels?: { item?: string; phase?: string };
  /** More about each item, such as its office, to filter by. There's one for each action, and an item's first action decides. With rows, leave out `names`, and it's what each row has under that name. */
  also?: Record<string, { label: string; names?: ArrayLike<string> }>;
  /** What the dates are. "started" is the day each item started, and "moved" is each day something arrived in a phase or left one. A process map needs "moved" to play. Without this, it's "started". */
  dates?: "started" | "moved";
};
/** Goes into `table()`: `columns`, `rates` and `date` in what describes it, and `data` beside that. */
export type Phases = { date: "started" | "day"; columns: Record<string, ColumnSpec>; rates: Record<string, RateSpec>; data: Input };

/** The names of its own columns, which nothing in `also` can have. */
const OWN = { started: ["started"], moved: ["day", NEXT, ARRIVED] }, BOTH = ["item", "phase", "time", HERE, "finished", LEFT, AVERAGE], LONG = { days: 864e5, hours: 36e5 };

/** Every name of its own, with either kind of dates. */
export const takenBy = (dates: keyof typeof OWN) => [...OWN[dates], ...BOTH];

/** An item leaves a phase when it arrives in the next one. Times in the same phase are added up. With `moved`, each visit has a row of its own, and the average adds them up. While it's still in a phase, how long it takes there isn't known yet. */
export function phasesFrom(actions: Actions, spec: PhaseSpec): Phases;
/** The same, for a log with an object for each action: `phasesFrom(log, { item: "request", phase: "step", time: "at", asOf: "2026-03-31" })`. */
export function phasesFrom(rows: readonly object[], spec: PhaseSpec & RowNames): Phases;
export function phasesFrom(actions: Actions | readonly object[], asked: PhaseSpec & Partial<RowNames>): Phases {
  const { item, phase, time, spec } = Array.isArray(actions) ? readRows(actions, asked) : { ...actions as Actions, spec: asked };
  onlyThese(spec, ["asOf", "done", "unit", "labels", "also", "dates"], "What describes the phases");
  const { asOf, done = [], unit = "days", labels = {}, also = {}, dates = "started" } = spec;
  onlyThese(labels, ["item", "phase"], "The labels of the phases");
  if (!isDate(asOf)) fail(`Say what day the actions go up to. Add asOf: "2026-10-31".`);
  if (!Object.hasOwn(LONG, unit)) fail(`The phases have the unit "${unit}". Use days or hours.`);
  if (!["started", "moved"].includes(dates)) fail(`The phases have the dates "${dates}". Use started or moved.`);
  // One word on its own would be read a letter at a time, and end nothing.
  if (!Array.isArray(done)) fail(`The phases have done: ${JSON.stringify(done)}. Use a list, such as done: ["Closed"].`);
  for (const [name, column] of Object.entries(also)) onlyThese(column, ["label", "names"], `"${name}" in also`);
  const many = item?.length ?? 0, others = Object.entries(also), wrong = Object.keys(also).filter(name => takenBy(dates).includes(name));
  if (wrong.length) fail(`These names are taken, so call the columns something else: ${list(wrong)}.`);
  for (const [name, column] of [["phase", phase], ["time", time], ...others.map(([name, { names }]) => [name, names] as const)] as const) if ((column?.length ?? 0) !== many) fail(`The actions have ${many} items and ${column?.length ?? 0} of "${name}". They must match.`);
  if (!many) fail("There are no actions.");

  // The whole last day counts.
  const last = lastOf(asOf), ends = new Set(done), days = new Set<string>(), when = Float64Array.from(time, (text, i) => readTime(text, i, days)), late = when.findIndex(at => at >= last);
  if (late >= 0) fail(`"${item[late]}" arrived in "${phase[late]}" at ${time[late]}, which is after ${asOf}, the day the data describes. Check asOf.`);
  const places = new Map<string, number[]>();
  for (let i = 0; i < many; i++) {
    for (const [what, value] of [["item", item[i]], ["phase", phase[i]]] as const) if (typeof value !== "string" || !value.trim()) fail(typeof value === "number" ? `Action ${i + 1} has the number ${value} for its ${what}. Send text, such as "${value}".` : `Action ${i + 1} has no ${what}.`);
    const own = places.get(item[i]!);
    if (own) own.push(i); else places.set(item[i]!, [i]);
  }
  for (const own of places.values()) own.sort((a, b) => when[a]! - when[b]! || a - b); // At the same moment, the list's own order decides.
  const { item: what = "Item", phase: where = "Phase" } = labels, number = (label: string, format = ",.0f"): ColumnSpec => ({ type: "number", label, format, across: "sum", overTime: "sum" }), Unit = unit[0]!.toUpperCase() + unit.slice(1);
  const more = { columns: Object.fromEntries(others.map(([name, { label }]): [string, ColumnSpec] => [name, { type: "category", label }])), data: (first: number[]) => Object.fromEntries(others.map(([name, { names }]) => [name, first.map(i => names![i]!)])) };
  const rates = { [AVERAGE]: { label: `Average ${unit}`, format: ",.1f", divide: ["finished", LEFT] as [string, string], ...(dates === "moved" && { once: ["item", "phase"] }) } }, none = () => fail(`Every action is in ${list(done)}, so there are no phases to show.`);
  if (dates === "moved") {
    // A row for each arrival, and one for each time something left. Those have where it went next, and how long it was there.
    const day: string[] = [], from: string[] = [], next: string[] = [], spent: number[] = [], change: number[] = [], first: number[] = [], days = new Map<number, string>();
    const dayOf = (at: number) => { const n = Math.floor(at / LONG.days); let text = days.get(n); if (!text) days.set(n, text = new Date(at).toISOString().slice(0, 10)); return text; };
    const add = (i: number, own: number[], at: number, to: string, long: number, by: number) => { day.push(dayOf(at)); from.push(phase[i]!); next.push(to); spent.push(long); change.push(by); first.push(own[0]!); };
    for (const own of places.values()) {
      const stays = own.filter((i, n) => n === 0 || phase[i] !== phase[own[n - 1]!]); // Arriving where it is already isn't a move.
      stays.forEach((i, n) => {
        if (ends.has(phase[i]!)) return;
        const to = stays[n + 1];
        add(i, own, when[i]!, phase[i]!, to === undefined ? NaN : 0, 1);
        if (to !== undefined) add(i, own, when[to]!, phase[to]!, (when[to]! - when[i]!) / LONG[unit], -1);
      });
    }
    if (!day.length) none();
    const has = (by: number) => change.map(n => Number(n === by));
    return {
      date: "day", rates,
      columns: {
        day: { type: "date", label: "Day" }, item: { type: "category", label: what }, phase: { type: "category", label: where }, [NEXT]: { type: "category", label: `Next ${where.toLowerCase()}` },
        time: number(Unit, ",.1f"), [HERE]: { ...number("There now"), overTime: "running" } as ColumnSpec, [ARRIVED]: number("Arrived"), finished: number(`${Unit} in finished phases`, ",.1f"), [LEFT]: number("Left"), ...more.columns,
      },
      data: { day, item: first.map(i => item[i]!), phase: from, [NEXT]: next, time: spent, [HERE]: change, [ARRIVED]: has(1), finished: spent.map(n => n || 0), [LEFT]: has(-1), ...more.data(first) },
    };
  }
  // How long is NaN for a phase that an item is still in, whatever it took before. `first` is each item's first action.
  const started: string[] = [], phases: string[] = [], spent: number[] = [], first: number[] = [];
  for (const own of places.values()) {
    const stays = new Map<string, number>(), start = new Date(when[own[0]!]!).toISOString().slice(0, 10);
    own.forEach((i, n) => { if (!ends.has(phase[i]!)) stays.set(phase[i]!, (stays.get(phase[i]!) ?? 0) + ((when[own[n + 1]!] ?? NaN) - when[i]!)); });
    for (const [name, long] of stays) { started.push(start); phases.push(name); spent.push(long / LONG[unit]); first.push(own[0]!); }
  }
  if (!phases.length) none();
  return {
    date: "started", rates,
    columns: {
      started: { type: "date", label: "Started" }, item: { type: "category", label: what }, phase: { type: "category", label: where },
      time: number(Unit, ",.1f"), [HERE]: number("Here now"), finished: number(`${Unit} in finished phases`, ",.1f"), left: number("Finished phases"),
      ...more.columns,
    },
    data: {
      started, item: first.map(i => item[i]!), phase: phases, time: spent, [HERE]: spent.map(n => Number(Number.isNaN(n))), finished: spent.map(n => n || 0), left: spent.map(n => Number(!Number.isNaN(n))),
      ...more.data(first),
    },
  };
}

/** Turns a log with an object for each action into lists. */
function readRows(rows: readonly object[], { item, phase, time, ...spec }: PhaseSpec & Partial<RowNames>) {
  const read = (name: unknown, what: string) => {
    if (typeof name !== "string" || rows.length && !rows.some(row => name in row)) fail(`Say which name in each row has the ${what}, such as ${what}: "${what}". It's "${name}", and the first row has: ${list(Object.keys(rows[0] ?? {}))}.`);
    return rows.map(row => (row as Record<string, string>)[name as string]!);
  };
  const also = spec.also && Object.fromEntries(Object.entries(spec.also).map(([name, column]) => [name, { names: read(name, name), ...column }]));
  return { item: read(item, "item"), phase: read(phase, "phase"), time: read(time, "time"), spec: { ...spec, ...(also && { also }) } };
}

const WHEN = /^(\d{4}-\d\d-\d\d)(T\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?)?$/;
/** `days` keeps the ones that are real, so each is checked once and not for every action. */
function readTime(text: unknown, i: number, days: Set<string>): number {
  const found = typeof text === "string" ? WHEN.exec(text) : null, day = found?.[1];
  if (day && !days.has(day) && isDate(day)) days.add(day);
  const at = found && days.has(day!) ? Date.parse(found[2] && !found[5] ? `${text}Z` : text as string) : NaN;
  return Number.isNaN(at) ? fail(`Action ${i + 1} has the time ${JSON.stringify(text)}. Write it like "2026-03-14" or "2026-03-14T09:30".`) : at;
}
/** The first moment after a day, or a month. */
const lastOf = (asOf: string) => asOf.length === 7 ? Date.UTC(Number(asOf.slice(0, 4)), Number(asOf.slice(5))) : Date.parse(asOf) + 864e5;
