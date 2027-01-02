// The same random tables, filters and questions go through DuckDB, and every number has to match.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DuckDBInstance } from "@duckdb/node-api";
import { Answers, isOthers, partsOf, STATUS, type Answer, type Question } from "../src/data/answer.ts";
import { table, type Coded, type NumberSpec } from "../src/data/table.ts";
import { madeUp, random, spec as city } from "./made-up.ts";

const ROWS = 4000, DATES = 14;
const spec = { ...city, rates: { ...city.rates, hireRate: { label: "Hires per employee", format: ".1%", divide: ["hires", "employees"] as [string, string] } } };
const questions: Question[] = [
  { value: "employees", by: "department", eachDate: true },
  { value: "employees", by: "department", eachDate: true, most: 3 },
  { value: "hires", by: "department", most: 4 },
  { value: "averagePay", by: "department", most: 4 },
  { value: "averagePay", by: "job", eachDate: true, most: 2 },
  { value: "hireRate", by: "department", most: 5 },
  { value: "employees", by: "job" },
  { value: "averagePay", by: "area" },
  { value: "averagePay", eachDate: true },
  { value: "hires", by: "courses" },
  { value: "employees" },
  { value: "averagePay" },
];

/** What a group of courses is called in an answer. */
const setName = (set: string[]) => set.length > 1 ? [...set].sort().join(" + ") : set.length ? `${set[0]} only` : "None of these";

test("every number matches DuckDB after each of 100 random filters, including Others", async () => {
  const input = madeUp(ROWS, { seed: 21, dates: DATES, missing: 0.08 });
  const db = await (await DuckDBInstance.create(":memory:", { threads: "1" })).connect();
  await db.run("create table t(month varchar, department varchar, job varchar, area varchar, courses varchar, employees double, hires double, pay double)");
  const name = (column: string, i: number) => { const { codes, names } = input[column] as Coded<string | string[]>, n = names[codes[i]!]!; return Array.isArray(n) ? setName(n) : n; };
  const number = (column: string, i: number) => { const v = (input[column] as Float64Array)[i]!; return Number.isNaN(v) ? "null" : v; };
  const lines = Array.from({ length: ROWS }, (_, i) =>
    `(${["month", "department", "job", "area", "courses"].map(c => `'${name(c, i)}'`)},${["employees", "hires", "pay"].map(c => number(c, i))})`);
  await db.run(`insert into t values ${lines.join(",")}`);

  const answers = new Answers(table(spec, input), questions);
  const allDates = answers.small.dates, next = random(3), chosen = new Map<string, string[]>();
  let from = allDates[0]!, to = allDates.at(-1)!, current = answers.all(), compared = 0, others = 0;

  for (let step = 0; step <= 100; step++) {
    if (step) {
      const column = ["department", "job", "area", "courses", "dates"][Math.floor(next() * 5)]!;
      let changed;
      if (column === "dates") {
        const a = Math.floor(next() * DATES), b = Math.floor(next() * DATES);
        from = allDates[Math.min(a, b)]!; to = allDates[Math.max(a, b)]!;
        changed = answers.filter({ kind: "dates", from, to });
      } else {
        const options = column === "courses" ? ["Safety", "Training", "Wages"] : (input[column] as Coded).names;
        chosen.set(column, options.filter(() => next() < 0.35));
        changed = answers.filter({ kind: "keep", column, names: chosen.get(column)! });
      }
      current = changed.map((a, i) => a ?? current[i]!);
    }
    for (const [i, q] of questions.entries()) {
      const answer = current[i]!, shown = answer.items.flatMap(item => isOthers(item) ? [] : [item.name]);
      const where = [`month between '${from}' and '${to}'`];
      for (const [column, wanted] of chosen) if (wanted.length) where.push(column === "courses"
        ? `(${wanted.map(w => `courses like '%${w}%'`).join(" or ")})` : `${column} in (${wanted.map(w => `'${w}'`)})`);
      const key = !q.by ? "''" : `case when ${q.by} in (${shown.map(n => `'${n}'`).concat("''")}) then ${q.by} else 'others' end`;
      // Something counted at a moment uses only the last date.
      const parts = partsOf(spec, q.value)!, only = (part: string) => !q.eachDate && (spec.columns[part] as NumberSpec).overTime === "last" ? ` filter (where month = '${to}')` : "";
      // A rate leaves out the rows with only one of its numbers, unless the two use different dates.
      const isPaired = parts.length > 1 && new Set(parts.map(part => (spec.columns[part] as NumberSpec).overTime)).size === 1, own = (p: string) => isPaired ? `(case when ${parts.find(other => other !== p)} is null then null else ${p} end)` : p;
      const sql = `select ${q.eachDate ? "month" : `'${to}'`} as d, ${key} as k, ${parts.map((p, n) =>
        `sum(${own(p)})${only(p)} as v${n}, (count(*)${only(p)} - count(${own(p)})${only(p)}) as g${n}, count(*)${only(p)} as r${n}`)} from t where ${where.join(" and ")} group by 1, 2`;
      const expected = new Map((await (await db.run(sql)).getRowObjects()).map(r => [`${r.d}|${r.k}`, r]));

      answer.dates.forEach((date, d) => answer.items.forEach((item, k) => {
        const row = expected.get(`${date}|${isOthers(item) ? "others" : item.name}`), at = d * answer.items.length + k, about = `step ${step}, ${JSON.stringify(q)}, ${date} ${JSON.stringify(item)}`;
        const half = (n: number) => Number(row?.[`v${n}`] ?? NaN), want = half(0) / (parts[1] ? half(1) : 1), got = answer.values[at]!;
        assert.ok(Number.isNaN(want) ? Number.isNaN(got) : Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)), `${about}: got ${got}, DuckDB has ${want}`);
        const rows = parts.map((_, n) => Number(row?.[`r${n}`] ?? 0)), gaps = parts.some((_, n) => Number(row?.[`g${n}`] ?? 0) > 0);
        // Missing means a half had rows, and none of them had a number.
        const missing = rows.some((r, n) => r > 0 && Number.isNaN(half(n)));
        assert.equal(answer.status[at], missing ? STATUS.missing : Number.isNaN(want) ? STATUS.noRows : gaps ? STATUS.partial : STATUS.known, `status, ${about}`);
        compared++; if (isOthers(item)) others++;
      }));
      checkOrder(answer, q, chosen.get(q.by ?? "") ?? []);
    }
  }
  assert.ok(compared > 7000 && others > 500, `${compared} compared, ${others} of them Others`);
});

/** Largest first, and nothing in "Others" is larger, unless people's own choices pushed it out. */
function checkOrder(answer: Answer, q: Question, chosen: string[]) {
  const width = answer.items.length, row = [...answer.values.slice(-width)].slice(0, answer.items.some(isOthers) ? -1 : undefined).map(v => Number.isNaN(v) ? -Infinity : v);
  assert.deepEqual(row, row.toSorted((a, b) => b - a), `largest first, ${JSON.stringify(q)}`);
  if (!chosen.length) assert.equal(answer.largerInOthers, false);
}
