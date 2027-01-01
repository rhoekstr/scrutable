// Samples about things that go through phases. Each one starts as a list of when each item arrived in each phase.
import type { Input, TableSpec } from "scrutable";
import { phasesFrom } from "../../src/data/phases.ts";
import { random } from "../../tests/made-up.ts";
import { category, sums, type Sample } from "./shared.ts";

type Phase = {
  name: string;
  /** How long it usually takes, and how long it's planned to. */
  usual: number; plan: number;
  /** The share that goes back from here, and to which phase. */
  back?: [share: number, to: string];
  /** The share that ends here, with nothing after it. */
  ends?: number;
};
type Flow = {
  seed: number; many: number; unit: "days" | "hours"; item: string; from: string; asOf: string; phases: Phase[];
  /** What each item is, with how much longer than usual each one takes and how much more often it goes back. */
  kinds: { label: string; names: [name: string, slower: number, again: number][] }; groups: { label: string; names: string[] };
};
const LONG = { days: 864e5, hours: 36e5 }, capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** Makes up the actions, has Scrutable turn them into phases, and adds what the plan was. */
function flow({ seed, many, unit, item: label, from, asOf, phases, kinds, groups }: Flow): { spec: TableSpec; data: () => Input } {
  const next = random(seed), item: string[] = [], phase: string[] = [], time: string[] = [], kind: string[] = [], group: string[] = [], first = Date.parse(from), end = Date.parse(asOf) + 864e5;
  const skipped = new Set(phases.flatMap(p => p.back?.[1] ?? []).filter(to => phases.findIndex(p => p.name === to) > phases.findIndex(p => p.back?.[1] === to)));
  for (let i = 0; i < many; i++) {
    const [name, slower, again] = kinds.names[Math.floor(next() ** 1.3 * kinds.names.length)]!, team = groups.names[Math.floor(next() * groups.names.length)]!;
    let at = first + (end - first) * (i + next()) / many;
    const go = (to: string) => { if (at >= end) return false; item.push(`${label[0]}-${1001 + i}`); phase.push(to); time.push(new Date(at).toISOString().slice(0, 16)); kind.push(name); group.push(team); return true; };
    const stay = (p: Phase) => go(p.name) && (at += Math.max(0.05, p.usual * slower * (0.35 + next() + next() ** 6 * 4)) * LONG[unit]);
    let over = false;
    for (const p of phases) {
      if (skipped.has(p.name)) continue; // Only what's sent there goes.
      stay(p);
      for (let n = 0; p.back && n < 3 && next() < p.back[0] * again; n++) { stay(phases.find(q => q.name === p.back![1])!); stay(p); }
      if (over = next() < (p.ends ?? 0)) break;
    }
    go(over ? "Withdrawn" : "Done");
  }
  const { data, columns, rates, date } = phasesFrom({ item, phase, time }, { asOf, unit, dates: "moved", done: ["Done", "Withdrawn"], labels: { item: label }, also: { kind: { label: kinds.label, names: kind }, group: { label: groups.label, names: group } } });
  // Whether each visit that's finished took as long as planned. Each one has a plan of its own, so the averages of both add up an item's visits. Every arrival has a row, and a phase that's finished has another right after it.
  const { phase: where, time: spent, left, arrived } = data as Record<"phase", string[]> & Record<"time" | "left" | "arrived", number[]>, planned = where.map(name => phases.find(p => p.name === name)!.plan);
  const isOver = (i: number) => left[i] === 1, hasLeft = (i: number) => isOver(i) || !!arrived[i] && !!left[i + 1], onTime = where.map((_, i) => Number(isOver(i) && spent[i]! <= planned[i]!));
  const work = spent.map((n, i) => !isOver(i) ? null : Math.round(10 * (0.4 + n / planned[i]! * (1 + phases.findIndex(p => p.name === where[i])) * (0.5 + next()))) / 10);
  return {
    spec: {
      source: `Made-up ${label.toLowerCase()} data`, asOf, date,
      columns: { ...columns, how: category("How it went"), plan: { ...sums, label: `${capital(unit)} planned, added up`, format: ",.1f" }, onTime: { ...sums, label: "Phases on time", format: ",.0f" }, went: { ...sums, label: "Phases reached", format: ",.0f" }, work: { type: "number", across: "none", overTime: "all", label: "Staff hours", format: ",.1f" } },
      rates: { ...rates, planned: { label: `${capital(unit)} planned`, format: ",.1f", divide: ["plan", "left"], once: rates.average!.once! }, punctual: { label: "On time", format: ".0%", divide: ["onTime", "left"] } },
    },
    data: () => ({
      ...data, plan: planned.map((n, i) => isOver(i) ? n : 0), onTime, went: arrived, how: where.map((_, i) => !hasLeft(i) ? "There now" : onTime[isOver(i) ? i : i + 1] ? "On time" : "Late"), work,
    }),
  };
}

