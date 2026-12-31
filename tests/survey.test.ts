// Survey answers, against a slow and simple version of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import { table, type TableSpec } from "../src/data/table.ts";
import { random, solved } from "./made-up.ts";

type Row = { month: string; asked: string; said: string; office: string; n: number | null };
const next = random(31), pick = (n: number) => Math.floor(next() * n), ORDER = ["No", "Maybe", "Yes"], NONE = ["Blank"], SAID = [...ORDER, ...NONE];
const spec: TableSpec = { source: "Test", asOf: "2026-12-31", date: "month", columns: {
  month: { type: "date", label: "Month" }, asked: { type: "category", label: "Question" }, said: { type: "category", label: "Answer" }, office: { type: "category", label: "Office" },
  n: { type: "number", label: "People", format: ",.0f", across: "sum", overTime: "sum" } } };
const make = (list: Row[], hide?: TableSpec["hide"]) => table({ ...spec, ...(hide && { hide }) }, Object.fromEntries(Object.keys(spec.columns).map(name => [name, list.map(r => r[name as keyof Row])])));
const asks = (more: object = {}): Question => ({ value: "n", by: "asked", answers: { column: "said", order: ORDER, none: NONE, ...more } });
const row = (asked: string, said: string, n: number | null, month = "2026-12"): Row => ({ month, asked, said, office: "A", n });
const namesOf = ({ items }: Answer) => items.map(i => (i as { name: string }).name);

test("every answer counts the same rows as a slow version, whatever the filters are", () => {
  const months = ["2026-10", "2026-11", "2026-12"], list = Array.from({ length: 2000 }, (): Row => ({ month: months[pick(3)]!, asked: `Q${1 + pick(12)}`, said: SAID[pick(4)]!, office: "ABC"[pick(3)]!, n: 1 + pick(5) }));
  const answers = new Answers(make(list), [asks()], ["office"]), chosen: Record<string, string[]> = {};
  let [now] = answers.all() as [Answer], from = 0, to = 2;
  const verify = () => {
    // A filter on its answers leaves the others out, and doesn't change what the shares are of.
    const passes = (r: Row, column: "office" | "asked") => !chosen[column]?.length || chosen[column].includes(r[column]), said = chosen.said?.length ? chosen.said : SAID;
    const kept = list.filter(r => r.month >= months[from]! && r.month <= months[to]! && passes(r, "office") && passes(r, "asked")), sum = (some: Row[]) => some.reduce((n, r) => n + r.n!, 0);
    assert.deepEqual(namesOf(now), [...new Set(kept.map(r => r.asked))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))), "Q2 comes before Q10");
    namesOf(now).forEach((name, k) => {
      const mine = kept.filter(r => r.asked === name);
      assert.equal(now.values[k], sum(mine));
      assert.equal(now.survey!.answered[k], sum(mine.filter(r => ORDER.includes(r.said))));
      assert.deepEqual(now.survey!.names, said);
      said.forEach((name, a) => assert.equal(now.survey!.values[k * said.length + a], sum(mine.filter(r => r.said === name))));
    });
  };
  verify();
  for (let i = 0; i < 30; i++) {
    const column = ["asked", "said", "office", "dates"][pick(4)]!;
    if (column === "dates") { from = pick(3); to = from + pick(3 - from); } else chosen[column] = pick(3) ? [{ asked: "Q3", said: "Yes", office: "B" }[column]!] : [];
    now = answers.filter(column === "dates" ? { kind: "dates", from: months[from]!, to: months[to]! } : { kind: "keep", column, names: chosen[column]! })[0] ?? now;
    verify();
  }
});

test("questions keep the order they're given, and the rest come after", () => {
  const list = ["Zebra", "Apple", "Mango", "Berry"].map(q => row(q, "Yes", 1));
  assert.deepEqual(namesOf(new Answers(make(list), [asks({ rows: ["Zebra", "Mango"] })]).all()[0]!), ["Zebra", "Mango", "Apple", "Berry"]);
});

