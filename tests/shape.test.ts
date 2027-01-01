// Scales and places, against slow and simple versions of the same thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Answers, type Answer, type Question } from "../src/data/answer.ts";
import { exactly, format } from "../src/data/format.ts";
import { levelsFor } from "../src/data/field.ts";
import { ABOVE, axisFor, BELOW, joinSmall, MISSING, partFor, placeOf, placesOn, stepOf, stepsIn, valueAt } from "../src/data/shape.ts";
import { table } from "../src/data/table.ts";
import { contours } from "../src/draw/contour.ts";
import { linesOf } from "../src/draw/dom.ts";
import { whyEmpty } from "../src/draw/words.ts";
import { random } from "./made-up.ts";

const next = random(5), bell = () => next() + next() + next() + next() - 2;
const whole = format(",.0f"), tenths = format(",.1f");

test("ranges have round ends, and there are always enough of them", () => {
  const pay = Array.from({ length: 5000 }, () => 60_000 + bell() * 12_000), axis = axisFor(pay, whole);
  assert.equal(axis.isLog, false);
  assert.ok(axis.parts.length >= 8 && axis.parts.length <= 21, `${axis.parts.length}`);
  for (const edge of axis.edges) assert.equal(edge % 1000, 0);
  assert.deepEqual(axisFor([1, 2, 3, 3], whole).edges, [1, 2, 3], "never finer than the format");
  assert.deepEqual(axisFor([7, 7], whole).edges, [7, 8]);
  assert.deepEqual(axisFor([NaN, NaN], whole).edges, [0, 1]);
  assert.deepEqual(axisFor([0.1, 0.2, 0.3, 0.7], tenths).edges, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
});

test("numbers that grow by multiplying get a logarithmic scale, and zero or below never does", () => {
  const sizes = Array.from({ length: 5000 }, () => Math.exp(6 + bell() * 3));
  const axis = axisFor(sizes, whole);
  assert.equal(axis.isLog, true);
  for (const edge of axis.edges) assert.match(String(edge), /^[125]0*$/);
  assert.equal(axisFor(sizes, whole, { log: false }).isLog, false);
  assert.equal(axisFor([...sizes, 0], whole).isLog, false);
  // Asked for, it shows the ones it can, and says some are off it.
  const asked = axisFor([...sizes, 0, -5], whole, { log: true });
  assert.deepEqual([asked.isLog, asked.isCut[0], asked.edges[0]! > 0], [true, true, true]);
  assert.equal(axisFor([0, -1], whole, { log: true }).isLog, false);
  assert.equal(axisFor(Array.from({ length: 5000 }, () => 50 + bell()), whole).isLog, false);
});

test("whatever the numbers and the chosen ends are, a scale goes up, and every number has a place", () => {
  const lists = [[5, 8, 20], [0, 0, 3], [-4, 2, 900], [-9, -3], [1e20, 1e20], [1234567890123.5, 1234567890126.25], [0.00000123, 0.00000125], [3], [NaN], Array.from({ length: 300 }, () => Math.exp(next() * 14))];
  for (const values of lists) for (const code of [",.0f", "$,.2f", ".1%", ".9f", ",.1f millions"]) for (const from of [undefined, -50, 0.5, 1, 7.3, 1e6]) for (const to of [undefined, -20, 0.7, 10, 2e6]) for (const log of [undefined, true, false]) {
    if (from !== undefined && to !== undefined && from >= to || log && ((from ?? 1) <= 0 || (to ?? 1) <= 0)) continue;
    const axis = axisFor(values, format(code), { from, to, log }), { edges } = axis, about = `${values.slice(0, 3)} as ${code}, ${from} to ${to}, ${log}: ${edges}`;
    assert.ok(edges.length > 1 && edges.every(Number.isFinite) && edges.every((e, i) => !i || e > edges[i - 1]!), about);
    assert.ok(!axis.isLog || edges[0]! > 0, about);
    if (from !== undefined) assert.equal(edges[0], from, about);
    if (to !== undefined) assert.equal(edges.at(-1), to, about);
    const steps = stepsIn(axis), places = placesOn(axis, values);
    values.forEach((v, i) => assert.equal(places[i]! < steps, v >= edges[0]! && v <= edges.at(-1)!, about));
    assert.deepEqual(axis.isCut, [values.some(v => v < edges[0]!), values.some(v => v > edges.at(-1)!)], about);
  }
});

test("round numbers are shortened only when that loses nothing", () => {
  const say = (code: string, ...numbers: number[]) => numbers.map(n => exactly(format(code), numbers).short(n));
  assert.deepEqual(say("$,.0f", 12_000_000, 12_020_000, 12_500_000), ["$12.00M", "$12.02M", "$12.50M"]);
  assert.deepEqual(say("$,.0f", 25_000_000, 1_200), ["$25,000,000", "$1,200"]);
  assert.deepEqual(say("$,.2f", 1_000_000, 2_000_000), ["$1,000,000", "$2,000,000"]);
  assert.deepEqual(say(",.0f", 0, 5_000), ["0", "5,000"]);
  assert.deepEqual(say(",.0f", 3_000_000_000), ["3,000M"]);
});

test("words split into lines that fit, and none is lost", () => {
  const width = (text: string) => text.length;
  assert.deepEqual(linesOf("Total pay with overtime", 14, width), ["Total pay with", "overtime"]);
  assert.deepEqual(linesOf("Pay", 12, width), ["Pay"]);
  assert.deepEqual(linesOf("Abcdefghij kl", 4, width), ["Abcd", "efgh", "ij", "kl"]);
  let measured = 0;
  assert.equal(linesOf("w".repeat(4000), 20, text => { measured += text.length; return width(text); }).length, 200);
  assert.ok(measured < 200_000, "a very long word isn't measured whole for every letter");
});

test("a few far-off numbers don't squeeze the rest, unless every number has to be on the scale", () => {
  const values = [...Array.from({ length: 5000 }, () => 50 + bell() * 10), 1e6], axis = axisFor(values, whole);
  assert.ok(axis.edges.at(-1)! < 200);
  assert.equal(placesOn(axis, values).at(-1), stepsIn(axis) + ABOVE);
  assert.deepEqual(axis.isCut, [false, true]);
  assert.ok(axisFor(values, whole, {}, 480, Infinity).edges.at(-1)! >= 1e6);
  assert.deepEqual([axisFor(values, whole, { from: 13, to: 77 }).edges.at(0), axisFor(values, whole, { from: 13, to: 77 }).edges.at(-1)], [13, 77]);
});

test("the scale stops about 3 deviations from the average, and only when that leaves out a long stretch", () => {
  const many = 5000, list = (make: (i: number) => number) => Array.from({ length: many }, (_, i) => make(i)), topOf = (values: number[]) => axisFor(values, whole).edges.at(-1)!;
  const crowd = list(() => 50 + bell() * 10), isAt = (top: number) => assert.ok(top >= 66 && top <= 74, `${top}`);
  isAt(topOf(crowd));
  // Three huge ones would stretch a plain deviation so far that they'd hardly be cut off.
  isAt(topOf([...crowd, 5000, 5000, 5000]));
  isAt(topOf(crowd.map((v, i) => i % 200 ? v : 300 + v)));
  for (const values of [list(() => next() * 100), list(i => (i % 2 ? 20 : 80) + bell() * 5), [1, 2, 3, 40]]) assert.deepEqual(axisFor(values, whole).isCut, [false, false], "nothing is far from the rest");
  // A few far ones don't make it logarithmic.
  assert.equal(axisFor(list(i => i % 250 ? 1 + next() * 20 : 4000), whole).isLog, false);
  // Nearly all the same number, so most deviations are zero.
  const same = axisFor(list(i => i % 500 ? 5 : 5 + next() * 100), whole);
  assert.ok(same.edges.at(-1)! >= 8 && same.edges.at(-1)! < 20, `${same.edges}`);
  // From 0 to 100, 3 deviations and some room end near 143, so a sixth of the scale starts near 172.
  const isCut = (far: number) => axisFor([...list(i => i / many * 100), far], whole).isCut[1];
  assert.deepEqual([165, 180].map(isCut), [false, true]);
});

test("every number is counted in the range it's in, even right on a line", () => {
  for (const [values, code] of [[Array.from({ length: 3000 }, () => Math.round(next() * 70) / 10), tenths], [Array.from({ length: 3000 }, () => Math.exp(next() * 12)), whole], [Array.from({ length: 3000 }, () => Math.round(bell() * 50)), whole]] as const) {
    const all = [...values, NaN], axis = axisFor(all, code), steps = stepsIn(axis), places = placesOn(axis, all), last = axis.parts.length - 1;
    assert.equal(places.at(-1), steps + MISSING);
    values.forEach((v, r) => {
      let left = places[r]!, i = 0;
      if (left >= steps) { assert.equal(left, steps + (v < axis.edges[0]! ? BELOW : ABOVE)); return; }
      while (left >= axis.parts[i]!) left -= axis.parts[i++]!;
      assert.ok(v >= axis.edges[i]! && (v < axis.edges[i + 1]! || i === last && v === axis.edges[i + 1]), `${v} is in ${axis.edges[i]} to ${axis.edges[i + 1]}`);
      const near = valueAt(axis, places[r]!), far = valueAt(axis, places[r]! + 1);
      assert.ok(v >= near - Math.abs(near) * 1e-9 && v <= far + Math.abs(far) * 1e-9);
    });
  }
});

test("the middle is where half of them are below", () => {
  const values = Array.from({ length: 4001 }, () => 100 + bell() * 20), axis = axisFor(values, tenths), counts = new Float64Array(stepsIn(axis) + 3);
  for (const place of placesOn(axis, values)) counts[place]!++;
  const middle = valueAt(axis, stepOf(counts.subarray(0, stepsIn(axis)), 0.5, counts[stepsIn(axis) + BELOW], counts[stepsIn(axis) + ABOVE]));
  assert.ok(Math.abs(middle - values.toSorted((a, b) => a - b)[2000]!) < 0.4);
  assert.ok(Number.isNaN(stepOf([0, 0], 0.5)));
});

test("small ranges join until none is too small", () => {
  assert.deepEqual(joinSmall([[1, 9, 0, 2, 2, 7, 1]], 7, 5), [0, 2, 3, 7]);
  for (let t = 0; t < 500; t++) {
    const ranges = 1 + Math.floor(next() * 12), lists = Array.from({ length: 1 + Math.floor(next() * 3) }, () => Array.from({ length: ranges }, () => Math.floor(next() ** 3 * 12)));
    const good = lists.filter(l => l.reduce((a, b) => a + b, 0) >= 5), starts = joinSmall(good, ranges, 5);
    assert.equal(starts[0], 0); assert.equal(starts.at(-1), ranges);
    for (const list of good) for (let i = 1; i < starts.length; i++) { const sum = list.slice(starts[i - 1], starts[i]).reduce((a, b) => a + b, 0); assert.ok(sum === 0 || sum >= 5, `${list} at ${starts}`); }
  }
});

const day = "2026-10", people = 6000, areas = ["East", "North", "South", "West", "Tiny"];
const who = Array.from({ length: people }, () => ({ date: next() < 0.5 ? "2026-09" : day, area: areas[next() < 0.002 ? 4 : Math.floor(next() ** 2 * 4)]!, kind: next() < 0.3 ? "Part time" : "Full time", age: next() < 0.02 ? null : Math.round(18 + next() * 25 + next() * 25), pay: 40_000 + next() * 50_000 + (next() < 0.001 ? 1e6 : 0), staff: next() < 0.2 ? 0 : 1 + Math.floor(next() * 5) }));
const make = (list: typeof who, hide?: { below: number; count?: string }) => {
  const column = <K extends keyof (typeof who)[0]>(name: K) => list.map(p => p[name]);
  return table({
    source: "Made up", asOf: "2026-10-31", date: "date", ...(hide && { hide }), rates: { each: { label: "Pay each", format: "$,.0f", divide: ["pay", "staff"] } },
    columns: {
      date: { type: "date", label: "Month" }, area: { type: "category", label: "Area" }, kind: { type: "category", label: "Kind" },
      age: { type: "number", label: "Age", format: ",.0f", across: "none", overTime: "all" }, pay: { type: "number", label: "Pay", format: "$,.0f", across: "sum", overTime: "sum" }, staff: { type: "number", label: "Staff", format: ",.0f", across: "sum", overTime: "last" },
    },
  }, { date: column("date"), area: column("area"), kind: column("kind"), age: column("age"), pay: column("pay"), staff: column("staff") });
};
/** How many are in each range, for each name. The first and last include what's off the scale only when they're open. */
const rangesOf = ({ items, spread }: Answer) => {
  const { steps, starts } = spread!, many = steps.length / items.length;
  return items.map((_, k) => starts.slice(0, -1).map((start, i) => steps.slice(k * many + start, k * many + starts[i + 1]!).reduce((a, b) => a + b, 0)));
};

test("a distribution counts the same rows as a slow version, whatever the filters are", () => {
  const questions: Question[] = [{ value: "age", shape: {} }, { value: "age", by: "area", most: 5, shape: {} }, { value: "pay", by: "kind", shape: { count: "staff" } }, { value: "each", shape: { scale: { from: 0, to: 60_000 } } }];
  const answers = new Answers(make(who), questions, ["kind"]);
  const read = [(p: (typeof who)[0]) => p.age, (p: (typeof who)[0]) => p.age, (p: (typeof who)[0]) => p.pay, (p: (typeof who)[0]) => p.staff ? p.pay / p.staff : null];
  const check = (all: (Answer | null)[], passes: (p: (typeof who)[0], own: string) => boolean) => all.forEach((answer, i) => {
    if (!answer) return;
    const q = questions[i]!, { axis, below, above } = answer.spread!, isStaff = q.shape!.count === "staff", isNow = i >= 2; // Staff are counted at a moment, so only the last month is.
    answer.items.forEach((item, k) => {
      const mine = who.filter(p => passes(p, q.by ?? "") && (!q.by || p[q.by as "area"] === (item as { name: string }).name) && (!isNow || p.date === day)), value = read[i]!, weigh = (list: typeof who) => list.reduce((sum, p) => sum + (isStaff ? p.staff : 1), 0);
      const known = mine.filter(p => value(p) !== null), last = axis.edges.length - 2, wanted = axis.parts.map((_, r) => weigh(known.filter(p => value(p)! >= axis.edges[r]! && (value(p)! < axis.edges[r + 1]! || r === last && value(p) === axis.edges[r + 1]))));
      assert.deepEqual(rangesOf(answer)[k], wanted);
      assert.deepEqual([below[k], above[k], answer.values[k]], [weigh(known.filter(p => value(p)! < axis.edges[0]!)), weigh(known.filter(p => value(p)! > axis.edges.at(-1)!)), weigh(known)]);
      const off = known.filter(p => !isStaff || p.staff > 0).map(p => value(p)!), least = Math.min(...off), most = Math.max(...off);
      assert.deepEqual([answer.spread!.lowest[k], answer.spread!.highest[k]], [least < axis.edges[0]! ? least : Infinity, most > axis.edges.at(-1)! ? most : -Infinity], "the farthest one past each end");
    });
  });
  check(answers.all(), () => true);
  check(answers.filter({ kind: "keep", column: "kind", names: ["Part time"] }), (p, own) => own === "kind" || p.kind === "Part time");
  check(answers.filter({ kind: "keep", column: "area", names: ["West", "East"] }), (p, own) => (own === "kind" || p.kind === "Part time") && (own === "area" || ["West", "East"].includes(p.area)));
});

test("numbers that can't be added up are only for distributions", () => {
  assert.throws(() => new Answers(make(who), [{ value: "age" }]), /"age" can't be added up, so only a distribution or a density field can show it/);
  assert.throws(() => new Answers(make(who), [{ value: "pay", shape: { count: "age" } }]), /"age" can't say how many each row stands for/);
  assert.throws(() => table({ source: "x", asOf: day, date: "date", columns: { date: { type: "date", label: "Month" }, age: { type: "number", label: "Age", format: ",.0f", across: "none", overTime: "sum" } } }, { date: [day], age: [1] }), /say which dates count/);
});

test("with small counts hidden, no range has too few, and neither does what's left of a total", () => {
  for (let t = 0; t < 300; t++) {
    const list = Array.from({ length: 20 + Math.floor(next() * 150) }, () => who[Math.floor(next() * people)]!);
    const answers = new Answers(make(list, { below: 5 }), [{ value: "age", by: "area", most: 5, shape: {} }, { value: "age", shape: {} }], ["kind"]);
    for (const [split, whole] of [answers.all(), next() < 0.5 ? answers.filter({ kind: "keep", column: "kind", names: ["Full time"] }) : answers.all()] as Answer[][]) {
      const ends = (a: Answer) => a.spread!.starts, isEnough = (n: number) => n < 0.001 || n > 4.999, upTo = (a: Answer, k: number, end: number) => a.spread!.steps.slice(k * a.spread!.steps.length / a.items.length, k * a.spread!.steps.length / a.items.length + end).reduce((x, y) => x + y, 0);
      for (const a of [split!, whole!]) for (const list of rangesOf(a)) for (const n of list) assert.ok(isEnough(n), `${list}`);
      if (Number.isNaN(whole!.values[0]!)) continue;
      // Everyone, minus the names that show, between any two places where both charts have an end.
      const both = ends(split!).filter(e => ends(whole!).includes(e));
      for (let i = 1; i < both.length; i++) {
        const between = (a: Answer, k: number) => upTo(a, k, both[i]!) - upTo(a, k, both[i - 1]!);
        assert.ok(isEnough(between(whole!, 0) - split!.items.reduce((sum, _, k) => sum + between(split!, k), 0)));
      }
      assert.deepEqual([...split!.spread!.below, ...split!.spread!.above].filter(Boolean), []);
    }
  }
});

test("a density field counts the same rows as a slow version, and its dots are real rows in thin places", () => {
  const list = who.filter(p => p.staff).map(p => ({ ...p, pay: p.pay * p.staff })), shape = { along: { value: "age" } };
  const questions: Question[] = [{ value: "each", shape }, { value: "each", by: "area", most: 3, shape: { ...shape, count: "staff" } }], answers = new Answers(make(list), questions, ["kind"]);
  const check = (all: (Answer | null)[], passes: (p: (typeof who)[0], own: string) => boolean) => all.forEach((answer, i) => {
    if (!answer) return;
    const { x, y, starts, counts, off, far, middles, shares, edges } = answer.field!, weigh = (some: typeof who) => some.reduce((sum, p) => sum + (i ? p.staff : 1), 0), ranges = starts.length - 1, size = stepsIn(x) * stepsIn(y);
    // Staff are counted at a moment, so only the last month is.
    const now = list.filter(p => p.date === day && p.age !== null && passes(p, questions[i]!.by ?? "")), isOn = (axis: typeof x, v: number) => v >= axis.edges[0]! && v <= axis.edges.at(-1)!;
    answer.items.forEach((item, k) => {
      const names = answer.items.flatMap(it => "name" in it ? [it.name] : []), mine = !i ? now : now.filter(p => "name" in item ? p.area === item.name : !names.includes(p.area)), shown = mine.filter(p => isOn(x, p.age!) && isOn(y, p.pay / p.staff));
      assert.deepEqual([...counts.subarray(k * ranges, (k + 1) * ranges)], x.parts.map((_, r) => weigh(shown.filter(p => p.age! >= x.edges[r]! && (p.age! < x.edges[r + 1]! || r === ranges - 1 && p.age === x.edges[r + 1])))));
      assert.equal(off[k], weigh(mine) - weigh(shown));
      for (let r = 0; r < ranges; r++) {
        const inside = shown.filter(p => p.age! >= x.edges[r]! && p.age! < x.edges[r + 1]!).sort((a, b) => a.pay / a.staff - b.pay / b.staff), middle = middles[(k * ranges + r) * 3 + 1]!;
        if (i || r === ranges - 1 || inside.length < 30) continue;
        const [low, high] = [0.45, 0.55].map(s => { const p = inside[Math.floor(s * inside.length)]!; return p.pay / p.staff; }) as [number, number], step = valueAt(y, middle + 1) - valueAt(y, middle);
        assert.ok(valueAt(y, middle) >= low - step && valueAt(y, middle) <= high + step);
      }
      const dots = far.filter(f => f.k === k), edge = edges[k]!, [most, least] = levelsFor(shares.subarray(k * size, (k + 1) * size), [0.97, 0.99]) as [number, number];
      assert.ok(edge >= least && edge <= most);
      assert.ok(dots.length <= 40);
      for (const dot of dots) {
        assert.ok(shown.some(p => p.age === dot.x && p.pay / p.staff === dot.y && (i ? p.staff : 1) === dot.count));
        const cell = placesOn(x, [dot.x])[0]! * stepsIn(y) + placesOn(y, [dot.y])[0]!;
        assert.ok(shares[k * size + cell]! < edge, "none is in the crowd");
      }
    });
  });
  check(answers.all(), () => true);
  check(answers.filter({ kind: "keep", column: "kind", names: ["Part time"] }), p => p.kind === "Part time");
  check(answers.filter({ kind: "keep", column: "area", names: ["West"] }), (p, own) => p.kind === "Part time" && (own === "area" || p.area === "West"));
});

test("with small counts hidden, a density field has no dots and no small ranges, and every chart joins the same ones", () => {
  for (let t = 0; t < 60; t++) {
    const list = Array.from({ length: 30 + Math.floor(next() * 300) }, () => who[Math.floor(next() * people)]!), along = { value: "age" };
    const questions: Question[] = [{ value: "each", shape: { along } }, { value: "each", by: "area", most: 3, shape: { along } }, { value: "age", shape: {} }, { value: "age", by: "kind", shape: {} }];
    const answers = new Answers(make(list, { below: 5 }), questions, ["kind"]), all = (next() < 0.5 ? answers.filter({ kind: "keep", column: "kind", names: ["Full time"] }) : answers.all()).map((a, i) => a ?? answers.all()[i]!);
    for (const { field } of all.slice(0, 2)) {
      assert.deepEqual(field!.far, []);
      for (const n of field!.counts) assert.ok(n < 0.001 || n > 4.999, `${n}`);
    }
    // The same number has the same ranges everywhere, or comparing two charts would give a small count away.
    const edges = (axis: { edges: number[]; parts: number[] }, starts: number[]) => starts.map(s => Math.round(valueAt(axis as never, s))).join();
    assert.equal(new Set(all.map(a => a.field ? edges(a.field.x, a.field.starts) : edges(a.spread!.axis, a.spread!.starts))).size, 1);
  }
});

const small = (rows: { date?: string; area?: string; age?: number | null; staff?: number | null }[], hide?: { below: number; count?: string }) => make(rows.map(r => ({ date: day, area: "East", kind: "Full time", age: 30, pay: 1, staff: 1, ...r })) as typeof who, hide);
test("a month with only plan numbers doesn't become the latest because of a distribution", () => {
  const rows = [{ date: "2026-10" }, { date: "2026-10", age: 40 }, { date: "2026-12", age: null }];
  for (const shape of [{}, { along: { value: "staff" } }]) assert.deepEqual(new Answers(small(rows), [{ value: "age", shape }]).dates, ["2026-10"]);
  assert.deepEqual(new Answers(small([...rows, { date: "2026-12", age: 50 }]), [{ value: "age", shape: {} }]).dates, ["2026-10", "2026-12"]);
});

test("a shape with nothing to show says why", () => {
  const why = (rows: Parameters<typeof small>[0], shape = {}) => whyEmpty(new Answers(small(rows), [{ value: "age", shape }]).all()[0]!, false);
  assert.equal(why([{ age: null }]), "The numbers are missing from the data.");
  assert.equal(why([{ staff: 0 }], { count: "staff" }), "There's nothing to show, because they all count as zero.");
  assert.equal(why([{}]), "");
});

test("with small counts hidden, a range with a row and nobody behind it isn't shown as empty or alone", () => {
  const rows = [...Array.from({ length: 40 }, (_, i) => ({ age: 20 + i % 10, staff: 2 })), { age: 60, staff: 0 }];
  const { spread } = new Answers(small(rows, { below: 5, count: "staff" }), [{ value: "age", shape: {} }]).all()[0]!;
  spread!.starts.slice(1).forEach((end, i) => { const n = spread!.steps.slice(spread!.starts[i], end).reduce((a, b) => a + b, 0); assert.ok(!(n > 0.01 && n < 1.01), `${n}`); });
  assert.equal(spread!.isEven, true);
});

test("people can only filter by columns, and messages only name those", () => {
  const answers = new Answers(make(who), [{ value: "age", shape: {} }], ["kind"]);
  assert.throws(() => answers.filter({ kind: "keep", column: "age", names: [] }), /can't be filtered on this dashboard\. These can: kind\./);
});

test("a value's own place on the scale is where it reads back", () => {
  for (const [values, code] of [[Array.from({ length: 500 }, () => 40 + bell() * 30), tenths], [Array.from({ length: 500 }, () => Math.exp(next() * 12)), whole]] as const) {
    const axis = axisFor(values, code, {}, 96);
    for (const v of values) if (v >= axis.edges[0]! && v <= axis.edges.at(-1)!) assert.ok(Math.abs(valueAt(axis, placeOf(axis, v)) / v - 1) < 1e-9);
  }
});

test("a contour holds exactly the cells above its level, and always closes", () => {
  for (let t = 0; t < 200; t++) {
    const across = 3 + Math.floor(next() * 12), up = 3 + Math.floor(next() * 12), field = Array.from({ length: across * up }, () => next() < 0.2 ? 0 : next()), level = 0.1 + next() * 0.8, loops = contours(field, across, up, level);
    // Even and odd, the way a loop inside another one is a hole.
    const isInside = (x: number, y: number) => loops.reduce((sum, loop) => sum + loop.filter(([ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]!; return ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax; }).length, 0) % 2 === 1;
    for (let x = 0; x < across; x++) for (let y = 0; y < up; y++) { const v = field[x * up + y]!; if (Math.abs(v - level) > 1e-6) assert.equal(isInside(x + 0.5, y + 0.5 + 1e-7), v > level, `${x}, ${y} of ${across} by ${up}`); }
  }
  assert.deepEqual(contours([0, 0, 0, 0], 2, 2, 0), []);
});

test("with small counts hidden, choosing a name doesn't move the ranges, or two sets of them would show what's between", () => {
  const next = random(17), names = ["A", "B", "C"];
  for (let round = 0; round < 40; round++) {
    const rows = names.flatMap(name => { const middle = 20 + next() * 60, wide = 5 + next() * 30; return Array.from({ length: 20 + Math.floor(next() * 60) }, () => [name, Math.max(0, middle + (next() + next() - 1) * wide)] as const); });
    const answers = new Answers(table({ source: "Test", asOf: "2026-12-31", date: "month", hide: { below: 5 }, columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, pay: { type: "number", label: "Pay", format: ",.0f", across: "none", overTime: "last" } } },
      { month: rows.map(() => "2026-01"), team: rows.map(r => r[0]), pay: rows.map(r => r[1]) }), [{ value: "pay", by: "team", shape: {} }]);
    const { starts } = answers.all()[0]!.spread!;
    for (const name of names) {
      const [now] = answers.filter({ kind: "keep", column: "team", names: [name] });
      assert.deepEqual([now!.items, now!.spread!.starts], [[{ name }], starts]);
    }
  }
});

test("a scale zooms to whole ranges, never fewer than three, and not when most of it is in use", () => {
  const starts = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  assert.deepEqual(partFor(starts, 23, 55), { from: 20, to: 60 });
  assert.deepEqual(partFor(starts, 20, 60), { from: 20, to: 60 }, "an end that's already on a range stays there");
  assert.deepEqual(partFor(starts, 44, 44), { from: 30, to: 60 }); assert.deepEqual(partFor(starts, 0, 1), { from: 0, to: 30 }); assert.deepEqual(partFor(starts, 100, 100), { from: 70, to: 100 });
  assert.deepEqual(partFor(starts, 5, 78), { from: 0, to: 80 }); assert.deepEqual(partFor(starts, 5, 85), { from: 0, to: 100 });
  assert.deepEqual(partFor(starts, Infinity, -Infinity), { from: 0, to: 100 }, "nothing is left"); assert.deepEqual(partFor([0, 50, 100], 60, 70), { from: 0, to: 100 });
});

test("adding up each item keeps its rows apart, so the rest of the table is still added up", () => {
  const rows = 4000, days = 20, whole = (most: number) => Array.from({ length: rows }, () => Math.floor(next() * most)), day = whole(days), item = whole(900), team = whole(3), left = whole(2), long = left.map((n, r) => n && r % 50 ? Math.floor(next() * 40) : n ? NaN : 0);
  const made = table({ source: "Made up", asOf: "2026-01-31", date: "day", columns: { day: { type: "date", label: "Day" }, item: { type: "category", label: "Item" }, team: { type: "category", label: "Team" }, long: { type: "number", label: "Days", format: ",.0f", overTime: "sum" }, left: { type: "number", label: "Left", format: ",.0f", overTime: "sum" } } },
    { day: day.map(d => `2026-01-${String(d + 1).padStart(2, "0")}`), item: item.map(i => `i${i}`), team: team.map(t => `t${t}`), long, left });
  const bars: Question = { value: "left", by: "team" }, answers = new Answers(made, [bars, { value: "long", by: "team", shape: { per: "item", only: "left" } }], ["team"]);
  assert.equal(answers.small.rows, new Answers(made, [bars], ["team"]).small.rows);
  answers.all();
  const check = (all: (Answer | null)[], isIn: (r: number) => boolean) => {
    const totals = new Map<string, { long: number; left: number }>();
    for (let r = 0; r < rows; r++) if (isIn(r)) { const key = `t${team[r]} ${item[r]}`, t = totals.get(key) ?? { long: 0, left: 0 }; t.long += long[r]!; t.left += left[r]!; totals.set(key, t); }
    const { items, values, spread } = all[1]!, known = [...totals].filter(([, t]) => t.left && !Number.isNaN(t.long));
    items.forEach((item, k) => assert.equal(values[k], known.filter(([key]) => key.startsWith(`${(item as { name: string }).name} `)).length));
    assert.equal(spread!.missing, [...totals.values()].filter(t => Number.isNaN(t.long)).length);
  };
  check(answers.filter({ kind: "keep", column: "team", names: ["t0", "t2"] }), r => team[r] !== 1);
  check(answers.filter({ kind: "dates", from: "2026-01-04", to: "2026-01-11" }), r => team[r] !== 1 && day[r]! >= 3 && day[r]! <= 10);
  check(answers.filter({ kind: "moment", at: "2026-01-06" }), r => team[r] !== 1 && day[r] === 5);
});
