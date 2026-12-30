// Flows from one column to the next, against a slow and simple version of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, isOthers, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { random } from "./made-up.ts";

type Row = { month: string; from: string; step: string; tags: string[]; people: number | null; hires: number | null };
const next = random(8), pick = (n: number, tilt = 1) => Math.floor(next() ** tilt * n);
const rows: Row[] = Array.from({ length: 3000 }, () => ({ month: `2026-${String(1 + pick(12)).padStart(2, "0")}`, from: `F${pick(9, 1.7)}`, step: `S${pick(3)}`, tags: [["A"], ["B"], ["A", "B"], []][pick(4)]!, people: 1 + pick(9), hires: pick(4) }));
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: {
  month: { type: "date", label: "Month" }, from: { type: "category", label: "From" }, step: { type: "category", label: "Step" }, tags: { type: "groups", label: "Tags" },
  people: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "last" }, hires: { type: "number", label: "Hires", format: ",.0f", across: "sum", overTime: "sum" } } };
const make = (list: Row[], hide?: TableSpec["hide"]) => table({ ...spec, ...(hide && { hide }) }, Object.fromEntries(Object.keys(spec.columns).map(name => [name, list.map(r => r[name as keyof Row])])));
const nameOf = (tags: string[]) => tags.length > 1 ? tags.join(" + ") : tags.length ? `${tags[0]} only` : "None of these";
const read = (r: Row, column: string) => column === "tags" ? nameOf(r.tags) : r[column as "from"];
const about = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Every number in an answer, against rows added up one at a time. */
function check(answer: Answer, value: "people" | "hires", list: Row[], keep: (r: Row) => boolean, isOn: boolean) {
  const { stages, links } = answer.flow!, sum = (some: Row[]) => some.reduce((n, r) => n + r[value]!, 0), shown = stages.map(s => new Set(s.items.flatMap(i => isOthers(i) ? [] : [i.name])));
  const isIn = (r: Row, stage: number, k: number) => { const item = stages[stage]!.items[k]!, name = read(r, stages[stage]!.column); return isOthers(item) ? !shown[stage]!.has(name) : item.name === name; };
  assert.ok(about(answer.values[0]!, sum(list)));
  stages.forEach(({ items, values }, stage) => {
    items.forEach((_, k) => assert.ok(about(values[k]!, sum(list.filter(r => isIn(r, stage, k))))));
    assert.ok(about(values.reduce((a, b) => a + b, 0), sum(list)), "each column has the whole total");
  });
  let seen = 0;
  for (let stage = 0; stage < stages.length - 1; stage++) for (let from = 0; from < stages[stage]!.items.length; from++) for (let to = 0; to < stages[stage + 1]!.items.length; to++) {
    const mine = list.filter(r => isIn(r, stage, from) && isIn(r, stage + 1, to)), link = links.find(l => l.stage === stage && l.from === from && l.to === to);
    assert.equal(!!link, mine.length > 0);
    if (!link) continue;
    seen++;
    assert.ok(about(link.value, sum(mine)));
    assert.equal(link.part === undefined, !isOn);
    if (isOn) assert.ok(about(link.part!.value, sum(mine.filter(keep))));
  }
  assert.equal(seen, links.length);
}

