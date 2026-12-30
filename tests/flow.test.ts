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
    if (isOn) assert.ok(about(link.part!, sum(mine.filter(keep))));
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

test("a flow with small counts hidden can't be worked out from its names' totals", () => {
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

test("columns that can't be stages are refused", () => {
  assert.throws(() => new Answers(make(rows), [{ value: "hires", stages: ["from", "nope"] }]), /"nope" isn't a category or groups column/);
  assert.throws(() => new Answers(make(rows), [{ value: "hires", stages: ["from", "people"] }]), /"people" isn't a category or groups column/);
});