test("an answer nobody gave is zero, and a missing one isn't", () => {
  const { survey, status } = new Answers(make([row("Q1", "Yes", 5), row("Q1", "Maybe", null), row("Q2", "Blank", 3)]), [asks()]).all()[0]!;
  assert.deepEqual([...survey!.values], [0, NaN, 5, 0, 0, 0, 0, 3]);
  assert.deepEqual([survey!.status[0], survey!.status[1], status[0]], [STATUS.known, STATUS.missing, STATUS.partial]);
  assert.deepEqual([...survey!.answered], [5, 0]);
});

test("one date at a time, every question stays in its place", () => {
  const answers = new Answers(make([row("Q1", "Yes", 5, "2026-11"), row("Q2", "No", 2, "2026-12"), row("Q1", "No", 1, "2026-12")]), [asks()]);
  answers.all();
  const [now] = answers.filter({ kind: "moment", at: "2026-11" }) as [Answer];
  assert.deepEqual([namesOf(now), [...now.values]], [["Q1", "Q2"], [5, NaN]]);
  assert.deepEqual([...answers.filter({ kind: "moment" } as never)[0]!.values], [6, 2]);
});

test("with small counts hidden, the percents, the totals and bars for each answer never leave one number to work out", () => {
  let hidden = 0, all = 0;
  for (let t = 0; t < 400; t++) {
    const none = t % 2 ? ["Blank"] : [], said = [...ORDER, "Often", ...none], wide = said.length, many = 6;
    const counts = Array.from({ length: many * wide }, () => next() < 0.05 ? 0 : next() < 0.2 ? 1 + pick(4) : 5 + pick(40)), list = counts.flatMap((n, i) => Array.from({ length: n }, () => row(`Q${Math.floor(i / wide)}`, said[i % wide]!, 1)));
    const own = { column: "said", order: said.slice(0, wide - none.length), none }, [first, back, bars] = new Answers(make(list, { below: 5 }), [{ value: "n", by: "asked", answers: own }, { value: "n", by: "asked", answers: { ...own, order: own.order.toReversed() } }, { value: "n", by: "said", most: 12 }]).all() as [Answer, Answer, Answer];
    const { survey, status } = first, cells = namesOf(first).flatMap(name => said.map((_, a) => Number(name.slice(1)) * wide + a)), isGone = (i: number) => survey!.status[i] === STATUS.hidden, gone = cells.flatMap((cell, i) => isGone(i) ? [cell] : []);
    cells.forEach((cell, i) => { if (counts[cell] && counts[cell]! < 5) assert.ok(isGone(i)); if (isGone(i)) assert.ok(Number.isNaN(survey!.values[i])); });
    // Another order hides the same ones.
    assert.deepEqual(namesOf(back).flatMap((name, k) => back.survey!.names.flatMap((answer, a) => back.survey!.status[k * wide + a] === STATUS.hidden ? [Number(name.slice(1)) * wide + said.indexOf(answer)] : [])).sort((a, b) => a - b), gone.toSorted((a, b) => a - b));
    const sums = [
      ...namesOf(first).flatMap((_, k) => {
        const mine = cells.slice(k * wide, (k + 1) * wide), scale = mine.slice(0, own.order.length);
        if (Number.isNaN(survey!.answered[k])) assert.ok(scale.every((cell, a) => isGone(k * wide + a) || !counts[cell]));
        return [...(status[k] === STATUS.hidden ? [] : [mine]), ...(Number.isNaN(survey!.answered[k]) ? [] : [scale])];
      }),
      ...namesOf(bars).flatMap((name, k) => bars.status[k] === STATUS.hidden ? [] : [Array.from({ length: many }, (_, q) => q * wide + said.indexOf(name))]),
    ];
    assert.deepEqual(solved(gone, sums), [], JSON.stringify(counts));
    for (const sum of sums) { const some = sum.filter(cell => gone.includes(cell)); if (some.length && some.length < sum.filter(cell => counts[cell]).length) assert.ok(some.reduce((n, cell) => n + counts[cell]!, 0) >= 5, "together, they aren't a small count"); }
    hidden += gone.length; all += counts.length;
  }
  assert.ok(hidden > 1000 && hidden < all * 0.6, `${hidden} of ${all}`);
});