test("flows count the same rows as a slow version, whatever the filters are", () => {
  const questions: Question[] = [{ value: "people", stages: ["from", "step"], most: 6 }, { value: "hires", stages: ["from", "tags", "step"], most: 6 }, { value: "hires", stages: ["step", "tags"] }], values = ["people", "hires", "hires"] as const;
  const answers = new Answers(make(rows), questions, ["from"]), all = answers.all();
  const months = [...new Set(rows.map(r => r.month))].sort();
  const verify = (found: Answer[], chosen: Record<string, string[]>, from = 0, to = 11) => found.forEach((answer, i) => {
    const own = questions[i]!.stages!, passes = (r: Row, columns: string[]) => columns.every(c => !chosen[c]?.length || (c === "tags" ? chosen[c]!.some(t => t === nameOf(r.tags) || r.tags.includes(t)) : chosen[c]!.includes(read(r, c))));
    const list = rows.filter(r => (i === 0 ? r.month === months[to] : r.month >= months[from]! && r.month <= months[to]!) && passes(r, ["from", "step", "tags"].filter(c => !own.includes(c))));
    check(answer, values[i]!, list, r => passes(r, own), own.some(c => chosen[c]?.length));
  });
  verify(all, {});
  const now = [...all], chosen: Record<string, string[]> = {};
  let from = 0, to = 11;
  for (let i = 0; i < 40; i++) {
    const column = ["from", "step", "tags", "dates"][pick(4)]!;
    if (column === "dates") { from = pick(12); to = from + pick(12 - from); }
    else chosen[column] = pick(3) ? column === "tags" ? [["A"], ["B only"], ["None of these", "A + B"]][pick(3)]! : column === "from" ? [`F${pick(8)}`, `F${pick(3)}`] : [`S${pick(3)}`] : [];
    answers.filter(column === "dates" ? { kind: "dates", from: months[from]!, to: months[to]! } : { kind: "keep", column, names: [...new Set(chosen[column])] }).forEach((answer, k) => { if (answer) now[k] = answer; });
    verify(now, chosen, from, to);
  }
});

test("when every pair has rows, a flow with small counts hidden can't be worked out from its names' totals", () => {
  for (const [below, share] of [[5, 0.05], [10, 0.1], [40, 0.2]] as const) {
    const list = rows.filter(() => next() < share), stages = ["from", "tags", "step"], answers = new Answers(make(list, { below }), [{ value: "hires", stages, most: 6 }], []);
    const look = ({ flow }: Answer) => {
      const { stages, links } = flow!, shown = stages.map(s => new Set(s.items.flatMap(i => isOthers(i) ? [] : [i.name])));
      const isIn = (r: Row, stage: number, k: number) => { const item = stages[stage]!.items[k]!, name = read(r, stages[stage]!.column); return isOthers(item) ? !shown[stage]!.has(name) : item.name === name; };
      const behind = (l: typeof links[number]) => list.filter(r => isIn(r, l.stage, l.from) && isIn(r, l.stage + 1, l.to)).length;
      for (const link of links) { assert.equal(link.part, undefined); if (behind(link) < below) assert.deepEqual([link.value, link.status], [NaN, STATUS.hidden]); }
      stages.forEach((s, stage) => s.items.forEach((_, k) => {
        for (const mine of [links.filter(l => l.stage === stage && l.from === k), links.filter(l => l.stage === stage - 1 && l.to === k)]) {
          const gone = mine.filter(l => l.status === STATUS.hidden);
          if (s.status[k] === STATUS.hidden) assert.equal(gone.length, mine.length, "a hidden name has only hidden flows");
          else if (gone.length && gone.length < mine.length) assert.ok(gone.length > 1 && gone.reduce((n, l) => n + behind(l), 0) >= below, "the hidden ones cover for each other");
        }
      }));
    };
    look(answers.all()[0]!);
    look(answers.filter({ kind: "keep", column: "step", names: ["S1"] })[0]!);
  }
});

test("missing numbers in a flow are never zero", () => {
  const row = (from: string, step: string, hires: number | null): Row => ({ month: "2026-12", from, step, tags: [], people: 1, hires });
  const [{ values, status, flow }] = new Answers(make([row("F1", "S1", 3), row("F1", "S1", null), row("F2", "S1", null), row("F2", "S2", 0)]), [{ value: "hires", stages: ["from", "step"] }]).all() as [Answer];
  assert.deepEqual([values[0], status[0]], [3, STATUS.partial]);
  assert.deepEqual(flow!.links.map(l => [l.from, l.to, l.value, l.status]), [[0, 0, 3, STATUS.partial], [1, 0, NaN, STATUS.missing], [1, 1, 0, STATUS.known]]);
});

