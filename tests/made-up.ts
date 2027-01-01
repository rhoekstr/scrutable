// A made-up city government, the same every time for the same seed.
import { table, type Input, type TableSpec } from "../src/data/table.ts";

export const DEPARTMENTS = ["Fire", "Health", "Housing", "Libraries", "Parks", "Police", "Public works", "Schools", "Transit", "Water"];
const JOBS = ["Clerical", "Field", "Management", "Professional", "Technical"];
const AREAS = ["Central", "East", "North", "South", "West"];
export const COURSES = [[], ["Safety"], ["Training"], ["Wages"], ["Safety", "Training"], ["Safety", "Wages"], ["Training", "Wages"], ["Safety", "Training", "Wages"]];

export const spec: TableSpec = {
  source: "Made-up city data",
  asOf: "2026-12-31",
  date: "month",
  columns: {
    month: { type: "date", label: "Month" },
    department: { type: "category", label: "Department" },
    job: { type: "category", label: "Kind of job" },
    area: { type: "category", label: "Area" },
    courses: { type: "groups", label: "Courses" },
    employees: { type: "number", label: "Employees", format: ",.0f", across: "sum", overTime: "last" },
    hires: { type: "number", label: "Hires", format: ",.0f", across: "sum", overTime: "sum" },
    pay: { type: "number", label: "Total pay", format: "$,.1f millions", across: "sum", overTime: "last" },
  },
  rates: { averagePay: { label: "Average pay", format: "$,.0f", divide: ["pay", "employees"] } },
};

/** A table from a list of rows. */
export const tableOf = <Row extends object>(spec: TableSpec, list: Row[], hide?: TableSpec["hide"]) => table({ ...spec, ...(hide && { hide }) }, Object.fromEntries(Object.keys(spec.columns).map(name => [name, list.map(r => r[name as keyof Row])])) as Input);

export function random(seed: number) {
  let state = seed >>> 0;
  return () => { state = Math.imul(state, 1664525) + 1013904223 >>> 0; return state / 4294967296; };
}

export function months(count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const n = 2026 * 12 + 11 - (count - 1 - i);
    return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, "0")}`;
  });
}

/** Rows in no order, already coded. `missing` is the share of employee and pay numbers left out. */
export function madeUp(rows: number, { seed = 7, dates = 60, missing = 0.01 } = {}): Input {
  const next = random(seed), pick = (n: number) => Math.floor(next() * n), names = months(dates);
  const month = new Uint16Array(rows), department = new Uint8Array(rows), job = new Uint8Array(rows), area = new Uint8Array(rows), courses = new Uint8Array(rows);
  const employees = new Float64Array(rows), hires = new Float64Array(rows), pay = new Float64Array(rows);
  for (let i = 0; i < rows; i++) {
    month[i] = pick(dates); department[i] = Math.floor(next() ** 1.6 * DEPARTMENTS.length);
    job[i] = pick(JOBS.length); area[i] = pick(AREAS.length); courses[i] = pick(COURSES.length);
    const people = 1 + pick(40) + Math.floor(month[i]! / 6);
    employees[i] = next() < missing ? NaN : people;
    hires[i] = pick(4);
    pay[i] = next() < missing ? NaN : people * (45000 + department[i]! * 3000 + pick(9000));
  }
  return {
    month: { codes: month, names }, department: { codes: department, names: DEPARTMENTS }, job: { codes: job, names: JOBS },
    area: { codes: area, names: AREAS }, courses: { codes: courses, names: COURSES }, employees, hires, pay,
  };
}

/** Which of the hidden numbers have only one answer, given sums that are known. Each sum is a list of cells, and the ones that show are taken away already. */
export function solved(hidden: number[], sums: number[][]) {
  const rows = sums.map(sum => hidden.map(cell => Number(sum.includes(cell))));
  let top = 0;
  for (let g = 0; g < hidden.length; g++) {
    const at = rows.findIndex((row, r) => r >= top && Math.abs(row[g]!) > 1e-9);
    if (at < 0) continue;
    [rows[top], rows[at]] = [rows[at]!, rows[top]!];
    const lead = rows[top]!.map(v => v / rows[top]![g]!); rows[top] = lead;
    rows.forEach((row, r) => { if (r !== top) rows[r] = row.map((v, i) => v - row[g]! * lead[i]!); });
    top++;
  }
  return rows.flatMap(row => { const some = row.flatMap((v, i) => Math.abs(v) > 1e-9 ? [hidden[i]!] : []); return some.length === 1 ? some : []; });
}