test("a small number of people who gave an answer off the scale isn't the total minus the rest", () => {
  const list = [[3, 40, 20, 8], [20, 40, 20, 9], [20, 20, 20, 20]].flatMap((counts, q) => counts.flatMap((n, a) => Array.from({ length: n }, () => row(`Q${q}`, SAID[a]!, 1)))), at = (below: number) => new Answers(make(list, { below }), [asks()]).all()[0]!;
  const { survey, status } = at(5);
  assert.deepEqual([...survey!.status.subarray(0, 4)].map(s => s === STATUS.hidden), [true, false, true, false], "the next smallest that percents count");
  assert.deepEqual([status[0], survey!.answered[0]], [STATUS.known, 63]);
  const small = at(9);
  assert.deepEqual([small.survey!.status[3], small.status[0]], [STATUS.hidden, STATUS.hidden]);
});

test("with a chart's own filter on, heat tables, categorical maps and a survey don't give each other's small numbers away", () => {
  const next = random(12), order = ["No", "Maybe", "Yes"], own = { value: "n", by: "asked", answers: { column: "said", order } };
  const load = (cells: Record<string, number[]>, questions: Question[]) => new Answers(make(Object.entries(cells).flatMap(([asked, counts]) => counts.map((n, a) => row(asked, order[a]!, n))), { below: 5, count: "n" }), questions);
  let seen = 0;
  for (let round = 0; round < 300; round++) {
    const asked = ["A", "B", "C", "D"].slice(0, 2 + Math.floor(next() * 3)), cells = Object.fromEntries(asked.map(name => [name, order.map(() => next() < 0.3 ? 1 + Math.floor(next() * 4) : 5 + Math.floor(next() * 60))])), counts = asked.flatMap(name => cells[name]!);
    const across = { value: "n", by: "asked", across: "said" }, turned = { value: "n", by: "said", across: "asked" }, answers = load(cells, [own, { ...across, grid: { isWhole: true } }, { ...turned, grid: { isWhole: true } }, { ...across, grid: {} }, { ...turned, grid: {} }]);
    for (const names of [{ asked: asked.slice(1), said: [] }, { asked: [], said: ["No", "Yes"] }, { asked: asked.slice(0, 1), said: ["Maybe", "Yes"] }]) {
      const all = answers.filter(...Object.entries(names).map(([column, names]) => ({ kind: "keep" as const, column, names }))) as Answer[], shown = new Set<number>(), sums: number[][] = [];
      all.forEach((answer, i) => namesOf(answer).forEach((name, k) => {
        const { grid, survey, status } = answer, columns = grid ? grid.columns.map(c => c.name) : survey!.names, isTurned = i === 2 || i === 4, placeOf = (a: string, b: string) => isTurned ? asked.indexOf(b) * 3 + order.indexOf(a) : asked.indexOf(a) * 3 + order.indexOf(b);
        columns.forEach((column, a) => { if ((grid ?? survey!).status[k * columns.length + a] !== STATUS.hidden) shown.add(placeOf(name, column)); });
        // The shares give away the total of everything there.
        if (i < 3 && status[k] !== STATUS.hidden) sums.push((isTurned ? asked : order).map(other => placeOf(name, other)));
      }));
      const gone = counts.flatMap((_, at) => shown.has(at) ? [] : [at]);
      seen += gone.length;
      assert.deepEqual(solved(gone, sums).filter(at => counts[at]! < 5), [], JSON.stringify({ cells, names }));
    }
  }
  assert.ok(seen > 1000);
  // The survey still has everyone's total, so "No" has to stay hidden beside it: 113 minus the 10 and the 100 would be the 3 who said "Yes".
  const [bars] = load({ A: [10, 100, 3] }, [{ value: "n", by: "said" }, own]).filter({ kind: "keep", column: "said", names: ["No", "Maybe"] });
  assert.deepEqual(namesOf(bars!).map((name, k) => [name, bars!.status[k] === STATUS.hidden]), [["Maybe", false], ["No", true]]);
});