test("when filters keep only missing numbers of a flow, it says so, and not 0", () => {
  const row = (from: string, step: string, hires: number | null): Row => ({ month: "2026-12", from, step, tags: [], people: 1, hires });
  const answers = new Answers(make([row("F1", "S1", 5), row("F1", "S1", null), row("F2", "S1", null), row("F2", "S2", 7), row("F1", "S2", null)]), [{ value: "hires", stages: ["from", "step"] }]);
  const [{ flow }] = answers.filter({ kind: "keep", column: "from", names: ["F2"] }) as [Answer], part = (from: string, to: string) => flow!.links.find(l => [[l.stage, l.from, from], [l.stage + 1, l.to, to]].every(([s, k, name]) => (flow!.stages[s as number]!.items[k as number] as { name: string }).name === name))!.part!;
  assert.deepEqual([part("F2", "S1"), part("F2", "S2"), part("F1", "S1")], [{ value: NaN, status: STATUS.missing }, { value: 7, status: STATUS.known }, { value: 0, status: STATUS.known }]);
});

test("with small counts hidden, one choice doesn't give away the name that was chosen", () => {
  const list = Object.entries({ "A X": 1, "A Y": 1, "B X": 5, "B Y": 5, "C X": 10, "C Y": 10, "D X": 15, "D Y": 15 }).flatMap(([names, many]) => Array.from({ length: many }, (): Row => ({ month: "2026-12", from: names[0]!, step: names[2]!, tags: [], people: 1, hires: 1 })));
  const answers = new Answers(make(list, { below: 5 }), [{ value: "hires", stages: ["from", "step"], most: 6 }]), [{ values, flow }] = answers.filter({ kind: "keep", column: "from", names: ["A"] }) as [Answer], { values: names } = flow!.stages[0]!;
  assert.equal(values[0], 62);
  assert.ok(names.filter(Number.isNaN).length > 1, "someone else is hidden too, or the rest would leave only A");
});

test("hidden flows aren't given away by several names together", () => {
  const list = Object.entries({ "A W": 3, "A X": 3, "A Z": 20, "B W": 3, "B X": 3, "B Y": 2, "B Z": 20, "C W": 20, "C Y": 3, "C Z": 3, "D X": 20, "D Y": 3, "D Z": 3 }).flatMap(([names, many]) => Array.from({ length: many }, (): Row => ({ month: "2026-12", from: names[0]!, step: names[2]!, tags: [], people: 1, hires: 1 })));
  const { stages, links } = new Answers(make(list, { below: 5 }), [{ value: "hires", stages: ["from", "step"], most: 6 }]).all()[0]!.flow!;
  const at = (stage: number, name: string) => stages[stage]!.items.findIndex(i => (i as { name: string }).name === name), isHidden = (from: string, to: string) => links.find(l => l.from === at(0, from) && l.to === at(1, to))!.status === STATUS.hidden;
  // What A and B send, minus what W and X get, is B to Y, unless another one that only one side has is hidden too.
  assert.ok(isHidden("B", "Y") && [["A", "Z"], ["B", "Z"], ["C", "W"], ["D", "X"]].some(([from, to]) => isHidden(from!, to!)));
});