/** A whole sample. The same questions suit any process, so each one has these charts, in its own words. */
function sample({ name, title, items, idea, each, ...made }: Flow & Pick<Sample, "each"> & { name: string; title: string; items: string; idea: string }): Sample {
  const { unit, phases } = made, Unit = capital(unit), many = items.toLowerCase(), [one, kind, group] = [made.item, made.kinds.label, made.groups.label].map(word => word.toLowerCase());
  let all: ReturnType<typeof flow> | undefined;
  const get = () => all ??= flow(made); // Made when someone opens it, so the first charts don't wait for it.
  return {
    name, title, filters: ["phase", "kind", "group"], hasPriorYear: false, dates: "day", each, get spec() { return get().spec; }, data: () => get().data(),
    views: [
      { kind: "process", title: `Where ${many} are, and how long each phase takes`, by: "phase", order: phases.map(p => p.name), width: "full" },
      { kind: "distribution", title: `${Unit} for each ${one}`, value: "time", per: "item", count: "left", width: "half" },
      { kind: "bars", title: `${items} there now, by ${kind}`, value: "here", by: "kind", width: "half" },
      { kind: "gauge", title: "Phases finished on time", value: "punctual", target: { min: 0.8 }, width: "third" },
      { kind: "level", title: `Average ${unit} in a phase, against the plan`, value: "average", compare: "planned", width: "third" },
      { kind: "number", title: `${items} there now`, value: "here", width: "third" },
      { kind: "heat", title: `Average ${unit} in each phase, by ${kind}`, value: "average", by: "phase", across: "kind", width: "full" },
      { kind: "process", title: "Which phases are filling up", by: "phase", order: phases.map(p => p.name), valueAs: "change", wide: "here", wideAs: "most", width: "full" },
      { kind: "density", title: `${Unit} and staff hours, phase by phase`, value: "work", along: "time", by: "kind", width: "half" },
      { kind: "bars", title: `Average ${unit} in each phase, against the plan`, value: "average", by: "phase", compare: "planned", width: "half" },
      { kind: "sankey", title: `From ${kind} to phase, and how it went`, value: "went", stages: ["kind", "phase", "how"], width: "full" },
      { kind: "trend", title: "On time, by when each phase ended", value: "punctual", target: { min: 0.8 }, width: "half" },
      { kind: "change", title: `Average ${unit}, against the plan`, value: "average", by: "kind", compare: "planned", width: "half" },
      { kind: "table", title: `Every ${group} at a glance`, by: "group", width: "full", columns: [{ kind: "number", value: "here", title: "There now" }, { kind: "gauge", value: "punctual", target: { min: 0.8 } }, { kind: "distribution", title: `${Unit} in a phase`, value: "time", count: "left" }, { kind: "trend", title: "Over time", value: "punctual" }] },
    ],
    steps: [`Find the tallest box. That's where the most ${many} wait now.`, `Choose it. The curve then shows how long each ${one} spent there, and every other chart is about that phase.`, `Press Play, at the lower right of the first chart, and watch the ${many} move from phase to phase.`],
    ideas: ["Scrutable works out when each one left a phase, and adds up the times it came back.", idea],
  };
}

const PERMITS: Phase[] = [{ name: "Intake", usual: 1.5, plan: 2 }, { name: "Completeness check", usual: 4, plan: 5 }, { name: "Plan review", usual: 16, plan: 20, back: [0.3, "Revisions"] }, { name: "Revisions", usual: 11, plan: 14 }, { name: "Inspection", usual: 7, plan: 7 }, { name: "Final sign-off", usual: 2.5, plan: 3 }];
const HELP: Phase[] = [{ name: "New", usual: 2, plan: 4 }, { name: "Sorted", usual: 5, plan: 8 }, { name: "Being fixed", usual: 20, plan: 24, back: [0.4, "Waiting for an answer"] }, { name: "Waiting for an answer", usual: 26, plan: 24 }, { name: "Checked", usual: 6, plan: 8 }];
const HIRING: Phase[] = [{ name: "Applied", usual: 9, plan: 10, ends: 0.55 }, { name: "Phone call", usual: 6, plan: 7, ends: 0.4 }, { name: "Interview", usual: 12, plan: 14, ends: 0.5, back: [0.2, "Second interview"] }, { name: "Second interview", usual: 8, plan: 10 }, { name: "Offer", usual: 5, plan: 5, ends: 0.15 }, { name: "Background check", usual: 18, plan: 15 }];

export const PROCESSES: Sample[] = [
  sample({
    name: "Permits", each: "month", title: "How permits move through the office", items: "Applications", seed: 41, many: 900, unit: "days", item: "Application", from: "2026-01-05", asOf: "2026-12-31", phases: PERMITS, kinds: { label: "Permit", names: [["Home addition", 1, 1.1], ["Electrical", 0.7, 0.6], ["Business sign", 0.6, 0.4], ["New building", 1.6, 2]] }, groups: { label: "Office", names: ["Downtown", "North", "West"] },
    idea: "Choose New building in Applications there now, by permit, and see how far each phase runs past its plan.",
  }),
  sample({
    name: "Help desk", each: "week", title: "How questions get answered", items: "Tickets", seed: 52, many: 1600, unit: "hours", item: "Ticket", from: "2026-10-01", asOf: "2026-12-31", phases: HELP, kinds: { label: "Topic", names: [["Password", 0.3, 0.2], ["Email", 0.8, 0.8], ["Laptop", 1.3, 1.1], ["Building access", 1.1, 1.6]] }, groups: { label: "Team", names: ["Days", "Evenings", "Weekends"] },
    idea: "Choose Password in Tickets there now, by topic, and see how rarely those wait for an answer.",
  }),
  sample({
    name: "Hiring", each: "month", title: "From an application to a first day", items: "People", seed: 63, many: 1200, unit: "days", item: "Person", from: "2026-01-05", asOf: "2026-12-31", phases: HIRING, kinds: { label: "Job", names: [["Bus driver", 1, 0.5], ["Nurse", 0.8, 1], ["Lifeguard", 0.5, 0.2], ["Engineer", 1.4, 2]] }, groups: { label: "Department", names: ["Transit", "Health", "Parks", "Roads"] },
    idea: "Point at Background check in the process map. It takes longer than planned, and few people reach it.",
  }),
];
