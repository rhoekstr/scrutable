// The same random tables, filters and questions go through DuckDB, and every number has to match.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DuckDBInstance } from "@duckdb/node-api";
import { Answers, type Question } from "../src/data/answer.ts";
import { table, type Coded } from "../src/data/table.ts";
import { COURSES, madeUp, random, spec } from "./made-up.ts";

const ROWS = 4000, DATES = 14;
const questions: Question[] = [
  { value: "employees", by: "department", eachDate: true },
  { value: "hires", by: "department" },
  { value: "employees", by: "job" },
  { value: "averagePay", by: "area" },
  { value: "averagePay", eachDate: true },
  { value: "hires", by: "courses" },
  { value: "employees" },
  { value: "averagePay" },
];
const LAST = { employees: true, hires: false, pay: true } as Record<string, boolean>;

test("every number matches DuckDB after each of 100 random filters", async () => {
  const input = madeUp(ROWS, { seed: 21, dates: DATES, missing: 0.08 });
  const db = await (await DuckDBInstance.create(":memory:", { threads: "1" })).connect();
  await db.run("create table t(month varchar, department varchar, job varchar, area varchar, courses varchar, employees double, hires double, pay double)");
  const names = (c: string, i: number) => { const { codes, names } = input[c] as Coded<string | string[]>; const n = names[codes[i]!]!; return Array.isArray(n) ? n.join(" and ") || "None of these" : n; };
  const number = (c: string, i: number) => { const v = (input[c] as Float64Array)[i]!; return Number.isNaN(v) ? "null" : v; };
  const lines = Array.from({ length: ROWS }, (_, i) =>
    `(${["month", "department", "job", "area", "courses"].map(c => `'${names(c, i)}'`)},${["employees", "hires", "pay"].map(c => number(c, i))})`);
  await db.run(`insert into t values ${lines.join(",")}`);

  const answers = new Answers(table(spec, input), questions);
  const allDates = answers.small.dates, next = random(3), chosen = new Map<string, string[]>();
  let from = allDates[0]!, to = allDates.at(-1)!, current = answers.all(), compared = 0;

  for (let step = 0; step <= 100; step++) {
    if (step) {
      const columns = ["department", "job", "area", "courses", "dates"], column = columns[Math.floor(next() * 5)]!;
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
      const answer = current[i]!, where = [`month between '${from}' and '${to}'`];
      for (const [column, wanted] of chosen) {
        if (!wanted.length || column === q.by) continue;
        where.push(column === "courses"
          ? `(${wanted.map(w => `courses like '%${w}%'`).join(" or ")})`
          : `${column} in (${wanted.map(w => `'${w}'`)})`);
      }
      const parts = q.value === "averagePay" ? ["pay", "employees"] : [q.value];
      const latest = !q.eachDate && LAST[parts[0]!] ? ` and month = '${to}'` : "";
      const keys = [q.eachDate ? "month" : `'${to}'`, q.by ?? "''"];
      const sql = `select ${keys[0]} as d, ${keys[1]} as k, ${parts.map((p, n) => `sum(${p}) as v${n}`)}, ${parts.map(p => `count(*) - count(${p})`).join(" + ")} as gaps
        from t where ${where.join(" and ")}${latest} group by 1, 2`;
      const expected = new Map((await (await db.run(sql)).getRowObjects()).map(r => [`${r.d}|${r.k}`, r]));
      answer.dates.forEach((date, d) => answer.names.forEach((name, k) => {
        const row = expected.get(`${date}|${name}`), at = d * answer.names.length + k;
        const v0 = row?.v0 ?? NaN, v1 = parts[1] ? row?.v1 ?? NaN : 1;
        const want = Number(v0) / Number(v1), got = answer.values[at]!;
        assert.ok(Number.isNaN(want) ? Number.isNaN(got) : Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)), `step ${step}, ${JSON.stringify(q)}, ${date} ${name}: got ${got}, DuckDB has ${want}`);
        assert.equal(answer.partial[at], Number(row?.gaps ?? 0) > 0 ? 1 : 0, `partial, step ${step}, ${JSON.stringify(q)}, ${date} ${name}`);
        compared++;
      }));
    }
  }
  assert.ok(compared > 5000);
  assert.equal(COURSES.length, 8);
});