test("when every pair has rows, the totals and flows that show never leave one small count, whatever the counts are", () => {
  let hidden = 0, all = 0;
  for (let t = 0; t < 300; t++) {
    const many = Array.from({ length: 16 }, () => next() < 0.3 ? 1 + pick(4) : 5 + pick(30));
    const list = many.flatMap((n, i) => Array.from({ length: n }, (): Row => ({ month: "2026-12", from: `F${Math.floor(i / 4)}`, step: `S${i % 4}`, tags: [], people: 1, hires: 1 })));
    const answers = new Answers(make(list, { below: 5 }), [{ value: "hires", stages: ["from", "step"], most: 6 }, { value: "hires", by: "from", most: 12 }]);
    for (const { flow } of [answers.all()[0]!, ...t % 2 ? [answers.filter({ kind: "keep", column: "from", names: ["F1"] })[0]!] : []]) {
      const { stages, links } = flow!, real = links.map(l => { const [from, to] = [l.from, l.to].map((k, s) => (stages[s]!.items[k] as { name: string }).name); return list.filter(r => r.from === from && r.step === to).length; }), gone = links.flatMap((l, i) => l.status === STATUS.hidden ? [i] : []);
      hidden += gone.length; all += links.length;
      // Each name's total is an equation about its hidden flows. The totals that are hidden are known together.
      const sums = stages.flatMap((s, stage) => { const has = (k: number) => gone.map(i => Number(links[i]![stage ? "to" : "from"] === k)), lost = [...s.status.keys()].filter(k => s.status[k] === STATUS.hidden); return [...[...s.items.keys()].filter(k => !lost.includes(k)).map(has), gone.map((_, g) => lost.reduce((n, k) => n + has(k)[g]!, 0))]; });
      // Solve them. A row with one flow left in it gives that flow away.
      let top = 0;
      for (let g = 0; g < gone.length; g++) {
        const at = sums.findIndex((row, r) => r >= top && Math.abs(row[g]!) > 1e-9);
        if (at < 0) continue;
        [sums[top], sums[at]] = [sums[at]!, sums[top]!];
        const lead = sums[top]!.map(v => v / sums[top]![g]!); sums[top] = lead;
        sums.forEach((row, r) => { if (r !== top) sums[r] = row.map((v, i) => v - row[g]! * lead[i]!); });
        top++;
      }
      for (const row of sums) { const left = gone.filter((_, g) => Math.abs(row[g]!) > 1e-9); if (left.length === 1) assert.ok(real[left[0]!]! >= 5, `${many}: ${real[left[0]!]} can be worked out`); }
    }
  }
  assert.ok(hidden / all < 0.75, `${(hidden / all).toFixed(2)} of the flows are hidden`);
});

test("names that would need too much room are refused before it's taken", () => {
  const many = 6000, list = Array.from({ length: many }, (_, i): Row => ({ month: "2026-12", from: `F${i}`, step: `S${i}`, tags: [], people: 1, hires: 1 })), before = process.memoryUsage().arrayBuffers;
  assert.throws(() => new Answers(make(list), [{ value: "hires", stages: ["from", "step"], most: 6 }]).all(), /too many names to follow/);
  assert.ok(process.memoryUsage().arrayBuffers - before < 100e6);
});

test("with thousands of names, what loads also takes every filter", () => {
  const many = 3500, list = Array.from({ length: many * 2 }, (_, i): Row => ({ month: i % 2 ? "2026-12" : "2026-11", from: `F${i % many}`, step: `S${i * 7 % many}`, tags: [], people: 1, hires: 1 }));
  const answers = new Answers(make(list), [{ value: "hires", stages: ["from", "step"], most: 6 }]), all = answers.all()[0]!;
  assert.equal(all.values[0], many * 2);
  answers.filter({ kind: "keep", column: "from", names: ["F1"] });
  const [now] = answers.filter({ kind: "dates", from: "2026-12", to: "2026-12" });
  assert.equal(now!.values[0], many);
});

test("hiding small counts refuses more names than it can check", () => {
  assert.throws(() => new Answers(make(rows, { below: 5 }), [{ value: "hires", stages: ["from", "step"], most: 9 }]), /at most 8 names/);
});

test("columns that can't be stages are refused", () => {
  assert.throws(() => new Answers(make(rows), [{ value: "hires", stages: ["from", "nope"] }]), /"nope" isn't a category or groups column/);
  assert.throws(() => new Answers(make(rows), [{ value: "hires", stages: ["from", "people"] }]), /"people" isn't a category or groups column/);
});
